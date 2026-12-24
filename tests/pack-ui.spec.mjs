// Phase 5 — "Offline regions" Profile UI.
// Mocks eBird / iNat / Wikipedia / photo bytes / Nominatim, then checks:
//   A. the user's own country is listed first, tagged "Your area", with a size
//   B. Download → progress → saved row ("N birds · … · saved …", Update/Remove)
//   C. Pause mid-download → "Paused · x of N birds saved" with Resume
//   D. Resume finishes the pack
//   E. Remove (confirm) → back to a Download row, storage line cleared
//   F. Download while offline → one calm line, nothing starts
// Run: node tests/pack-ui.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v112.html';
const IMG = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 1, 2, 3, 0xff, 0xd9]);

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); localStorage.setItem("birden_prof_offline_open", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());           // v79: Remove used window.confirm()
  // v80+: Remove uses the in-app confirm sheet — accept it if it opens.
  const confirmSheet = async () => {
    const yes = page.locator('#bconfirm.open #bconfirm-yes');
    if (await yes.waitFor({ timeout: 1500 }).then(() => true, () => false)) await yes.click();
  };

  const codes = Array.from({ length: 40 }, (_, i) => 'q' + i);
  const sciOf = c => 'Genus species' + c.slice(1);
  let slow = 0;                                  // ms delay per photo, to make Pause catchable

  await ctx.route('**/*', async route => {
    const url = decodeURIComponent(route.request().url());
    const json = b => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
    if (/nominatim\.openstreetmap\.org\/reverse/.test(url)) return json({ address: { country_code: 'lk', country: 'Sri Lanka' } });
    if (/product\/spplist\//.test(url)) return json(codes);
    let m = url.match(/ref\/taxonomy\/ebird\?species=([^&]+)/);
    if (m) return json(m[1].split(',').map(c => ({ speciesCode: c, category: 'species', sciName: sciOf(c), comName: 'Bird ' + c })));
    m = url.match(/inaturalist\.org\/v1\/taxa\?q=([^&]+)/);
    if (m) return json({ results: [{ id: 5000 + codes.indexOf(codes.find(c => sciOf(c) === m[1].replace(/\+/g, ' '))), name: m[1].replace(/\+/g, ' ') }] });
    m = url.match(/inaturalist\.org\/v1\/taxa\/(\d+)/);
    if (m) return json({ results: [{ taxon_photos: [{ photo: { id: +m[1], license_code: 'cc-by', medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${m[1]}/medium.jpg`, attribution: '(c) someone (CC BY)' } }] }] });
    if (/rest_v1\/page\/summary\//.test(url)) return json({ type: 'standard', extract: 'A bird. It sings.' });
    if (/s3\.amazonaws\.com\/.*medium\.jpg/.test(url)) {
      if (slow) await new Promise(r => setTimeout(r, slow));
      return route.fulfill({ contentType: 'image/jpeg', body: IMG });
    }
    // keep the rest of the app quiet during the test
    if (/functions\/v1\/ebird|inaturalist|wikipedia|wikimedia|supabase|ipwho|ipapi|ip-api|sunrise|open-meteo|xeno-canto|hf\.space|tile/.test(url)) return json({});
    return route.continue();
  });

  // Start with a saved location in Sri Lanka that has no country code, so the
  // UI has to work the country out (via the mocked Nominatim reverse lookup).
  await page.addInitScript(() => {
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 6.93, lng: 79.85, label: 'Colombo' }, locRegion: 'global' }));
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.renderOfflineRegions === 'function', null, { timeout: 10000 });
  // dismiss onboarding using the app's own version value, then open Profile
  await page.evaluate(async () => {
    localStorage.setItem('birden_ob_v', APP_VER);
    document.getElementById('onboarding')?.classList.remove('show');
    await window._packDelete('LK');
    go('profile');
  });

  const rowText = cc => page.evaluate(c => (document.querySelector(`.offr-row[data-cc="${c}"]`)?.innerText || '').replace(/\n/g, ' | '), cc);
  const waitRow = (cc, re, ms = 15000) => page.waitForFunction(([c, src]) => new RegExp(src).test((document.querySelector(`.offr-row[data-cc="${c}"]`)?.innerText || '')), [cc, re.source], { timeout: ms });

  // A — your area first, with a size estimate
  await page.waitForFunction(() => document.querySelector('.offr-row')?.dataset.cc === 'LK', null, { timeout: 15000 });
  await waitRow('LK', /About/);
  const A = { first: await page.evaluate(() => document.querySelector('.offr-row').dataset.cc), row: await rowText('LK') };

  // B — download to completion
  await page.click('.offr-row[data-cc="LK"] .offr-btn.primary');
  await waitRow('LK', /saved \d/);
  const B = { row: await rowText('LK'), store: await page.evaluate(() => document.getElementById('offr-store').innerText) };

  // C — remove, then download again slowly and pause partway
  await page.click('.offr-row[data-cc="LK"] .offr-btn:has-text("Remove")');
  await confirmSheet();
  await waitRow('LK', /Download/);
  slow = 250;
  await page.click('.offr-row[data-cc="LK"] .offr-btn.primary');
  await waitRow('LK', /Downloading [2-9] of 40/);
  await page.click('.offr-row[data-cc="LK"] .offr-btn:has-text("Pause")');
  await waitRow('LK', /Paused/);
  const C = { row: await rowText('LK') };

  // D — resume to completion
  slow = 0;
  await page.click('.offr-row[data-cc="LK"] .offr-btn:has-text("Resume")');
  await waitRow('LK', /40 birds .* saved/);
  const D = { row: await rowText('LK') };

  // E — remove
  await page.click('.offr-row[data-cc="LK"] .offr-btn:has-text("Remove")');
  await confirmSheet();
  await waitRow('LK', /Download/);
  const E = { row: await rowText('LK'), store: await page.evaluate(() => document.getElementById('offr-store').innerText), manifest: await page.evaluate(() => window._packManifestGet('LK')) };

  // F — offline download: calm line, nothing starts
  await ctx.setOffline(true);
  await page.click('.offr-row[data-cc="LK"] .offr-btn.primary');
  await page.waitForTimeout(400);
  const F = { toast: await page.evaluate(() => document.body.innerText.includes('This needs a connection. Your downloaded birds are still here.')), running: await page.evaluate(() => window._packIsRunning('LK')) };
  await ctx.setOffline(false);

  const results = {
    A_yourAreaFirst: A.first === 'LK' && /Sri Lanka/.test(A.row) && /Your area/.test(A.row),
    A_hasSize: /About \d/.test(A.row),
    B_savedRow: /40 birds · .* · saved \d/.test(B.row) && /Update/.test(B.row) && /Remove/.test(B.row),
    B_storageLine: /Offline birds are using/.test(B.store),
    C_pausedRow: /Paused · \d+ of 40 birds saved/.test(C.row) && /Resume/.test(C.row),
    C_pausedPartway: (() => { const n = +(C.row.match(/Paused · (\d+)/) || [])[1]; return n >= 1 && n < 40; })(),
    D_resumeCompletes: /40 birds · .* · saved/.test(D.row),
    E_removeBackToDownload: /Download/.test(E.row) && !E.manifest,
    E_storageCleared: E.store.trim() === '',
    F_offlineCalmLine: F.toast === true,
    F_offlineNothingStarted: F.running === false,
    noPageErrors: errors.length === 0,
  };

  await browser.close();
  console.log(JSON.stringify({ A, B, C, D, E, F, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ OFFLINE REGIONS UI PASSED' : '\n❌ OFFLINE REGIONS UI FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
