// v98: time-of-day badges use the hour a bird was really logged, never a plain date's midnight UTC.
//   python3 -m http.server 8777 & node tests/log-hour.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const bird = (sci, date) => ({ name: sci, sci, date, rarity: 'common', xp: 10, count: 1, history: [{ date, city: 'Melaka' }] });
const open = async ({ now, ll = [], signedIn }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kuala_Lumpur', serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.clock.setFixedTime(new Date(now));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([ll, signedIn]) => {
    if (signedIn) { window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: [], sighting_private: [], suggestions: [] };
      localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } })); }
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_ll: JSON.stringify(ll) }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [ll, signedIn]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1200); return p;
};
const TIMED = [2, 3, 4, 76, 77];
const got = p => p.evaluate(ids => ACH.filter(a => ids.includes(a.id) && a.chk(LL, FL)).map(a => a.id).join(), TIMED);
const log = (p, i) => p.evaluate(i => { curBird = { ...POOL[i] }; logBird(); }, i);

// Plain dates alone earn nothing (they used to read as 8 AM here).
let p = await open({ now: '2026-12-18T10:00:00+08:00', ll: ['A a', 'B b', 'C c', 'D d'].map(s => bird(s, '2026-12-10')) });
R.plainDatesEarnNothing = await got(p) === '';
// An older sighting with a full time still counts, at its local hour: 21:00.
R.oldFullTimeCounts = await p.evaluate(() => _hours({ date: '2026-12-10T13:00:00Z' }).join() === '21' && _hours({ date: '2026-12-10T00:00:00+00:00' }).length === 0);
await p.context().close();

// Each badge at its own hour.
for (const [k, t, want] of [['early', '07:30', '2'], ['eightIsTooLate', '08:00', ''], ['lunch', '12:15', '76'], ['golden', '17:30', '77'], ['night', '20:05', '3'], ['mid', '15:00', '']]) {
  p = await open({ now: `2026-12-18T${t}:00+08:00` }); await log(p, 0);
  R[k] = await got(p) === want; await p.context().close();
}

// Dawn Chorus needs three birds before 9; the hour survives a reload and never reaches the account.
p = await open({ now: '2026-12-18T08:30:00+08:00', signedIn: true });
await log(p, 0); await log(p, 1); R.twoIsNotAChorus = await got(p) === '';
await log(p, 2); R.threeIsAChorus = await got(p) === '4';
await p.waitForTimeout(600);
R.hourSaved = await p.evaluate(() => JSON.parse(localStorage.birden_ll).every(b => b.history[0].hour === 8));
R.hourStaysOnPhone = await p.evaluate(() => __db.sightings.length === 3 && __db.sightings.every(r => !('hour' in r) && r.logged_at === '2026-12-18T00:00:00.000Z'));
await p.context().close();

// Seeing it again counts too; a backdated sighting has no hour; moving one to another day drops it.
p = await open({ now: '2026-12-18T21:00:00+08:00', ll: [bird('A a', '2026-12-10')] });
await p.evaluate(() => openDet(LL[0])); await p.waitForTimeout(400);
R.againCounts = await p.evaluate(() => { addSighting(); return LL[0].history[1].hour === 21; }) && await got(p) === '3';
R.backdatedHasNone = await p.evaluate(() => Object.keys(_hourNow('2026-12-17')).length === 0);
await p.evaluate(() => { document.querySelector('#dp-cta .sh-item[data-h="1"] [data-sh="edit"]').click(); const d = document.querySelector('.sh-date-in'); d.value = '2026-12-15'; d.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.sh-done').click(); });
await p.waitForTimeout(300);
R.movedDropsHour = await p.evaluate(() => LL[0].history[1].date === '2026-12-15' && !('hour' in LL[0].history[1])) && await got(p) === '';
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
