// Phase 5 — the acceptance test from the brief:
//   "after downloading the UK pack, turning on airplane mode and reloading still
//    lets you search, browse and open any UK bird with its photo and info, and
//    live features fail gracefully."
// Online phase (mocked APIs): download a small "GB" pack. Then go offline,
// reload, and check:
//   A. browse — the list includes the saved birds (tagged "saved")
//   B. search — a saved bird that isn't in the built-in list is found
//   C. describe — typed text matches a saved bird's saved description
//   D. detail sheet — saved photo (blob:), its own credit, saved text + credit
//   E. thumbnails — resolve to the saved photo, not a dead network URL
//   F. live-only — nearby sightings and photo ID show the one calm line
//   G. no page errors
// Run: node tests/pack-offline.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v103.html';
// A real (tiny, solid green) PNG so the saved photo actually renders.
const IMG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAeklEQVR4nO3QMQ0AIADAMISiASGoxgEPBzuaTMDSMffSpfH9IB4gQIAAAQoHCBAgQIDCAQIECBCgcIAAAQIEKBwgQIAAAQoHCBAgQIDCAQIECBCgcIAAAQIEKBwgQIAAAQoHCBAgQIDCAQIECBCgcIAAAQIEKBwgQG8dFGLh0i5ikDQAAAAASUVORK5CYII=', 'base64');

// 8 "UK" species: 2 real built-in (POOL) birds + 6 that only exist in the pack.
const SPECIES = [
  { code: 'eurrob1', sci: 'Erithacus rubecula', com: 'European Robin' },
  { code: 'blutit', sci: 'Cyanistes caeruleus', com: 'Eurasian Blue Tit' },
  ...Array.from({ length: 6 }, (_, i) => ({ code: 'pk' + i, sci: 'Packus onlyus' + i, com: 'Packonly Warbler ' + i })),
];

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  await ctx.route('**/*', async route => {
    const url = decodeURIComponent(route.request().url());
    const json = b => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
    if (/product\/spplist\/GB/.test(url)) return json(SPECIES.map(s => s.code));
    let m = url.match(/ref\/taxonomy\/ebird\?species=([^&]+)/);
    if (m) return json(m[1].split(',').map(c => { const s = SPECIES.find(x => x.code === c); return { speciesCode: c, category: 'species', sciName: s.sci, comName: s.com }; }));
    m = url.match(/inaturalist\.org\/v1\/taxa\?q=([^&]+)/);
    if (m) { const q = m[1].replace(/\+/g, ' '); const i = SPECIES.findIndex(s => s.sci === q); return json(i < 0 ? { results: [] } : { results: [{ id: 9000 + i, name: q }] }); }
    m = url.match(/inaturalist\.org\/v1\/taxa\/(\d+)/);
    if (m) return json({ results: [{ taxon_photos: [{ photo: { id: +m[1], license_code: 'cc-by', medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${m[1]}/medium.jpg`, attribution: `(c) Photographer ${m[1]}, some rights reserved (CC BY)` } }] }] });
    m = url.match(/rest_v1\/page\/summary\/(.+)$/);
    if (m) return json({ type: 'standard', extract: 'A small bird of reed beds and hedgerows. It sings from low cover. It feeds on insects.' });
    if (/s3\.amazonaws\.com\/.*medium\.jpg/.test(url)) return route.fulfill({ contentType: 'image/png', body: IMG });
    if (/functions\/v1\/ebird\/data\/obs/.test(url)) return json([]);   // no live sightings needed
    if (/nominatim/.test(url)) return json({ address: { country_code: 'gb', country: 'United Kingdom' } });
    if (/inaturalist|wikipedia|wikimedia|macaulay|cornell|supabase|ipwho|ipapi|ip-api|sunrise|open-meteo|xeno-canto|hf\.space/.test(url)) return json({});
    return route.continue();
  });

  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.45, lng: -2.59, label: 'Bristol, United Kingdom', cc: 'GB' }, locRegion: 'uk' }));
  });

  // ---- online: download the GB pack ----
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packDownload === 'function', null, { timeout: 10000 });
  await page.evaluate(() => { localStorage.setItem('birden_ob_v', APP_VER); });
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15000 }).catch(() => {});
  // The SW installs with index.html (v78) pre-cached and only caches pages it
  // serves itself. Reload once online so it caches THIS page (v79) as the shell.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packDownload === 'function', null, { timeout: 10000 });
  const dl = await page.evaluate(async () => { await window._packDelete('GB'); const m = await window._packDownload('GB', 'United Kingdom', {}); return { status: m.status, fetched: m.fetched }; });
  await page.waitForTimeout(800);  // let the SW cache the shell

  // ---- airplane mode + reload ----
  await ctx.setOffline(true);
  await page.goto(BASE, { waitUntil: 'load' }).catch(e => errors.push('nav:' + e.message));
  await page.waitForFunction(() => typeof window._packRow === 'function' && window._packRow('Packus onlyus0') !== null, null, { timeout: 15000 });
  await page.waitForTimeout(500);

  const r = await page.evaluate(async () => {
    const out = { online: navigator.onLine };
    // A — browse
    const saved = allB.filter(b => b._tag === 'saved');
    out.browse = { total: allB.length, saved: saved.length, hasPackOnly: allB.some(b => b.sci === 'Packus onlyus3'), robinOnce: allB.filter(b => b.sci === 'Erithacus rubecula').length === 1 };

    // B — search
    openSearch(); soSearch('packonly warbler 2');
    const sres = document.getElementById('so-results').innerText;
    out.search = { found: /Packonly Warbler 2/.test(sres) };
    try { closeSearch(); } catch (_) {}

    // C — describe text (matches saved Wikipedia text via `learn`)
    window._describeQ = 'reed beds';
    const f = getFiltered();
    out.describe = { matches: f.filter(b => b.fromPack).length };
    window._describeQ = '';

    // E — thumbnails resolve to the saved photo
    const thumb = await _resolveThumb({ sci: 'Packus onlyus1', name: 'Packonly Warbler 1' });
    out.thumb = { blob: typeof thumb === 'string' && thumb.startsWith('blob:') };

    // D — detail sheet for a pack-only bird
    const bird = allB.find(b => b.sci === 'Packus onlyus4');
    await openDet(bird);
    const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
    const img = await until(() => document.querySelector('#dp-gallery img.dp-img'));
    await until(() => /Text: Wikipedia/.test(document.getElementById('dp-learn')?.innerText || ''));
    const gtext = document.getElementById('dp-gallery')?.innerText || '';
    await until(() => img && img.complete);
    out.detail = {
      imgBlob: !!(img && img.src.startsWith('blob:')),
      imgDecoded: !!(img && img.naturalWidth > 0),
      savedLabel: /Saved/.test(document.getElementById('dp-rar')?.innerText || '') && !/Seen often here/.test(document.getElementById('dp-rar')?.innerText || ''),
      credit: /Photo: \(c\) Photographer/.test(gtext),
      text: /reed beds/.test(document.getElementById('dp-learn')?.innerText || ''),
      textCredit: /Text: Wikipedia \(CC BY-SA\)/.test(document.getElementById('dp-learn')?.innerText || ''),
    };

    // E2 — a listed bird with no saved photo gets the offline silhouette, not a blank
    try { closeDet(); } catch (_) {}
    go('discover');
    // v85: offline boot now loads the saved area checklist, which (with this
    // 8-bird test pack) trims POOL to the pack. Clear it so built-in birds with
    // no saved photo are listed again, as they are with a real country pack.
    idChecklist = null; buildRender();
    const cardImgs = () => [...document.querySelectorAll('#blist img, .bcard img')];
    document.getElementById('blist-title')?.scrollIntoView({ block: 'start' });
    await until(() => cardImgs().some(i => i.src.startsWith('data:image/svg+xml') && i.src.includes('EAF3EE')), 6000);
    out.silhouette = cardImgs().some(i => i.src.startsWith('data:image/svg+xml') && i.src.includes('EAF3EE'));

    // F — live-only features
    buildRadarFromCache();
    out.radar = document.getElementById('radar-list').innerText.trim();
    const fakeInput = { files: [new File([new Uint8Array([1, 2, 3])], 'b.jpg', { type: 'image/jpeg' })], value: 'x' };
    await handleImg(fakeInput);
    out.photoId = document.getElementById('ai-fail-inner').innerText;
    return out;
  });

  const results = {
    downloadedOnline: dl.status === 'complete' && dl.fetched === 8,
    reallyOffline: r.online === false,
    A_listHasSavedBirds: r.browse.saved >= 6 && r.browse.hasPackOnly,
    A_noDuplicates: r.browse.robinOnce,
    B_searchFindsSaved: r.search.found,
    C_describeMatchesSavedText: r.describe.matches >= 1,
    D_detailSavedPhoto: r.detail.imgBlob,
    D_detailPhotoRenders: r.detail.imgDecoded,
    D_detailNoFrequencyClaim: r.detail.savedLabel,
    E_noBlankCardsOffline: r.silhouette,
    D_detailPhotoCredit: r.detail.credit,
    D_detailSavedText: r.detail.text,
    D_detailTextCredit: r.detail.textCredit,
    E_thumbFromPack: r.thumb.blob,
    F_radarCalmLine: /^You're offline for now. Recent sightings will be back when you are./.test(r.radar) && !/photo/i.test(r.radar) && !/Offline packs/.test(r.radar), // v85 card (pack saved → no tip)
    F_photoIdCalmLine: /Photo ID needs a connection/.test(r.photoId) && /Your downloaded birds are still here/.test(r.photoId),
    G_noPageErrors: errors.length === 0,
  };

  // Optional screenshots of the offline experience: SHOTS=/some/dir node …
  if (process.env.SHOTS) {
    await page.setViewportSize({ width: 430, height: 860 });
    await page.evaluate(() => { try { closeAI(); } catch (_) {} openDet(allB.find(b => b.sci === 'Packus onlyus4')); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: process.env.SHOTS + '/offline-detail.png' });
    await page.evaluate(() => { try { closeDet(); } catch (_) {} document.querySelectorAll('.overlay.show,.sheet-overlay.show').forEach(e => e.classList.remove('show')); go('discover'); document.getElementById('radar-list')?.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: process.env.SHOTS + '/offline-discover.png' });
    await page.evaluate(() => { const el = document.getElementById('blist-title'); el?.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: process.env.SHOTS + '/offline-list.png' });
  }

  await ctx.setOffline(false);
  await page.evaluate(() => window._packDelete('GB')).catch(() => {});
  await browser.close();
  console.log(JSON.stringify({ dl, r, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ OFFLINE PACK ACCEPTANCE PASSED' : '\n❌ OFFLINE PACK ACCEPTANCE FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
