// v97: a sighting's day is the phone's own calendar day, never UTC.
//   python3 -m http.server 8777 & node tests/local-day.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const bird = (sci, date, o = {}) => ({ name: sci, sci, date, rarity: 'common', xp: 10, count: 1, history: [{ date, city: 'Melaka' }], ...o });
const row = (id, sci, logged_at) => ({ id, user_id: 'u-a', bird_name: sci, bird_sci: sci, logged_at, location_name: 'Melaka' });
const open = async ({ tz = 'Asia/Kuala_Lumpur', now, ll = [], rows }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: tz, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.clock.setFixedTime(new Date(now));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([ll, rows]) => {
    if (rows) window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: rows, sighting_private: [], suggestions: [] };
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_ll: JSON.stringify(ll) }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (rows) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } }));
  }, [ll, rows]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1200); return p;
};
const days = p => p.evaluate(() => [..._daysOutsideSet()].sort().join());

// Malaysia, 07:30 (still the day before in UTC), through the real log button code.
let p = await open({ now: '2026-12-18T07:30:00+08:00' });
await p.evaluate(() => { curBird = { ...POOL[0] }; logBird(); });
R.earlyMorningIsToday = await p.evaluate(() => LL[0].date === '2026-12-18' && _localDay('2026-12-17T23:30:00.000Z') === '2026-12-18' && _friendlyDay(_day('2026-12-17T23:30:00Z')) === 'Today');
R.streakOne = await p.evaluate(() => calcStreak(LL) === 1);
await p.clock.setFixedTime(new Date('2026-12-19T07:30:00+08:00'));
await p.evaluate(() => { curBird = { ...POOL[1] }; logBird(); });
R.nextDayKeepsStreak = await days(p) === '2026-12-18,2026-12-19' && await p.evaluate(() => calcStreak(LL) === 2);
// Full ISO times: 07:30 and 22:00 local on the 18th, 07:30 on the 19th.
R.isoStreak = await p.evaluate(() => calcStreak([{ date: '2026-12-17T23:30:00Z' }, { date: '2026-12-18T14:00:00Z' }, { date: '2026-12-18T23:30:00Z' }]) === 2);
await p.context().close();

// Stored ISO times: month, recap, on this day.
p = await open({ now: '2027-01-01T09:00:00+08:00', ll: [bird('A a', '2026-12-31T23:30:00Z'), bird('B b', '2025-12-31T23:30:00Z')] });
R.newYearMorning = await days(p) === '2026-01-01,2027-01-01' && await p.evaluate(() => _monthRecap(2027, 0).days === 1 && _monthRecap(2026, 11).days === 0 && _onThisDay()?.bird.sci === 'B b' && _onThisDay().years === 1);
await p.context().close();

// Account rows with a real time: pulled as the local day, never copied back, plain dates untouched.
const rows = [row(1, 'A a', '2026-12-07T23:30:00+00:00'), row(2, 'A a', '2026-12-10T00:00:00+00:00'), row(3, 'B b', '2026-12-07T23:30:00+00:00')];
const sync = p => p.evaluate(async () => { await syncSightingsToCloud(); await new Promise(r => setTimeout(r, 400)); return { n: __db.sightings.length, a: LL.filter(b => b.sci === 'A a').flatMap(b => b.history.map(h => h.date)).sort().join(), b: LL.filter(b => b.sci === 'B b').flatMap(b => b.history.map(h => h.date)).sort().join() }; });
p = await open({ now: '2026-12-18T07:30:00+08:00', rows, ll: [bird('B b', '2026-12-07')] }); // B b was saved by an older version, under the UTC day
let s = await sync(p);
R.pulledAsLocalDay = s.a === '2026-12-08,2026-12-10'; R.oldCopyNotDoubled = s.b === '2026-12-07'; R.nothingUploadedTwice = s.n === 3;
await p.context().close();
p = await open({ tz: 'America/Los_Angeles', now: '2026-12-18T07:30:00-08:00', rows, ll: [bird('A a', '2026-12-08', { count: 2, history: [{ date: '2026-12-08' }, { date: '2026-12-10' }] })] });
s = await sync(p); R.abroadNoCopies = s.n === 3 && s.a === '2026-12-08,2026-12-10';
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
