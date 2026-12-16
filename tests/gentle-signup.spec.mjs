// v89: accounts are optional. One invitation, one reminder at most, and a safe merge.
//   python3 -m http.server 8777 & node tests/gentle-signup.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const DAY = 86400000;
const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const R = {}, errs = [];
  const open = async (init, arg) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 800 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e)));
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
      return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
    await page.addInitScript(() => { localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_nudge_asked', '1'); // v91: the reminder question is tested in feel-notify
      const real = Date.now.bind(Date), RD = Date; const skew = () => +(localStorage.getItem('test_skew') || 0);
      window.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(real() + skew()); } static now() { return real() + skew(); } }; });
    if (init) await page.addInitScript(init, arg);
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(500);
    return page;
  };
  const log = (p, i, sci) => p.evaluate(([i, sci]) => { curBird = sci ? { ...POOL.find(b => b.sci === sci) } : { ...POOL[i] }; logBird(); }, [i, sci]);
  const settle = p => p.evaluate(async () => { // close whatever celebrates, like a person would
    for (let k = 0; k < 6; k++) { await new Promise(r => setTimeout(r, 150)); closeFirstModal(); closeLogged(); document.getElementById('levelup-modal').style.display = 'none'; } });
  const shown = p => p.evaluate(() => document.getElementById('invite-sheet').classList.contains('open'));
  const total = p => p.evaluate(() => LL.length);

  // 1. First bird: the celebration is never interrupted; then one invitation; never on reload.
  let p = await open();
  await log(p, 0); await p.waitForTimeout(2600);
  R.celebrationNotInterrupted = await p.evaluate(() => document.getElementById('first-modal').classList.contains('open')) && !(await shown(p));
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/first.png' });
  await settle(p); await p.waitForTimeout(900);
  R.inviteAfterFirstBird = await shown(p);
  const text = await p.locator('#invite-sheet').innerText();
  R.inviteWording = /Keep your birds safe/.test(text) && /Your list lives on this phone for now\. A free account keeps it safe if you change phones, and lets you see it on the web too\. Username only, no email needed\./.test(text.replace(/\s+/g, ' '));
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/invite.png' });
  await p.click('#invite-no');
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(2500);
  R.notOnReload = !(await shown(p));

  // 2. Not now → nothing up to 9 birds, even after 14 days. 10 birds alone isn't enough either.
  let quiet = true;
  for (let i = 1; i < 9; i++) { await log(p, i); await settle(p); }
  await p.evaluate(d => localStorage.setItem('test_skew', d), 15 * DAY);
  await p.evaluate(() => { curBird = LL[0]; addSighting(); }); await p.waitForTimeout(2500);
  R.nineBirdsNoReminder = (await total(p)) === 9 && !(await shown(p));
  await p.evaluate(() => localStorage.setItem('test_skew', 0));
  await log(p, 9); await settle(p); await p.waitForTimeout(2200);
  R.tenBirdsTooSoon = (await total(p)) === 10 && !(await shown(p));
  await p.evaluate(d => localStorage.setItem('test_skew', d), 14 * DAY + 60000);
  await log(p, 10); await settle(p); await p.waitForTimeout(2200);
  R.reminderOnce = await shown(p) && /You've logged 11 birds so far\./.test(await p.locator('#invite-sheet').innerText());
  await p.click('#invite-no');
  await p.evaluate(d => localStorage.setItem('test_skew', d), 400 * DAY);
  await log(p, 11); await settle(p); await p.waitForTimeout(2200);
  R.neverAgain = !(await shown(p));
  R.loggingWorksSignedOut = (await total(p)) === 12 && await p.evaluate(() => JSON.parse(localStorage.getItem('birden_ll')).length === 12 && !sbUser && !__net.some(n => n.op === 'insert'));

  // 3. The quiet routes.
  await p.evaluate(() => go('lifelist')); R.myBirdsLine = await p.locator('#ll-account-line').isVisible();
  await p.evaluate(() => go('profile')); await p.click('#prof-invite');
  R.profileLineOpensSignup = await p.locator('#auth-view-signup').isVisible();

  // 4. Create an account: everything moves up, once, with calm progress.
  await p.evaluate(() => { const b = LL[0]; b.note = 'By the pond'; b.history[0].subLocation = 'North hide';
    b.history.push({ ...b.history[0] }); // same bird, same day = one sighting
    b.history.push({ date: '2024-05-01', city: 'Kandy', isoSubdivision: 'LK-2', subdivisionLabel: 'Central', lat: 7.29, lng: 80.63 });
    window.__toasts = []; const t = toast; window.toast = (m, h) => { __toasts.push(m); return t(m, h); }; });
  await p.fill('#signup-username', 'wren_test'); await p.fill('#signup-password', 'test-pass-1'); await p.fill('#signup-password2', 'test-pass-1');
  await p.click('#signup-btn'); await p.waitForTimeout(2500);
  const up = await p.evaluate(() => { const S = __db.sightings, keys = S.map(s => s.bird_sci + '|' + s.logged_at.slice(0, 10)); const want = new Set(LL.flatMap(b => b.history.map(h => b.sci + '|' + h.date)));
    return { n: S.length, uniq: new Set(keys).size, want: want.size, old: S.find(s => s.logged_at.startsWith('2024-05-01')), leak: S.some(s => s.notes || s.sub_location || /pond|North hide/.test(JSON.stringify(s))), priv: __db.sighting_private, toasts: __toasts, local: LL.length, count: __db.profiles[0]?.life_list_count }; });
  R.allUploadedNoDuplicates = up.n === up.want && up.uniq === up.n && up.local === 12 && up.count === 12;
  R.historyAndRegionKept = up.old?.location_name === 'Kandy' && up.old?.iso_subdivision === 'LK-2';
  R.notesOnlyInPrivateTable = !up.leak && up.priv.some(r => r.note === 'By the pond') && up.priv.some(r => r.sub_location === 'North hide');
  R.calmProgress = up.toasts[0] === 'Moving your 12 birds to your account…' && up.toasts.at(-1) === 'All your birds are safe now.';
  await p.evaluate(async () => { await Promise.all([syncSightingsToCloud(), loadProfile(), syncSightingsToCloud()]); });
  R.resyncAddsNothing = (await p.evaluate(() => __db.sightings.length)) === up.n;
  // A backdated new bird uploads on its own day, once.
  await p.evaluate(() => { localStorage.setItem('test_skew', 0); curBird = { ...POOL[20] }; openDet(curBird); }); await p.waitForTimeout(300);
  await p.evaluate(async () => { document.getElementById('log-date-pick').value = '2025-01-02'; logBird(); await new Promise(r => setTimeout(r, 400)); await syncSightingsToCloud(); });
  R.backdatedOnce = await p.evaluate(() => { const r = __db.sightings.filter(s => s.bird_sci === POOL[20].sci); return r.length === 1 && r[0].logged_at.startsWith('2025-01-02'); });
  await settle(p); await p.waitForTimeout(2000);
  R.signedInNeverShown = !(await shown(p));
  await p.context().close();

  // 5. Sign in to an account that already has birds (over 1000 rows): union, no duplicates, nothing local lost.
  p = await open(() => {
    const row = (sci, name, d, id) => ({ id, user_id: 'u-robin_test', bird_sci: sci, bird_name: name, logged_at: d + 'T00:00:00+00:00', location_name: 'Cloud town' });
    const S = [row('Erithacus rubecula', 'European Robin', '2025-03-01', 1), row('Erithacus rubecula', 'European Robin', '2025-03-02', 2), row('Pica pica', 'Eurasian Magpie', '2025-03-03', 3)];
    for (let i = 0; i < 1100; i++) S.push(row('Corvus corone', 'Carrion Crow', new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10), 10 + i));
    window.__seedDb = { profiles: [{ id: 'u-robin_test', username: 'robin_test' }], sightings: S, sighting_private: [] };
    const h = (date, city) => ({ date, city });
    localStorage.setItem('birden_ll', JSON.stringify([
      { name: 'European Robin', sci: 'Erithacus rubecula', date: '2025-03-04', city: 'Home', count: 2, history: [h('2025-03-02', 'Home'), h('2025-03-04', 'Home')], note: 'mine' },
      { name: 'Carrion Crow', sci: 'Corvus corone', date: '2022-12-31', city: 'Home', count: 1 }, // row 1,096+: beyond the first page
      { name: 'Mystery Gull', sci: '', date: '2025-05-05', city: 'Home', count: 1, history: [h('2025-05-05', 'Home')] }]));
  });
  const signIn = async () => { await p.evaluate(() => openAuth()); await p.fill('#login-username', 'robin_test'); await p.fill('#login-password', 'test-pass-1'); await p.click('#login-btn'); await p.waitForTimeout(2500); };
  await signIn();
  const m = await p.evaluate(() => { const g = s => LL.find(b => b.sci === s), robin = g('Erithacus rubecula'); return { robin: robin.history.map(h => h.date).sort().join(), robinHome: robin.history.some(h => h.date === '2025-03-02' && h.city === 'Home'), note: robin.note, crow: g('Corvus corone').history.length, magpie: !!g('Pica pica'), gull: LL.some(b => b.name === 'Mystery Gull'), cloud: __db.sightings.length, uniq: new Set(__db.sightings.map(s => (s.bird_sci || s.bird_name) + s.logged_at.slice(0, 10))).size }; });
  R.mergeUnion = m.robin === '2025-03-01,2025-03-02,2025-03-04' && m.robinHome && m.note === 'mine' && m.magpie && m.gull && m.crow === 1100;
  R.mergeNoDuplicates = m.cloud === 1105 && m.uniq === m.cloud; // 1103 + robin 03-04 + gull
  // Can't read the account → upload nothing rather than duplicate, and keep everything local.
  // v90: editing a sighting's day replaces its row in the account, and the old day never comes back
  const ed = await p.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms)), b = LL.find(x => x.sci === 'Erithacus rubecula'), i = b.history.findIndex(h => h.date === '2025-03-02'), n = __db.sightings.length, days = b.history.length;
    openDet({ ...b }); await w(300); const row = document.querySelector(`#dp-cta .sh-item[data-h="${i}"]`); openSightingEdit(b.sci, i, row);
    const d = row.querySelector('.sh-date-in'); d.value = '2025-03-09'; d.dispatchEvent(new Event('input')); row.querySelector('.sh-done').click(); await w(900);
    await loadProfile(); await syncSightingsToCloud(); closeDet();
    const rows = __db.sightings.filter(s => s.bird_sci === b.sci).map(s => s.logged_at.slice(0, 10)), hs = LL.find(x => x.sci === b.sci).history;
    return { same: __db.sightings.length === n && hs.length === days, cloud: rows.includes('2025-03-09') && !rows.includes('2025-03-02'), phone: !hs.some(h => h.date === '2025-03-02'), stale: localStorage.getItem('birden_cloud_stale') };
  });
  R.editReplacesCloudRow = ed.same && ed.cloud && ed.phone && ed.stale === '[]'; if (!R.editReplacesCloudRow) console.log(ed);
  const f = await p.evaluate(async () => { const before = __db.sightings.length, ll = LL.length; __fail['sightings:select'] = 1; const ok = await syncSightingsToCloud(); const ok2 = await loadProfile(); delete __fail['sightings:select']; return { ok, ok2, same: __db.sightings.length === before && LL.length === ll }; });
  R.readFailureIsSafe = f.ok === false && f.ok2 === false && f.same;
  // Private table missing (migration not run): birds still sync.
  R.worksWithoutPrivateTable = await p.evaluate(async () => { delete __db.sighting_private; return await syncSightingsToCloud(); });
  // Failed move never claims success.
  await p.evaluate(async () => { await doSignOut(); __fail['sightings:insert'] = 1; LL[0].history.push({ date: '2023-03-03', city: 'x' }); });
  await signIn();
  R.failureIsHonest = /still here on this phone/.test(await p.locator('#toast-msg').textContent());

  // 6. Onboarding never asks for an account and always offers Skip.
  R.onboardingNoSignin = await p.evaluate(() => !/sign in|account/i.test(document.getElementById('onboarding').textContent) && document.querySelectorAll('#onboarding .ob-skip').length >= 2);
  R.noPageErrors = errs.length === 0;
  console.log(JSON.stringify({ R, errs, up: { ...up, priv: up.priv.length }, m, f }, null, 1));
  const pass = Object.values(R).every(Boolean);
  console.log(pass ? '\n✅ GENTLE SIGNUP PASSED' : '\n❌ GENTLE SIGNUP FAILED: ' + Object.keys(R).filter(k => !R[k]));
  await browser.close(); process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
