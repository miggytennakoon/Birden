// v128: no levels anywhere, regions and places counted from every sighting, milestones with one number, calmer dates and distances.
//   python3 -m http.server 8777 & node tests/calm-v128.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg, BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [];
const Y = new Date().getFullYear(), b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const at = (date, city, iso, label, lat, lng) => ({ date, city, isoSubdivision: iso, subdivisionLabel: label, lat, lng });
const bird = (name, sci, history, x = {}) => ({ name, sci, rarity: 'common', xp: 20, count: history.length, ...history[history.length - 1], history, ...x });
async function open(ll, { w = 390, ebird } = {}) {
  const p = await (await b.newContext({ viewport: { width: w, height: 844 }, serviceWorkers: 'block' })).newPage();
  p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  await p.route('**://**', r => { const u = r.request().url(); if (u.includes('localhost')) return r.continue();
    if (ebird && /\/data\/obs\/geo\/recent\?/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(ebird) }); return r.abort().catch(() => {}); });
  await p.addInitScript(([ll, near]) => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.birden_nointro = '1'; localStorage.birden_ob_v = '78'; localStorage.birden_gb_migrated = '1'; localStorage.birden_swipe_hint = '1'; localStorage.birden_ll = JSON.stringify(ll);
    if (near) localStorage.birden_loc = JSON.stringify({ loc: { lat: 52.63, lng: 1.29, label: 'Norwich', cc: 'GB', subdivisionCode: 'GB-ENG' }, locRegion: 'global' }); }, [ll, !!ebird]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(900); return p;
}
const done = p => p.context().close(), txt = (p, id) => p.evaluate(id => document.getElementById(id).textContent, id);
const chips = p => p.locator('#reflect-milestones .milestone-chip:visible').evaluateAll(l => l.map(c => c.textContent.trim()));
const sheet = p => p.evaluate(() => [...document.querySelectorAll('#regions-list .reg-country-section')].map(s => s.querySelector('.reg-country-hdr div div').textContent + ':' + [...s.querySelectorAll('.reg-region-row')].map(r => r.textContent.replace(/\s+/g, ' ').trim()).join(',')).sort().join(' | '));

const HERON = bird('Grey Heron', 'Ardea cinerea', [at(`${Y - 1}-05-01`, 'Cley', 'GB-Norfolk', 'Norfolk', 52.95, 1.04), at(`${Y - 1}-06-01`, 'Haarlem', 'NL-NH', 'Noord-Holland', 52.38, 4.63), at(`${Y}-01-02`, 'Nairobi', 'KE-30', 'Nairobi Area', -1.29, 36.82)]);
const tests = [
  async () => { // the 5th and 10th birds, each past another 100 of the old hidden points
    const p = await open([1, 2, 3, 4].map(i => bird('Bird ' + i, 'Avis b' + 'abcd'[i - 1], [at(`${Y}-01-0${i}`, 'Cley', 'GB-Norfolk', 'Norfolk')], { xp: 24 })));
    const r = await p.evaluate(async () => { const out = [], S = ms => new Promise(r => setTimeout(r, ms));
      for (let n = 5; n <= 10; n++) { const e = { name: 'New ' + n, sci: 'Avis n' + 'abcdefghijk'[n], rarity: 'common', xp: 24, count: 1, date: _localDay() }; e.history = [{ date: e.date }]; LL.push(e); showLogged(e, false, 24); updateUI(); await S(40);
        out.push([...document.querySelectorAll('body *')].filter(x => /^(fixed)$/.test(getComputedStyle(x).position) && x.id !== 'logged-modal' && +getComputedStyle(x).zIndex >= 500 && x.offsetParent === null && getComputedStyle(x).display !== 'none' && getComputedStyle(x).opacity !== '0' && getComputedStyle(x).visibility !== 'hidden' && x.getBoundingClientRect().height > 400).map(x => x.id).join()); }
      return { out, card: document.getElementById('logged-modal').classList.contains('open'), first: document.getElementById('first-modal').classList.contains('open') }; });
    R.noLevelPopup = r.card && !r.first && r.out.every(x => x === r.out[0]) && !/level/i.test(r.out.join()); if (!R.noLevelPopup) console.log(r);
    R.levelsGone = await p.evaluate(() => typeof checkLevelUp === 'undefined' && typeof getLevelName === 'undefined' && !document.querySelector('#levelup-modal,.xp-wrap,#xp-fill') && LL.every(b => b.xp === 24));
    await done(p); },
  async () => { // the very first bird still gets its celebration
    const p = await open([]); R.firstBirdKept = await p.evaluate(async () => { const e = { name: 'First', sci: 'Avis prima', rarity: 'common', xp: 20, count: 1, date: _localDay(), history: [{ date: _localDay() }] }; LL.push(e); showLogged(e, false, 20); await new Promise(r => setTimeout(r, 700)); return document.getElementById('first-modal').classList.contains('open'); }); await done(p); },
  async () => { // one bird, three countries
    const p = await open([HERON]);
    await p.click('#n-lifelist'); R.myBirds3 = await txt(p, 's-reg') === '3'; R.profile3 = await txt(p, 'ps-reg') === '3' && await p.evaluate(() => document.getElementById('ps-reg').nextElementSibling.textContent) === 'Regions';
    await p.evaluate(() => openRegionsModal()); const all = await sheet(p); R.sheet3 = all === 'Kenya:Nairobi Area 1 species | Netherlands:Noord-Holland 1 species | United Kingdom:Norfolk 1 species'; if (!R.sheet3) console.log(all);
    await p.locator('#regions-list .yr-pill', { hasText: 'This Year' }).click(); R.sheetYear = await sheet(p) === 'Kenya:Nairobi Area 1 species'; await p.evaluate(() => document.getElementById('regions-modal').classList.remove('open'));
    await p.click('#ll-pill-year'); R.thisYear = await txt(p, 's-reg') === '1'; await p.click('#ll-pill-all');
    await p.click('#n-achievements'); const c = await chips(p); R.reflections3 = ['3 regions', '3 countries', '3 places'].every(x => c.includes(x)); if (!R.reflections3) console.log(c); await done(p); },
  async () => { // one number per ladder chip, discoveries keep their names
    const many = Array.from({ length: 38 }, (_, i) => bird('Kite ' + i, 'Avis k' + String.fromCharCode(97 + i % 26) + (i > 25 ? 'x' : 'y'), [at(`${Y}-01-0${1 + i % 9}`, 'Town ' + i % 4, ['GB-Norfolk', 'KE-30', 'NL-NH', 'LK-2'][i % 4], ['Norfolk', 'Nairobi Area', 'Noord-Holland', 'Central Province'][i % 4])]));
    const p = await open(many); await p.click('#n-achievements'); const c = await chips(p);
    R.chipsOneNumber = c.includes('38 species') && c.includes('4 countries') && c.includes('4 regions') && c.includes('4 places') && c.includes('5 in a day') && c.every(x => !/·/.test(x)); if (!R.chipsOneNumber) console.log(c);
    R.discoveriesNamed = await p.evaluate(() => /Eyes to the Sky/.test(document.getElementById('reflect-discoveries').textContent)); await done(p); },
  async () => { // codes without names (eBird imports), no region at all, London boroughs, a bird twice in one region, two Victoria Parks
    const p = await open([bird('A', 'a a', [at(`${Y}-01-01`, 'X', 'US-ZZ', null), at(`${Y}-01-02`, 'Y', 'US-QQ', null)]), bird('B', 'b b', [at(`${Y}-01-01`, 'Singapore', 'SG', null)]),
      bird('C', 'c c', [at(`${Y}-01-01`, 'Victoria Park', 'GB-Hackney', 'Hackney', 51.536, -.039), at(`${Y}-01-02`, 'Victoria Park', 'GB-Camden', 'Camden', 51.54, -.14), at(`${Y}-01-03`, 'Victoria Park', 'LK-2', 'Central Province', 6.968, 80.768)]), bird('D', 'd d', [{ date: `${Y}-01-04` }])]);
    const r = await p.evaluate(() => _beenTo(LL.flatMap(_sightingPlaces))); R.edges = r.regions === 5 && r.countries === 4 && r.places === 5; if (!R.edges) console.log(r);
    await p.evaluate(() => openRegionsModal()); const s = await sheet(p); R.sheetMatches = await txt(p, 's-reg') === '5' && s.split(/[|,]/).length === 5 && /Greater London 1 species/.test(s) && /Singapore:Singapore 1 species/.test(s); if (!R.sheetMatches) console.log(s); await done(p); },
  async () => { // dates on My Birds, list and grid
    const p = await open([bird('Robin', 'Erithacus rubecula', [at('2026-12-18', 'Cley', 'GB-Norfolk', 'Norfolk')]), bird('Undated', 'Avis nulla', [{}])]); await p.click('#n-lifelist');
    const l = await p.locator('#p-lifelist').innerText(); await p.evaluate(() => { llView = 'grid'; updateLL(); }); const g = await p.locator('#p-lifelist').innerText();
    R.noRawDate = [l, g].every(t => /18 Dec 2026/.test(t) && !/\d{4}-\d\d-\d\d|Invalid/.test(t)); if (!R.noRawDate) console.log(l, g); await done(p); },
  async () => { // distances: 60 m, 660 m, 2.4 km
    const o = (i, d) => ({ comName: 'Near ' + i, sciName: 'Avis p' + 'abc'[i], speciesCode: 'p' + i, obsDt: `${Y}-12-30 08:00`, lat: 52.63 + d / 111.2, lng: 1.29, locName: 'Park', locId: 'L' + i, howMany: 1 });
    const p = await open([], { ebird: [o(0, .06), o(1, .66), o(2, 2.4)], w: 320 }); await p.waitForSelector('.radar-dist-val', { timeout: 8000 });
    const d = await p.locator('.radar-dist-val').allInnerTexts(); R.noMetres = d.join() === 'Under 1 km,Under 1 km,2 km' && !/\b\d+ ?m\b(?! ago)/.test(await p.locator('#p-discover').innerText()); if (!R.noMetres) console.log(d);
    R.distanceFits = await p.evaluate(() => [...document.querySelectorAll('.radar-card')].every(c => c.scrollWidth <= c.clientWidth && [...c.querySelectorAll('.radar-dist-val')].every(v => v.getBoundingClientRect().height < 26)));
    R.oneHelper = await p.evaluate(() => [0, .999, 1, 1.4, 12.6].map(_kmWords).join() === 'Under 1 km,Under 1 km,1 km,1 km,13 km'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/near320.png' }); await done(p); },
];
await Promise.all(tests.map(t => t().catch(e => errs.push(String(e.stack || e))))); await b.close();
const bad = Object.entries(R).filter(([, v]) => v !== true); bad.forEach(([k]) => console.log('FAIL', k)); errs.forEach(e => console.log(e));
if (bad.length || errs.length || Object.keys(R).length !== 17) { console.log('FAILED', Object.keys(R).length); process.exit(1); } console.log('all', Object.keys(R).length, 'passed');
