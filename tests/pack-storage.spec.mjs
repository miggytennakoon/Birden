// Phase 5 — pack IndexedDB storage + manifest layer.
// Exercises real IndexedDB in-browser: seed a pack, mark species fetched with a
// photo blob, recount progress, resume-queue, photo blob round-trip, delete.
// Run: node tests/pack-storage.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v114.html';

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packSeed === 'function', null, { timeout: 10000 });

  const out = await page.evaluate(async () => {
    const C = 'TESTLAND';
    // clean slate in case a previous run left data
    await window._packDelete(C);

    const species = [
      { sci: 'Turdus merula', name: 'Common Blackbird' },
      { sci: 'Erithacus rubecula', name: 'European Robin' },
      { sci: 'Columba livia', name: 'Rock Pigeon' },
      { sci: '', name: 'Bad (no sci)' }, // should be filtered out by _packSeed
    ];

    // 1. seed
    const m0 = await window._packSeed(C, 'Testland', species);
    const allAfterSeed = await window._packSpeciesAll(C);

    // 2. idempotent re-seed must not wipe progress: mark one fetched first, re-seed
    const blobBytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4, 5, 6]); // 10 bytes
    const blob = new Blob([blobBytes], { type: 'image/jpeg' });
    const rec = await window._packSpeciesGet(C, 'Turdus merula');
    rec.state = 'fetched'; rec.hasPhoto = true; rec.bytes = blob.size;
    rec.photoLicense = 'cc-by-sa'; rec.photoAttribution = 'obs · CC BY-SA'; rec.photoSource = 'inat';
    await window._packSpeciesPut(rec);
    await window._packPhotoPut(C, 'Turdus merula', blob, { license: 'cc-by-sa' });

    // mark one failed, leave one pending
    const rec2 = await window._packSpeciesGet(C, 'Columba livia');
    rec2.state = 'failed'; rec2.err = 'network'; await window._packSpeciesPut(rec2);

    const m1reseed = await window._packSeed(C, 'Testland', species); // must preserve states
    const blackbirdAfterReseed = await window._packSpeciesGet(C, 'Turdus merula');

    // 3. recount
    const m2 = await window._packRecount(C);

    // 4. resume queue = pending + failed
    const pending = await window._packSpeciesPending(C);

    // 5. photo blob round-trips as an object URL
    const url = await window._packPhotoObjectURL(C, 'Turdus merula');
    const urlOk = typeof url === 'string' && url.startsWith('blob:');
    if (url) URL.revokeObjectURL(url);

    // 6. manifest list includes our pack
    const list = await window._packManifestList();

    // 7. storage helpers don't throw
    const persist = await window._packRequestPersist();
    const est = await window._packStorageEstimate();

    // 8. delete removes everything
    await window._packDelete(C);
    const afterDelete = {
      manifest: await window._packManifestGet(C),
      species: await window._packSpeciesAll(C),
      photo: await window._packPhotoGet(C, 'Turdus merula'),
    };

    return {
      seededTotal: m0 && m0.total,
      seedFiltersBadSci: allAfterSeed.length,                 // expect 3 (bad one dropped)
      reseedPreservesState: blackbirdAfterReseed.state,       // expect 'fetched'
      recount: { total: m2.total, fetched: m2.fetched, failed: m2.failed, bytes: m2.bytes, status: m2.status },
      pendingCount: pending.length,                           // expect 2 (robin pending + pigeon failed)
      pendingHasFailed: pending.some(r => r.sci === 'Columba livia'),
      urlOk,
      listHasPack: list.some(p => p.country === C),
      persistIsBool: typeof persist === 'boolean',
      estimateOk: est === null || typeof est === 'object',
      afterDelete: {
        manifestGone: afterDelete.manifest == null,
        speciesGone: afterDelete.species.length === 0,
        photoGone: afterDelete.photo == null,
      },
    };
  });

  const r = out;
  const results = {
    seededTotal3: r.seededTotal === 3,
    seedFiltersBadSci: r.seedFiltersBadSci === 3,
    reseedPreservesState: r.reseedPreservesState === 'fetched',
    recountTotal3: r.recount.total === 3,
    recountFetched1: r.recount.fetched === 1,
    recountFailed1: r.recount.failed === 1,
    recountBytes10: r.recount.bytes === 10,
    recountStatus: r.recount.status === 'idle', // 1 fetched + 1 failed, 1 still pending → not done, status unchanged
    pending2: r.pendingCount === 2,
    pendingHasFailed: r.pendingHasFailed === true,
    photoUrlRoundTrip: r.urlOk === true,
    listHasPack: r.listHasPack === true,
    persistBool: r.persistIsBool === true,
    estimateOk: r.estimateOk === true,
    deleteClears: r.afterDelete.manifestGone && r.afterDelete.speciesGone && r.afterDelete.photoGone,
    noPageErrors: errors.length === 0,
  };

  await browser.close();
  console.log(JSON.stringify({ raw: r, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ PACK STORAGE PASSED' : '\n❌ PACK STORAGE FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
