// Offline-first test (BLUEPRINT 3b): a service worker must let the app shell,
// your life list, and your last location all survive an airplane-mode launch.
// Requires a real HTTP origin (service workers don't register over file://), so
// serve the folder first, then run:
//   python3 -m http.server 8777            # (or: preview "birden" in Claude Code)
//   node tests/offline.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;

const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();

  // 1) First online visit — register the SW and seed a life list + saved location.
  // Seed BEFORE the app boots (once only): if we seed after load, the app's own
  // IP-location lookup can finish during the wait below and overwrite Bristol.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const LL = [
      { name: 'Barn Owl', sci: 'Tyto alba', date: '2026-12-01', city: 'Bristol' },
      { name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-12-02', city: 'Bristol' },
      { name: 'Blue Tit', sci: 'Cyanistes caeruleus', date: '2026-12-03', city: 'Bristol' },
    ];
    localStorage.setItem('birden_ll', JSON.stringify(LL));
    localStorage.setItem('birden_fl', JSON.stringify([]));
    localStorage.setItem('birden_loc', JSON.stringify({
      loc: { lat: 51.4545, lng: -2.5879, label: 'Bristol, United Kingdom' }, locRegion: 'uk',
    }));
    localStorage.setItem('birden_ob_v', '77'); // skip onboarding
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15000 })
    .catch(() => console.warn('SW controller not set yet (continuing)'));
  await page.waitForTimeout(1500); // let the SW cache the shell

  // 2) Go offline and reload — everything must still come up from cache.
  await ctx.setOffline(true);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const resp = await page.goto(BASE, { waitUntil: 'load' })
    .catch(e => { errors.push('nav:' + e.message); return null; });

  const r = await page.evaluate(() => ({
    navigatorOnline: navigator.onLine,
    llCount: JSON.parse(localStorage.getItem('birden_ll') || '[]').length,
    locTxt: document.getElementById('loc-txt')?.textContent || '',
    hasFetchJSON: typeof window.fetchJSON === 'function',
    hasBody: document.body.children.length > 2,
  }));

  console.log('offline reload:', JSON.stringify(r));
  console.log('page errors:', errors.length ? errors : 'none');

  const realErrors = errors.filter(e => !/CORS|Failed to fetch|NetworkError|ERR_INTERNET/i.test(e));
  const pass = resp && r.hasBody && r.hasFetchJSON && r.llCount === 3 &&
    /Bristol/.test(r.locTxt) && realErrors.length === 0;

  console.log(pass ? '\n✅ OFFLINE PASSED — shell + birds + location survive airplane mode'
                   : '\n❌ OFFLINE FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
