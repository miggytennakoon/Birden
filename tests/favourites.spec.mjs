// v124: favourite birds and places. The heart on a bird's card, Reflections in halves, "Where you've seen it",
// a favourite place in My Birds, the guest file, and keeping two phones on one account in step.
//   python3 -m http.server 8777 & node tests/favourites.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [], sleep = ms => new Promise(x => setTimeout(x, ms));
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const SQL = fs.readFileSync(new URL('../supabase/migrations/20261229_favourites.sql', import.meta.url), 'utf8');
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

const at = (date, city, iso, lat, lng) => ({ date, city, isoSubdivision: iso, subdivisionLabel: iso === 'LK-2' ? 'Central Province' : iso === 'KE-30' ? 'Nairobi Area' : iso === 'NL-NH' ? 'Noord-Holland' : 'Norfolk', ...(lat == null ? {} : { lat, lng }) });
const bird = (name, sci, history) => ({ name, sci, rarity: 'common', xp: 20, count: history.length, ...history[history.length - 1], history });
// Sri Lanka, England, Kenya and the Netherlands
const LIST = [
  bird('Common Kingfisher', 'Alcedo atthis', [at('2025-02-03', 'Kandy', 'LK-2', 7.29, 80.63), at('2025-06-10', 'Cley', 'GB-NFK', 52.95, 1.04), at('2026-03-01', 'Nairobi', 'KE-30', -1.29, 36.82), at('2026-04-05', 'Haarlem', 'NL-NH', 52.38, 4.63)]),
  bird('Grey Heron', 'Ardea cinerea', [at('2025-02-03', 'Kandy', 'LK-2', 7.29, 80.63), at('2025-02-04', 'Kandy', 'LK-2', 7.29, 80.63), at('2026-04-05', 'Haarlem', 'NL-NH', 52.38, 4.63)]),
  bird('Hadada Ibis', 'Bostrychia hagedash', [at('2026-03-01', 'Karen', 'KE-30', -1.373, 36.858)]), // about 1.5 km from the park's pin
  bird('Marabou Stork', 'Leptoptilos crumenifer', [at('2026-03-02', 'Westlands', 'KE-30', -1.33, 36.85)]), // about 5 km
  bird('Ostrich', 'Struthio camelus', [at('2026-03-02', 'nairobi  National Park', 'KE-30')]), // by name only
  bird('Mystery Finch', 'Finchus nullus', [{ date: '2025-01-01' }, { date: '2025-01-09' }]), // no place at all
];
const PARK = { id: 'L111', name: 'Nairobi National Park', lat: -1.36, lng: 36.86, at: '2026-12-01', code: 'KE-30' };
const HORTON = { id: 'L222', name: 'Horton Plains', lat: 6.80, lng: 80.80, at: '', code: 'LK-2' };

async function open({ storage = {}, ll = LIST, user, fav, db, files, w = 390, h = 844, before } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: true }), p = await ctx.newPage();
  p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  p.hits = [];
  await p.route('**://**', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.includes('localhost')) return r.continue(); p.hits.push(u); return r.abort().catch(() => {}); });
  if (before) await p.addInitScript(before);
  await p.addInitScript(({ storage, ll, user, fav, db, files }) => {
    window.__seedDb = db || { profiles: [{ id: 'u-ann', username: 'ann' }, { id: 'u-bob', username: 'bob' }], sightings: [], sighting_private: [], suggestions: [], ...(fav === null ? {} : { favourites: fav || [] }) };
    if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1');
      Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_swipe_hint: '1', ...(ll ? { birden_ll: JSON.stringify(ll) } : {}), ...storage }).forEach(([k, v]) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));
      if (user) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-' + user, email: user + '@x', user_metadata: {} } })); }
    if (files) { window.__files = { ...files }; window.Capacitor = { isNativePlatform: () => true, Plugins: { StatusBar: { setStyle: async () => {} }, SplashScreen: { hide: async () => {} }, Filesystem: {
      writeFile: async ({ path, directory, data }) => { window.__files[directory + '/' + path] = data; return { uri: 'file:///' + path }; },
      readFile: async ({ path, directory }) => { const d = window.__files[directory + '/' + path]; if (d == null) throw new Error('File does not exist'); return { data: d }; } } } }; }
  }, { storage, ll, user, fav, db, files });
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(900);
  return p;
}
const done = p => p.context().close();
const tiles = (p, half) => p.locator(`section[aria-label="${half}"] [data-k]`).allInnerTexts().then(l => l.map(t => t.replace(/\s*\n\s*/g, '|').replace(/^\|/, '')));
const keys = (p, half) => p.locator(`section[aria-label="${half}"] [data-k]`).evaluateAll(l => l.map(b => b.dataset.k));
const toastText = p => p.locator('#toast-msg').innerText();
const store = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), k);
const T = Date.parse('2026-05-01T10:00:00Z'), fb = (i, t = T + i * 1000) => ({ key: 'avis n' + i, sci: 'Avis n' + i, name: 'Bird ' + i, t });
const row = (kind, key, o) => ({ user_id: 'u-ann', kind, key, name: null, sci: null, lat: null, lng: null, code: null, is_on: true, changed_at: new Date(T).toISOString(), ...o });
const sync = p => p.evaluate(() => _favSync());

const tests = {
  async heart() {
    const p = await open(), press = () => p.locator('#dp-heart').getAttribute('aria-pressed');
    await p.evaluate(() => openDet(LL[0])); R.offAtFirst = await press() === 'false';
    const box = await p.locator('#dp-heart').boundingBox(); R.heartSize = box.width >= 44 && box.height >= 44;
    await p.click('#dp-heart'); R.loggedHearted = await press() === 'true' && await toastText(p) === 'Added to your favourites';
    await p.evaluate(() => openDet({ name: 'Atlantic Puffin', sci: 'Fratercula arctica' })); R.nextBirdOff = await press() === 'false';
    await p.context().setOffline(true); await p.click('#dp-heart'); R.worksOffline = await press() === 'true'; await p.context().setOffline(false);
    await p.reload(); await p.waitForTimeout(800); await p.click('#n-achievements');
    R.surviveReload = (await tiles(p, 'Your favourites')).join() === 'Atlantic Puffin|Not seen yet,Common Kingfisher|Seen 4 times';
    await p.locator('[data-k="bird:fratercula arctica"]').click();
    R.unloggedOpens = await p.evaluate(() => document.getElementById('dp-name').textContent + document.getElementById('dp-sci').textContent + !document.querySelector('.sh-map') + (document.getElementById('sticky-log-btn').offsetParent !== null || !!document.querySelector('#dp-cta button'))) === 'Atlantic PuffinFratercula arcticatruetrue';
    await p.click('#dp-heart'); R.offAgain = await toastText(p) === 'Removed from your favourites' && (await keys(p, 'Your favourites')).join() === 'bird:alcedo atthis';
    R.removalKept = (await store(p, 'birden_fav_gone')).map(g => g.kind + g.key).join() === 'birdfratercula arctica';
    await p.click('#dp-heart'); R.againClearsRemoval = (await store(p, 'birden_fav_gone')).length === 0;
    await done(p); },
  async longNames() {
    for (const [w, fs] of [[320, 16], [320, 24], [390, 24], [430, 16]]) {
      const p = await open({ w });
      const r = await p.evaluate(fs => { document.documentElement.style.fontSize = fs + 'px'; openDet({ name: 'Yellow-throated Scrub-Flowerpecker of Santo Domingo', sci: 'Longus nameus' }); document.getElementById('dp-call').hidden = false;
        const b = s => document.querySelector(s).getBoundingClientRect(), n = b('#dp-name'), c = b('#dp-call'), h = b('#dp-heart'), hit = (a, z) => a.right > z.left + 1 && z.right > a.left + 1 && a.bottom > z.top + 1 && z.bottom > a.top + 1, el = document.getElementById('dp-name');
        return el.scrollWidth <= el.clientWidth + 1 && !hit(n, c) && !hit(n, h) && !hit(c, h) && h.right <= innerWidth && c.left >= 0; }, fs);
      R[`cardFits_${w}_${fs}`] = r;
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/name_${w}_${fs}.png` });
      await done(p); } },
  async daily() {
    const p = await open({ storage: { birden_fav_birds: Array.from({ length: 9 }, (_, i) => fb(i)), birden_hearts: Array.from({ length: 7 }, (_, i) => ({ id: 'L' + i, name: 'Place ' + i, lat: 1, lng: i, code: 'LK-1' })) } });
    await p.click('#n-achievements'); const a = await keys(p, 'Your favourites');
    await p.click('#n-profile'); await p.click('#n-achievements'); const b = await keys(p, 'Your favourites'); await p.reload(); await p.waitForTimeout(700); await p.click('#n-achievements');
    R.sameAllDay = a.length === 3 && a.join() === b.join() && a.join() === (await keys(p, 'Your favourites')).join();
    const days = await p.evaluate(() => { const real = _localDay, out = []; for (let d = 1; d <= 20; d++) { const day = '2027-01-' + String(d).padStart(2, '0'); window._localDay = x => x ? real(x) : day; out.push(_favPick(_newest(_favBirds()), 'key').map(x => x.key).join()); } window._localDay = real; return out; });
    R.changesByDay = new Set(days).size >= 12 && days.every(d => d.split(',').length === 3) && new Set(days.join().split(',')).size === 9;
    await p.evaluate(() => { openDet({ name: 'New Love', sci: 'Novus amor' }); _favBird(); closeDet(); });
    R.todayFirst = (await keys(p, 'Your favourites'))[0] === 'bird:novus amor' && (await keys(p, 'Your favourites')).length === 3;
    R.placesThree = (await keys(p, 'Favourite places')).length === 3 && await p.locator('[data-all=favplaces]').innerText() === 'See all 7';
    R.oldHeartsStillHere = (await p.evaluate(() => _hearts())).length === 7 && (await p.evaluate(() => _hearts().every(h => h.t === 1)));
    await p.click('[data-all=favourites]'); const g = await p.evaluate(() => { const l = [...document.querySelectorAll('#all-body .fv-tile')], y = l[0].getBoundingClientRect().top; return { n: l.length, across: l.filter(e => Math.abs(e.getBoundingClientRect().top - y) < 2).length, first: l[0].dataset.k, second: l[1].dataset.k }; });
    R.seeAllBirds = g.n === 10 && g.across === 3 && g.first === 'bird:novus amor' && g.second === 'bird:avis n8';
    await p.locator('#all-body [data-k="bird:novus amor"]').click(); await p.waitForTimeout(500); R.cardOverSheet = await p.evaluate(() => { const r = document.getElementById('dp-heart').getBoundingClientRect(); return !!document.elementFromPoint(r.x + 20, r.y + 20).closest('#dp-heart'); });
    await p.click('#dp-heart'); await p.evaluate(() => closeDet()); R.sheetFollows = await p.locator('#all-body [data-k]').count() === 9;
    await p.keyboard.press('Escape'); R.escapeCloses = !await p.evaluate(() => document.getElementById('all-modal').classList.contains('open')) && await p.evaluate(() => document.activeElement.dataset.all) === 'favourites';
    await p.click('[data-all=favplaces]'); R.seeAllPlaces = await p.locator('#all-body .place-row').count() === 7; await done(p); },
  async empties() {
    let p = await open({ ll: null }); await p.click('#n-achievements'); R.wholePageEmpty = /will gather here/.test(await p.locator('#reflect-empty').innerText()) && await p.locator('.hv-grid').count() === 0; await done(p);
    p = await open({ ll: null, storage: { birden_fav_birds: [fb(1)], birden_hearts: [PARK] } }); await p.click('#n-achievements');
    const t = s => p.locator(s).innerText();
    R.noRegulars = /Birds you see on 3 or more days show here\./.test(await t('section[aria-label="Your regulars"]').catch(() => p.locator('#reflect-regulars').innerText()));
    R.noPlaces = /Places you go on 2 or more days show here\./.test(await t('#reflect-places')); R.notWholeEmpty = await t('#reflect-empty') === ''; await done(p);
    p = await open(); await p.click('#n-achievements');
    R.noFavBirds = /Tap the heart on any bird's card to keep it here\./.test(await t('#reflect-regulars')); R.noFavPlaces = /Heart a place on the Places to explore map to keep it here\./.test(await t('#reflect-places')); await done(p);
    p = await open({ ll: [LIST[4]] }); await p.click('#n-achievements'); R.bothEmptyHides = await p.locator('.hv-grid').count() === 0; await done(p); },
  async layout() {
    const many = Array.from({ length: 6 }, (_, i) => bird(['White-bellied Sea-Eagle', 'Lilac-breasted Roller', 'Pale-billed Flowerpecker', 'Asian Paradise-Flycatcher', 'Wren', 'Coot'][i], 'Reg n' + i, [1, 2, 3, 4].map(d => at('2026-02-0' + d, 'Kandy', 'LK-2', 7.29, 80.63))));
    for (const [w, fs, cols] of [[320, 16, 2], [390, 16, 2], [430, 16, 2], [390, 24, 1]]) {
      const p = await open({ w, ll: many, storage: { birden_fav_birds: [{ sci: 'Reg n0', name: 'White-bellied Sea-Eagle', t: 3 }, { sci: 'x y', name: 'Lilac-breasted Roller', t: 2 }], birden_hearts: [PARK, { ...HORTON, code: null }] } });
      await p.evaluate(fs => { document.documentElement.style.fontSize = fs + 'px'; }, fs); await p.click('#n-achievements'); await p.waitForTimeout(150);
      const r = await p.evaluate(cols => { const q = s => [...document.querySelectorAll(s)], b = e => e.getBoundingClientRect(), L = q('section[aria-label="Your regulars"] [data-k]').map(b), F = q('section[aria-label="Your favourites"] [data-k]').map(b);
        return { cols: cols === 2 ? Math.abs(L[0].top - F[0].top) < 1 && Math.abs(L[1].bottom - F[1].bottom) < 1 && Math.abs(L[0].width - F[0].width) < 1 && Math.abs(F[0].left - L[0].right - 10) < 1 : Math.abs(L[0].left - F[0].left) < 1 && F[0].top > L[2].bottom,
          inside: q('.halves button, .halves b').every(e => e.scrollWidth <= e.clientWidth + 1 && b(e).right <= innerWidth), buttons: q('.halves [data-k]').every(e => e.tagName === 'BUTTON' && b(e).height >= 44), page: document.getElementById('p-achievements').scrollWidth <= innerWidth }; }, cols);
      R[`halves_${w}_${fs}`] = r.cols && r.inside && r.buttons && r.page; if (!R[`halves_${w}_${fs}`]) console.log(w, fs, r);
      if (w === 390 && fs === 16) { R.seeAllOnlyOverThree = await p.locator('[data-all]').count() === 1 && await p.locator('[data-all=regulars]').innerText() === 'See all 6'; R.noCodeShowsHeart = await p.locator('[data-k="place:L222"] .where-flag svg').count() === 1 && await p.locator('[data-k="place:L222"] .stamp').count() === 0 && (await p.locator('[data-k="place:L111"] .stamp img').getAttribute('src')) === 'vendor/flags/ke.webp'; }
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/halves_${w}_${fs}.png` });
      await done(p); } },
  async seen() {
    const p = await open({ storage: { birden_fav_birds: [{ sci: 'Alcedo atthis', name: 'Common Kingfisher', t: 5 }] } }); await p.click('#n-achievements');
    await p.locator('[data-k="bird:alcedo atthis"]').first().click(); R.togetherOnTheCard = await p.evaluate(() => { const b = document.querySelector('#dp-cta .resight-box'), m = b.querySelector('.sh-map').getBoundingClientRect(); return b.querySelector('#rs-num').textContent === '4' && b.querySelector('.rs-sub').textContent === 'Since February 2025 · 4 places' && m.height >= 44 && m.width >= 44 && document.querySelectorAll('#det-modal .sh-map').length === 1; });
    await p.locator('.sh-map').scrollIntoViewIfNeeded(); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/card.png' });
    await p.evaluate(() => { _setLLYr('year'); setWhere({ cc: 'KE', label: 'Kenya' }); }); await p.click('.sh-map'); await p.waitForTimeout(700);
    const s = await p.evaluate(() => ({ pins: _llMarkers.length, inView: _llMarkers.every(m => _llMap.getBounds().contains(m.getLatLng())), list: [...document.querySelectorAll('.seen-item b')].map(e => e.textContent).join(), dates: document.querySelector('.seen-item span').textContent, chip: document.getElementById('ll-only-n').textContent, where: _where, yr: _llYrFilter, cards: document.getElementById('ll-cards').offsetParent === null, card: document.getElementById('det-modal').classList.contains('open'), back: document.getElementById('ll-back').offsetParent !== null }));
    R.everyPin = s.pins === 4 && s.inView; R.listNewestFirst = s.list === 'Haarlem,Nairobi,Cley,Kandy' && s.dates === '5 Apr 2026'; R.onlyThatBird = s.chip === 'Common Kingfisher' && s.where === null && s.yr === 'all' && s.cards && !s.card && s.back;
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/seen.png' });
    await p.evaluate(() => setWhere({ cc: 'KE', label: 'Kenya' })); R.placeClearsBird = await p.evaluate(() => _only === null && document.getElementById('ll-cards').offsetParent !== null);
    await p.evaluate(() => { openDet(LL[0]); _seenOpen(); }); R.noBackFromMyBirds = await p.evaluate(() => document.getElementById('ll-back').offsetParent === null && _only === 'alcedo atthis' && document.getElementById('where-clear').style.display === 'none');
    await p.click('#ll-only'); R.chipClears = await p.evaluate(() => _only === null && document.getElementById('ll-head').hidden && document.querySelectorAll('#ll-cards .bcard').length === LL.length);
    await p.click('#n-achievements'); await p.evaluate(() => { openDet(LL.find(b => b.name === 'Mystery Finch')); window.__noMap = !document.querySelector('.sh-map'); _seenOpen(); }); R.noMapButtonWithoutPlaces = await p.evaluate(() => __noMap); await p.waitForTimeout(500);
    R.noPlacesQuiet = await p.evaluate(() => document.getElementById('ll-map-wrap').offsetParent === null && document.querySelectorAll('.seen-item').length === 2 && /there's no map/.test(document.getElementById('ll-seen').innerText));
    await p.click('#ll-back'); R.backLink = await p.evaluate(() => !!document.querySelector('#p-achievements.active'));
    await p.click('#n-lifelist'); R.linkGoneFromTheTab = await p.evaluate(() => document.getElementById('ll-back').offsetParent === null); await done(p); },
  async place() {
    const p = await open({ storage: { birden_hearts: [PARK, HORTON] } }); await p.click('#n-achievements');
    R.placeTiles = (await tiles(p, 'Favourite places')).map(t => t.replace(/^\S+\|/, '')).join() === 'Horton Plains|No birds yet,Nairobi National Park|2 species' || (await tiles(p, 'Favourite places')).map(t => t.replace(/^\S+\|/, '')).join() === 'Nairobi National Park|2 species,Horton Plains|No birds yet';
    await p.evaluate(() => _setLLYr('year')); await p.locator('[data-k="place:L111"]').click(); await p.waitForTimeout(700);
    const s = await p.evaluate(() => ({ n: document.getElementById('ll-sub').textContent, reg: document.getElementById('s-reg').textContent, names: [...document.querySelectorAll('#ll-cards .bcard-name')].map(e => e.textContent).sort().join(), pins: _llMarkers.length, chip: document.getElementById('where-lbl').textContent, t: document.getElementById('ll-head-t').textContent, back: document.getElementById('ll-back').offsetParent !== null }));
    R.within2kmAndByName = s.n === '2 species' && s.names === 'Hadada Ibis,Ostrich'; R.placeMapAgrees = s.pins === 1 && s.reg === '1'; R.placeHead = s.chip === s.t && s.t === 'Nairobi National Park' && s.back;
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/place.png' });
    R.whereSheetFine = await p.evaluate(() => { openWhere(); const on = document.querySelectorAll('#where-list .where-item.on').length, title = document.getElementById('where-title').textContent; closeWhere(); return on === 0 && title === 'Where'; });

    R.noRegionIsNoPlace = await p.evaluate(() => { setWhere({ cc: '', label: 'Unknown place' }); const a = _filteredLL().map(b => b.name).join(); setWhere(null); return a === 'Mystery Finch'; });
    await p.evaluate(() => { setWhere({ spot: _hearts()[0], label: _hearts()[0].name }); }); await p.click('#ll-heart'); R.heartInMyBirds = await p.locator('#ll-heart').getAttribute('aria-pressed') === 'false' && (await store(p, 'birden_hearts')).length === 1;
    await p.click('#n-achievements'); await p.waitForTimeout(100); // no location is saved here at all
    await p.locator('[data-k="place:L222"]').click(); await p.waitForTimeout(500);
    const o = await p.evaluate(() => ({ loc: !loc || loc.lat == null, open: _placesOpen(), name: document.getElementById('pl-name').textContent, sheet: !document.getElementById('pl-sheet').hidden, km: document.getElementById('pl-km').textContent, near: document.getElementById('pl-near').offsetParent === null, on: document.getElementById('pl-heart').getAttribute('aria-pressed'), d: haversineKm(_pl.map.getCenter().lat, _pl.map.getCenter().lng, 6.8, 80.8) }));
    R.noBirdsOpensMap = o.loc && o.open && o.name === 'Horton Plains' && o.sheet && o.near && o.on === 'true' && o.d < 15 && o.km === "You haven't logged a bird here yet"; if (!R.noBirdsOpensMap) console.log(o);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/nobirds.png' });
    await p.click('#pl-back'); R.focusComesBack = await p.evaluate(() => document.activeElement.dataset.k === 'place:L222' && !!document.querySelector('#p-achievements.active')); await done(p); },
  async samename() { // Victoria Park is in England, Sri Lanka, Kenya and more: only the right one's birds count
    const VP = (date, iso, lat, lng) => ({ ...at(date, 'Victoria Park', iso, lat, lng), ...(iso ? {} : { isoSubdivision: null, subdivisionLabel: null }) });
    const ll = [bird('England, all saved', 'a a', [VP('2026-01-01', 'GB-LND', 51.536, -0.039)]), bird('England, no coordinates', 'b b', [VP('2026-01-02', 'GB-LND')]), bird('England, no country', 'c c', [VP('2026-01-03', null, 51.536, -0.039)]),
      bird('Glasgow', 'd d', [VP('2026-01-04', 'GB-GLG', 55.875, -4.335)]), bird('Lanka at the pin', 'e e', [VP('2026-01-05', 'LK-2', 6.968, 80.768)]), bird('Lanka by name', 'f f', [VP('2026-01-06', 'LK-2')]), bird('Name only', 'g g', [VP('2026-01-07', null)]),
      bird('Both', 'h h', [VP('2026-01-08', 'LK-2'), VP('2026-01-09', 'GB-LND', 51.536, -0.039)])];
    const LKP = { id: 'L31', name: 'Victoria Park', lat: 6.968, lng: 80.768, code: 'LK-2', t: 2 }, UK = { id: 'L32', name: 'Victoria Park', lat: 51.536, lng: -0.039, code: 'GB-ENG', t: 1 };
    const p = await open({ ll, storage: { birden_hearts: [LKP, UK, { ...LKP, id: 'L33', code: null }] } });
    for (const [id, want, pins] of [['L31', 'Both,Lanka at the pin,Lanka by name,Name only', 1], ['L32', 'Both,England, all saved,England, no coordinates,England, no country,Name only', 1]]) {
      await p.click('#n-achievements'); const tile = p.locator(`#reflect-places [data-k="place:${id}"]`), n = await tile.locator('.place-sub').innerText(); await tile.click(); await p.waitForTimeout(600);
      const s = await p.evaluate(() => ({ names: [...document.querySelectorAll('#ll-cards .bcard-name')].map(e => e.textContent).sort().join(), sub: document.getElementById('ll-sub').textContent, pins: _llMarkers.length, both: _shownAt(LL.find(b => b.name === 'Both')).date }));
      R['sameName_' + id] = s.names === want && s.sub === n && s.pins === pins && s.both === (id === 'L31' ? '2026-01-08' : '2026-01-09'); if (!R['sameName_' + id]) console.log(id, n, s); }
    R.sameNameCard = await p.evaluate(() => { openDet(LL.find(b => b.name === 'Both')); return document.querySelector('.rs-sub').textContent === 'Since January 2026 · 2 places' && _seenList(LL.find(b => b.name === 'Both')).filter(x => x.g).length === 1; });
    R.sameNameBorrow = await p.evaluate(() => { const c = { city: 'Victoria Park' }, own = _sightingPlaces({ ...c, isoSubdivision: 'LK-2', lat: 6.968, lng: 80.768, history: [{ ...c, lat: 51.536, lng: -0.039 }, { ...c }, { ...c, isoSubdivision: 'LK-2', lat: 6.968, lng: 80.768 }] }); return own[0].p.cc !== 'LK' && own[0].g.lat === 51.536 && own[1].p.cc === 'LK' && own[1].g.lat === 6.968; });
    R.sameNameNoCode = await p.evaluate(() => { const s = _hearts().find(h => h.id === 'L33'), on = n => _sightingPlaces(LL.find(b => b.name === n)).some(x => _atSpot(x, s)); return on('Lanka by name') && !on('England, all saved') && !on('England, no country') && !on('Glasgow'); }); await done(p); },
  async phones() { // two phones, one account
    const give = async (a, b) => { const f = await a.evaluate(() => __db.favourites); await b.evaluate(f => { __db.favourites = f; }, f); };
    const a = await open({ user: 'ann', storage: { birden_fav_birds: [fb(1)], birden_hearts: [{ ...PARK }] } }), b = await open({ user: 'ann' });
    await sync(a); const up = await a.evaluate(() => __db.favourites);
    R.signInAdds = up.length === 2 && up.every(r => r.user_id === 'u-ann' && r.is_on) && up.find(r => r.kind === 'place').changed_at === '1970-01-01T00:00:00.001Z';
    await give(a, b); await sync(b); await b.click('#n-achievements'); R.otherPhoneGets = (await keys(b, 'Your favourites')).join() === 'bird:avis n1' && (await tiles(b, 'Favourite places'))[0].includes('2 species');
    await b.evaluate(() => { openDet({ name: 'Bird 1', sci: 'Avis n1' }); _favBird(); closeDet(); }); await sync(b); await b.waitForTimeout(200);
    const off = await b.evaluate(() => __db.favourites.find(r => r.kind === 'bird')); R.removalMarked = off.is_on === false && off.name === null && off.sci === null;
    await give(b, a); await sync(a); R.removedOnBoth = (await store(a, 'birden_fav_birds')).length === 0; await sync(a); await sync(b); R.staysRemoved = (await store(a, 'birden_fav_birds')).length === 0 && (await a.evaluate(() => __db.favourites.filter(r => r.is_on).length)) === 1;
    // offline: a hearts one bird, b takes the place off later. Both arrive when the signal is back.
    await a.context().setOffline(true); await a.evaluate(() => _favToggle('bird', { name: 'Robin', sci: 'Erithacus rubecula' })); R.offlineQuiet = await sync(a) === false && await toastText(a) === 'Added to your favourites';
    await b.evaluate(() => _favToggle('place', _hearts()[0])); await sync(b); await give(b, a); await a.context().setOffline(false); await a.waitForTimeout(500); await give(a, b); await sync(b);
    R.offlineLater = (await store(b, 'birden_fav_birds')).map(x => x.name).join() === 'Robin' && (await store(a, 'birden_hearts')).length === 0;
    await a.evaluate(() => _favToggle('bird', { name: 'Bird 1', sci: 'Avis n1' })); await sync(a); await give(a, b); await sync(b); R.heartAgainWins = (await store(b, 'birden_fav_birds')).length === 2;
    // the other phone wrote something newer between our read and our write
    R.newerNotOverwritten = await a.evaluate(async () => { __db.favourites.find(r => r.key === 'avis n1').changed_at = new Date(5).toISOString(); const run = _favSync(); await new Promise(r => setTimeout(r, 18)); Object.assign(__db.favourites.find(r => r.key === 'avis n1'), { is_on: false, changed_at: '2090-01-01T00:00:00.000Z' }); await run; const kept = __db.favourites.find(r => r.key === 'avis n1').is_on === false; await _favSync(); return kept && !_favBirds().some(b => b.key === 'avis n1'); });
    await a.evaluate(() => _favToggle('bird', { name: 'Bird 1', sci: 'Avis n1' })); await sync(a); R.beatsAFastClock = await a.evaluate(() => __db.favourites.find(r => r.key === 'avis n1').is_on);
    await a.evaluate(async () => { await supa.auth.signOut(); }); await a.waitForTimeout(100); R.signOutKeeps = (await store(a, 'birden_fav_birds')).length === 2; await done(a); await done(b); },
  async syncing() {
    let p = await open({ user: 'ann', fav: [row('bird', 'avis n9', { name: 'Ann bird', sci: 'Avis n9' })] }); await sync(p); await p.evaluate(() => { __db.favourites.push({ user_id: 'u-ann', kind: 'bird', key: 'avis n8', name: 'Late', sci: 'Avis n8', is_on: true, changed_at: new Date().toISOString() }); });
    await p.evaluate(async () => { __delay = 200; const r = _favSync(); await new Promise(x => setTimeout(x, 50)); sbUser = { id: 'u-bob', email: 'bob@x' }; await r; });
    R.switchDropsResult = !(await store(p, 'birden_fav_birds')).some(b => b.name === 'Late') && await p.evaluate(() => !__db.favourites.some(r => r.user_id === 'u-bob' && r.key === 'avis n8')); await done(p);
    // a removal made by one account doesn't reach the next one
    p = await open({ user: 'ann', storage: { birden_fav_birds: [fb(1)] } }); await sync(p); await p.evaluate(() => _favToggle('bird', { name: 'Bird 1', sci: 'Avis n1' })); await sync(p);
    await p.evaluate(async t => { __db.favourites.push({ user_id: 'u-bob', kind: 'bird', key: 'avis n1', name: 'Bird 1', sci: 'Avis n1', is_on: true, changed_at: new Date(t).toISOString() }); sbUser = { id: 'u-bob', email: 'bob@x' }; await _favSync(); }, T);
    R.removalStaysWithItsAccount = await p.evaluate(() => __db.favourites.find(r => r.user_id === 'u-bob').is_on) && (await store(p, 'birden_fav_birds')).length === 1; await done(p);
    p = await open({ user: 'ann', fav: null, storage: { birden_fav_birds: [fb(1)] } }); const say = await toastText(p);
    R.noTableQuiet = await sync(p) === false && (await store(p, 'birden_fav_birds')).length === 1 && await toastText(p) === say;
    await p.evaluate(() => { __db.favourites = []; }); R.worksOnceTheTableIsThere = await sync(p) === true && await p.evaluate(() => __db.favourites.length) === 1;
    R.sightingsFailingDoesntMatter = await p.evaluate(async () => { __fail['sightings:select'] = 1; _favToggle('bird', { name: 'B', sci: 'B b' }); await _favSync(); return __db.favourites.length === 2; });
    R.onceMore = await p.evaluate(async () => { __net.length = 0; await Promise.all([_favSync(), _favSync(), _favSync()]); return __net.filter(n => n.table === 'favourites' && n.op === 'select').length === 2; });
    R.syncsBySelf = await p.evaluate(async () => { _favToggle('bird', { name: 'C', sci: 'C c' }); await new Promise(r => setTimeout(r, 1500)); return __db.favourites.some(r => r.key === 'c c'); }); await done(p);
    const many = Array.from({ length: 1203 }, (_, i) => row('bird', 'avis n' + i, { name: 'Bird ' + i, sci: 'Avis n' + i }));
    p = await open({ user: 'ann', fav: [...many, row('place', 'L5', { name: '<img src=x onerror=window.__bad=1>', lat: 1, lng: 2, code: '"><b>' }), row('place', 'javascript:1', { name: 'x', lat: 1, lng: 1 }), row('place', 'L6', { name: 'x', lat: 900, lng: 1 }), row('place', 'L7', { name: 'x', lat: null, lng: 1 }), row('bird', 'other', { name: '<b>bad</b>', sci: 'Not same' })] });
    await sync(p); await p.click('#n-achievements'); await p.waitForTimeout(200);
    R.pagesPast1000 = (await store(p, 'birden_fav_birds')).length === 1203; R.untrustedChecked = (await store(p, 'birden_hearts')).map(h => h.id).join() === 'L5' && !await p.evaluate(() => window.__bad) && await p.locator('.halves .place-name img').count() === 0; await done(p); },
  async storage() {
    let p = await open({ storage: { birden_fav_birds: '{"broken', birden_hearts: '[null,5,{"id":"L1"}]', birden_fav_gone: 'x' } }); await p.click('#n-achievements'); R.brokenIsFine = (await tiles(p, 'Your regulars')).length === 2;
    await p.evaluate(() => { openDet(LL[0]); _favBird(); }); R.brokenThenWorks = (await store(p, 'birden_fav_birds')).length === 1;
    await p.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'birden_fav_gone') throw new Error('full'); return real.call(this, k, v); }; _favBird(); });
    R.fullSaysSo = /Couldn't save this bird/.test(await toastText(p)) && await p.locator('#dp-heart').getAttribute('aria-pressed') === 'true' && (await store(p, 'birden_fav_birds')).length === 1; await done(p);
    p = await open({ before: () => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { if (/birden_(fav|hearts)/.test(k)) throw new Error('blocked'); return g.call(this, k); }; } }); await p.click('#n-achievements'); R.blockedReadIsFine = await p.locator('.hv-grid').count() === 2; await done(p); },
  async guestFile() {
    let p = await open({ ll: null, files: {} });
    const files = await p.evaluate(async () => { _favToggle('bird', { name: 'Robin', sci: 'Erithacus rubecula' }); _favToggle('place', { id: 'L9', name: 'Vondelpark', lat: 52.36, lng: 4.87, code: 'NL-NH' }); _favToggle('bird', { name: 'Wren', sci: 'T t' }); _favToggle('bird', { name: 'Wren', sci: 'T t' }); await new Promise(r => setTimeout(r, 500)); return window.__files; }); await done(p);
    p = await open({ ll: null, files }); R.heartsComeBackWithoutBirds = await p.evaluate(() => _favBirds()[0]?.name + _hearts()[0]?.name + _favGone()[0]?.key + LL.length) === 'RobinVondelparkt t0'; await done(p);
    p = await open({ ll: null, files: { 'DATA/birden_guest.json': JSON.stringify({ v: 1, ll: [LIST[0]], fl: {} }) } }); R.oldFileStillLoads = await p.evaluate(() => LL.length === 1 && _favBirds().length === 0); await done(p);
    p = await open({ files, storage: { birden_fav_birds: [], birden_hearts: [], birden_fav_gone: [] } }); R.fileNeverOverwritesHearts = await p.evaluate(() => _favBirds().length) === 0; await done(p); },
};
const only = process.env.ONLY;
await Promise.all(Object.entries(tests).filter(([k]) => !only || k === only).map(async ([k, t]) => { try { await t(); } catch (e) { R['ran_' + k] = false; console.log(k, String(e.stack || e).slice(0, 600)); } }));
R.sqlOwnerOnly = /enable row level security/.test(SQL) && /to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\) with check \(\(select auth\.uid\(\)\) = user_id\)/.test(SQL) && /revoke all on public\.favourites from anon/.test(SQL);
R.sqlGoesWithTheAccount = /references public\.profiles\(id\) on delete cascade/.test(SQL); // delete_my_account() removes the profile
R.noErrors = !errs.length; if (errs.length) console.log(errs.slice(0, 4));
await browser.close();
for (const k in R) if (!R[k] || process.env.ALL) console.log(R[k] ? 'PASS' : 'FAIL', k);
const bad = Object.values(R).filter(x => !x).length; console.log(bad ? `${bad} FAILED` : `all ${Object.keys(R).length} passed`); process.exit(bad ? 1 : 0);
