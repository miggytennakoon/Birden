// Describe, the way a beginner would put it (v111).
// describe-recall.spec.mjs describes each bird with the same data it is scored on, so it can't tell
// whether that data is right. This one uses ~200 descriptions written by hand before the data was tuned
// (size + colours, for common birds in Malaysia, India, the UK, the US, Australia, Africa and South America),
// including females, gloss and loose colour names. Caveat: they were written by Claude, not collected from people.
// It also checks sizes and weights that used to be wrong.
//   python3 -m http.server 8777 & node tests/describe-sightings.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/sightings.json', import.meta.url)));

// Renamed species that had been given a different bird's weight: [name, scientific name, min g, max g]
const WEIGHTS = [
  ['Northern Yellow Warbler', 'Setophaga aestiva', 7, 15], ['Eastern Cattle-Egret', 'Ardea coromanda', 250, 500],
  ['Yellow-billed Egret', 'Ardea brachyrhyncha', 300, 700], ['Red Grouse', 'Lagopus scotica', 450, 800],
  ['Hudsonian Whimbrel', 'Numenius hudsonicus', 300, 500], ['American Herring Gull', 'Larus smithsonianus', 800, 1400],
  ['Shikra', 'Tachyspiza badia', 90, 250],
];
// Long, light birds that were stored a size too small.
const SIZES = [
  ['Green-billed Malkoha', 'Phaenicophaeus tristis', 'medium'], ['Eurasian Magpie', 'Pica pica', 'medium'],
  ['Rufous Treepie', 'Dendrocitta vagabunda', 'medium'],
];

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await (await browser.newContext()).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route('**://**', r => (r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {})));
  await page.addInitScript(() => { localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '77'); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof bandBirds === 'function' && typeof enrichTraits === 'function');
  await page.evaluate(() => _loadSpeciesData());
  await page.waitForFunction(() => _TRAITS && _MASS);

  const res = await page.evaluate((fx) => {
    const out = {}, missed = [];
    for (const k in fx.birds) {
      allB = fx.birds[k].map(([name, sci, near]) => {
        const p = POOL.find(b => b.sci === sci);
        const base = p ? { ...p } : { name, sci, rarity: 'common', colors: [], beh: [], hab: [], regions: [] };
        return enrichTraits(near ? { ...base, fromEbird: true, count: 2 } : { ...base, _tag: 'region' });
      });
      const sciOf = new Map(fx.birds[k].map(b => [b[0], b[1]]));
      const r = out[k] = { n: 0, best: 0, shown: 0 };
      for (const [, name, size, colors] of fx.cases.filter(c => c[0] === k)) {
        filt = { size: size ? [size] : [], colors, beh: [], hab: [] };
        const b = bandBirds(allB), is = y => y.sci === sciOf.get(name);
        const best = b.bestAll.some(is), shown = b.best.some(is) || b.also.some(is);
        r.n++; r.best += best; r.shown += shown;
        if (!best) missed.push(`${k} ${name} [${size} ${colors.join('+')}]${shown ? ' (in Also possible)' : ''}`);
      }
    }
    return { out, missed };
  }, fx);
  const pc = (a, n) => Math.round(1000 * a / n) / 10;
  let n = 0, best = 0, shown = 0, ok = true;
  for (const [k, r] of Object.entries(res.out)) {
    n += r.n; best += r.best; shown += r.shown;
    if (pc(r.best, r.n) < 65) ok = false; // per-place floor
    console.log(k, `${r.n} sightings, Best matches ${pc(r.best, r.n)}%, shown at all ${pc(r.shown, r.n)}%`);
  }
  console.log(`ALL ${n} sightings, Best matches ${pc(best, n)}% (v110: 64%), shown at all ${pc(shown, n)}% (v110: 81%)`);
  if (pc(best, n) < 80 || pc(shown, n) < 90) ok = false;
  console.log('\nNot in Best matches:\n  ' + res.missed.join('\n  '));

  const bad = await page.evaluate(({ W, S }) => {
    const mk = (name, sci) => enrichTraits({ name, sci, colors: [], beh: [], hab: [] }), bad = [];
    for (const [n, s, lo, hi] of W) { const g = mk(n, s).mass; if (!(g >= lo && g <= hi)) bad.push(`${n}: ${g} g, expected ${lo} to ${hi}`); }
    for (const [n, s, z] of S) { const b = mk(n, s); if (b.size !== z) bad.push(`${n}: ${b.size}, expected ${z}`); }
    return bad;
  }, { W: WEIGHTS, S: SIZES });
  console.log('\nweights and sizes:', bad.length ? bad : 'all right');
  console.log('page errors:', errs.length ? errs : 'none');
  const pass = ok && !bad.length && !errs.length;
  console.log(pass ? '\n✅ DESCRIBE SIGHTINGS PASSED' : '\n❌ DESCRIBE SIGHTINGS FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
