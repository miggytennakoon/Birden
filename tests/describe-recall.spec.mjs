// Describe recall across six places on three continents (v85).
// For EVERY species on a realistic 300-species area list, describe it the way a
// beginner would — its size chip (from AVONET mass; "Huge" at 2 kg+) plus its
// first two colours from data/traits.json; for birds mostly seen overhead also
// "Only saw it flying" with its in-flight colours — and check it lands in the
// "Best matches" band that the app shows. ~60 per place are "seen nearby this week".
// Pass bar per place: >= 95% of all species and 100% of the nearby ones.
// Also: a species with no traits.json entry still ranks by size alone, and
// likelihood never moves a bird between bands. Fixtures: scripts/make-recall-fixtures.mjs.
//   python3 -m http.server 8777 & node tests/describe-recall.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const PLACES = ['melaka', 'capemay', 'denver', 'camargue', 'berlin', 'norfolk'];
const fx = (n) => JSON.parse(fs.readFileSync(new URL(`./fixtures/recall-${n}.json`, import.meta.url)));

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route('**://**', r => (r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {})));
  await page.addInitScript(() => localStorage.setItem('birden_ob_v', '77'));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof bandBirds === 'function' && typeof enrichTraits === 'function');
  await page.evaluate(() => _loadSpeciesData());
  await page.waitForFunction(() => _TRAITS && _MASS);

  const rows = [], misses = {};
  let ok = true;
  for (const key of PLACES) {
    const f = fx(key);
    const r = await page.evaluate((f) => {
      const T = _TRAITS;
      allB = f.birds.map(x => {
        const p = POOL.find(b => b.sci === x.sci);
        const base = p ? { ...p } : { name: x.name, sci: x.sci, rarity: 'common', colors: [], beh: [], hab: [], regions: [] };
        return enrichTraits(x.nearby ? { ...base, fromEbird: true, count: 2 } : { ...base, _tag: 'region' });
      });
      const res = { shown: 0, n: 0, hit: 0, nearN: 0, nearHit: 0, miss: [], crowded: 0 };
      for (const x of f.birds) {
        const b = allB.find(y => y.sci === x.sci), t = T[x.sci];
        const flyer = !!(t.f && t.f.length);
        const size = (b.mass || 0) >= 2000 ? 'huge' : b.size;
        filt = { size: size ? [size] : [], colors: (flyer ? t.f : t.c).slice(0, 2), beh: flyer ? ['flying'] : [], hab: [] };
        const bands = bandBirds(allB);
        // "Best matches" = the band (its heading counts every bird in it). When a
        // description fits more than 25, only 25 are on screen and the app asks for
        // one more detail — tracked separately as onScreen.
        const hit = bands.bestAll.some(y => y.sci === x.sci);
        if (bands.best.some(y => y.sci === x.sci)) res.shown++;
        if (bands.crowded) res.crowded++;
        res.n++; if (hit) res.hit++;
        if (x.nearby) { res.nearN++; if (hit) res.nearHit++; }
        if (!hit) res.miss.push(`${x.name} [${filt.size}; ${filt.colors.join('+')}${flyer ? '; flying' : ''}] → ${b.size}/${(b.colors || []).join(',')}${b.fcol ? ' f:' + b.fcol.join(',') : ''}${x.nearby ? ' (NEARBY)' : ''}`);
      }
      return res;
    }, f);
    const pct = Math.round(1000 * r.hit / r.n) / 10, npct = Math.round(1000 * r.nearHit / r.nearN) / 10;
    const pass = pct >= 95 && r.nearHit === r.nearN;
    if (!pass) ok = false;
    rows.push({ place: f.place, species: r.n, recall: pct + '%', nearby: `${r.nearHit}/${r.nearN}`, onScreen25: Math.round(1000 * r.shown / r.n) / 10 + '%', crowded: r.crowded, pass: pass ? '✓' : '✗' });
    misses[f.place] = r.miss;
  }
  console.table(rows);
  for (const [p, m] of Object.entries(misses)) if (m.length) console.log(`\nMisses — ${p} (${m.length}):\n  ` + m.join('\n  '));

  // A species with no traits.json entry: size from AVONET mass alone, no colours chosen.
  const nt = JSON.parse(fs.readFileSync(new URL('./fixtures/recall-notraits.json', import.meta.url)));
  const ntRes = await page.evaluate((nt) => {
    const f = { birds: [] };
    delete _TRAITS[nt.sci]; // v111: traits.json now covers every species, so take this one out to keep testing what it says
    allB = [enrichTraits({ name: nt.name, sci: nt.sci, rarity: 'common', colors: [], beh: [], hab: [], _tag: 'region' }),
      ...['Eurasian Blue Tit', 'Common Chaffinch', 'Great Tit', 'Gray Heron', 'Mute Swan', 'Eurasian Blackbird'].map(n => {
        const p = POOL.find(b => b.name === n) || { name: n, sci: 'x ' + n, colors: [], beh: [], hab: [] }; return enrichTraits({ ...p, _tag: 'region' }); })];
    const b = allB[0];
    filt = { size: [b.size], colors: [], beh: [], hab: [] };
    const bands = bandBirds(allB);
    return { size: b.size, mass: b.mass, inBest: bands.best.some(y => y.sci === nt.sci) };
  }, nt);
  console.log('\nno-traits species:', nt.name, JSON.stringify(ntRes));
  const ntOk = ntRes.size === 'medium' && ntRes.inBest;

  // Likelihood is a tie-breaker inside a band — never moves a bird between bands.
  const lk = await page.evaluate(() => {
    const A = enrichTraits({ name: 'Bird A', sci: 'A a', colors: ['white', 'black'], size: 'large', beh: ['flying'], hab: ['wetland'], _tag: 'region' });
    const B = enrichTraits({ name: 'Bird B', sci: 'B b', colors: ['white', 'black'], size: 'large', beh: [], hab: [], fromEbird: true, count: 50 });
    const C = enrichTraits({ name: 'Bird C', sci: 'C c', colors: ['white', 'black'], size: 'large', beh: ['flying'], hab: ['wetland'], fromEbird: true, count: 5 });
    allB = [A, B, C];
    filt = { size: ['large'], colors: ['white', 'black'], beh: ['flying'], hab: ['wetland'] };
    const r = bandBirds(allB);
    // B has a higher total than A thanks to being seen nearby, but a worse MATCH.
    return { best: r.best.map(b => b.name), also: r.also.map(b => b.name), bTotal: scoreBird(B), aTotal: scoreBird(A) };
  });
  console.log('likelihood check:', JSON.stringify(lk));
  const lkOk = lk.best.join() === 'Bird C,Bird A' && lk.also.join() === 'Bird B' && lk.bTotal > lk.aTotal;

  console.log('page errors:', errs.length ? errs : 'none');
  const pass = ok && ntOk && lkOk && !errs.length;
  console.log(pass ? '\n✅ DESCRIBE RECALL PASSED' : '\n❌ DESCRIBE RECALL FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
