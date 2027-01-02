// Phase 4 polish #2 test (branch phase4-polish2):
//   1. Identify FAB shows the binoculars icon (no text label) + aria-label.
//   2. Search rows show a photo (mocked resolved URL) and a plain trait description
//      (not the Latin name); "Common" dropped, soft "less common" for uncommon/rare.
//   3. Entries pulled from the cloud WITHOUT region fields (lat/lng only) get regions
//      backfilled via (mocked) Nominatim, so Regions > 0 and the modal lists areas.
// Needs an HTTP origin:  python3 -m http.server 8777   (or preview "birden")
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function ctxFactory(browser) {
  return async ({ nominatim = false } = {}) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) errors.push(m.text()); });
    page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errors.push(String(e)); });
    if (nominatim) {
      await page.route('**/reverse**', route => {
        const lat = parseFloat(new URL(route.request().url()).searchParams.get('lat'));
        let address;
        if (lat > 50) address = { country_code: 'gb', county: 'Greater Manchester', state: 'England' };
        else if (lat > 20) address = { country_code: 'us', 'ISO3166-2-lvl4': 'US-CA', state: 'California' };
        else address = { country_code: 'lk', 'ISO3166-2-lvl4': 'LK-1', state: 'Western Province' };
        route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ address }) });
      });
    }
    await page.route('**://**', r => {
      const u = r.request().url();
      if (u.includes('localhost') || (nominatim && u.includes('/reverse'))) return r.continue();
      return r.abort().catch(() => {});
    });
    return { ctx, page, errors };
  };
}

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const make = ctxFactory(browser);
  const results = {};

  // ---- 1 + 2 : FAB icon + search rows ----
  {
    const { page, errors } = await make();
    await page.addInitScript(() => { localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_gb_migrated', '1'); });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof soSearch === 'function' && typeof POOL !== 'undefined' && Array.isArray(POOL), null, { timeout: 15000 });

    // 1. FAB
    results.fab = await page.evaluate(() => {
      const fab = document.getElementById('id-fab');
      const svg = fab?.querySelector('svg');
      const paths = svg ? svg.querySelectorAll('path') : [];
      return {
        hasBinoculars: !!svg && /^796 796/.test(svg.getAttribute('viewBox') || ''),
        hasPath: paths.length >= 1,
        aria: fab?.getAttribute('aria-label') || '',
        noTextLabel: !document.getElementById('id-fab-label'),
        noOldFingerprint: !(fab?.innerHTML || '').includes('M12 10a2 2 0 0 0-2 2'),
      };
    });

    // 2. Search rows — seed the saved thumbnail cache, then search (v92: rows fill in as they're seen).
    results.search = await page.evaluate(async (png) => {
      _keepPhoto(png, '© T, CC BY'); POOL.forEach(b => _thumbCacheSet(b.sci, png)); // v108: saved thumbnails keep their credit
      openSearch(); soSearch('robin');
      const row = [...document.querySelectorAll('#so-results .so-item')].find(r => /Robin/.test(r.querySelector('.so-name')?.textContent || ''));
      const img = row?.querySelector('.so-thumb img');
      for (let i = 0; i < 40 && img?.getAttribute('src') !== png; i++) await new Promise(r => setTimeout(r, 50));
      const desc = row?.querySelector('.so-desc')?.textContent || '';
      const out = {
        photoShown: img?.getAttribute('src') === png,
        noOverlay: !row?.querySelector('.so-thumb-ph') && !document.querySelector('.so-thumb-ph'),
        descHasTraits: /·/.test(desc) && /tiny/i.test(desc),
        noLatinName: !row?.querySelector('.so-sci') && !/Erithacus/.test(row?.innerText || ''),
        commonHasNoLabel: !row?.querySelector('.so-rarity'),
      };
      soSearch('kestrel');
      const krow = [...document.querySelectorAll('#so-results .so-item')].find(r => /Kestrel/.test(r.querySelector('.so-name')?.textContent || ''));
      out.uncommonHasSoftLabel = /less common/i.test(krow?.querySelector('.so-rarity')?.textContent || '');
      return out;
    }, PNG);
    results.err12 = errors;
    await page.context().close();
  }

  // ---- 3 : region backfill after a cloud-style pull (no region fields) ----
  {
    const { page, errors } = await make({ nominatim: true });
    await page.addInitScript(() => {
      localStorage.setItem('birden_ob_v', '78');
      // Simulate what pullSightingsFromCloud leaves behind: lat/lng, NO isoSubdivision.
      localStorage.setItem('birden_ll', JSON.stringify([
        { name: 'Indian Robin', sci: 'Copsychus fulicatus', date: '2026-02-01', lat: 6.93, lng: 79.84, source: 'cloud', history: [{ date: '2026-02-01', lat: 6.93, lng: 79.84 }] },
        { name: 'Great Tit', sci: 'Parus major', date: '2026-03-01', lat: 53.48, lng: -2.24, source: 'cloud', history: [{ date: '2026-03-01', lat: 53.48, lng: -2.24 }] },
        { name: "Anna's Hummingbird", sci: 'Calypte anna', date: '2026-04-01', lat: 37.77, lng: -122.42, source: 'cloud', history: [{ date: '2026-04-01', lat: 37.77, lng: -122.42 }] },
      ]));
    });
    await page.goto(BASE, { waitUntil: 'load' });
    // Boot backfill fires ~1.8s; 3 unique coords throttled ~1.1s each.
    await page.waitForFunction(() => Array.isArray(window.LL) && window.LL.every(e => !!e.isoSubdivision), null, { timeout: 20000 });
    results.regions = await page.evaluate(() => {
      updateUI();
      const regCount = parseInt(document.getElementById('s-reg')?.textContent || '0', 10);
      const places = parseInt(document.getElementById('ps-reg')?.textContent || '0', 10);
      openRegionsModal();
      // textContent (not innerText) so collapsed country sections are still captured.
      const txt = document.getElementById('regions-list').textContent;
      return {
        regCount, places,
        listsAreas: /Greater Manchester/.test(txt) && /California/.test(txt) && /Western Province/.test(txt),
        codes: window.LL.map(e => e.isoSubdivision),
      };
    });
    results.err3 = errors;
    await page.context().close();
  }

  await browser.close();

  const F = results.fab, S = results.search, R = results.regions;
  const pass =
    F.hasBinoculars && F.hasPath && F.aria === "Go to Identify a bird" && F.noTextLabel && F.noOldFingerprint &&
    S.photoShown && S.noOverlay && S.descHasTraits && S.noLatinName && S.commonHasNoLabel && S.uncommonHasSoftLabel &&
    R.regCount >= 3 && R.places >= 3 && R.listsAreas &&
    results.err12.length === 0 && results.err3.length === 0;

  console.log(JSON.stringify(results, null, 2));
  console.log(pass ? '\n✅ POLISH2 PASSED' : '\n❌ POLISH2 FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
