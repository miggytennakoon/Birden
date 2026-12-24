// v110: search and Describe find the birds recorded in your area.
// In Penang, "Malkoha" in the header search said "No birds found": search only looked at the last 7 days (30 km,
// at most 80 rows), POOL and offline packs, not the area's 30-day list or checklist. And a failed load of those
// lists was never tried again, so Describe quietly worked from a short list.
//   python3 -m http.server 8777 & node tests/search-area.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const R = {}, errs = [];
const CORS = { 'Access-Control-Allow-Origin': '*' };
const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

const obs = (list, lat, lng) => list.map(([comName, sciName], i) => ({ speciesCode: 'c' + i, comName, sciName, locName: 'Penang', obsDt: '2026-12-20 08:00', howMany: 1, lat: lat + (i % 5) * 0.01, lng: lng + (i % 3) * 0.01, obsReviewed: false }));

// A place, its 7-day list, 30-day list and checklist. state.fail makes the 30-day list and checklist fail.
async function open({ lat, lng, sub, week, month, all, state }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errs.push(String(e)); });
  const codes = all.map(([n, s], i) => ({ n, s, code: 'r' + i }));
  await p.route('**://**', async r => {
    const u = r.request().url();
    if (u.includes('localhost')) return r.continue();
    if (u.includes('/functions/v1/ebird/')) {
      if (u.includes('/data/obs/geo/recent')) {
        if (/back=30/.test(u)) { if (state.delay) await new Promise(x => setTimeout(x, state.delay)); return state.fail ? r.abort() : json(r, month); }
        return json(r, week);
      }
      if (u.includes('/product/spplist/')) { if (state.delay) await new Promise(x => setTimeout(x, state.delay)); return state.fail ? r.abort() : json(r, codes.map(x => x.code)); }
      if (u.includes('/ref/taxonomy/ebird')) {
        const want = new Set((new URL(u).searchParams.get('species') || '').split(','));
        return json(r, codes.filter(x => want.has(x.code)).map(x => ({ speciesCode: x.code, comName: x.n, sciName: x.s, category: 'species' })));
      }
      return json(r, []);
    }
    return r.abort().catch(() => {});
  });
  await p.addInitScript(({ lat, lng, sub }) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '77');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat, lng, label: 'Penang, Malaysia', cc: 'MY', subdivisionCode: sub }, locRegion: 'asia' }));
  }, { lat, lng, sub });
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForFunction(() => Array.isArray(window.allB) && window.allB.length > 3, null, { timeout: 15000 });
  await p.waitForTimeout(state.delay ? 300 : 2000);
  return p;
}
const search = async (p, q) => { await p.fill('#so-input', q); await p.waitForTimeout(150);
  return p.evaluate(() => ({ rows: [...document.querySelectorAll('#so-results .so-item')].map(r => ({ name: r.querySelector('.so-name')?.textContent, near: !!r.querySelector('.so-nearby') })),
    empty: document.querySelector('#so-results .so-empty')?.textContent || '', hint: document.getElementById('so-hint')?.textContent || '' })); };

// ── Penang
const WEEK = [['Common Myna', 'Acridotheres tristis'], ['Javan Myna', 'Acridotheres javanicus'], ['Spotted Dove', 'Spilopelia chinensis'], ['Yellow-vented Bulbul', 'Pycnonotus goiavier'], ['House Crow', 'Corvus splendens'], ['Oriental Magpie-Robin', 'Copsychus saularis']];
const GB = ['Green-billed Malkoha', 'Phaenicophaeus tristis'], CB = ['Chestnut-breasted Malkoha', 'Phaenicophaeus curvirostris'];
const penang = { lat: 5.42, lng: 100.27, sub: 'MY-07' };
const week = obs(WEEK, 5.42, 100.27), month = [...week, ...obs([GB], 5.43, 100.28)], all = [...WEEK, GB, CB, ['Black-naped Oriole', 'Oriolus chinensis']];

let state = {};
let p = await open({ ...penang, week, month, all, state });
await p.evaluate(() => openSearch()); await p.waitForTimeout(200);
const defaultView = await p.evaluate(() => [...document.querySelectorAll('#so-results .so-name')].map(e => e.textContent));
R.defaultViewUnchanged = !defaultView.some(n => /Malkoha/.test(n));
const lower = await search(p, 'malkoha'), upper = await search(p, 'Malkoha'), sciQ = await search(p, 'curvirostris');
R.malkohaFound = lower.rows.length === 2 && lower.rows[0].name === GB[0] && lower.rows[0].near && lower.rows[1].name === CB[0] && !lower.rows[1].near;
R.caseDoesntMatter = JSON.stringify(upper.rows) === JSON.stringify(lower.rows);
R.scientificNameFinds = sciQ.rows.length === 1 && sciQ.rows[0].name === CB[0];
await p.click('#so-results .so-item'); await p.waitForTimeout(400);
R.tapOpensCard = await p.evaluate(() => document.getElementById('dp-name')?.textContent) === CB[0];
// v113: a bird only on the area's checklist says "Area list", not "Common · Seen often here"; one on the 30-day list says "This month"
R.cardSaysAreaList = await p.evaluate(() => { const t = document.getElementById('dp-rar')?.textContent || ''; return /Area list/.test(t) && /Recorded in this area/.test(t) && !/Common|Seen often/.test(t); });
await p.evaluate(() => { try { closeDet(); } catch (_) {} openSearch(); }); await p.waitForTimeout(200);
await search(p, 'Green-billed'); await p.click('#so-results .so-item'); await p.waitForTimeout(400);
R.cardSaysThisMonth = await p.evaluate(() => { const t = document.getElementById('dp-rar')?.textContent || ''; return /This month/.test(t) && !/Seen often/.test(t); });
await p.evaluate(() => { try { closeDet(); } catch (_) {} closeSearch(); });
const plain = await p.evaluate(() => { filt = { size: [], colors: [], beh: [], hab: [] }; window._describeQ = ''; renderBirds(); return [...document.querySelectorAll('#blist .bcard .bcard-name')].map(e => e.textContent); });
R.nearYouListUnchanged = !plain.some(n => /Malkoha/.test(n));
await p.context().close();

// ── The 30-day list and checklist fail at first, then work
state = { fail: true };
p = await open({ ...penang, week, month, all, state });
await p.evaluate(() => openSearch()); await p.waitForTimeout(300);
const failed = await search(p, 'malkoha');
R.saysCouldntLoad = failed.rows.length === 0 && /Couldn't load the full list for your area\. Check your signal and try again\./.test(failed.empty) && !/No birds/.test(failed.hint);
// Describe: the quiet line while the list is missing
R.describeSaysSomeMissing = await p.evaluate(() => { closeSearch(); filt = { size: ['medium'], colors: ['blue', 'brown'], beh: [], hab: [] }; renderBirds(); return /some birds may be missing/.test(document.getElementById('blist').textContent); });
state.fail = false;
await p.evaluate(() => openSearch()); await p.waitForTimeout(1500);
const retried = await search(p, 'malkoha');
R.reopeningSearchFindsThem = retried.rows.length === 2 && retried.rows[0].name === GB[0];
await p.context().close();

// ── The lists arrive while search is open: results appear by themselves; meanwhile it says it's loading
state = { delay: 1500 };
p = await open({ ...penang, week, month, all, state });
await p.evaluate(() => openSearch());
const loading = await search(p, 'malkoha');
R.saysStillLoading = loading.rows.length === 0 && /Still loading the birds for your area/.test(loading.empty);
await p.waitForTimeout(2500);
R.resultsAppearByThemselves = await p.evaluate(() => [...document.querySelectorAll('#so-results .so-name')].map(e => e.textContent).join()) === `${GB[0]},${CB[0]}`;
await p.context().close();

// ── Describe with a realistic Melaka list: malkohas in the checklist only, Greater Coucal this week
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/recall-melaka.json', import.meta.url)));
const notMalk = fx.birds.filter(b => b.nearby && !/Malkoha/.test(b.name) && b.sci !== 'Centropus sinensis').slice(0, 75).map(b => [b.name, b.sci]);
const mWeek = obs([...notMalk, ['Greater Coucal', 'Centropus sinensis']], 2.19, 102.25);
const mAll = fx.birds.map(b => [b.name, b.sci]);
const melaka = { lat: 2.19, lng: 102.25, sub: 'MY-04' };
const best = (p, size, colors) => p.evaluate(({ size, colors }) => { filt = { size, colors, beh: [], hab: [] }; return bandBirds(allB).bestAll.map(b => b.name); }, { size, colors });
state = {};
p = await open({ ...melaka, week: mWeek, month: mWeek, all: mAll, state });
await p.evaluate(() => _loadSpeciesData()); await p.waitForFunction(() => _TRAITS && _MASS); await p.evaluate(() => buildRender());
const bb = await best(p, ['medium'], ['blue', 'brown']);
R.blueBrownBoth = bb.includes('Greater Coucal') && bb.includes(CB[0]);
const combos = [['green', 'brown'], ['blue', 'green'], ['blue', 'green', 'brown']];
const cr = []; for (const c of combos) cr.push((await best(p, ['medium'], c)).includes(CB[0]));
R.otherColourMixes = cr.every(Boolean);
if (!R.blueBrownBoth || !R.otherColourMixes) console.log('blue+brown best:', bb.slice(0, 20), 'combos:', cr);
await p.context().close();

// ── Describe recovers after a failed load: tapping a chip or a colour tries again
for (const how of ['chip', 'colour']) {
  state = { fail: true };
  p = await open({ ...melaka, week: mWeek, month: mWeek, all: mAll, state });
  await p.evaluate(() => _loadSpeciesData()); await p.waitForFunction(() => _TRAITS && _MASS);
  const before = await p.evaluate(() => allB.some(b => b.sci === 'Phaenicophaeus curvirostris'));
  state.fail = false;
  await p.evaluate(how => {
    filt = { size: ['medium'], colors: ['blue'], beh: [], hab: [] };
    if (how === 'chip') { const c = document.querySelector('.chip[data-cat="size"][data-val="medium"]'); tog(c); tog(c); }
    else { buildColorRow('color-row-inline'); const s = [...document.querySelectorAll('#color-row-inline .cswatch')].find(x => x.title === 'brown'); s.click(); }
  }, how);
  await p.waitForTimeout(1500);
  const after = await p.evaluate(() => { filt = { size: ['medium'], colors: ['blue', 'brown'], beh: [], hab: [] }; renderBirds();
    return { has: bandBirds(allB).bestAll.some(b => b.sci === 'Phaenicophaeus curvirostris'), line: /some birds may be missing/.test(document.getElementById('blist').textContent) }; });
  R['describeRecoversFrom_' + how] = !before && after.has && !after.line;
  await p.context().close();
}

R.noErrors = errs.length === 0;
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
