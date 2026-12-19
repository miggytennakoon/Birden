// Phase 5 — download orchestrator (_packDownload / _packFetchOne / _packCancel).
// Mocks eBird + iNat + Wikipedia + photo bytes so a whole pack downloads offline:
//   A. full run → every species fetched, photo Blobs stored, status complete,
//      progress callbacks monotonic up to total
//   B. a species with no clean photo but with text → still 'fetched' (POOL art)
//   C. resume → a second run only touches rows that weren't done
//   D. cancel mid-run → stops early, status 'paused', queue partially done
// Run: node tests/pack-download.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v102.html';

// 1x1 jpeg-ish bytes (content doesn't matter, only that a Blob is stored).
const IMG = Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0, 1, 2, 3, 0xff, 0xd9]);

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // Mock country with 6 species. 'noclean0' has only an NC iNat photo + a non-free
  // Wikipedia image → no bundleable photo, but it DOES get Wikipedia summary text.
  const codes = ['s0', 's1', 's2', 's3', 's4', 'noclean0'];
  const sciOf = c => c === 'noclean0' ? 'Nulla nullissima' : 'Genus species' + c.slice(1);
  const taxId = c => 1000 + codes.indexOf(c);

  await page.route('**/*', async route => {
    const url = decodeURIComponent(route.request().url());
    const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

    // eBird spplist + taxonomy
    let m = url.match(/product\/spplist\/([A-Z]+)/);
    if (m) return json(codes);
    m = url.match(/ref\/taxonomy\/ebird\?species=([^&]+)/);
    if (m) return json(m[1].split(',').map(c => ({ speciesCode: c, category: 'species', sciName: sciOf(c), comName: 'Bird ' + c })));

    // iNat taxa search → taxon id
    m = url.match(/inaturalist\.org\/v1\/taxa\?q=([^&]+)/);
    if (m) {
      const sci = m[1].replace(/\+/g, ' ');
      const code = codes.find(c => sciOf(c) === sci);
      return json(code ? { results: [{ id: taxId(code), name: sci }] } : { results: [] });
    }
    // iNat full taxon → photos. noclean0 → only NC; others → a CC-BY-SA photo.
    m = url.match(/inaturalist\.org\/v1\/taxa\/(\d+)/);
    if (m) {
      const id = +m[1];
      const code = codes.find(c => taxId(c) === id);
      const lic = code === 'noclean0' ? 'cc-by-nc' : 'cc-by-sa';
      return json({ results: [{ taxon_photos: [{ photo: { id, license_code: lic, medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/medium.jpg`, attribution: `(c) o${id} (${lic.toUpperCase()})` } }] }] });
    }
    // Wikipedia REST summary (orchestrator text)
    m = url.match(/en\.wikipedia\.org\/api\/rest_v1\/page\/summary\/(.+)$/);
    if (m) return json({ type: 'standard', extract: 'A small bird. It lives in trees. It eats seeds.' });
    // Wikipedia pageimages (resolver fallback — only reached for noclean0)
    m = url.match(/en\.wikipedia\.org\/w\/api\.php/);
    if (m) {
      const t = url.match(/titles=([^&]+)/);
      return json({ query: { pages: { 1: { pageimage: 'X.jpg', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/X.jpg/500px-X.jpg' } } } } });
    }
    // Commons imageinfo → non-free for the fallback image (so noclean0 gets no photo)
    m = url.match(/commons\.wikimedia\.org\/w\/api\.php/);
    if (m) return json({ query: { pages: { 1: { imageinfo: [{ extmetadata: { LicenseShortName: { value: 'Fair use' }, Artist: { value: '' } } }] } } } });

    // photo bytes (iNat S3) → return the image blob
    if (/inaturalist-open-data\.s3\.amazonaws\.com\/.*\/medium\.jpg/.test(url))
      return route.fulfill({ contentType: 'image/jpeg', body: Buffer.from(IMG) });

    return route.continue();
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packDownload === 'function', null, { timeout: 10000 });

  const out = await page.evaluate(async () => {
    const C = 'DLTEST';
    await window._packDelete(C);

    // ---- A + B: full download ----
    const progress = [];
    const mFinal = await window._packDownload(C, 'DL Test', { concurrency: 3,
      onProgress: p => progress.push({ done: p.done, fetched: p.fetched, failed: p.failed, status: p.status }) });

    const rows = await window._packSpeciesAll(C);
    const byId = sci => rows.find(r => r.sci === sci);
    // count stored photo blobs
    let blobs = 0;
    for (const r of rows) { const ph = await window._packPhotoGet(C, r.sci); if (ph && ph.blob && ph.blob.size) blobs++; }

    const noclean = byId('Nulla nullissima');
    const monotonicDone = progress.every((p, i) => i === 0 || p.done >= progress[i - 1].done);
    const maxDone = Math.max(...progress.map(p => p.done));

    // ---- C: re-running a complete pack touches no rows (updatedAt unchanged) ----
    const stampsBefore = Object.fromEntries(rows.map(r => [r.sci, r.updatedAt]));
    await new Promise(r => setTimeout(r, 15));
    const mResume = await window._packDownload(C, 'DL Test', {});
    const rowsAfter = await window._packSpeciesAll(C);
    const resumeProcessed = rowsAfter.filter(r => r.updatedAt !== stampsBefore[r.sci]).length;

    const full = {
      finalStatus: mFinal.status,
      total: mFinal.total,
      fetched: mFinal.fetched,
      allRowsFetched: rows.every(r => r.state === 'fetched'),
      blobs,
      nocleanFetched: noclean && noclean.state === 'fetched',
      nocleanHasText: !!(noclean && noclean.info && noclean.info.description),
      nocleanNoPhoto: !!(noclean && noclean.hasPhoto === false),
      progressCount: progress.length,
      monotonicDone,
      maxDone,
      resumeProcessed,
      resumeStatus: mResume.status,
    };

    // ---- D: cancel mid-run on a fresh pack ----
    await window._packDelete(C);
    await window._packPrepare(C, 'DL Test');          // seed 6 pending rows
    let seen = 0;
    const dl = window._packDownload(C, 'DL Test', { concurrency: 1,
      onProgress: p => { seen = p.done; if (p.done >= 2 && p.status === 'downloading') window._packCancel(C); } });
    const mCancel = await dl;
    const rowsC = await window._packSpeciesAll(C);
    const doneC = rowsC.filter(r => r.state === 'fetched').length;

    // ---- E: resume after cancel finishes the rest, leaving done rows untouched ----
    const doneStamps = Object.fromEntries(rowsC.filter(r => r.state === 'fetched').map(r => [r.sci, r.updatedAt]));
    await new Promise(r => setTimeout(r, 15));
    const mResumed = await window._packDownload(C, 'DL Test', { concurrency: 2 });
    const rowsR = await window._packSpeciesAll(C);
    const resumed = {
      status: mResumed.status,
      allFetched: rowsR.every(r => r.state === 'fetched'),
      doneUntouched: Object.entries(doneStamps).every(([sci, ts]) => rowsR.find(r => r.sci === sci).updatedAt === ts),
    };

    await window._packDelete(C);
    return { full, cancel: { status: mCancel.status, done: doneC, total: mCancel.total, stoppedEarly: doneC < mCancel.total }, resumed };
  });

  const f = out.full, c = out.cancel;
  const results = {
    A_statusComplete: f.finalStatus === 'complete',
    A_total6: f.total === 6,
    A_allFetched: f.allRowsFetched === true,
    A_fetched6: f.fetched === 6,
    A_blobs5: f.blobs === 5,                    // 5 clean photos; noclean0 stores none
    A_progressMonotonic: f.monotonicDone === true,
    A_progressReachesTotal: f.maxDone === 6,
    B_nocleanFetched: f.nocleanFetched === true,
    B_nocleanHasText: f.nocleanHasText === true,
    B_nocleanNoPhoto: f.nocleanNoPhoto === true,
    C_resumeNoWork: f.resumeProcessed === 0,    // nothing left to do
    C_resumeStaysComplete: f.resumeStatus === 'complete',
    D_cancelPaused: c.status === 'paused',
    D_cancelStoppedEarly: c.stoppedEarly === true,
    D_cancelSomeDone: c.done >= 1,
    E_resumeCompletes: out.resumed.status === 'complete' && out.resumed.allFetched === true,
    E_resumeSkipsDone: out.resumed.doneUntouched === true,
    noPageErrors: errors.length === 0,
  };

  await browser.close();
  console.log(JSON.stringify({ out, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ PACK DOWNLOAD ORCHESTRATOR PASSED' : '\n❌ PACK DOWNLOAD ORCHESTRATOR FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
