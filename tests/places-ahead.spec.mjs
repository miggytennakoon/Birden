// v123: Places to explore is ready before it's opened, a tap shows birds at once, a slow region doesn't hold up Rarest.
// Also the colour circles and the six answers to "What was it doing?".
//   python3 -m http.server 8777 & node tests/places-ahead.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [], sleep = ms => new Promise(x => setTimeout(x, ms));
const pad = n => String(n).padStart(2, '0'), ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const SPOTS = { GB: [52.63, 1.29, 'GB-ENG'], KE: [-1.29, 36.82, 'KE-110'] };
async function open(cc, { hotFail = 0, stuck = 0 } = {}) {
  const [lat, lng, sub] = SPOTS[cc], ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
  p.asked = []; p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  const json = (r, x) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) }).catch(() => {});
  const birds = Array.from({ length: 12 }, (_, i) => ({ comName: 'Bird ' + i, sciName: 'Avis alba' + i, speciesCode: 'b' + i, obsDt: ago(1 + i) + ' 08:00' }));
  const hot = Array.from({ length: 12 }, (_, i) => ({ locId: 'L' + (100 + i), locName: 'Place ' + i, lat: lat + ((i % 4) - 1.5) / 50, lng: lng + (Math.floor(i / 4) - 1) / 40, countryCode: cc, subnational1Code: sub, latestObsDt: ago(i) + ' 08:00' }));
  let day = 0;
  await p.route('**://**', async r => {
    const u = r.request().url(); if (u.includes('localhost')) return r.continue();
    if (/en\.wikipedia\.org\/w\/api/.test(u)) { p.wiki = (p.wiki || 0) + 1; await sleep(200); const t = new URL(u).searchParams.get('titles').split('|');
      return json(r, { query: { pages: Object.fromEntries(t.map((x, i) => [i + 1, { title: x, pageimage: x.replace(/ /g, '_') + '.jpg', thumbnail: { source: 'https://upload.wikimedia.org/t/' + encodeURIComponent(x) + '.jpg' } }])) } }); }
    if (/commons\.wikimedia\.org\/w\/api/.test(u)) { await sleep(200); const t = new URL(u).searchParams.get('titles').split('|');
      return json(r, { query: { pages: Object.fromEntries(t.map((x, i) => [i + 1, { title: x, imageinfo: [{ extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: 'A' } } }] }])) } }); }
    if (/upload\.wikimedia/.test(u)) { await sleep(150); return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'cache-control': 'max-age=9999' }, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }).catch(() => {}); }
    if (!u.includes('/functions/v1/ebird/')) return r.abort().catch(() => {});
    p.asked.push(u.split('/ebird')[1]);
    if (u.includes('/ref/hotspot/geo')) { if (hotFail-- > 0) return r.abort().catch(() => {}); await sleep(150); return json(r, hot); }
    if (/\/L\d+\/recent/.test(u)) return json(r, birds);
    if (/\/L\d+\/historic/.test(u)) return json(r, birds.map(b => ({ ...b, obsDt: ago(3) })));
    if (/historic/.test(u)) { if (day++ < stuck) { await sleep(12000); return r.abort().catch(() => {}); } return json(r, Array.from({ length: 120 }, (_, i) => ({ comName: 'F' + i, sciName: 'Fila f' + i, speciesCode: 'f' + i, obsDt: ago(3) }))); }
    return json(r, []);
  });
  await p.addInitScript(({ lat, lng, cc, sub }) => { localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat, lng, label: 'X', cc, subdivisionCode: sub }, locRegion: 'global' })); }, { lat, lng, cc, sub });
  await p.goto(BASE, { waitUntil: 'load' });
  return p;
}
const hot = p => p.asked.filter(u => u.includes('hotspot/geo')).length, spot = p => p.asked.filter(u => /obs\/L\d+\/recent/.test(u)).length;
const pins = p => p.evaluate(() => { openPlaces(); return _pl.pins.size; }); // counted in the same moment it opens
const tests = [
  async () => { // ready first, kept for the next launch, then a tap shows birds at once
    const p = await open('KE'); await p.waitForFunction(() => localStorage.getItem('birden_spots'), null, { timeout: 9000 });
    R.pinsAtOnce = await pins(p) >= 3; R.askedOnce = hot(p) === 1; R.nothingAheadOfTheMap = spot(p) === 0;
    await p.waitForFunction(() => _spotAsks.size >= 5, null, { timeout: 5000 }); await sleep(1200);
    R.fiveNearestOnly = spot(p) === 5 && !p.asked.some(u => /L\d+\/historic/.test(u));
    const id = await p.evaluate(() => [..._spotAsks.keys()][0]);
    R.birdsAtOnce = await p.evaluate(async id => { _placesPick(_pl.all.find(h => h.id === id)); await new Promise(r => setTimeout(r, 30)); return document.querySelectorAll('#pl-list .pl-bird').length; }, id) === 8;
    if (process.env.TIME) console.log('photos after tap, ms:', await p.evaluate(async () => { const t = performance.now(); while (document.querySelectorAll('#pl-list img.loaded').length < 4 && performance.now() - t < 5000) await new Promise(r => requestAnimationFrame(r)); return Math.round(performance.now() - t); }));
    R.photosAtOnce = await p.evaluate(() => [...document.querySelectorAll('#pl-list img')].slice(0, 5).every(i => /upload\.wikimedia/.test(i.src)));
    R.notAskedAgain = spot(p) === 5;
    const n = hot(p); await p.reload({ waitUntil: 'load' }); R.pinsNextLaunch = await pins(p) >= 3; await sleep(2500); R.keptNotAsked = hot(p) === n;
    await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('birden_spots')); l.forEach(k => { k.area.t -= 13 * 3600000; }); localStorage.setItem('birden_spots', JSON.stringify(l)); });
    await p.reload({ waitUntil: 'load' }); R.oldNotUsed = await p.evaluate(() => _placesKept().length) === 0; await p.context().close(); },
  async () => { // a failed look ahead says nothing, and opening tries again
    const p = await open('GB', { hotFail: 1 }); await p.waitForFunction(() => typeof _placesAsks !== 'undefined'); while (hot(p) < 1) await sleep(50); await sleep(300);
    await pins(p); await p.waitForFunction(() => _pl.pins.size >= 3, null, { timeout: 5000 }); R.failedAheadTriesAgain = hot(p) === 2; await p.context().close(); },
  async () => { // opening while the look ahead is on its way joins it
    const p = await open('GB'); await p.waitForFunction(() => _placesAsks.size === 1, null, { timeout: 9000, polling: 10 }); await pins(p);
    await p.waitForFunction(() => _pl.pins.size >= 3, null, { timeout: 5000 }); R.joinsTheOneOnItsWay = hot(p) === 1; await p.context().close(); },
  async () => { // two of England's seven days never come
    const p = await open('GB', { stuck: 2 }), t = Date.now();
    const a = await p.evaluate(async () => { const t = performance.now(), a = await _areaDays('GB-ENG'); return { ms: performance.now() - t, good: a.good, soft: a.soft, part: a.part, kept: !!localStorage.getItem('birden_days_GB-ENG') }; });
    R.slowRegionDoesntHold = a.ms < 6500 && a.good === 5 && a.soft === true && !a.part && !a.kept; await p.context().close(); },
  async () => { // a saved place: the heart, its pin, zoomed far out, the next launch, and letting go
    const p = await open('KE'); await p.waitForTimeout(800); await pins(p); await p.waitForFunction(() => _pl.pins.size >= 3, null, { timeout: 9000 });
    const id = await p.evaluate(() => { const id = [..._pl.pins.keys()][0]; _placesPick(_pl.all.find(h => h.id === id)); return id; }), heart = p.locator('#pl-heart');
    const pin = () => p.evaluate(id => { const k = _pl.pins.get(id)?.getElement(); return k ? [k.classList.contains('heart'), k.getAttribute('aria-label')] : null; }, id);
    R.notSavedYet = await heart.getAttribute('aria-pressed') === 'false' && !(await pin())[0];
    await heart.click(); const one = await pin(); R.heartSaves = await heart.getAttribute('aria-pressed') === 'true' && one[0] && /, saved$/.test(one[1]);
    R.heartFits = await p.evaluate(() => { const a = document.getElementById('pl-go').getBoundingClientRect(), b = document.getElementById('pl-heart').getBoundingClientRect(); return b.width >= 44 && b.height >= 44 && a.right <= b.left && b.right <= innerWidth && Math.abs(a.top - b.top) < 1; });
    await p.evaluate(() => { _placesUnpick(); _pl.map.setZoom(5, { animate: false }); }); await sleep(200); R.heartWhenFar = await p.evaluate(() => _pl.pins.size) === 1 && (await pin())[0];
    R.closeHeartsBothShow = await p.evaluate(() => { const l = _hearts(), two = { ...l[0], id: 'L999', name: 'Next door', lat: l[0].lat + .01 }; localStorage.setItem('birden_hearts', JSON.stringify([...l, two])); _placesDraw(); const n = _pl.pins.size; localStorage.setItem('birden_hearts', JSON.stringify(l)); _placesDraw(); return n === 2 && _pl.pins.size === 1; });
    await p.reload({ waitUntil: 'load' }); await pins(p); R.heartNextLaunch = (await pin())?.[0] === true;
    await p.evaluate(id => _placesPick(_hearts().find(h => h.id === id)), id); R.stillPressed = await heart.getAttribute('aria-pressed') === 'true';
    await heart.click(); R.heartLetsGo = !(await pin())[0] && await p.evaluate(() => _hearts().length) === 0;
    await p.evaluate(() => localStorage.setItem('birden_hearts', '{"broken')); R.brokenIsFine = await p.evaluate(() => { _placesDraw(); return _hearts().length; }) === 0; await p.context().close(); },
  async () => { // colours and behaviours
    const p = await open('KE'); await p.click('#more-filters-btn');
    const c = await p.locator('#color-row-inline .cswatch').evaluateAll(l => l.map(e => [e.getAttribute('aria-label'), getComputedStyle(e).backgroundColor]));
    R.colourOrder = c.map(x => x[0]).join() === 'black,grey,white,brown,red,pink,orange,yellow,green,blue,purple'; R.whiteIsWhite = c[2][1] === 'rgb(255, 255, 255)';
    const w = p.locator('.cswatch[data-c=white]'), edge = () => w.evaluate(e => getComputedStyle(e).boxShadow), before = await edge();
    await w.click(); R.pressed = await w.getAttribute('aria-pressed') === 'true'; await sleep(250); const on = await edge(); await p.click('.clear-link'); await sleep(250);
    R.whiteKeepsItsEdge = before !== on && await edge() === before && /inset/.test(before) && await w.getAttribute('aria-pressed') === 'false';
    R.sixAnswers = (await p.locator('[data-cat=beh]').allInnerTexts()).join('|') === 'At a bird feeder|In or by the water|Walking on the ground|In a tree or bush|Sitting on a wire or post|Flying';
    R.answersCount = await p.evaluate(() => { const s = (beh, b) => { filt = { size: [], colors: [], beh: [beh], hab: [] }; return _matchScore(b); }, b = d => ({ does: d });
      return s('trees', b(['bush'])) === 1 && s('trees', b(['tree', 'bush'])) === 1 && s('wire', b(['perched'])) === 1 && s('swim', b(['water'])) === 1 && s('feeder', b(['feeder'])) === 1 && s('fly', b(['soaring', 'flying'])) === .7 && s('swim', b(['tree'])) === 0; });
    await p.evaluate(() => _loadSpeciesData()); R.feeders = await p.evaluate(() => { const f = s => (_TRAITS[s]?.d || []).includes('feeder'); return f('Erithacus rubecula') && f('Cardinalis cardinalis') && f('Pycnonotus barbatus') && !f('Ardea cinerea') && !f('Apus apus'); });
    await p.context().close(); },
];
await Promise.all(tests.map(async (t, i) => { try { await t(); } catch (e) { R['ran_' + i] = false; console.log(i, String(e).slice(0, 300)); } }));
R.noErrors = !errs.length; if (errs.length) console.log(errs.slice(0, 3));
await browser.close();
for (const k in R) console.log(R[k] ? 'PASS' : 'FAIL', k);
const bad = Object.values(R).some(x => !x); console.log(bad ? 'SOME FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
