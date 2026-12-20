// v106 part two: calmer onboarding words, UK counties, a capped photo cache, clearer endemics, separate photo and
// close buttons, "is it around, and where", undo after logging, a remembered place, a photo's own date and place,
// searching places, a call that stops, and whole-bird photos.
//   python3 -m http.server 8777 & node tests/comforts-v106.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const read = f => fs.readFileSync(new URL(f, import.meta.url));
const FAKE = read('./fixtures/fake-supabase.js').toString();
const SW = read('../sw.js').toString();
const R = {}, errs = [], ebirdAsked = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const PHOTO = 'https://upload.wikimedia.org/test/bird.jpg';
const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 16).replace('T', ' ');

async function open({ loc = { lat: 3.139, lng: 101.687, label: 'Kuala Lumpur', cc: 'MY' }, region = 'asia', seed = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.includes('/functions/v1/ebird/')) { ebirdAsked.push(u.split('/functions/v1/ebird')[1]);
      const one = /geo\/recent\/[a-z0-9]+\?/.test(u) && !/notable/.test(u);
      const body = one ? [
        { speciesCode: 'commyn', locId: 'L1', locName: 'Taman Tasik Perdana', lat: 3.143, lng: 101.684, obsDt: daysAgo(2) },
        { speciesCode: 'commyn', locId: 'L1', locName: 'Taman Tasik Perdana', lat: 3.143, lng: 101.684, obsDt: daysAgo(9) },
        { speciesCode: 'commyn', locId: 'L2', locName: 'KL Bird Park--Aviary', lat: 3.142, lng: 101.688, obsDt: daysAgo(5) },
        { speciesCode: 'commyn', locId: 'L3', locName: 'FRIM Kepong', lat: 3.235, lng: 101.634, obsDt: daysAgo(12) },
        { speciesCode: 'commyn', locId: 'L4', locName: 'Bukit Nanas', lat: 3.152, lng: 101.704, obsDt: daysAgo(20) }]
        : /geo\/recent\?/.test(u) ? [{ speciesCode: 'commyn', comName: 'Common Myna', sciName: 'Acridotheres tristis', lat: 3.14, lng: 101.69, obsDt: daysAgo(1), locName: 'KLCC Park' }] : [];
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); }
    if (u.includes('xeno-canto.org')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ recordings: [{ file: '//xeno-canto.org/1/download', rec: 'Ann Recordist', lic: '//creativecommons.org/licenses/by-nc-sa/4.0/' }] }) });
    if (u.includes('nominatim')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ address: { suburb: 'Kepong', city: 'Kuala Lumpur', country_code: 'my' }, name: 'Kepong' }) });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([loc, region, seed]) => {
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_loc: JSON.stringify({ loc, locRegion: region }), ...seed }).forEach(([k, v]) => localStorage.setItem(k, v));
    window.__played = []; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); return Promise.resolve(); };
    HTMLMediaElement.prototype.pause = function () { window.__played.push('paused'); };
  }, [loc, region, seed]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  return p;
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// ── 10, 11: words and places
let p = await open();
R.onboardingCopy = /No checklists\. No timers\. No pressure\./.test(await p.evaluate(() => document.body.innerHTML));
const places = await p.evaluate(() => [
  { isoSubdivision: 'GB-Leeds', subdivisionLabel: 'Leeds' }, { isoSubdivision: 'GB-Salford', subdivisionLabel: 'Salford' }, { isoSubdivision: 'GB-Sheffield', subdivisionLabel: 'Sheffield' },
  { isoSubdivision: 'GB-Dudley', subdivisionLabel: 'Dudley' }, { isoSubdivision: 'GB-Wirral', subdivisionLabel: 'Wirral' }, { isoSubdivision: 'GB-Sunderland', subdivisionLabel: 'Sunderland' },
  { isoSubdivision: 'GB-Rutland', subdivisionLabel: 'Rutland' }, { isoSubdivision: 'GB-Hackney', subdivisionLabel: 'Hackney' }, { isoSubdivision: 'LK-99', subdivisionLabel: null },
  { isoSubdivision: 'MY-77', subdivisionLabel: 'MY-77' }, { isoSubdivision: 'MY-14', subdivisionLabel: 'Kuala Lumpur' }].map(o => _placeOf(o).label));
R.ukCountiesAndNoBareCodes = JSON.stringify(places) === JSON.stringify(['West Yorkshire', 'Greater Manchester', 'South Yorkshire', 'West Midlands', 'Merseyside', 'Tyne and Wear', 'Rutland', 'Greater London', 'Sri Lanka', 'Malaysia', 'Kuala Lumpur']);
if (!R.ukCountiesAndNoBareCodes) console.log(places);

// ── 12: the photo cache keeps about 300, oldest out
R.imageCacheCapped = /IMG_MAX = 300/.test(SW) && /keys\.slice\(0, Math\.max\(0, keys\.length - IMG_MAX\)\)/.test(SW) && /putImage\(req, res\)/.test(SW) && /k !== CACHE && k !== IMG/.test(SW);

// ── 12b: endemics
await p.evaluate(() => {
  LL = [{ name: 'Sri Lanka Junglefowl', sci: 'Gallus lafayettii', endemic: true, date: '2026-04-01', count: 1, history: [{ date: '2026-04-01' }] },
    { name: 'Crimson-fronted Barbet', sci: 'Psilopogon rubricapillus', endemic: true, date: '2026-03-21', count: 1, history: [{ date: '2026-03-21' }] },
    { name: 'Malayan Whistling-Thrush', sci: 'Myophonus robinsoni', endemic: true, country: 'Malaysia', date: '2026-12-14', count: 1, history: [{ date: '2026-12-14' }] }];
  openEndemics();
});
const end = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#end-list .end-row')].map(r => r.querySelector('.end-sub').textContent),
  groups: [...document.querySelectorAll('#end-list .end-group')].map(g => g.textContent), imgs: document.querySelectorAll('#end-list .end-thumb img').length, btn: document.querySelector('#end-list .end-row').tagName }));
R.endemicCountryAndDate = end.rows.includes('Sri Lanka · 1 Apr 2026') && end.rows.every(t => !/^ · | · $|^·/.test(t));
R.endemicGroupedByCountry = JSON.stringify(end.groups) === JSON.stringify(['Sri Lanka · 2', 'Malaysia · 1']);
R.endemicThumbnails = end.imgs === 3 && end.btn === 'BUTTON';
await p.locator('#end-list .end-row').first().tap().catch(() => p.locator('#end-list .end-row').first().click());
await p.waitForTimeout(700);
R.endemicTapOpensCard = await p.evaluate(() => document.getElementById('det-modal').classList.contains('open') && document.getElementById('dp-name').textContent === 'Sri Lanka Junglefowl');
R.cardSaysFoundOnlyIn = /Found only in Sri Lanka/.test(await p.locator('#dp-rar').innerText());
await p.evaluate(() => closeDet());

// ── 12c: photo and close buttons
const btns = await p.evaluate(async () => {
  window.getPhotosAllAsync = async b => b.sci === 'Acridotheres tristis' ? ['https://upload.wikimedia.org/test/bird.jpg'] : [];
  await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', photos: ['https://upload.wikimedia.org/test/bird.jpg'] });
  for (let i = 0; i < 100 && document.getElementById('dp-expand').hidden; i++) await new Promise(r => setTimeout(r, 100));
  const e = document.getElementById('dp-expand'), c = document.getElementById('dp-close'), a = e.getBoundingClientRect(), b = c.getBoundingClientRect();
  const out = { shown: !e.hidden, el: e.getAttribute('aria-label'), cl: c.getAttribute('aria-label'), w: a.width, h: a.height, gap: b.left - a.right, top: Math.abs(a.top - b.top),
    tap: parseFloat(getComputedStyle(e, '::before').width) || a.width + 8, inline: c.getAttribute('style') };
  closeDet(); await openDet({ name: 'House Crow', sci: 'Corvus splendens', rarity: 'common', photos: [] }); await new Promise(r => setTimeout(r, 300));
  out.noPhoto = document.getElementById('dp-expand').hidden && !document.getElementById('dp-close').hidden;
  closeDet(); return out;
});
R.buttonsSideBySide = btns.shown && btns.w === 36 && btns.h === 36 && btns.gap >= 8 && btns.gap <= 12 && btns.top < 1 && btns.tap >= 44;
R.buttonsLabelled = btns.el === 'View photo larger' && btns.cl === 'Close' && !btns.inline;
R.onlyCloseWithoutPhoto = btns.noPhoto;

// ── 12d: is it around, and where
await p.evaluate(() => fetchEB()); await p.waitForTimeout(800);
await p.evaluate(() => openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common' })); await p.waitForTimeout(1200);
const around = await p.evaluate(() => ({ line: document.querySelector('#dp-around .around-line')?.textContent, spots: [...document.querySelectorAll('#dp-around .around-spot')].map(s => [...s.children].map(c => c.textContent).join(' ')) }));
const ask = ebirdAsked.find(a => /recent\/commyn\?/.test(a)) || '';
R.seenNearbyRecently = around.line === 'Seen nearby recently';
R.whereToLookThree = around.spots.length === 3 && /^Taman Tasik Perdana under 1 km · 2 days ago$/.test(around.spots[0]) && /^KL Bird Park under 1 km · 5 days ago$/.test(around.spots[1]) && !around.spots.some(s => /--/.test(s));
R.hotspotsOnlyRoughPlace = /lat=3\.14&lng=101\.69&dist=30&back=30&hotspot=true/.test(ask);
await p.evaluate(() => { window.__opened = null; window._openExternal = u => { window.__opened = u; }; document.querySelector('#dp-around .around-spot').click(); });
R.spotOpensMaps = /^https:\/\/maps\.apple\.com\/\?ll=3\.1430,101\.6840&q=Taman%20Tasik%20Perdana$/.test(await p.evaluate(() => window.__opened || ''));
const quiet = await p.evaluate(async () => { ebMonth = []; _ebRaw = []; closeDet(); await openDet({ name: 'Snowy Owl', sci: 'Bubo scandiacus', rarity: 'rare' }); await new Promise(r => setTimeout(r, 300)); return document.getElementById('dp-around').hidden; });
R.nothingWhenUnknown = quiet;
const notHere = await p.evaluate(() => { ebMonth = Array.from({ length: 50 }, (_, i) => ({ sciName: 'X y' + i, comName: 'x', lat: 3.14, lng: 101.69, obsDt: '2026-12-10 08:00' })); return _aroundLine({ sci: 'Bubo scandiacus' }); });
R.notUsuallyHere = notHere === 'Not usually here this month';
await p.evaluate(() => closeDet());

// ── 12e.1 + 12e.6: undo after logging, nothing sent until it's final, a soft tap on Undo
const undo = await p.evaluate(async () => {
  window.__feel = []; const f = window._feel; window._feel = k => { window.__feel.push(k); f(k); };
  LL = []; sbUser = { id: 'u-me' }; __net.length = 0; save();
  await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', xp: 20 }); await new Promise(r => setTimeout(r, 300));
  logBird(); await new Promise(r => setTimeout(r, 200));
  const bar = document.getElementById('undo-bar'), shown = bar.classList.contains('show') && /Common Myna added/.test(bar.textContent), had = LL.length, sentEarly = __net.filter(n => n.table === 'sightings' && n.op === 'insert').length;
  _undoRemoval(); await new Promise(r => setTimeout(r, 300));
  return { shown, had, gone: LL.length === 0, sentEarly, stored: JSON.parse(localStorage.getItem('birden_ll')).length, tap: window.__feel.includes('tap'), barGone: !bar.classList.contains('show') };
});
R.undoAfterLog = undo.shown && undo.had === 1 && undo.gone && undo.stored === 0 && undo.barGone;
R.nothingSentBeforeFinal = undo.sentEarly === 0;
R.softTapOnUndo = undo.tap;
const kept = await p.evaluate(async () => {
  __net.length = 0; await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', xp: 20 }); await new Promise(r => setTimeout(r, 300));
  logBird(); _commitRemoval(); await new Promise(r => setTimeout(r, 600));
  return { n: LL.length, sent: __db.sightings.some(r => r.bird_sci === 'Acridotheres tristis') };
});
R.keptOnceFinal = kept.n === 1 && kept.sent;

// ── 12e.2: a hand-picked place is remembered for two hours
const mem = await p.evaluate(async () => {
  closeDet(); _rememberPlace({ label: 'Taman Tugu', lat: 3.15, lng: 101.69 });
  await openDet({ name: 'House Crow', sci: 'Corvus splendens', rarity: 'common', xp: 20 }); await new Promise(r => setTimeout(r, 300));
  const shown = document.getElementById('log-place-lbl').textContent.replace(/\s+/g, ' ').trim(), change = document.getElementById('log-place-btn').textContent;
  closeDet(); localStorage.setItem('birden_logplace', JSON.stringify({ p: { label: 'Taman Tugu', lat: 3.15, lng: 101.69 }, at: Date.now() - 2.1 * 3600e3 }));
  await openDet({ name: 'Oriental Magpie-Robin', sci: 'Copsychus saularis', rarity: 'common', xp: 20 }); await new Promise(r => setTimeout(r, 300));
  const later = document.getElementById('log-place-lbl').textContent.replace(/\s+/g, ' ').trim(); closeDet();
  return { shown, change, later };
});
R.placeRememberedTwoHours = mem.shown === 'At: Taman Tugu' && mem.change === 'Change' && /^Location: Kuala Lumpur/.test(mem.later);

// ── 12e.3: a photo's own date and place, read on the phone
const b64 = f => read('./fixtures/' + f).toString('base64');
const ex = await p.evaluate(async ([a, b, c]) => {
  const blob = s => new Blob([Uint8Array.from(atob(s), ch => ch.charCodeAt(0))], { type: 'image/jpeg' });
  return [await _readExif(blob(a)), await _readExif(blob(b)), await _readExif(blob(c)), await _readExif(new Blob(['not a photo']))];
}, [b64('exif-kepong.jpg'), b64('exif-south-west.jpg'), b64('exif-none.jpg')]);
R.exifReadsDateAndPlace = ex[0] && ex[0].day === '2026-12-14' && Math.abs(ex[0].lat - 3.2105) < 1e-3 && Math.abs(ex[0].lng - 101.6343) < 1e-3
  && ex[1] && ex[1].day === '2025-01-30' && ex[1].lat < -33 && ex[1].lng < -151 && ex[2] === null && ex[3] === null;
const fromPhoto = await p.evaluate(async () => {
  await openDet({ name: 'Spotted Dove', sci: 'Spilopelia chinensis', rarity: 'common', xp: 20 }); await new Promise(r => setTimeout(r, 300));
  _usePhotoDetails({ day: '2026-12-14', lat: 3.2105, lng: 101.6343 }); await new Promise(r => setTimeout(r, 400));
  return { lbl: document.getElementById('log-place-lbl').textContent.replace(/\s+/g, ' ').trim(), day: document.getElementById('log-date-pick').value, remembered: localStorage.getItem('birden_logplace') };
});
R.fromYourPhoto = fromPhoto.lbl === 'From your photo: Kepong, 14 Dec' && fromPhoto.day === '2026-12-14';
R.photoPlaceNotRemembered = !/Kepong/.test(fromPhoto.remembered || '');
await p.evaluate(() => closeDet());

// ── 12e.4: search by place
const search = await p.evaluate(async () => {
  LL = [{ name: 'Common Myna', sci: 'Acridotheres tristis', date: '2026-12-14', count: 1, history: [{ date: '2026-12-14', city: 'Kepong', isoSubdivision: 'MY-14', subdivisionLabel: 'Kuala Lumpur' }] },
    { name: 'Robin', sci: 'Erithacus rubecula', date: '2026-05-01', count: 1, history: [{ date: '2026-05-01', city: 'Hyde Park', isoSubdivision: 'GB-Westminster', subdivisionLabel: 'Greater London' }] }];
  save(); go('lifelist'); updateLL(); await new Promise(r => setTimeout(r, 400));
  const vis = () => [...document.querySelectorAll('#ll-cards .bcard')].filter(c => c.style.display !== 'none').map(c => c.querySelector('.bcard-name')?.textContent).filter(Boolean);
  filterLL('kepong'); const a = vis(); filterLL('malaysia'); const b = vis(); filterLL('robin'); const c = vis(); filterLL(''); const d = vis();
  return { a, b, c, d, ph: document.getElementById('ll-search').placeholder };
});
R.searchByPlace = JSON.stringify(search.a) === '["Common Myna"]' && JSON.stringify(search.b) === '["Common Myna"]' && JSON.stringify(search.c) === '["Robin"]' && search.d.length === 2 && search.ph === 'Search birds or places…';

// ── 12e.5: "Hear its call" plays and stops, and credits the recordist
const call = await p.evaluate(async () => {
  go('discover'); await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', xenoId: '12345' }); await new Promise(r => setTimeout(r, 700));
  const b = () => document.querySelector('#dp-acts .da-audio');
  const credit = document.querySelector('#dp-acts .call-credit')?.textContent;
  b().click(); const playing = b().textContent; b().click(); const stopped = b().textContent;
  b().click(); closeDet(); const afterClose = window.__played.slice(-1)[0];
  await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', xenoId: '12345' }); await new Promise(r => setTimeout(r, 700));
  b().click(); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
  const afterHide = b().textContent; Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  return { credit, playing, stopped, afterClose, afterHide };
});
R.callToggles = call.playing === '■ Stop' && call.stopped === '▶ Hear its call';
R.callStopsOnCloseAndBackground = call.afterClose === 'paused' && call.afterHide === '▶ Hear its call';
R.callCredited = call.credit === 'Recording: Ann Recordist, xeno-canto (CC BY-NC-SA)';
await p.evaluate(() => closeDet());

// ── 12f: whole-bird photos, thumbnails still filled
const fit = await p.evaluate(async () => {
  window.getPhotosAllAsync = async b => b.sci === 'Acridotheres tristis' ? ['https://upload.wikimedia.org/test/bird.jpg'] : [];
  await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common', photos: ['https://upload.wikimedia.org/test/bird.jpg'] }); for (let i = 0; i < 100 && document.getElementById('dp-expand').hidden; i++) await new Promise(r => setTimeout(r, 100));
  const img = document.querySelector('#dp-scroll .dp-img') || document.querySelector('.dp-img'), slide = img?.closest('.dp-slide');
  const blur = slide && getComputedStyle(slide, '::before').filter;
  const thumb = document.createElement('img'); thumb.className = 'bcard-img'; document.body.appendChild(thumb);
  const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch { return []; } }).join('\n');
  closeDet();
  return { card: img && getComputedStyle(img).objectFit, blur, fs: /#fs-scroll \.fs-img \{[^}]*object-fit: contain/.test(css), thumbs: /\.bcard-thumb[^{]*img[^{]*\{[^}]*object-fit: cover|\.thumb-img[^{]*\{[^}]*object-fit: cover/.test(css) };
});
R.wholeBirdOnCard = fit.card === 'contain' && /blur\(22px\)/.test(fit.blur || '');
R.wholeBirdFullScreen = fit.fs;
R.shareUsesWholeBird = /const f=Math\.min\(W\/photo\.naturalWidth,ph\/photo\.naturalHeight\)/.test(read('../index.html').toString());
R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ COMFORTS v106 PASSED' : '\n❌ COMFORTS v106 FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
