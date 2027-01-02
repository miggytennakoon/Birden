// v90: one place picker, local-day dates, readable text.
//   python3 -m http.server 8777 & node tests/place-picker.spec.mjs
//   SHOTS=docs/screenshots/v90/after also saves screenshots (PAGE=birden_v89.html for "before")
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = (process.env.BIRDEN_URL || 'http://localhost:8777/') + (process.env.PAGE || '');
const SHOTS = process.env.SHOTS, ONLY_SHOTS = !!process.env.PAGE;
const feat = (name, city, county, state, country, cc, lat, lon) => ({ type: 'Feature', properties: { name, city, county, state, country, countrycode: cc }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const PHOTON = {
  hyde: [feat('Hyde Park', 'Westminster', 'Greater London', 'England', 'United Kingdom', 'GB', 51.507, -0.162), feat('Hyde Park', 'Leeds', 'West Yorkshire', 'England', 'United Kingdom', 'GB', 53.81, -1.56)],
  evil: [feat('<img src=x onerror=window.__xss=1>', 'A"B', '', '', 'Nowhere', 'GB', 51, 0)],
};
const HOME = { lat: 3.139, lng: 101.687, label: 'Kuala Lumpur', cc: 'MY', subdivisionCode: 'MY-14', subdivisionLabel: 'Kuala Lumpur' };
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

async function open({ ll = [], tz = 'Europe/London', now = null, width = 390, path = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: tz, serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.calls = { photon: [], nom: [] }; p.down = false;
  p.on('pageerror', e => errs.push(String(e)));
  if (now) await p.clock.setFixedTime(new Date(now));
  await p.route('**/*', r => {
    const u = r.request().url(), json = b => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (u.includes('photon.komoot.io')) { p.calls.photon.push(u); if (p.down) return r.abort(); return json({ features: PHOTON[new URL(u).searchParams.get('q').slice(0, 4).toLowerCase()] || [] }); }
    if (u.includes('nominatim')) { p.calls.nom.push(u); return p.down ? r.abort() : json({ address: { country_code: 'gb', county: 'Greater London', state: 'England', country: 'United Kingdom' } }); }
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {});
  });
  await p.addInitScript(([ll, home]) => {
    if (localStorage.getItem('birden_nointro')) return;
    localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('__seed', JSON.stringify(ll)); localStorage.setItem('__home', JSON.stringify(home));
  }, [ll, HOME]);
  await p.goto(BASE + path, { waitUntil: 'load' }); await p.waitForTimeout(500);
  await p.evaluate(() => { LL = JSON.parse(localStorage.getItem('__seed')); loc = JSON.parse(localStorage.getItem('__home')); setLocUI(loc.label); save(); updateUI(); renderBirds(); });
  return p;
}
const bird = (sci, o = {}) => ({ sci, name: o.name || 'Robin', rarity: 'common', xp: 10, id: 5, count: 1, ...o });
const two = () => bird('Erithacus rubecula', { count: 2, date: '2026-05-02', city: 'New place', lat: 2, lng: 2, isoSubdivision: 'MY-01', subdivisionLabel: 'Johor',
  history: [{ date: '2026-05-01', city: 'Old place', lat: 1, lng: 1, isoSubdivision: 'MY-01', subdivisionLabel: 'Johor' }, { date: '2026-05-02', city: 'New place', lat: 2, lng: 2, isoSubdivision: 'MY-01', subdivisionLabel: 'Johor' }] });
const detail = async (p, sci) => { await p.evaluate(s => openDet({ ...(LL.find(b => b.sci === s) || POOL.find(b => b.sci === s)) }), sci); await p.waitForTimeout(450); };
const entry = (p, i = 0) => p.evaluate(i => JSON.parse(JSON.stringify(LL[i])), i);
const edit = (p, h) => p.click(`#dp-cta .sh-item[data-h="${h}"] [data-sh=edit]`);

if (!ONLY_SHOTS) {
  // 1. editing one old sighting
  let p = await open({ ll: [two()] });
  const before = await entry(p);
  await detail(p, 'Erithacus rubecula');
  const box = await p.locator('#dp-cta [data-sh=edit]').first().boundingBox(), box2 = await p.locator('#dp-cta [data-sh=remove]').first().boundingBox();
  R.tapTargets = [box, box2].every(b => b.width >= 44 && b.height >= 44);
  await edit(p, 0);
  const inp = p.locator('.sh-edit .pp-in'), done = p.locator('.sh-done');
  R.hereRowFirst = /Use where I am now/.test(await p.locator('.sh-edit .pp-row').first().innerText());
  await inp.pressSequentially('hyde', { delay: 40 });
  await p.waitForSelector('.sh-edit .pp-row[data-i="1"]');
  const first = await p.locator('.sh-edit .pp-row[data-i="0"]').innerText();
  R.suggestions = first.split('\n')[0] === 'Hyde Park' && /Westminster, Greater London, England, United Kingdom/.test(first);
  R.debouncedOnce = p.calls.photon.length === 1 && /limit=6/.test(p.calls.photon[0]) && /lat=1\.0&lon=1\.0/.test(p.calls.photon[0]) && p.calls.nom.length === 0;
  R.doneNeedsPick = await done.isDisabled();
  R.nothingSavedTyping = JSON.stringify(await entry(p)) === JSON.stringify(before);
  await p.click('.sh-edit .pp-row[data-i="0"]');
  R.doneAfterPick = await done.isEnabled();
  await p.click('.sh-cancel');
  R.cancelChangesNothing = JSON.stringify(await entry(p)) === JSON.stringify(before);
  await edit(p, 0); await inp.fill('hyde'); await p.click('.sh-edit .pp-row[data-i="0"]');
  await p.evaluate(() => closeDet());
  R.closeSheetChangesNothing = JSON.stringify(await entry(p)) === JSON.stringify(before);
  await detail(p, 'Erithacus rubecula'); await edit(p, 0); await inp.fill('hyde'); await p.click('.sh-edit .pp-row[data-i="0"]'); 
  await inp.fill('hyde x'); R.retypingDisablesDone = (await p.waitForTimeout(50), await done.isDisabled());
  await inp.fill('hyde'); await p.click('.sh-edit .pp-row[data-i="0"]'); await done.click(); await p.waitForTimeout(400);
  let e = await entry(p);
  R.pickUpdatesOnlyThatOne = e.history[0].city === 'Hyde Park, Westminster, United Kingdom' && e.history[0].lat === 51.507 && e.history[0].lng === -0.162 && e.history[0].isoSubdivision === 'GB-Greater London' && e.history[0].date === '2026-05-01'
    && JSON.stringify(e.history[1]) === JSON.stringify(before.history[1]) && e.city === 'New place' && e.lat === 2;
  R.toast = /Place updated/.test(await p.evaluate(() => document.body.innerText));
  // latest one → the bird's own place follows; Enter picks the first suggestion
  await edit(p, 1); await inp.fill('hyde'); await inp.press('Enter'); await p.waitForTimeout(500);
  R.enterPicksFirst = (await inp.inputValue()).startsWith('Hyde Park, Westminster') && await done.isEnabled();
  await done.click(); await p.waitForTimeout(400); e = await entry(p);
  R.latestUpdatesBird = e.city.startsWith('Hyde Park') && e.lat === 51.507 && e.isoSubdivision === 'GB-Greater London';
  // 2. the _editingLocation regression: next new bird uses the app's place
  await p.evaluate(() => closeDet()); await detail(p, 'Turdus merula'); await p.evaluate(() => logBird()); await p.waitForTimeout(200);
  const nw = await p.evaluate(() => LL.find(b => b.sci === 'Turdus merula'));
  R.newBirdUsesAppPlace = nw.city === 'Kuala Lumpur' && nw.history[0].lat === 3.139 && nw.isoSubdivision === 'MY-14';

  // 3. the log form's Change is for that sighting only
  p = await open(); await detail(p, 'Turdus merula');
  await p.click('#log-place-btn'); await p.locator('#log-place-picker .pp-in').fill('hyde'); await p.click('#log-place-picker .pp-row[data-i="0"]');
  await p.waitForTimeout(200); await p.evaluate(() => logBird()); await p.waitForTimeout(300); e = await entry(p);
  R.logChangeOnlySighting = e.city.startsWith('Hyde Park') && e.history[0].isoSubdivision === 'GB-Greater London' && await p.evaluate(() => loc.label) === 'Kuala Lumpur';
  await p.evaluate(() => { closeLogged?.(); }); await detail(p, 'Passer domesticus');
  // v106: a hand-picked place is remembered for the next bird (2 hours), shown as "At: …"; the app's own place stays
  R.pickedPlaceRememberedAppUnmoved = (await p.locator('#log-place').innerText()).startsWith('Hyde Park') && /^At:/.test(await p.locator('#log-place-lbl').innerText())
    && await p.evaluate(() => loc.label) === 'Kuala Lumpur';
  // 4. header box: Enter moves the app to the typed place, not the old one
  await p.evaluate(() => { closeDet(); openLoc(); }); await p.locator('#loc-in').fill('hyde'); await p.locator('#loc-in').press('Enter'); await p.waitForTimeout(700);
  R.headerEnter = await p.evaluate(() => loc.label.startsWith('Hyde Park') && loc.lat === 51.507 && loc.subdivisionCode === 'GB-Greater London');

  // removing a bird really clears it from the detail sheet (window.LL used to keep the old list)
  R.listNeverStale = await p.evaluate(() => { LL = LL.filter(() => false); return window.LL === LL && window.LL.length === 0; });

  // 5. offline / failed search, no-history entries, escaping
  p = await open({ ll: [bird('Erithacus rubecula', { date: '2026-05-02', city: 'Old', lat: 1, lng: 1 })] });
  await detail(p, 'Erithacus rubecula'); p.down = true; await edit(p, 0); await inpOf(p).fill('hyde'); await p.waitForSelector('.pp-note');
  R.offlineCalm = await p.locator('.pp-note').innerText() === "Place search needs a connection. This sighting hasn't changed." && await p.locator('.sh-done').isDisabled() && (await entry(p)).city === 'Old';
  p.down = false; await inpOf(p).fill('evil'); await p.waitForSelector('.pp-row[data-i="0"]'); await p.click('.pp-row[data-i="0"]'); await p.click('.sh-done'); await p.waitForTimeout(400);
  e = await entry(p);
  R.noHistoryEditable = e.history?.length === 1 && e.history[0].lat === 51 && e.history[0].date === '2026-05-02';
  R.escaped = !(await p.evaluate(() => window.__xss)) && await p.locator('#dp-cta img').count() === 0;

  // 6. "Use where I am now" without GPS falls back to the app's place
  await edit(p, 0); await p.click('.sh-edit .pp-here'); await p.waitForTimeout(400); await p.click('.sh-done'); await p.waitForTimeout(400); e = await entry(p);
  R.useHere = e.history[0].city === 'Kuala Lumpur' && e.history[0].lat === 3.139;

  // 7. dates are the person's own day
  p = await open({ tz: 'Asia/Kuala_Lumpur', now: '2026-12-09T23:00:00Z' }); // 07:00 on the 10th
  await detail(p, 'Turdus merula'); R.dateMax = await p.locator('#log-date-pick').getAttribute('max') === '2026-12-10';
  await p.evaluate(() => logBird()); e = await entry(p); R.localDay = e.date === '2026-12-10' && e.history[0].date === '2026-12-10';
  p = await open({ tz: 'America/New_York', ll: [two()] }); await detail(p, 'Erithacus rubecula');
  R.historyDayNY = /2 May 2026/.test(await p.locator('#dp-cta .sh-date').first().innerText());
}
function inpOf(p) { return p.locator('.sh-edit .pp-in'); }

// 8. walk every screen: nothing under 12px, fields 16px, nothing wider than the phone
const small = () => {
  const out = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && e.checkVisibility?.({ checkOpacity: true }) !== false; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode.textContent.trim(), e = w.currentNode.parentElement; if (!t || !e || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || e.closest('#milestone-card,#share-card,.leaflet-control-attribution') || !vis(e)) continue;
    const px = parseFloat(getComputedStyle(e).fontSize), credit = /^(©|Photo)/.test(t); if (px < (credit ? 11 : 12)) out.push(`${px}px ${e.className || e.id || e.tagName}: ${t.slice(0, 30)}`); }
  document.querySelectorAll('input:not([type=file]):not([type=checkbox]),select,textarea').forEach(e => { const px = parseFloat(getComputedStyle(e).fontSize); if (px < 16) out.push(`field ${px}px ${e.id || e.className}`); });
  const W = innerWidth; document.querySelectorAll('button,.toast-inner,.nlabel,.nbtn-lbl,.ps-l,.stat-lbl,.ll-stat-l').forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect();
    let n = e.parentElement, scrolls = false; while (n) { if (/auto|scroll/.test(getComputedStyle(n).overflowX) && n.scrollWidth > n.clientWidth + 2) scrolls = true; n = n.parentElement; }
    if (!scrolls && r.left < W && (r.right > W + 1 || r.left < -1)) out.push(`off-screen ${e.className}: ${e.textContent.trim().slice(0, 24)}`); });
  return out;
};
const bad = [];
for (const width of [390, 375, 430]) {
  const p = await open({ width, ll: [two(), bird('Turdus merula', { name: 'Common Blackbird', date: '2026-04-01', city: 'Kuala Lumpur', lat: 3.1, lng: 101.6 }), bird('Passer domesticus', { name: 'House Sparrow', date: '2026-04-03', city: 'Kuala Lumpur', lat: 3.1, lng: 101.6 })] });
  const check = async n => { await p.waitForTimeout(450); if (!ONLY_SHOTS) (await p.evaluate(small)).forEach(x => bad.push(`${width} ${n}: ${x}`)); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}-${width}.png` }); };
  await check('discover');
  await p.evaluate(() => { document.querySelector('.filter-sect-lbl')?.scrollIntoView(); }); await check('describe');
  for (const [tab, n] of [['lifelist', 'my-birds'], ['achievements', 'reflections'], ['profile', 'profile']]) { await p.evaluate(t => { go(t); }, tab); await check(n); }
  await p.evaluate(() => openRegionsModal()); await check('regions'); await p.evaluate(() => document.querySelectorAll('.overlay.open').forEach(e => e.classList.remove('open'))); await p.evaluate(() => openEbirdImport()); await check('ebird'); await p.evaluate(() => closeEbirdImport()); await p.evaluate(() => document.querySelectorAll('.overlay.open').forEach(e => e.classList.remove('open')));
  await p.evaluate(() => openDet({ ...LL[0] })); await p.waitForTimeout(400);
  if (!ONLY_SHOTS) { await edit(p, 1); await p.locator('.sh-edit .pp-in').fill('hyde'); await p.waitForSelector('.pp-row[data-i="0"]'); } else await p.evaluate(() => document.querySelector('#dp-cta [title="Edit"]')?.click());
  await p.evaluate(() => document.querySelector('.sh-lbl')?.scrollIntoView({ block: 'start' })); await check('edit-sighting');
  await p.evaluate(() => { closeDet(); openDet({ ...POOL.find(b => b.sci === 'Corvus corone') }); }); await check('log-form');
  await p.context().close();
}
if (!ONLY_SHOTS) { R.readableText = bad.length === 0; R.noErrors = errs.length === 0; }
await browser.close();
console.log(JSON.stringify(R, null, 1)); [...new Set(bad)].forEach(x => console.log('  ', x)); errs.forEach(x => console.log('ERR', x));
process.exit(Object.values(R).every(Boolean) ? 0 : 1);
