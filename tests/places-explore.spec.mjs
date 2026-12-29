// v115: Places to explore. A map of public birding spots, and each one's birds in three views.
//   python3 -m http.server 8777 & node tests/places-explore.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS;
const R = {}, errs = [];
const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }).catch(() => {});
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const pad = n => String(n).padStart(2, '0');
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const sleep = ms => new Promise(x => setTimeout(x, ms));

const HOT = [
  ['L1', 'Gurney Bay--mudflats', 5.440, 100.309, 1], ['L2', 'Botanic Gardens', 5.440, 100.290, 2], ['L3', '<img src=x onerror=window.__pwn=1>Hill', 5.424, 100.269, 3],
  ['L4', 'Quiet Corner', 5.400, 100.320, 4], ['L5', 'Right beside Gurney', 5.4401, 100.3091, 9], ['L6', 'Slow Marsh', 5.390, 100.290, 5], ['L7', 'Broken Pond', 5.460, 100.290, 6], ['L8', 'Area Fails', 5.380, 100.330, 7], ['L10', 'Nobody Yet', 5.360, 100.250, 9], ['L11', 'Nearby Fails', 5.350, 100.360, 9], ['L9', 'Few Birders', 5.470, 100.330, 8]]
  .map(([locId, locName, lat, lng, n]) => ({ locId, locName, lat, lng, countryCode: 'MY', subnational1Code: { L8: 'MY-08', L9: 'MY-09', L10: 'ZZ-01' }[locId] || 'MY-07', latestObsDt: ago(n) + ' 08:00', numSpeciesAllTime: 99 }));
const B = { egret: ['Little Egret', 'Egretta garzetta', 'litegr'], star: ['Asian Glossy Starling', 'Aplonis panayensis', 'asgsta'], king: ['Collared Kingfisher', 'Todiramphus chloris', 'colkin1'], kite: ['Brahminy Kite', 'Haliastur indus', 'brakit1'],
  spoon: ['Spoon-billed Sandpiper', 'Calidris pygmaea', 'spbsan1'], crow: ['House Crow', 'Corvus splendens', 'houcro1'], gull: ['gull sp.', 'Larinae sp.', 'gull1'], hyb: ['Mallard x Duck (hybrid)', 'Anas platyrhynchos x poecilorhyncha', 'x001'], marsh: ['Marsh Only Bird', 'Marshia sola', 'marsh1'] };
const o = (k, day, t = '08:00') => ({ speciesCode: B[k][2], comName: B[k][0], sciName: B[k][1], obsDt: `${ago(day)} ${t}`, lat: 5.44, lng: 100.3, locName: 'x' });
// Ten visited days at L1: egret on all, starling 9, kingfisher 8, kite 2; spoonbill once (12 days ago), house crow once.
const DAYS = Array.from({ length: 10 }, (_, i) => i + 1).map(d => [o('egret', d), ...(d < 10 ? [o('star', d)] : []), ...(d < 9 ? [o('king', d)] : []), ...(d < 3 ? [o('kite', d)] : []), ...(d === 4 ? [o('crow', d)] : []), o('gull', d), o('hyb', d)]);
const RECENT = [o('spoon', 12), o('crow', 4), o('star', 1, '07:00'), o('king', 1, '06:00'), o('kite', 1, '05:00'), o('egret', 1, '09:00'), o('gull', 1, '10:00'), o('hyb', 1, '11:00'), ...[2, 3, 5, 6, 7, 8, 9, 10].map(d => ({ ...o('egret', d), sciName: 'Egretta garzetta garzetta' }))];
// The wider area: 40 filler birds a day, and crows every day, so a crow is never "unusual".
const AREA = [...Array.from({ length: 40 }, (_, i) => ({ comName: 'Filler ' + i, sciName: `Fillera sp${i}a`, speciesCode: 'fil' + i, obsDt: ago(3) })), o('crow', 3), o('egret', 3), o('star', 3)];

async function open({ state = {}, w = 390, h = 844, noLoc = false, big = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h } }), p = await ctx.newPage();
  p.asked = []; p.state = state;
  p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  await p.route('**://**', async r => {
    const u = r.request().url(), s = p.state;
    if (u.includes('localhost') || u.startsWith('data:')) return r.continue();
    if (/ebird\.org\/v2|ebird\.org\/ws/.test(u)) { p.direct = true; return r.abort(); }
    if (SHOTS && process.env.TILES && u.includes('tile.openstreetmap.org')) return r.continue();
    if (!u.includes('/functions/v1/ebird/')) return r.abort().catch(() => {});
    p.asked.push(u.split('/ebird')[1]);
    let m;
    if (u.includes('/ref/hotspot/geo')) { if (s.hotDelay) await sleep(s.hotDelay); return s.hotFail ? r.abort().catch(() => {}) : json(r, s.none ? [] : HOT); }
    if ((m = /\/data\/obs\/(L\d+)\/recent/.exec(u))) {
      if (m[1] === 'L6') { await sleep(1500); return json(r, [o('marsh', 1)]); }
      if (s.recentFail) return r.abort().catch(() => {});
      if (m[1] === 'L4') return json(r, [o('egret', 2)]);
      if (m[1] === 'L10' || m[1] === 'L11') return json(r, []);
      return json(r, RECENT);
    }
    if ((m = /\/data\/obs\/(L\d+)\/historic\/(\d+)\/(\d+)\/(\d+)/.exec(u))) {
      p.live = (p.live || 0) + 1; p.peak = Math.max(p.peak || 0, p.live); await sleep(s.dayDelay || 30); p.live--;
      if (m[1] === 'L7') return r.abort().catch(() => {});
      const k = `${m[2]}-${pad(m[3])}-${pad(m[4])}`;
      if (m[1] === 'L4') return json(r, k === ago(2) ? [o('egret', 2)] : []);
      const i = DAYS.findIndex((_, i) => ago(i + 1) === k); return json(r, i < 0 ? [] : DAYS[i]);
    }
    if (u.includes('/data/obs/MY-08/historic')) return r.abort().catch(() => {});
    if (u.includes('/data/obs/MY-09/historic')) return json(r, AREA.slice(0, 9));
    if (/\/data\/obs\/MY(-07)?\/historic/.test(u)) return json(r, AREA);
    if (/\/data\/obs\/geo\/recent\/litegr/.test(u)) return json(r, [{ ...o('egret', 1), locId: 'L1', locName: 'Gurney Bay--mudflats', lat: 5.44, lng: 100.309 }]);
    if (/geo\/recent\?.*lat=5\.35&/.test(u)) return r.abort().catch(() => {});
    if (/geo\/recent\?/.test(u)) return json(r, [o('egret', 1), o('star', 1), o('king', 1), o('kite', 1), o('crow', 1)]);
    return json(r, []);
  });
  await p.addInitScript(({ noLoc, big }) => {
    localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78');
    if (!noLoc) localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 5.421234, lng: 100.334567, label: 'George Town, Malaysia', cc: 'MY', subdivisionCode: 'MY-07' }, locRegion: 'asia' }));
    if (big) addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '22px'; });
  }, { noLoc, big });
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1200);
  return p;
}
const pins = p => p.locator('#pl-map .pl-pin').evaluateAll(l => l.map(e => e.getAttribute('aria-label')));
const enter = async p => { await p.click('#walking-nudge'); await p.waitForFunction(() => !_pl.ask, null, { timeout: 8000 }); await p.waitForTimeout(150); };
const pick = (p, id) => p.evaluate(id => { _placesPick(_pl.all.find(h => h.id === id)); _placesTab('likely'); }, id); // most checks start from Most likely
const list = p => p.evaluate(() => ({ tab: document.querySelector('#pl-tabs [aria-selected=true]').textContent, names: [...document.querySelectorAll('#pl-list b')].map(e => e.textContent), subs: [...document.querySelectorAll('#pl-list small')].map(e => e.textContent), note: document.querySelector('#pl-list .pl-note')?.textContent || '', text: document.getElementById('pl-list').textContent }));
const ready = p => p.waitForFunction(() => _pl.view && _pl.view.st !== 'loading' && _pl.view.days !== 'loading' && _pl.view.area !== 'loading', null, { timeout: 15000 });
const hot = p => p.asked.filter(u => u.includes('/ref/hotspot/geo')).length;
const card = p => p.locator('#pl-card').innerText();
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── In and out, pins, moving
let p = await open();
await p.evaluate(() => { document.querySelector('.pane.active').scrollTop = 130; });
const y0 = await p.evaluate(() => document.querySelector('.pane.active').scrollTop);
R.noTilesOnDiscover = await p.locator('.leaflet-container').count() === 0 || await p.locator('#pl-map .leaflet-tile').count() === 0;
await enter(p);
R.opens = await p.locator('#places').isVisible() && /Where could you wander today\?/.test(await card(p));
R.aboveNavBelowSheets = await p.evaluate(() => { const z = e => +getComputedStyle(document.querySelector(e)).zIndex; return z('#places') > z('#nav') && z('#places') > z('#id-fab') && z('#places') < z('.overlay') && z('#places') < z('#det-modal'); });
const names = await pins(p);
R.pinsAppear = names.includes('Gurney Bay') && names.includes('Botanic Gardens') && names.length >= 6;
R.overlapShowsNewest = !names.includes('Right beside Gurney');
R.noNumbersOnPins = await p.evaluate(() => [...document.querySelectorAll('.pl-pin')].every(e => !e.textContent.trim()));
const small = await p.evaluate(() => [...document.querySelectorAll('.pl-pin,.pl-top .pl-round,.pl-tools .pl-round')].map(e => { const b = e.getBoundingClientRect(); return [e.className, b.width, b.height, e.getAttribute('aria-label')]; }).filter(x => x[1] < 43.99 || x[2] < 43.99 || !x[3])); // 43.99: a fraction is lost to rounding
R.targets44 = small.length === 0; if (small.length) console.log(small);
R.creditInSight = await p.evaluate(() => { const a = document.querySelector('#pl-map .leaflet-control-attribution').getBoundingClientRect(), c = document.getElementById('pl-card').getBoundingClientRect(); return a.height > 0 && a.bottom <= c.top + 1; });
if (SHOTS) { await p.waitForTimeout(process.env.TILES ? 4000 : 0); await p.screenshot({ path: SHOTS + '/map.png' }); }
const n1 = hot(p);
await p.evaluate(() => _pl.map.panBy([30, 30], { animate: false })); await p.waitForTimeout(900);
R.nudgeDoesntAsk = n1 === 1 && hot(p) === 1;
await p.evaluate(() => _pl.map.panBy([1500, 0], { animate: false })); await p.waitForTimeout(300);
R.waitsForMapToStop = hot(p) === 1; await p.waitForTimeout(900);
R.farAsksAgain = hot(p) === 2;
const zoomed = await p.evaluate(async () => { _pl.map.setView([5.44, 100.309], 17, { animate: false }); _placesDraw(); return [...document.querySelectorAll('.pl-pin')].map(e => e.getAttribute('aria-label')); });
R.zoomShowsTheOther = zoomed.includes('Right beside Gurney') || await p.evaluate(() => { _pl.map.setView([5.44, 100.309], 18, { animate: false }); _placesDraw(); return [...document.querySelectorAll('.pl-pin')].length === 1; });
await p.evaluate(() => _pl.map.setZoom(7, { animate: false })); await p.waitForTimeout(800);
R.tooFar = (await card(p)) === 'Zoom in to see places.' && (await pins(p)).length === 0;
await p.click('#pl-back');
R.backSameScroll = !(await p.locator('#places').isVisible()) && y0 > 0 && await p.evaluate(() => document.querySelector('.pane.active').scrollTop) === y0;

// ── A place: opens on Seen lately (v120), the right order, instant tabs that don't move anything
await enter(p); await p.locator('.pl-pin[aria-label="Gurney Bay"]').click();
await ready(p); await p.waitForTimeout(400);
R.latelyFirst = (await list(p)).tab === 'Seen lately' && eq(await p.locator('#pl-tabs button').allInnerTexts(), ['Seen lately', 'Most likely', 'Rarest']);
await p.click('#pl-t-likely');
const likely = await list(p), box = () => p.evaluate(() => JSON.stringify([document.getElementById('pl-sheet').getBoundingClientRect(), _pl.map.getCenter()]));
R.head = (await p.locator('#pl-name').innerText()) === 'Gurney Bay' && /^\d\.\d km away$/.test(await p.locator('#pl-km').innerText());
R.likelyOrder = likely.tab === 'Most likely' && eq(likely.names, ['Little Egret', 'Asian Glossy Starling', 'Collared Kingfisher', 'Brahminy Kite']) && eq(likely.subs.slice(0, 3), [10, 9, 8].map(n => `Seen on ${n} of the last 10 days people visited`)) && /good chance/.test(likely.note);
R.atMostFourAtOnce = p.peak <= 4;
const pinAt = await p.evaluate(() => { const a = document.querySelector('.pl-pin.on').getBoundingClientRect(), s = document.getElementById('pl-sheet').getBoundingClientRect(); return a.top > 60 && a.bottom < s.top; });
R.pinAboveSheet = pinAt;
if (SHOTS) await p.screenshot({ path: SHOTS + '/place.png' });
const b0 = await box(); await p.click('#pl-t-lately'); const lately = await list(p);
R.lately = lately.tab === 'Seen lately' && eq(lately.names, ['Little Egret', 'Asian Glossy Starling', 'Collared Kingfisher', 'Brahminy Kite', 'House Crow', 'Spoon-billed Sandpiper']) && lately.subs[0] === 'Seen yesterday' && lately.subs[4] === 'Seen 4 days ago';
await p.click('#pl-t-rarest'); const rarest = await list(p);
R.rarest = eq(rarest.names, ['Spoon-billed Sandpiper']) && rarest.subs[0] === 'Last seen 12 days ago' && /Unusual here/.test(rarest.note);
R.tabsMoveNothing = b0 === await box();
R.commonNeverRare = !rarest.names.includes('Little Egret') && !rarest.names.includes('House Crow');
R.noGullsOrHybrids = ![likely, lately, rarest].some(l => /gull sp|hybrid/i.test(l.text));
R.credited = [likely, lately, rarest].every(l => /Sightings from eBird\.org$/.test(l.text));

// ── A bird, then back to the same tab. Never "Common" from Rarest
await p.locator('.pl-bird').first().click(); await p.waitForTimeout(500);
R.rareNotCommon = await p.evaluate(() => document.getElementById('dp-name').textContent === 'Spoon-billed Sandpiper' && !/common/i.test(document.getElementById('dp-rar').textContent) && document.getElementById('det-modal').classList.contains('open') && _speciesCode('Calidris pygmaea') === 'spbsan1');
await p.evaluate(() => closeDet());
R.backToSameTab = await p.locator('#places').isVisible() && (await list(p)).tab === 'Rarest' && (await list(p)).names.length === 1;
// A logged bird that's common in the built-in list keeps quiet too, and the flag is never saved
R.loggedRareQuiet = await p.evaluate(() => { const x = POOL.find(b => b.rarity === 'common' && b.sci); LL.push({ ...x, date: '2026-12-01', history: [{ date: '2026-12-01' }] }); const q = _detRarity({ ...x, rarity: 'rare', _spotRare: true }), usual = _detRarity(x); LL.pop(); return q === null && usual === 'common'; });
await p.click('#pl-t-likely'); await p.locator('.pl-bird').first().click(); await p.waitForTimeout(700);
await p.evaluate(() => { window.__opened = []; window._openExternal = u => window.__opened.push(u); });
await p.locator('#dp-around .around-spot').first().click();
await p.evaluate(() => closeDet()); await p.click('#pl-go');
const urls = await p.evaluate(() => window.__opened);
R.whereToLookGoogle = urls[0] === 'https://www.google.com/maps/search/?api=1&query=5.44000,100.30900';
R.takeMeThere = urls[1] === 'https://www.google.com/maps/dir/?api=1&destination=5.44000,100.30900';

// ── Kept on the phone; a name with HTML in it is just text; a new place opens on Seen lately
const n2 = p.asked.length; await p.click('#pl-t-rarest');
await p.click('[aria-label="Close this place"]'); await p.evaluate(() => _placesPick(_pl.all.find(h => h.id === 'L1'))); await p.waitForTimeout(200);
R.secondTapKept = p.asked.length === n2 && (await list(p)).names.length === 6 && (await list(p)).tab === 'Seen lately'; await p.click('#pl-t-likely');
await pick(p, 'L3'); await ready(p);
R.nameIsText = (await p.locator('#pl-name').innerText()).startsWith('<img src=x') && !(await p.evaluate(() => window.__pwn)) && await p.locator('#pl-hd img, .pl-pin img').count() === 0;
R.keeps30 = await p.evaluate(() => { for (let i = 0; i < 40; i++) { const t = Date.now(); while (Date.now() === t); _spotSave('L9' + i, { a: i }); } return Object.keys(_spotSaved()).length === 30 && !!_spotSaved().L939; });

// ── A slow place, then another: nothing crosses over
await p.evaluate(() => { localStorage.removeItem('birden_places'); _spotAsks.clear(); });
await pick(p, 'L6'); await p.waitForTimeout(200); R.saysLoading = /Finding the birds here/.test((await list(p)).text);
await pick(p, 'L2'); await ready(p); await p.waitForTimeout(1800);
R.slowNeverCrosses = (await p.locator('#pl-name').innerText()) === 'Botanic Gardens' && (await list(p)).names[0] === 'Little Egret' && !p.asked.some(u => /L6\/historic/.test(u)) && !(await p.evaluate(() => 'L6' in _spotSaved()));

// ── Quiet, broken, and an area that won't load
await pick(p, 'L4'); await ready(p); const q1 = await list(p); await p.click('#pl-t-rarest'); const q2 = await list(p); await p.click('#pl-t-lately'); const q3 = await list(p);
R.quietPlace = q1.names[0] === 'Little Egret' && eq([...q1.names].sort(), ['Asian Glossy Starling', 'House Crow', 'Little Egret']) && eq(q1.subs, ['Seen here 2 days ago', 'Seen nearby yesterday', 'Seen nearby yesterday'])
  && eq([...q2.names].sort(), ['Brahminy Kite', 'Collared Kingfisher']) && q2.subs.every(s => s === 'Seen nearby yesterday') && [q1, q2].every(l => /some are from nearby/.test(l.text)) && eq(q3.names, ['Little Egret']);
await p.click('#pl-t-likely'); await p.locator('.pl-bird').first().click(); await p.waitForTimeout(400);
R.quietLikelyNotRare = await p.evaluate(() => !/rare/i.test(document.getElementById('dp-rar').textContent)); await p.evaluate(() => closeDet());
// Nobody has been, in a country eBird says nothing about: Birden's own common, uncommon and rare tags decide
await pick(p, 'L10'); await ready(p); const n10 = await list(p), tags = await p.evaluate(() => _pl.view.likely.map(b => POOL.find(x => x.sci && _sp(x.sci) === b.sci)?.rarity));
R.tagsWhenAreaUnknown = n10.names.length > 0 && tags.every(x => x === 'common') && n10.subs.every(s => s.startsWith('Seen nearby')) && !p.asked.some(u => /L10\/historic/.test(u));
await pick(p, 'L11'); await ready(p); const n11 = await list(p);
R.nearbyFails = /Couldn't check this just now\.Try again/.test(n11.text) && !(await p.evaluate(() => 'L11' in _spotSaved()));
await pick(p, 'L7'); await ready(p); const f1 = await list(p); await p.click('#pl-t-lately'); const f2 = await list(p);
R.brokenPlace = /Couldn't load the birds here just now\.Try again/.test(f1.text) && f2.names.length === 6 && p.asked.filter(u => /L7\/historic/.test(u)).length < 10 && !(await p.evaluate(() => 'L7' in _spotSaved()));
await pick(p, 'L8'); await ready(p); const a1 = await list(p); await p.click('#pl-t-rarest'); const a2 = await list(p);
R.areaFails = a1.names.length === 4 && /^Couldn't check this just now\./.test(a2.text) && !(await p.evaluate(() => 'L8' in _spotSaved()));
await pick(p, 'L9'); await ready(p); await p.click('#pl-t-rarest');
R.thinStateUsesCountry = eq((await list(p)).names, ['Spoon-billed Sandpiper']) && p.asked.filter(u => /obs\/MY\/historic/.test(u)).length === 7;
// v118: the rules that sort everyday birds from rare ones
const v118 = await p.evaluate(async () => {
  const bird = (n, sci) => ({ comName: n, sciName: sci, speciesCode: 'x', obsDt: '2026-12-20 08:00' });
  const near = [bird('Brown-throated Sunbird', 'Anthreptes malacensis'), bird('Brown-winged Kingfisher', 'Pelargopsis amauroptera'), bird('Western Barn Owl', 'Tyto alba'), bird('Rock Pigeon', 'Columba livia')];
  const state = { good: 6, days: { 'Tyto alba': 6, 'Columba livia': 6 } }, names = l => l.map(b => b.name).sort().join();
  const alone = _spotViews([], [], state, near), both = _spotViews([], [], { ...state, wide: { good: 7, days: { 'Anthreptes malacensis': 7 } } }, near), out = {};
  out.usualInCountryNotRare = names(alone.rarest) === 'Brown-throated Sunbird,Brown-winged Kingfisher' && names(both.rarest) === 'Brown-winged Kingfisher';
  const tag = POOL.find(x => x.sci === 'Tyto alba')?.rarity; out.uncommonNotTopUp = tag !== 'common' && names(alone.likely) === 'Rock Pigeon';
  const days = Array.from({ length: 5 }, () => [bird('Western Barn Owl', 'Tyto alba'), bird('Rock Pigeon', 'Columba livia'), bird('A', 'Aa aa')]);
  out.ownUncommonStays = names(_spotViews([], days, state, null).likely) === 'A,Rock Pigeon,Western Barn Owl';
  const real = window._areaDays, asked = [], many = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['S s' + i, 7]));
  const A = { 'AA-1': { good: 7, days: many(200) }, 'BB-1': { good: 7, days: many(45) }, BB: { good: 7, days: many(300) }, 'CC-1': { good: 7, days: many(45) }, CC: { good: 0, days: {}, part: true }, 'DD-1': { good: 7, days: many(45) }, DD: { good: 5, days: many(300), part: true } };
  window._areaDays = async c => { asked.push(c); return A[c]; };
  const a1 = await _placeArea('AA-1'), b1 = await _placeArea('BB-1'), c1 = await _placeArea('CC-1'), c2 = await _placeArea('CC-1'), d1 = await _placeArea('DD-1');
  window._areaDays = real;
  out.busyStateAlone = !a1.wide && !asked.includes('AA'); out.quietStateAsksCountry = b1.wide === A.BB && !b1.part;
  out.slowCountrySkipped = !c1.wide && !c1.part && c1.soft && c2.soft && asked.filter(c => c === 'CC').length === 1; out.partCountryNotKept = !!d1.part;
  const f = window.fetchJSON, ms = []; window.fetchJSON = async (u, o) => { ms.push(o.timeout); return []; }; fetchJSON = window.fetchJSON; await _areaDays('EE-1'); fetchJSON = window.fetchJSON = f; localStorage.removeItem('birden_days_EE-1');
  out.patientWithBusyAreas = ms.length === 7 && ms.every(t => t >= 20000);
  return out;
});
Object.assign(R, v118);
// v120: no asking about days after the last visit; the wider area is fetched once, before a tap; Most likely doesn't wait for the country
R.noDaysAfterLastVisit = await p.evaluate(() => { const t = new Date(2026, 11, 28), one = _spotDays([{ obsDt: '2026-12-01 08:00' }], t), two = _spotDays([{ obsDt: '2026-12-20 08:00' }, { obsDt: '2026-12-05 08:00' }], t); return one[0] === '2026-12-01' && one.length === 4 && one.every(d => d <= '2026-12-01') && two.length === 10 && two.every(d => d <= '2026-12-20') && two.includes('2026-12-05'); });
R.waitingLines = await p.evaluate(() => { const t = {}; for (const k of ['likely', 'lately', 'rarest']) { _pl.view = { st: 'ok', days: 'loading', area: 'loading', lately: [{ name: 'A', sci: 'A b', last: '2026-12-01', n: 0 }] }; _placesTab(k); t[k] = document.querySelectorAll('#pl-list .pl-bird').length; } return t.likely === 0 && t.rarest === 0 && t.lately === 1; });
R.roughPlaceOnly = p.asked.filter(u => /[?&](lat|lng)=/.test(u)).every(u => [...u.matchAll(/[?&](?:lat|lng)=([^&]+)/g)].every(m => !/\.\d{3,}/.test(m[1]))) && !p.direct;
R.hotspotsAsk = p.asked.filter(u => u.includes('hotspot')).every(u => { const q = new URLSearchParams(u.split('?')[1]); return q.get('back') === '30' && +q.get('dist') >= 5 && +q.get('dist') <= 50; });
await p.context().close();

p = await open(); await enter(p); await p.waitForTimeout(400);
R.areaBeforeATap = p.asked.filter(u => /obs\/MY-07\/historic/.test(u)).length === 7 && !p.asked.some(u => /obs\/L\d+\/historic/.test(u)); // v123: the nearest places' latest birds may be fetched ahead, never their days
await p.evaluate(() => { _pl.area = null; _placesLoad(); }); await p.waitForTimeout(500);
R.areaOnlyOnce = p.asked.filter(u => /obs\/MY-07\/historic/.test(u)).length === 7;
R.likelyBeforeCountry = await p.evaluate(async () => { const real = window._placeArea; let go; window._placeArea = async (c, early) => { const a = await _areaDays(c); early && early(a); await new Promise(r => go = r); return a; };
  _placesPick(_pl.all.find(h => h.id === 'L4')); _placesTab('likely'); await new Promise(r => setTimeout(r, 1500)); const mid = [_pl.view.area, document.querySelectorAll('#pl-list .pl-bird').length]; go(); await new Promise(r => setTimeout(r, 300)); const end = [_pl.view.area, document.querySelectorAll('#pl-list .pl-bird').length]; window._placeArea = real; return mid[0] === 'loading' && mid[1] >= 3 && end[0] === 'ok' && end[1] === mid[1]; });
await p.context().close();

// ── No places, failed, offline, closed while loading, no location
p = await open({ state: { none: true } }); await enter(p);
R.noPlaces = /No public birding places just here\.\s*That doesn't mean no birds\. Try moving the map a little\.\s*Back to near you/.test(await card(p)); await p.context().close();
p = await open({ state: { hotFail: true } }); await enter(p);
const bad = await card(p); p.state = {}; await p.click('#pl-card .pl-link'); await p.waitForTimeout(500);
R.failedThenAgain = /Couldn't load places just now\.\s*Try again/.test(bad) && !/No public/.test(bad) && (await pins(p)).length > 4;
await p.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); _pl.area = null; _placesLoad(); });
R.offline = /You're offline/.test(await card(p)) && !/No public/.test(await card(p));
await pick(p, 'L2'); await p.waitForTimeout(200); R.offlinePlace = /You're offline/.test((await list(p)).text);
await p.context().close();
p = await open({ state: { hotDelay: 1200 } }); await p.click('#walking-nudge'); await p.waitForTimeout(200);
const looking = await card(p); await p.evaluate(() => _pl.map.panBy([4000, 0], { animate: false })); await p.waitForTimeout(100); p.state = { none: true }; await p.waitForTimeout(2200);
R.lateAnswerDropped = looking === 'Looking for places…' && await p.evaluate(() => _pl.all.length === 0) && hot(p) === 2; await p.context().close();
p = await open({ noLoc: true }); R.hiddenWithoutPlace = await p.evaluate(() => { loc = null; _placesEntry(); return document.getElementById('walking-nudge').hidden; }); await p.context().close();

// ── Small screens and larger text: nothing sticks out, the list still has room
for (const [k, opt] of [['w320', { w: 320, h: 568 }], ['big390', { big: true }], ['big320', { w: 320, h: 640, big: true }]]) {
  p = await open(opt); if (SHOTS) await p.screenshot({ path: `${SHOTS}/discover-${k}.png` });
  const fits = await p.evaluate(() => { const b = document.getElementById('walking-nudge'), t = document.querySelector('.radar-title-row').getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && [...document.querySelectorAll('.radar-title-row > *')].every(e => e.getBoundingClientRect().right <= b.getBoundingClientRect().left + 1); });
  await enter(p); await pick(p, 'L1'); await ready(p); await p.waitForTimeout(300);
  const ok = await p.evaluate(() => { const s = document.getElementById('pl-sheet'), l = document.getElementById('pl-list').getBoundingClientRect(); return document.querySelector('.pl-tools').getBoundingClientRect().bottom <= s.getBoundingClientRect().top && s.scrollWidth <= s.clientWidth && l.height >= 120 && [...document.querySelectorAll('#pl-tabs button')].every(b => b.scrollWidth <= b.clientWidth) && document.querySelector('.pl-pin.on').getBoundingClientRect().bottom <= s.getBoundingClientRect().top; });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/place-${k}.png` });
  R['fits_' + k] = fits && ok; if (!R['fits_' + k]) console.log(k, { fits, ok });
  await p.context().close();
}

R.noErrors = errs.length === 0; if (errs.length) console.log(errs.slice(0, 4));
await browser.close();
let bad2 = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad2++; console.log(v ? 'PASS' : 'FAIL', k); }
console.log(bad2 ? '\nSOME FAILED' : '\nall passed'); process.exit(bad2 ? 1 : 0);
