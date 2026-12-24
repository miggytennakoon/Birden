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
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro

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

  // 3) v85 — Spotted Nearby offline: no spinner, no "Live", a calm message.
  const radar = () => page.evaluate(() => {
    const vis = el => !!el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
    return {
      spinner: vis(document.querySelector('#radar-list .radar-loading')),
      live: vis(document.querySelector('.radar-live')),
      legend: vis(document.querySelector('.radar-legend')),
      msg: document.getElementById('radar-offline')?.textContent || '',
      stale: document.getElementById('radar-stale')?.textContent || '',
      cards: document.querySelectorAll('#radar-list .radar-card').length,
      banner: vis(document.getElementById('offline-banner')),
    };
  });
  await page.evaluate(() => localStorage.removeItem('birden_radar_last'));
  await page.goto(BASE, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(1500);
  const off = await radar();
  console.log('radar offline (no cache):', JSON.stringify(off));
  const offOk = !off.spinner && !off.live && !off.legend && /offline for now/i.test(off.msg) &&
    !/photo/i.test(off.msg) && !off.banner;

  // 3b) With a recent cached list: shown dimmed under "From your last check".
  const obs = (n, h) => ({ speciesCode: 'x' + n, comName: n, sciName: 'Sci ' + n, lat: 51.455, lng: -2.588,
    obsDt: new Date(Date.now() - h * 3600e3).toISOString().slice(0, 16).replace('T', ' '), locName: 'Test park', howMany: 1 });
  await page.evaluate(d => localStorage.setItem('birden_radar_last', JSON.stringify({ t: Date.now() - 3 * 3600e3, lat: 51.4545, lng: -2.5879, d })),
    [obs('European Robin', 5), obs('Blue Tit', 30)]);
  await page.goto(BASE, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(1500);
  const stale = await radar();
  console.log('radar offline (cached):', JSON.stringify(stale));
  const staleOk = !stale.spinner && !stale.live && /last check, 3 hours ago/.test(stale.stale) && stale.cards === 2;

  // 4) Back online — quietly refetches and the live list renders.
  await page.route(/functions\/v1\/ebird\/data\/obs\/geo\/recent/, r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([obs('Eurasian Blackbird', 1), obs('Great Tit', 2), obs('Common Wood-Pigeon', 4)]) }));
  await ctx.setOffline(false);
  await page.waitForTimeout(2500);
  const on = await radar();
  console.log('radar back online:', JSON.stringify(on));
  const onOk = on.live && !on.msg && !on.stale && on.cards === 3;

  const realErrors = errors.filter(e => !/CORS|Failed to fetch|NetworkError|ERR_INTERNET/i.test(e));
  const pass = resp && r.hasBody && r.hasFetchJSON && r.llCount === 3 &&
    /Bristol/.test(r.locTxt) && realErrors.length === 0 && offOk && staleOk && onOk;

  console.log(pass ? '\n✅ OFFLINE PASSED — shell + birds + location survive airplane mode'
                   : '\n❌ OFFLINE FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
