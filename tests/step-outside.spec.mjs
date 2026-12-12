// v91: Step outside (a break that counts without naming a bird), Bird of the Day from what's
// actually about, honest radar errors, human service names, common birds first.
//   python3 -m http.server 8777 & node tests/step-outside.spec.mjs   (SHOTS=docs/screenshots/v91 saves screenshots)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const SHOTS = process.env.SHOTS;
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const NOW = new Date('2026-12-09T12:00:00Z'); // a Wednesday in December, London
const ago = d => { const t = new Date(NOW - d * 864e5); return t.toISOString().slice(0, 10) + ' 09:00'; };
const ob = (sci, com, lat, lng, d, extra = {}) => ({ sciName: sci, comName: com, lat, lng, obsDt: ago(d), locName: 'Hyde Park--The Serpentine', howMany: 1, obsReviewed: false, ...extra });
const WEEK = [ob('Erithacus rubecula', 'European Robin', 51.508, -0.165, 1), ob('Turdus merula', 'Eurasian Blackbird', 51.508, -0.165, 2), ob('Parus major', 'Great Tit', 51.508, -0.165, 2),
  ob('Cyanistes caeruleus', 'Eurasian Blue Tit', 51.508, -0.165, 3), ob('Columba palumbus', 'Common Wood-Pigeon', 51.508, -0.165, 1), ob('Botaurus stellaris', 'Great Bittern', 51.508, -0.165, 1, { obsReviewed: true })];
const MONTH = [...WEEK, ob('Turdus iliacus', 'Redwing', 51.6, -0.3, 20), ob('Anas platyrhynchos', 'Mallard', 51.5, -0.12, 25)];

async function open({ ebird = 'ok', ll = [], seed = {}, onboarding = false, clock = true, width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: 'Europe/London', serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.toasts = [];
  p.on('pageerror', e => errs.push(String(e.stack || e)));
  if (clock) await p.clock.install({ time: NOW });
  await p.route('**/*', r => { // one handler: fulfil eBird, abort everything else that isn't ours
    const u = r.request().url();
    if (u.includes('api.ebird.org') && u.includes('/data/obs/geo/recent')) {
      if (ebird === 'fail') return r.fulfill({ status: 500, body: 'no' });
      if (ebird === 'none') return r.abort();
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(/back=30/.test(u) ? MONTH : WEEK) });
    }
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {});
  });
  await p.addInitScript(([ll, seed, onboarding]) => {
    if (localStorage.getItem('__seeded')) return; localStorage.setItem('__seeded', '1');
    localStorage.setItem('birden_nointro', '1'); if (!onboarding) localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('birden_nudge_asked', '1'); localStorage.setItem('birden_invite_v1', '{"shown":"2026-01-01","reminded":"2026-01-02"}');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.507, lng: -0.128, label: 'London', cc: 'GB' }, locRegion: 'uk' }));
    localStorage.setItem('birden_ll', JSON.stringify(ll));
    Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [ll, seed, onboarding]);
  await p.exposeFunction('__toast', t => p.toasts.push(t));
  await p.addInitScript(() => { const iv = setInterval(() => { if (typeof toast === 'function' && !toast.__w) { const real = toast; window.toast = function (m) { window.__toast(String(m)); return real.apply(this, arguments); }; window.toast.__w = 1; clearInterval(iv); } }, 5); });
  await p.goto(BASE, { waitUntil: 'load' });
  if (clock) await p.clock.runFor(2500); else await p.waitForTimeout(2500);
  return p;
}
const days = p => p.evaluate(() => _daysOutsideSet().size);

// ── Discover top, BOTD from real nearby data, common first, five radar rows
let p = await open();
const top = await p.evaluate(() => ({ botd: window._botdKey, badge: !!document.getElementById('botd-xp-badge'), line: document.getElementById('step-line').textContent,
  order: [...document.querySelectorAll('#p-discover > *')].map(e => e.id || e.className).filter(Boolean).join(' '), rows: [...document.querySelectorAll('#radar-list .radar-card')].filter(c => c.style.display !== 'none').length,
  all: document.getElementById('radar-all')?.textContent, sort: document.getElementById('sort-btn').textContent, first: [...document.querySelectorAll('#blist .bcard .rpip')].slice(0, 6).map(e => e.textContent),
  off: document.getElementById('offseason-toggle')?.textContent || '', inv: CHALLENGES.map(c => c.text).join('|') }));
R.botdFromNearby = ['Erithacus rubecula', 'Turdus merula', 'Parus major', 'Cyanistes caeruleus', 'Columba palumbus', 'Turdus iliacus', 'Anas platyrhynchos'].includes(top.botd) && top.botd !== 'Hirundo rustica';
R.botdNeverRarity = top.botd !== 'Botaurus stellaris';
R.lookOutOnlyIfClose = top.badge === ['Erithacus rubecula', 'Turdus merula', 'Parus major', 'Cyanistes caeruleus', 'Columba palumbus'].includes(top.botd);
R.stepLineNamesSpot = /^Hyde Park is [\d.]+ km away\. 6 kinds of bird there this week\.$/.test(top.line) || /^Hyde Park is \d+ m away/.test(top.line);
R.stepFirst = /step-card.*botd.*radar-section.*duo-row.*id-compact/.test(top.order);
R.fiveRows = top.rows === 5 && top.all === 'Show all 6';
R.commonFirst = top.sort === 'Common first ✓' && top.first.every(x => x === 'Common');
R.offSeasonTucked = /^Not usually here this time of year · \d+$/.test(top.off);
R.invitations = /Pick one bird from Spotted Nearby/.test(top.inv) && /Take a break outside, even for five minutes/.test(top.inv) && !/uncommon|Check the radar/.test(top.inv);
const stable = await p.evaluate(() => { const k = window._botdKey; initBotd(); buildRender(); initBotd(); return window._botdKey === k; });
R.botdStableAllDay = stable;
if (SHOTS) await p.screenshot({ path: SHOTS + '/discover-top.png' });

// ── A 12-minute break, no birds: it counts
const d0 = await days(p);
await p.click('#step-btn'); await p.clock.runFor(500);
R.noTimerOnScreen = !/\d+:\d\d|\d+ ?min/.test(await p.locator('#step-sheet').innerText()) && await p.locator('#step-prompt').innerText() !== '';
if (SHOTS) await p.screenshot({ path: SHOTS + '/step-sheet.png' });
const firstPrompt = await p.locator('#step-prompt').innerText();
await p.clock.runFor(12 * 60000 + 1000);
R.promptChanges = (await p.locator('#step-prompt').innerText()) !== firstPrompt;
await p.click('#step-end'); await p.clock.runFor(300);
R.endScreen = (await p.locator('#step-mins').innerText()) === 'You spent about 12 minutes outside.' && (await p.locator('#step-birds').innerText()) === "No names needed. You went outside, and that's the point.";
if (SHOTS) await p.screenshot({ path: SHOTS + '/step-end.png' });
await p.click('#step-skip'); await p.clock.runFor(600);
let sess = await p.evaluate(() => ({ s: JSON.parse(localStorage.getItem('birden_sessions')), now: localStorage.getItem('birden_session_now') }));
R.stored = sess.s.length === 1 && sess.s[0].minutes === 12 && sess.s[0].feeling === null && sess.s[0].birds.length === 0 && sess.s[0].lat === 51.507 && !sess.now;
R.daysUp = (await days(p)) === d0 + 1 && (await p.locator('#lv-badge').innerText()) === '1 day out';
R.breakInvitationDone = await p.evaluate(() => window._todayChallenge.type !== 'break' || document.getElementById('daily-xp').textContent === '✓ Done for today');

// ── A 2-minute break is saved but doesn't count
await p.evaluate(() => { localStorage.setItem('birden_sessions', '[]'); updateUI(); });
await p.click('#step-btn'); await p.clock.runFor(2 * 60000); await p.click('#step-end'); await p.clock.runFor(300); await p.click('#step-skip');
R.shortDoesntCount = (await days(p)) === 0 && await p.evaluate(() => JSON.parse(localStorage.birden_sessions).length === 1);

// ── A bird inside a break carries the id, and you come back to the break
await p.click('#step-btn'); await p.clock.runFor(300);
await p.click('#step-bird'); await p.clock.runFor(300);
R.searchOpens = await p.evaluate(() => document.getElementById('search-overlay').classList.contains('open') && !document.getElementById('step-sheet').classList.contains('open'));
await p.evaluate(() => { closeSearch(); curBird = { ...POOL.find(b => b.sci === 'Erithacus rubecula') }; openDet(curBird); });
await p.clock.runFor(500); await p.evaluate(() => logBird()); await p.clock.runFor(800);
await p.evaluate(() => { closeFirstModal(); closeLogged(); document.getElementById('levelup-modal').style.display = 'none'; document.activeElement?.blur(); });
await p.clock.runFor(1500);
R.backToBreak = await p.evaluate(() => document.getElementById('step-sheet').classList.contains('open'));
const sid = await p.evaluate(() => JSON.parse(localStorage.birden_session_now).id);
R.birdCarriesSession = await p.evaluate(sid => LL.find(b => b.sci === 'Erithacus rubecula').history[0].session === sid, sid);
await p.clock.runFor(4 * 60000); await p.click('#step-end'); await p.clock.runFor(300);
R.endNamesBird = /You noticed a European Robin\./.test(await p.locator('#step-birds').innerText());
await p.click('.step-feel-btn[data-feel="Calmer"]'); await p.clock.runFor(800);
R.feelingStored = await p.evaluate(() => JSON.parse(localStorage.birden_sessions).at(-1).feeling === 'calmer');

// ── Reflections: the week, and a feeling line only when it's true
await p.evaluate(() => { const s = JSON.parse(localStorage.birden_sessions), t = Date.now(); for (let i = 0; i < 4; i++) s.push({ id: 'x' + i, start: t - (i + 1) * 3600e3, end: t, minutes: 10, birds: [], feeling: 'good' }); localStorage.birden_sessions = JSON.stringify(s); go('achievements'); });
await p.clock.runFor(400);
R.weekLine = (await p.locator('#reflect-week-line').innerText()) === 'This week: 5 breaks outside, about 44 minutes.'.replace('This week: ', '') && await p.locator('#reflect-felt').isVisible();
await p.evaluate(() => { const s = JSON.parse(localStorage.birden_sessions); s.forEach(x => { if (x.feeling) x.feeling = 'tense'; }); localStorage.birden_sessions = JSON.stringify(s); buildReflections(); });
R.noFeelingLineIfNotTrue = !(await p.locator('#reflect-felt').count());
// Milestones: the real number beside the rung
await p.evaluate(() => { const s = JSON.parse(localStorage.birden_sessions); for (let i = 1; i <= 4; i++) s.push({ id: 'd' + i, start: Date.now() - i * 864e5, end: Date.now(), minutes: 5, birds: [] }); localStorage.birden_sessions = JSON.stringify(s); updateUI(); buildReflections(); });
R.milestoneRealNumber = /5 days outside · Back Again/.test(await p.locator('#reflect-milestones').innerText()) && (await p.locator('#ps-days').innerText()) === '5';
// Forgot to end it: moved away for hours → half an hour, quietly
await p.evaluate(() => { localStorage.birden_session_now = JSON.stringify({ id: 'f', start: Date.now() - 5 * 3600e3, lat: 51.507, lng: -0.128, birds: [] }); loc = { ...loc, lat: 51.75, lng: -1.25 }; _stepCheckForgot(); });
R.forgotCountsHalfHour = await p.evaluate(() => !localStorage.birden_session_now && JSON.parse(localStorage.birden_sessions).at(-1).minutes === 30);
await p.context().close();

// ── No eBird at all: a common bird for the region, in season (never a swallow in December)
p = await open({ ebird: 'none' });
const fb = await p.evaluate(() => ({ k: window._botdKey, common: POOL.find(b => b.sci === window._botdKey)?.rarity, badge: !!document.getElementById('botd-xp-badge'),
  picks: Array.from({ length: 40 }, (_, i) => { localStorage.removeItem('birden_botd'); const d = new Date(2026, 11, 1 + (i % 28)); const real = _localDay; _localDay = () => real(d); initBotd(); _localDay = real; return window._botdKey; }) }));
R.fallbackCommon = fb.common === 'common' && !fb.badge && !fb.picks.includes('Hirundo rustica') && !fb.picks.some(k => ['Apus apus', 'Delichon urbicum'].includes(k));
await p.context().close();

// ── eBird answers 500 while online → "aren't loading", not "offline"; offline still says offline
p = await open({ ebird: 'fail' });
const fail = await p.locator('#radar-list').innerText();
R.radarFailedNotOffline = /Nearby sightings aren't loading right now\. Your birds and Describe still work\./.test(fail) && !/offline/i.test(fail) && await p.locator('#radar-failed .quiet-link').isVisible();
await p.context().setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await p.clock.runFor(300);
R.offlineSaysOffline = /You're offline for now/.test(await p.locator('#radar-list').innerText());
// Service notices: human words only, never a slug
await p.evaluate(() => { _serviceDownOnce('ebird-spplist'); _serviceDownOnce('Bird lists'); });
R.toastLabelsHuman = p.toasts.length > 0 && p.toasts.every(t => !/\b[a-z]+-[a-z]+\b/.test(t.replace(/eBird|Wood-Pigeon/g, ''))) && p.toasts.some(t => t === "Bird lists aren't loading right now. The rest of Birden still works.");
await p.context().close();

// ── Onboarding: one question, no permission asked; "or start your first break"
p = await open({ onboarding: true, clock: false });
await p.evaluate(() => { obNext(); obNext(); });
const q = await p.locator('#ob2').innerText();
R.onboardingQuestion = /When could you step outside most days\?/.test(q) && /Morning/.test(q) && /Not sure yet/.test(q) && !/eBird/.test(q);
await p.click('#ob2 >> text=Lunchtime'); await p.waitForTimeout(300);
R.prefSavedNoAsk = await p.evaluate(() => localStorage.getItem('birden_nudge_pref') === '12:30' && !localStorage.getItem('birden_nudge') && (typeof Notification === 'undefined' || Notification.permission === 'default'));
await p.click('#ob-first-break'); await p.waitForTimeout(800);
R.firstBreakFromOnboarding = await p.evaluate(() => !document.getElementById('onboarding').classList.contains('show') && document.getElementById('step-sheet').classList.contains('open'));
await p.evaluate(() => { stepEnd(); stepFeel(null); }); await p.waitForTimeout(300);
// The reminder picker, opened from Profile (lunchtime is preselected from onboarding)
await p.evaluate(() => { go('profile'); openNudgeSheet(); }); await p.waitForTimeout(400);
R.pickerUsesPref = await p.evaluate(() => document.querySelector('input[name=nudge-when]:checked').value === 'lunch' && document.getElementById('nudge-wd').getAttribute('aria-checked') === 'true');
if (SHOTS) await p.screenshot({ path: SHOTS + '/reminder-picker.png' });
await p.context().close();

R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ STEP OUTSIDE PASSED' : '\n❌ STEP OUTSIDE FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
