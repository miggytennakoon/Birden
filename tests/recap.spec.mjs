// Monthly recap test (Phase 4, branch phase4-recap).
//   - Drawn cards (v133): "Nine days outside", "Three new birds" (days across
//     entry.date + history; new = species whose first-ever sighting is that month)
//   - Shown all month, until the next month's cards take their place (v136). There is no ×, and an old × is forgotten.
//   - Empty previous month → nothing.
//   - Profile shows a quiet "This month: N days outside".
// Needs an HTTP origin:  python3 -m http.server 8777   (or preview "birden")
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;

// November 2026 = 9 distinct days outside; 3 species first seen in November.
const LL = [
  // first seen Oct -> NOT a new Nov bird, but adds 3 Nov days + is the companion
  { name: 'Great Tit', sci: 'Parus major', date: '2026-10-15', history: [
    { date: '2026-10-15' }, { date: '2026-11-02' }, { date: '2026-11-05' }, { date: '2026-11-09' }] },
  { name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-11-03', history: [{ date: '2026-11-03' }, { date: '2026-11-12' }] }, // new Nov
  { name: 'Eurasian Siskin', sci: 'Spinus spinus', date: '2026-11-10', history: [{ date: '2026-11-10' }, { date: '2026-11-18' }] },     // new Nov
  { name: 'Eurasian Wren', sci: 'Troglodytes troglodytes', date: '2026-11-20', history: [{ date: '2026-11-20' }] },                      // new Nov
  { name: 'Eurasian Blackbird', sci: 'Turdus merula', date: '2026-10-10', history: [{ date: '2026-10-10' }, { date: '2026-11-25' }] },   // old, +1 Nov day
  { name: 'Coal Tit', sci: 'Periparus ater', date: '2026-12-01', history: [{ date: '2026-12-01' }] },                                    // Dec only
];
// Nov days: 02,05,09,03,12,10,18,20,25 = 9 ; new Nov species: Robin, Siskin, Wren = 3.

async function load(browser, fixedISO, { seed = LL, dismissedKey = null } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errors.push(String(e)); });
  await page.route('**://**', r => (r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {})));
  await page.addInitScript(({ iso, seed, dismissedKey }) => {
    const _R = Date; const fixed = new _R(iso).getTime();
    class FakeDate extends _R { constructor(...a) { if (!a.length) super(fixed); else super(...a); } static now() { return fixed; } }
    window.Date = FakeDate;
    localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('birden_gb_migrated', '1');
    localStorage.setItem('birden_ll', JSON.stringify(seed));
    if (dismissedKey) localStorage.setItem('birden_recap_dismissed', dismissedKey);
  }, { iso: fixedISO, seed, dismissedKey });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.buildReflections === 'function' && Array.isArray(window.LL), null, { timeout: 15000 });
  return { ctx, page, errors };
}
const recapText = page => page.evaluate(() => { buildReflections(); return (document.getElementById('reflect-recap').innerText || '').replace(/\s+/g, ' ').trim(); });

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const results = {};

  // 1) Dec 3 → shows November's cards.
  {
    const { page, errors } = await load(browser, '2026-12-03T10:00:00');
    const txt = await recapText(page);
    results.novText = txt;
    results.novExact = txt.includes('Nine days outside') && txt.includes('Three new birds') && txt.includes('The Great Tit kept you company most');
    results.novLabel = txt.includes('Your November');
    results.thisMonth = await page.evaluate(() => document.getElementById('prof-thismonth').textContent.trim());
    results.noCross = await page.evaluate(() => !document.querySelector('#reflect-recap .rc-x') && !document.getElementById('ach-sub'));
    results.err1 = errors;
    await page.context().close();
  }

  // 2) Dec 31 → November is still there.
  {
    const { page, errors } = await load(browser, '2026-12-31T10:00:00');
    results.day8 = await recapText(page);
    results.err2 = errors;
    await page.context().close();
  }

  // 3) Oct 3 → previous month (September) empty → nothing.
  {
    const { page, errors } = await load(browser, '2026-10-03T10:00:00');
    results.emptyMonth = await recapText(page);
    results.err3 = errors;
    await page.context().close();
  }

  // 4) Put away with the × before v136 → back again, and the old flag is cleared.
  {
    const { page, errors } = await load(browser, '2026-12-03T10:00:00', { dismissedKey: '2026-11' });
    results.preDismissed = await recapText(page);
    results.flagGone = await page.evaluate(() => localStorage.getItem('birden_recap_dismissed') === null);
    results.err4 = errors;
    await page.context().close();
  }

  await browser.close();

  const pass =
    results.novExact && results.novLabel &&
    results.thisMonth === 'This month: 1 day outside' &&
    results.noCross && results.day8.includes('Your November') && results.emptyMonth === '' &&
    results.preDismissed.includes('Your November') && results.flagGone &&
    [results.err1, results.err2, results.err3, results.err4].every(e => e.length === 0);

  console.log(JSON.stringify(results, null, 2));
  console.log(pass ? '\n✅ MONTHLY RECAP PASSED' : '\n❌ MONTHLY RECAP FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
