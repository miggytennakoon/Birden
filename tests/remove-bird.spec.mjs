// v93: removing a bird sticks, on the phone and in the account.
//   python3 -m http.server 8777 & node tests/remove-bird.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const T = 'Parus major';
const row = (id, d, sci = T, name = 'Great Tit') => ({ id, user_id: 'u-a', bird_name: name, bird_sci: sci, logged_at: d });
// Three sightings. The third was saved with a real time: 3 Nov in UTC, already 4 Nov in Kuala Lumpur.
const ROWS = [row(1, '2026-10-01T00:00:00+00:00'), row(2, '2026-10-20T00:00:00+00:00'), row(3, '2026-11-03T22:30:00+00:00'), row(9, '2026-10-02T00:00:00+00:00', 'Erithacus rubecula', 'European Robin')];
const PRIV = [{ user_id: 'u-a', bird_key: 'parus major', day: '', sub_location: null, note: 'By the feeder' }, { user_id: 'u-a', bird_key: 'parus major', day: '2026-10-20', sub_location: 'Back gate', note: null }];
const tit = (days, extra = {}) => ({ name: 'Great Tit', sci: T, date: days[days.length - 1], count: days.length, rarity: 'common', history: days.map(date => ({ date })), ...extra });

async function open({ signedIn = true, ll = [], rows = ROWS, priv = PRIV, tz = 'Asia/Kuala_Lumpur' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 800 }, timezoneId: tz, serviceWorkers: 'block', hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.stack || e)));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([signedIn, ll, rows, priv]) => {
    window.__keepDb = true; window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: rows, sighting_private: priv };
    if (localStorage.getItem('__seeded')) return; localStorage.setItem('__seeded', '1');
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_swipe_hint: '1', birden_invite_v1: '{"shown":"2026-01-01","reminded":"2026-01-02"}', birden_ll: JSON.stringify(ll) }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (signedIn) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } }));
  }, [signedIn, ll, rows, priv]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(900);
  return p;
}
const has = p => p.evaluate(s => LL.some(b => b.sci === s), T);
const days = p => p.evaluate(s => (LL.find(b => b.sci === s)?.history || []).map(h => h.date).sort().join(), T);
const inAccount = p => p.evaluate(s => __db.sightings.filter(r => r.bird_sci === s).map(r => r.logged_at.slice(0, 10)).sort().join(), T);
const marks = p => p.evaluate(() => JSON.parse(localStorage.getItem('birden_cloud_stale') || '[]').length);
const reload = async p => { await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1000); };
const hide = (p, state = 'hidden') => p.evaluate(s => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }, state);
const ask = async (p, how) => { // open the confirm sheet the way a person would
  await p.evaluate(() => go('lifelist')); await p.waitForTimeout(200);
  if (how === 'grid') { await p.evaluate(() => [...document.querySelectorAll('.ll-vt-btn,button')].find(b => b.textContent.trim() === 'Grid').click()); await p.click(`.gc-del[data-key="${T}"]`); }
  else await p.evaluate(() => { // a full swipe on the card
    const el = [...document.querySelectorAll('#ll-cards .bcard')].find(c => /Great Tit/.test(c.textContent)), inner = [el, el.parentElement, ...el.querySelectorAll('*')].find(e => /inner/.test(e.className)) || el;
    const t = (type, x) => inner.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: inner, clientX: x, clientY: 300 })], changedTouches: [new Touch({ identifier: 1, target: inner, clientX: x, clientY: 300 })] }));
    t('touchstart', 340); t('touchmove', 200); t('touchmove', 40); t('touchend', 40);
  });
  await p.waitForTimeout(150);
};
const remove = async (p, how) => { await ask(p, how); await p.click('#bconfirm-yes'); await p.waitForTimeout(150); };

// 1. Swipe, wait out the undo, reload: gone from the phone and the account, the odd-timed row too.
let p = await open();
R.startsWithThree = (await days(p)).split(',').length === 3;
await ask(p); R.swipeOnlyAsks = await has(p) && await p.locator('#bconfirm').isVisible();
await p.click('#bconfirm-yes'); await p.waitForTimeout(1000);
R.accountWaitsForUndo = (await inAccount(p)).split(',').length === 3;
await p.waitForTimeout(6000);
R.swipeClearsAccount = await inAccount(p) === '';
await reload(p); R.swipeSticks = !(await has(p)) && await inAccount(p) === '' && await marks(p) === 0;
R.otherBirdsStay = await p.evaluate(() => LL.length === 1 && __db.sightings.length === 1);
R.noteLeavesToo = await p.evaluate(() => __db.sighting_private.length === 0);
// …and logging it again starts fresh
await p.evaluate(s => { curBird = { ...POOL.find(b => b.sci === s) }; logBird(); }, T); await p.waitForTimeout(400); await reload(p);
R.loggedAgainUploads = (await days(p)).split(',').length === 1 && (await inAccount(p)).split(',').length === 1 && await p.evaluate(s => !LL.find(b => b.sci === s).note, T);
await p.context().close();

// 2. Leave the app within 2 seconds: final.
p = await open(); await remove(p); await hide(p);
R.savedAtOnce = await p.evaluate(s => !JSON.parse(localStorage.birden_ll).some(b => b.sci === s), T) && !(await p.locator('#undo-bar.show').count());
await reload(p); R.leavingSticks = !(await has(p)) && await inAccount(p) === '';
await p.context().close();
// Closing the page outright, straight after confirming
p = await open(); await remove(p, 'grid'); await reload(p);
R.gridAndClosingSticks = !(await has(p)) && await inAccount(p) === '';
await p.context().close();

// 3. Signed out, then sign in.
p = await open({ signedIn: false, ll: [tit(['2026-10-01'])] }); await remove(p); await p.waitForTimeout(6300);
R.signedOutRemembered = await marks(p) === 1 && (await inAccount(p)).split(',').length === 3;
await p.evaluate(async () => { document.getElementById('login-username').value = 'a'; document.getElementById('login-password').value = 'test-only-1'; await doSignIn(); }); await p.waitForTimeout(500);
R.signInApplies = !(await has(p)) && await inAccount(p) === '' && await marks(p) === 0 && await p.evaluate(() => LL.length === 1);
await reload(p); R.signInSticks = !(await has(p)) && await inAccount(p) === '';
await p.context().close();

// 4. Undo: back with its note and history; the account never changed.
p = await open();
const snap = p => p.evaluate(s => JSON.stringify(LL.find(b => b.sci === s)), T), acc = p => p.evaluate(() => JSON.stringify([__db.sightings, __db.sighting_private]));
const before = await snap(p), accBefore = await acc(p);
await remove(p); const gone = !(await has(p)); await p.waitForTimeout(2500); await p.click('#undo-btn'); await p.waitForTimeout(200);
R.undoRestores = gone && await snap(p) === before && /By the feeder/.test(before) && /Back gate/.test(before);
await p.waitForTimeout(4500); R.undoLeavesAccount = await acc(p) === accBefore && await marks(p) === 0;
await reload(p); R.undoSurvivesReload = await snap(p) === before;

// 5. One sighting of three, by the bin: two stay. The bin on the odd-timed one takes its row.
await p.evaluate(s => openDet(LL.find(b => b.sci === s)), T); await p.waitForTimeout(500);
const bin = p.locator('#dp-cta [data-sh=remove]'); R.threeBins = await bin.count() === 3;
await p.evaluate(s => { const i = LL.find(b => b.sci === s).history.findIndex(h => h.date === '2026-11-03'); document.querySelector(`#dp-cta .sh-item[data-h="${i}"] [data-sh=remove]`).click(); }, T);
await p.click('#bconfirm-yes'); await p.waitForTimeout(6500); await reload(p);
R.oneSightingGone = await days(p) === '2026-10-01,2026-10-20' && await inAccount(p) === '2026-10-01,2026-10-20';
await p.context().close();
// The same, when this phone knows that sighting by its local day
p = await open({ signedIn: false, ll: [tit(['2026-10-01', '2026-11-04'])], priv: [] });
await p.evaluate(s => openDet(LL.find(b => b.sci === s)), T); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector('#dp-cta .sh-item[data-h="1"] [data-sh=remove]').click()); await p.click('#bconfirm-yes'); await hide(p); await hide(p, 'visible');
await p.evaluate(async () => { document.getElementById('login-username').value = 'a'; document.getElementById('login-password').value = 'test-only-1'; await doSignIn(); }); await p.waitForTimeout(400);
R.localDayMatches = await days(p) === '2026-10-01,2026-10-20' && await inAccount(p) === '2026-10-01,2026-10-20';
await p.context().close();
// West of UTC, a plain date must not take the next day's sighting with it
p = await open({ tz: 'America/New_York', rows: [row(1, '2026-10-01T00:00:00+00:00'), row(2, '2026-10-02T00:00:00+00:00')], priv: [] });
await p.evaluate(s => { _markCloudStale(LL.find(b => b.sci === s), '2026-10-01', {}); }, T);
R.neighbourDaySafe = await p.evaluate(() => { const m = _staleMatcher(_staleGet()); return __db.sightings.map(m).join() === 'true,false'; });
await p.context().close();

// 6. The account can't be reached: one calm line, the marker stays, and it goes through later.
p = await open(); await p.evaluate(() => { window.__t = []; const t = toast; window.toast = m => { __t.push(m); t(m); }; __fail['sightings:delete'] = 1; });
await remove(p); await hide(p); await hide(p, 'visible'); await p.waitForTimeout(5200);
const line = "Couldn't update your account just now. This bird stays removed on this phone.";
await p.evaluate(() => syncSightingsToCloud()); await p.waitForTimeout(200);
R.saysSoOnce = await p.evaluate(l => __t.filter(m => m === l).length, line) === 1 && await marks(p) === 1 && !(await has(p));
await p.evaluate(() => pullSightingsFromCloud()); R.notPulledBackMeanwhile = !(await has(p));
await p.evaluate(() => { delete __fail['sightings:delete']; window.dispatchEvent(new Event('online')); }); await p.waitForTimeout(600);
R.onlineFinishes = await inAccount(p) === '' && await marks(p) === 0;
await p.context().close();
// Offline: nothing said. Logged again before reconnecting: the new sighting only.
p = await open(); await p.context().setOffline(true); await p.evaluate(() => { window.__t = []; const t = toast; window.toast = m => { __t.push(m); t(m); }; });
await remove(p); await hide(p); await hide(p, 'visible'); await p.waitForTimeout(300);
await p.evaluate(s => { curBird = { ...POOL.find(b => b.sci === s) }; logBird(); }, T); const today = await days(p); await p.waitForTimeout(4200);
R.offlineIsQuiet = await p.evaluate(() => !__t.some(m => /Couldn't update/.test(m))) && (await inAccount(p)).split(',').length === 3;
await p.context().setOffline(false); await p.waitForTimeout(900);
R.againOfflineThenOnline = await inAccount(p) === today && await marks(p) === 0;
await reload(p); R.oldOnesStayGone = await days(p) === today;
await p.context().close();

// 7. A read already on its way when the bird is removed can't bring it back.
p = await open(); await p.evaluate(() => { const real = _cloudRows; let first = true; window._cloudRows = async c => { const r = await real(c); if (first) { first = false; await new Promise(ok => { window.__deliver = ok; }); } return r; }; window.__pull = pullSightingsFromCloud(); });
await remove(p); await hide(p); await p.waitForTimeout(400);
R.slowReadIsReal = await inAccount(p) === '' && await marks(p) === 0; // cleared while the old rows are still on their way
await p.evaluate(async () => { __deliver(); await __pull; }); await p.waitForTimeout(300);
R.slowReadIgnored = !(await has(p)) && await inAccount(p) === '';
await p.context().close();

// 8. No other way out of the list: every remove button leads to the same sheet.
p = await open({ signedIn: false, ll: [tit(['2026-10-01'])] });
await p.evaluate(s => openDet(LL.find(b => b.sci === s)), T); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector('#dp-cta [data-sh=remove]').click()); await p.waitForTimeout(150);
R.lastSightingAsks = await has(p) && /Remove Great Tit\?/.test(await p.locator('#bconfirm').innerText());
await p.context().close();

R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ REMOVE BIRD PASSED' : '\n❌ REMOVE BIRD FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
