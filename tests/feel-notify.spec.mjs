// v89: haptics vocabulary, calm repeat confirmation. v91: one daily reminder at a chosen time.
//   python3 -m http.server 8777 & node tests/feel-notify.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const R = {}, errs = [], warns = [];
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 800 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.stack || e)));
    page.on('console', m => { if (m.type() === 'warning' && /haptics unavailable/.test(m.text())) warns.push(m.text()); });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('sunrise-sunset.org')) { const d = new Date(), at = (h, m) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m)).toISOString();
        return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 'OK', results: { sunrise: at(7, 2), sunset: at(17, 30) } }) }); }
      return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
    await page.addInitScript((o) => {
      localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_prof_settings_open', '1'); localStorage.setItem('birden_ob_v', '78');
      localStorage.setItem('birden_invite_v1', '{"shown":"2026-01-01","reminded":"2026-01-02"}');
      if (!o.ask) localStorage.setItem('birden_nudge_asked', '1');
      if (o.oldOptIn) { localStorage.setItem('birden_notif_asked', 'asked'); }
      localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.45, lng: -2.59, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }));
      window.__h = []; window.__ln = { perm: o.perm || 'prompt', asks: 0, sched: [], pend: o.oldOptIn ? { 1001: { id: 1001, schedule: { at: new Date(Date.now() + 864e5) } } } : {} }; window.__app = {};
      const H = {}; for (const m of ['impact', 'selectionStart', 'selectionChanged', 'selectionEnd', 'notification', 'vibrate']) H[m] = async a => { __h.push(a?.style || a?.type || (a?.duration ? m + a.duration : m)); };
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        ...(o.noHaptics ? {} : { Haptics: H }),
        App: { addListener: (n, f) => { __app[n] = f; }, getLaunchUrl: async () => null },
        LocalNotifications: {
          checkPermissions: async () => ({ display: __ln.perm }),
          requestPermissions: async () => { __ln.asks++; __ln.perm = o.deny ? 'denied' : 'granted'; return { display: __ln.perm }; },
          schedule: async ({ notifications }) => { notifications.forEach(n => { __ln.sched.push({ ...n, when: Date.now() }); __ln.pend[n.id] = n; }); },
          cancel: async ({ notifications }) => { notifications.forEach(n => delete __ln.pend[n.id]); },
          getPending: async () => ({ notifications: Object.values(__ln.pend).map(n => ({ id: n.id, title: n.title, schedule: { at: new Date(n.schedule.at).toISOString() } })) }),
        } } };
    }, opts);
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(900);
    return page;
  };
  const hits = p => p.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); return __h.splice(0).join(); });
  const sub = p => p.locator('#set-notif-sub').textContent();

  let p = await open();
  // Haptics
  await p.evaluate(() => { curBird = { ...POOL[0] }; logBird(); });
  R.firstPattern = (await hits(p)) === 'vibrate40,vibrate20';
  await p.evaluate(() => { curBird = { ...POOL[0] }; addSighting(); });
  R.repeatPattern = (await hits(p)) === 'vibrate30';
  // v106: the line sits in the Undo bar, so the sighting can be taken back
  R.calmRepeat = await p.evaluate(() => document.getElementById('undo-txt').textContent === `Another ${POOL[0].name}, noted · 2nd time this month` && document.getElementById('undo-bar').classList.contains('show'));
  R.ordinals = await p.evaluate(() => [1, 2, 3, 4, 11, 12, 13, 21, 22, 111].map(_ordinal).join() === '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,111th');
  R.backdatedNoClaim = await p.evaluate(() => _repeatLine(LL[0], '2020-01-01') === `Another ${POOL[0].name}, noted`);
  await p.evaluate(() => document.querySelector('.chip[data-cat="size"]').click());
  R.chipSilent = (await hits(p)) === '';
  await p.evaluate(() => { closeFirstModal(); go('profile'); });
  // The toast stays centred from its first frame, and fades out instead of vanishing.
  const tw = () => p.evaluate(async () => { const t = document.getElementById('toast'), out = []; toast('Sent two soft taps, a long enough line to wrap on a small phone'); const t0 = performance.now();
    while (performance.now() - t0 < 100) { const r = t.getBoundingClientRect(); out.push(Math.abs(r.left + r.width / 2 - innerWidth / 2)); await new Promise(requestAnimationFrame); } return Math.max(...out); });
  R.toastCentred = await tw() <= 2;
  await p.waitForTimeout(3180); R.toastFades = await p.evaluate(() => document.getElementById('toast').className === 'bye');
  R.toastReplacedMidFade = await tw() <= 2 && await p.evaluate(() => document.getElementById('toast').className === 'show'); await p.waitForTimeout(3600);
  R.toastGone = !(await p.locator('#toast').isVisible());
  await p.click('#set-hap-sw'); await hits(p);
  await p.evaluate(() => { curBird = { ...POOL[1] }; logBird(); addSighting(); tog(document.querySelector('.chip[data-cat="size"]')); });
  R.switchOffSilent = (await hits(p)) === '' && await p.evaluate(() => localStorage.getItem('birden_haptics') === 'off');
  await p.evaluate(() => { closeLogged(); document.getElementById('levelup-modal').style.display = 'none'; go('profile'); });

  // Notifications: one reminder a day, chosen in a small sheet. Nothing asked at launch.
  const ids = p => p.evaluate(() => Object.keys(__ln.pend).map(Number).sort());
  const okSet = p => p.evaluate(() => { const ns = Object.values(__ln.pend); return ns.length > 0 && ns.every(n => { const d = new Date(n.schedule.at); return n.id >= 1101 && n.id <= 1107 && d > new Date() && d.getHours() >= 7 && d.getHours() < 21; }); });
  R.neverAskedAtLaunch = await p.evaluate(() => __ln.asks === 0 && __ln.sched.length === 0);
  R.startsOff = (await sub(p)) === 'Off';
  await p.click('#set-notif-sw'); await p.waitForTimeout(200);
  R.switchOpensPicker = await p.locator('#nudge-sheet').isVisible() && await p.evaluate(() => __ln.asks === 0 && document.querySelector('input[name=nudge-when]:checked').value === 'lunch');
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/reminder-picker.png' });
  await p.click('#nudge-yes'); await p.waitForTimeout(600);
  const exp = await p.evaluate(() => { const n = new Date(), out = []; for (let i = 0; out.length < 7 && i < 8; i++) { const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + i, 12, 30); if (d > n) out.push(d); } return out.filter(d => d.getDay() > 0 && d.getDay() < 6).length; });
  R.weekdaysAt1230 = await p.evaluate(e => { const ns = Object.values(__ln.pend); return __ln.asks === 1 && ns.length === e && ns.every(n => { const d = new Date(n.schedule.at); return d.getHours() === 12 && d.getMinutes() === 30 && d.getDay() > 0 && d.getDay() < 6; }); }, exp) && await okSet(p);
  // v104: every note is whole and short enough for two lines, on any day of the year
  R.notesNeverCut = await p.evaluate(() => {
    const whole = new Set(CURATED_QUOTES.map(q => q.t)), seen = new Set(); let ok = true;
    for (let d = 0; d < 366; d++) for (const i of [0, 1]) { const at = new Date(2027, 0, 1 + d, 15, 0), b = _nudgeBody(at, i); seen.add(_shortNudgeQuote(at)); if (b.length > 72 || b.includes('\u2026')) ok = false; }
    return ok && seen.size >= 10 && [...seen].every(q => whole.has(q));
  });
  R.stored = await p.evaluate(() => localStorage.getItem('birden_nudge') === '{"time":"12:30","weekdays":true}');
  const want = await p.evaluate(() => _whenText(new Date(Math.min(...Object.values(__ln.pend).map(n => +new Date(n.schedule.at))))));
  const desc = await p.evaluate(() => _nudgeDesc(_nudgeCfg()).replace(/^./, c => c.toUpperCase()));
  R.rowShowsNext = (await sub(p)) === `${desc}. Next: ${want}` && await p.locator('#set-notif-cal').isVisible();
  if (process.env.SHOT_DIR) { await p.locator('.set-card').scrollIntoViewIfNeeded(); await p.waitForTimeout(3300); await p.screenshot({ path: process.env.SHOT_DIR + '/settings.png' }); }
  R.noDawnDusk = await p.evaluate(() => !__ln.pend[1001] && !__ln.pend[1002] && !/dawn|dusk/i.test(document.getElementById('p-profile').textContent));
  // Calendar: a weekly 15-minute block on weekdays
  const ics = await p.evaluate(async () => { let got = null; const real = _shareFile; _shareFile = async (n, t) => { got = t; return 'downloaded'; }; await addNudgeToCalendar(); _shareFile = real; return got; });
  R.calendarFile = /RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR/.test(ics) && /DTSTART:\d{8}T123000/.test(ics) && /DURATION:PT15M/.test(ics) && /SUMMARY:A few minutes outside · Birden/.test(ics);
  // Resume: iOS dropped the schedules → put back without asking again.
  await p.evaluate(() => { __ln.pend = {}; __app.appStateChange({ isActive: true }); }); await p.waitForTimeout(500);
  R.rescheduledOnResume = (await ids(p)).length === exp && await p.evaluate(() => __ln.asks === 1);
  // Quiet hours: never 21:00–07:00, whatever is stored or typed.
  R.quietHours = await p.evaluate(async () => { localStorage.setItem('birden_nudge', '{"time":"22:15","weekdays":false}'); const a = await scheduleNudges(); return a.length === 0 && Object.keys(__ln.pend).length === 0; });
  await p.evaluate(() => { openNudgeSheet(); document.getElementById('nudge-t-morning').value = '05:00'; document.querySelector('input[value=morning]').checked = true; });
  await p.click('#nudge-yes'); await p.waitForTimeout(500);
  R.earlyClamped = await p.evaluate(() => JSON.parse(localStorage.getItem('birden_nudge')).time === '07:00') && await okSet(p);
  await p.click('#set-notif-sw'); await p.waitForTimeout(300);
  await p.evaluate(() => __app.appStateChange({ isActive: true })); await p.waitForTimeout(400);
  R.offStaysOff = (await sub(p)) === 'Off' && (await ids(p)).length === 0;
  await p.context().close();

  // Opted in to dawn/dusk before v91 → becomes a morning reminder; the old ones are cancelled.
  p = await open({ perm: 'granted', oldOptIn: true }); await p.waitForTimeout(500);
  R.oldOptInMigrated = await p.evaluate(() => JSON.parse(localStorage.getItem('birden_nudge')).time === '08:30' && !__ln.pend[1001] && __ln.asks === 0) && (await ids(p)).length === 7 && await okSet(p);
  await p.context().close();

  // Asked once, after a first bird (not at launch), and "Not now" sticks.
  p = await open({ ask: true });
  R.notAtLaunch = !(await p.locator('#nudge-sheet').isVisible());
  await p.evaluate(() => { curBird = { ...POOL[0] }; logBird(); });
  for (let k = 0; k < 10; k++) { await p.waitForTimeout(500); await p.evaluate(() => { closeFirstModal(); closeLogged(); document.getElementById('levelup-modal').style.display = 'none'; }); }
  R.askedAfterFirstBird = await p.locator('#nudge-sheet').isVisible();
  await p.click('#nudge-no');
  await p.evaluate(() => { curBird = { ...POOL[1] }; logBird(); }); await p.waitForTimeout(3000);
  await p.evaluate(() => { closeLogged(); }); await p.waitForTimeout(2500);
  R.askedOnlyOnce = !(await p.locator('#nudge-sheet').isVisible()) && await p.evaluate(() => __ln.asks === 0 && localStorage.getItem('birden_nudge') === null);
  await p.context().close();

  // Refused → says so, offers Settings, schedules nothing. Missing haptics plugin → one warning.
  p = await open({ deny: true, noHaptics: true });
  await p.evaluate(() => { curBird = { ...POOL[0] }; logBird(); addSighting(); closeFirstModal(); go('profile'); }); await p.waitForTimeout(700);
  await p.evaluate(() => closeFirstModal());
  await p.click('#set-notif-sw'); await p.waitForTimeout(200); await p.click('#nudge-yes'); await p.waitForTimeout(400);
  R.blockedState = (await sub(p)) === 'Blocked in iOS Settings' && await p.locator('#set-notif-open').isVisible() && await p.evaluate(() => __ln.sched.length === 0);
  R.warnsOnce = warns.length === 1;

  R.noPageErrors = errs.length === 0;
  console.log(JSON.stringify({ R, errs, warns }, null, 1));
  const pass = Object.values(R).every(Boolean);
  console.log(pass ? '\n✅ FEEL + NOTIFY PASSED' : '\n❌ FEEL + NOTIFY FAILED: ' + Object.keys(R).filter(k => !R[k]));
  await browser.close(); process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
