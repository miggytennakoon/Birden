// Phase 5 — pack photo resolver (_packResolvePhoto).
// Mocks iNaturalist + Wikipedia + Commons so the licence logic is deterministic:
//   A. scans taxon_photos and skips NC/ARR to return the first CC-BY-SA photo
//   B. iNat has only NC → falls back to Wikipedia, verifying the Commons licence
//   C. everything NC + Wikipedia non-free → returns null (caller uses POOL art)
//   D. allowNC:true accepts a CC-BY-NC iNat photo
// Run: node tests/pack-photo.spec.mjs   (server on :8777 serving the repo root)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = 'http://localhost:8777/birden_v109.html';

// ---- mock payload builders ----
const inatTaxa = (id, sci) => ({ results: [{ id, name: sci, preferred_common_name: '', default_photo: null }] });
const photo = (id, lic) => ({ photo: { id, license_code: lic, medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/medium.jpg`, attribution: `(c) obs${id}, some rights reserved (${(lic||'').toUpperCase()})` } });
const inatTaxon = (photos) => ({ results: [{ taxon_photos: photos }] });
const wikiImg = (file) => ({ query: { pages: { 1: { pageid: 1, pageimage: file, thumbnail: { source: `https://upload.wikimedia.org/wikipedia/commons/thumb/${file}/500px-${file}` } } } } });
const wikiNoImg = () => ({ query: { pages: { 1: { pageid: 1 } } } });
const commonsLic = (shortName, author) => ({ query: { pages: { 1: { imageinfo: [{ extmetadata: { LicenseShortName: { value: shortName }, Artist: { value: author } } }] } } } });

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  // Scenario registry keyed by the sci name we query with.
  const routes = {
    // A: taxon_photos = [ARR, NC, CC-BY-SA, CC0] → expect the CC-BY-SA (first clean).
    'Turdus merula':  { taxonId: 101, photos: inatTaxon([photo(1,'c'), photo(2,'cc-by-nc'), photo(3,'cc-by-sa'), photo(4,'cc0')]) },
    // B: iNat only NC → Wikipedia lead image, Commons says CC BY-SA.
    'Erithacus rubecula': { taxonId: 102, photos: inatTaxon([photo(5,'cc-by-nc'), photo(6,null)]), wiki: wikiImg('Robin.jpg'), commons: commonsLic('CC BY-SA 4.0', '<a>Jane Doe</a>') },
    // C: iNat only NC, Wikipedia image but Commons is non-free → null.
    'Columba livia':  { taxonId: 103, photos: inatTaxon([photo(7,'cc-by-nc')]), wiki: wikiImg('Pigeon.jpg'), commons: commonsLic('Fair use', '') },
    // D: iNat only NC — but with allowNC we accept it (tested via query flag).
    'Passer domesticus': { taxonId: 104, photos: inatTaxon([photo(8,'cc-by-nc')]) },
  };

  await page.route('**/*', route => {
    const url = route.request().url();
    const q = decodeURIComponent(url);
    // iNat taxa search
    let m = q.match(/api\.inaturalist\.org\/v1\/taxa\?q=([^&]+)/);
    if (m) {
      const sci = m[1].replace(/\+/g, ' ');
      const r = routes[sci];
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r ? inatTaxa(r.taxonId, sci) : { results: [] }) });
    }
    // iNat full taxon record
    m = q.match(/api\.inaturalist\.org\/v1\/taxa\/(\d+)/);
    if (m) {
      const id = +m[1];
      const r = Object.values(routes).find(x => x.taxonId === id);
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r ? r.photos : { results: [] }) });
    }
    // Wikipedia pageimages
    m = q.match(/en\.wikipedia\.org\/w\/api\.php.*titles=([^&]+)/);
    if (m) {
      const title = m[1].replace(/\+/g, ' ');
      const r = routes[title];
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r?.wiki || wikiNoImg()) });
    }
    // Commons imageinfo
    m = q.match(/commons\.wikimedia\.org\/w\/api\.php.*titles=File:([^&]+)/);
    if (m) {
      const file = m[1].replace(/\+/g, ' ');
      const r = Object.values(routes).find(x => x.wiki && JSON.stringify(x.wiki).includes(file));
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r?.commons || { query: { pages: {} } }) });
    }
    // allow the page shell + anything else through
    return route.continue();
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window._packResolvePhoto === 'function', null, { timeout: 10000 });

  const call = (sp, opts) => page.evaluate(([s, o]) => window._packResolvePhoto(s, o), [sp, opts || {}]);

  const A = await call({ sci: 'Turdus merula', name: 'Common Blackbird' });
  const B = await call({ sci: 'Erithacus rubecula', name: 'European Robin' });
  const C = await call({ sci: 'Columba livia', name: 'Rock Pigeon' });
  const Dstrict = await call({ sci: 'Passer domesticus', name: 'House Sparrow' });
  const Dnc = await call({ sci: 'Passer domesticus', name: 'House Sparrow' }, { allowNC: true });

  const results = {
    A_picksFirstClean:   A && A.source === 'inat' && A.license === 'cc-by-sa' && /\/3\/medium\.jpg/.test(A.url),
    A_hasAttribution:    !!(A && A.attribution && /CC[\s-]?BY[\s-]?SA/i.test(A.attribution)),
    B_wikiFallbackClean: B && B.source === 'wikipedia' && B.license === 'cc-by-sa' && /Jane Doe/.test(B.attribution || ''),
    C_nullWhenNoClean:   C === null,
    D_strictRejectsNC:   Dstrict === null,
    D_allowNCacceptsNC:  Dnc && Dnc.source === 'inat' && Dnc.license === 'cc-by-nc',
    noPageErrors:        errors.length === 0,
  };

  await browser.close();
  console.log(JSON.stringify({ A, B, C, Dstrict, Dnc, results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ PACK PHOTO RESOLVER PASSED' : '\n❌ PACK PHOTO RESOLVER FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
