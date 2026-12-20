// Phase 5 — eBird species-list fetch (_packFetchSpeciesList / _packPrepare).
// Mocks eBird spplist + taxonomy so the logic is deterministic:
//   • chunks taxonomy (>250 codes → 2 requests)
//   • keeps only category:"species" (drops hybrid / spuh / slash)
//   • belt-and-braces drops a category:"species" row whose sci has " x "
//   • dedups repeated sciNames
//   • _packPrepare seeds a resumable pending queue from the list
// Run: node tests/pack-ebird.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v104.html';

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // Build the mock country: 300 clean species + 4 that must be filtered out.
  const codes = [];
  for (let i = 0; i < 300; i++) codes.push('sp' + i);
  codes.push('hyb1', 'spuh1', 'xspec', 'dup1');

  const taxRecord = code => {
    if (code === 'hyb1')  return { speciesCode: 'hyb1',  category: 'hybrid', sciName: 'Anas platyrhynchos x Anas acuta', comName: 'Hybrid Duck' };
    if (code === 'spuh1') return { speciesCode: 'spuh1', category: 'spuh',   sciName: 'Buteo sp.', comName: 'hawk sp.' };
    if (code === 'xspec') return { speciesCode: 'xspec', category: 'species', sciName: 'Larus a x Larus b', comName: 'Oddly Categorised Hybrid' };
    if (code === 'dup1')  return { speciesCode: 'dup1',  category: 'species', sciName: 'Genus species0', comName: 'Dup of sp0' };
    const n = code.slice(2);
    return { speciesCode: code, category: 'species', sciName: 'Genus species' + n, comName: 'Bird ' + n };
  };

  let taxonomyCalls = 0, spplistCalls = 0;
  await page.route('**/*', route => {
    const url = decodeURIComponent(route.request().url());
    let m = url.match(/functions\/v1\/ebird\/product\/spplist\/([A-Z]+)/);
    if (m) { spplistCalls++; return route.fulfill({ contentType: 'application/json', body: JSON.stringify(codes) }); }
    m = url.match(/functions\/v1\/ebird\/ref\/taxonomy\/ebird\?species=([^&]+)/);
    if (m) {
      taxonomyCalls++;
      const want = m[1].split(',');
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(want.map(taxRecord)) });
    }
    // No real location lookup: the app's own start-up checklist would be counted too.
    if (/ipwho|ipapi/.test(url)) return route.abort();
    return route.continue();
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packFetchSpeciesList === 'function', null, { timeout: 10000 });

  const out = await page.evaluate(async () => {
    await window._packDelete('GB');
    const list = await window._packFetchSpeciesList('gb'); // lowercase in → uppercased
    const m = await window._packPrepare('GB', 'United Kingdom');
    const rows = await window._packSpeciesAll('GB');
    const pending = await window._packSpeciesPending('GB');
    const sample = rows.find(r => r.sci === 'Genus species0');
    await window._packDelete('GB');
    return {
      listLen: list ? list.length : null,
      firstHasShape: !!(list && list[0] && list[0].sci && list[0].name && list[0].code),
      noHybridSci: list ? !list.some(x => / x |\//.test(x.sci)) : null,
      noSpuh: list ? !list.some(x => /sp\.$/.test(x.sci)) : null,
      uniqueSci: list ? new Set(list.map(x => x.sci)).size === list.length : null,
      manifestTotal: m ? m.total : null,
      manifestCountry: m ? m.country : null,
      rowCount: rows.length,
      pendingCount: pending.length,
      seededPending: sample ? sample.state : null,
    };
  });

  const results = {
    list300: out.listLen === 300,                 // 300 clean, 4 filtered
    shapeOk: out.firstHasShape === true,
    hybridsDropped: out.noHybridSci === true,
    spuhDropped: out.noSpuh === true,
    deduped: out.uniqueSci === true,
    chunkedPerFetch: taxonomyCalls === 4,         // 304 codes/250 = 2 chunks × 2 fetches (list + prepare)
    spplistPerFetch: spplistCalls === 2,          // 1 per fetch × 2 fetches
    prepareSeeded300: out.manifestTotal === 300,
    countryUppercased: out.manifestCountry === 'GB',
    rows300: out.rowCount === 300,
    allPending: out.pendingCount === 300,
    seededPending: out.seededPending === 'pending',
    noPageErrors: errors.length === 0,
  };

  await browser.close();
  console.log(JSON.stringify({ out, taxonomyCalls, spplistCalls, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ PACK EBIRD LIST PASSED' : '\n❌ PACK EBIRD LIST FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
