// v131: search finds a bird however its name is typed: hyphens, accents, apostrophes, word order, grey or gray.
// "pied hornbill" didn't find the Oriental Pied-Hornbill, because names were compared letter for letter.
//   python3 -m http.server 8777 & node tests/search-names.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const R = {}, errs = [];
const CORS = { 'Access-Control-Allow-Origin': '*' };
const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

const obs = (list, lat, lng) => list.map(([comName, sciName], i) => ({ speciesCode: 'c' + i, comName, sciName, locName: 'Penang', obsDt: '2026-12-20 08:00', howMany: 1, lat: lat + (i % 5) * 0.01, lng: lng + (i % 3) * 0.01, obsReviewed: false }));

// A place, its 7-day list, 30-day list and checklist. state.fail makes the 30-day list and checklist fail.
async function open({ lat, lng, sub, week, month, all, state, offline, saved, ll }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errs.push(String(e)); });
  const codes = all.map(([n, s], i) => ({ n, s, code: 'r' + i }));
  await p.route('**://**', async r => {
    const u = r.request().url();
    if (u.includes('localhost')) return r.continue();
    if (u.includes('/functions/v1/ebird/')) {
      if (u.includes('/data/obs/geo/recent')) {
        if (state.away && !u.includes('lat=5.4')) { if (state.awayWeek && !/back=30/.test(u)) return json(r, state.awayWeek); await new Promise(x => setTimeout(x, state.awayDelay || 0)); return r.abort().catch(() => {}); }
        if (!/back=30/.test(u) && state.weekDelay) await new Promise(x => setTimeout(x, state.weekDelay));
        if (/back=30/.test(u)) { if (state.delay) await new Promise(x => setTimeout(x, state.delay)); return state.fail ? r.abort() : json(r, month); }
        return json(r, week);
      }
      if (u.includes('/product/spplist/')) { if (state.delay) await new Promise(x => setTimeout(x, state.delay)); return state.fail || state.failList || state.away ? r.abort() : json(r, codes.map(x => x.code)); }
      if (u.includes('/ref/taxonomy/ebird')) {
        const want = new Set((new URL(u).searchParams.get('species') || '').split(','));
        return json(r, codes.filter(x => want.has(x.code)).map(x => ({ speciesCode: x.code, comName: x.n, sciName: x.s, category: 'species' })));
      }
      return json(r, []);
    }
    return r.abort().catch(() => {});
  });
  await p.addInitScript(({ lat, lng, sub, offline, saved, ll }) => {
    if (offline) Object.defineProperty(navigator, 'onLine', { get: () => false });
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '77');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat, lng, label: 'Penang, Malaysia', cc: 'MY', subdivisionCode: sub }, locRegion: 'asia' }));
    if (ll) localStorage.setItem('birden_ll', JSON.stringify(ll));
    if (saved) localStorage.setItem('birden_cl_' + sub, JSON.stringify({ t: Date.now(), b: saved }));
  }, { lat, lng, sub, offline, saved, ll });
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForFunction(() => Array.isArray(window.allB) && window.allB.length > 3, null, { timeout: 15000 });
  await p.waitForTimeout(state.delay ? 300 : 2000);
  return p;
}
const search = async (p, q) => { await p.fill('#so-input', q); await p.waitForTimeout(150);
  return p.evaluate(() => ({ rows: [...document.querySelectorAll('#so-results .so-item')].map(r => ({ name: r.querySelector('.so-name')?.textContent, near: !!r.querySelector('.so-nearby') })),
    empty: document.querySelector('#so-results .so-empty')?.textContent || '', hint: document.getElementById('so-hint')?.textContent || '' })); };


// Birds from several countries, with their names as eBird and the offline lists write them
const B = { opied: ['Oriental Pied-Hornbill', 'Anthracoceros albirostris'], mpied: ['Malabar Pied Hornbill', 'Anthracoceros coronatus'], wtk: ['White-throated Kingfisher', 'Halcyon smyrnensis'],
  pigeon: ['Thick-billed Green-Pigeon', 'Treron curvirostra'], dove: ['Eurasian Collared-Dove', 'Streptopelia decaocto'], eagle: ['White-bellied Sea-Eagle', 'Icthyophaga leucogaster'],
  rupp: ["Rüppell's Starling", 'Lamprotornis purpuroptera'], swin: ["Swinhoe's White-eye", 'Zosterops simplex'], heron: ['Gray Heron', 'Ardea cinerea'],
  gray: ['Gray-headed Fish-Eagle', 'Icthyophaga ichthyaetus'], grey: ['Grey-headed Lapwing', 'Vanellus cinereus'], myna: ['Common Myna', 'Acridotheres tristis'],
  crow: ['House Crow', 'Corvus splendens'], sdove: ['Spotted Dove', 'Spilopelia chinensis'] };
const all = Object.values(B), place = { lat: 5.42, lng: 100.27, sub: 'MY-07' };
const week = obs([B.myna, B.crow, B.sdove, B.heron], 5.42, 100.27), month = [...week, ...obs([B.opied, B.wtk], 5.43, 100.28)];
const seen = (b, city) => ({ name: b[0], sci: b[1], rarity: 'common', xp: 20, count: 1, date: '2026-12-01', city, history: [{ date: '2026-12-01', city }] });
const p = await open({ ...place, week, month, all, state: {}, ll: [seen(B.opied, 'Langkawi'), seen(B.crow, 'Penang'), seen(B.rupp, 'Nairobi')] });
await p.evaluate(() => openSearch()); await p.waitForTimeout(300);
const names = async q => (await search(p, q)).rows.map(r => r.name);
const shown = await p.evaluate(sci => Object.fromEntries(sci.map(s => [s, (POOL.find(b => b.sci === s) || {}).name])), all.map(b => b[1]));
const nameOf = b => shown[b[1]] || b[0]; // a built-in bird keeps its built-in name
const finds = async (q, ...birds) => { const got = await names(q), ok = birds.every(b => got.includes(nameOf(b))); if (!ok) console.log(q, '→', got); return ok; };

const list0 = await p.evaluate(() => { soSearch(''); return document.getElementById('so-results').textContent; });
for (const q of ['pied hornbill', 'Pied-Hornbill', 'hornbill pied']) R['hornbills: ' + q] = await finds(q, B.opied, B.mpied);
for (const [q, b] of [['white throated kingfisher', B.wtk], ['green pigeon', B.pigeon], ['collared dove', B.dove], ['sea eagle', B.eagle], ['seaeagle', B.eagle], ['ruppells', B.rupp],
  ['swinhoe’s', B.swin], ["swinhoe's", B.swin], ['grey heron', B.heron], ['gray heron', B.heron], ['grey headed fish eagle', B.gray], ['gray headed lapwing', B.grey]]) R['finds: ' + q] = await finds(q, b);
R.nameShownAsWritten = (await names('oriental pied hornbill'))[0] === 'Oriental Pied-Hornbill';
R.nearbyStillFirst = (await search(p, 'pied hornbill')).rows[0].near;
R.scientificName = (await names('coronatus')).includes(nameOf(B.mpied)) && (await names('Anthracoceros')).length >= 2;
const none = await search(p, 'zzzz');
R.nonsenseFindsNothing = none.rows.length === 0 && /No birds matching/.test(none.empty);
await search(p, '-');
R.loneHyphenShowsDefault = await p.evaluate(() => document.getElementById('so-results').textContent) === list0 && list0.length > 50;

// My Birds
await p.evaluate(() => { closeSearch(); go('lifelist'); }); await p.waitForTimeout(600);
const mine = q => p.evaluate(q => { filterLL(q); const on = [...document.querySelectorAll('#ll-cards .bcard')].filter(c => c.style.display !== 'none').map(c => c.querySelector('.bcard-name').textContent.trim());
  const grid = [...document.querySelectorAll('#ll-grid .gc')].filter(c => c.style.display !== 'none').length; return { on, grid }; }, q);
const only = (m, n) => (m.on.length ? m.on.length === 1 && m.on[0].includes(n) : m.grid === 1);
R.myBirdsByName = only(await mine('pied hornbill'), 'Oriental Pied-Hornbill') && only(await mine('ruppells'), "Rüppell's");
R.myBirdsByPlace = only(await mine('langkawi'), 'Oriental Pied-Hornbill') && only(await mine('Nairobi'), "Rüppell's");
const every = await mine('-'), blank = await mine('');
R.myBirdsEmptyShowsAll = Math.max(every.on.length, every.grid) === 3 && JSON.stringify(every) === JSON.stringify(blank);
const nope = await mine('zzzz'); R.myBirdsNonsense = !nope.on.length && !nope.grid;
await p.context().close();

R.noErrors = errs.length === 0;
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
