// UK county-level "Regions Birded" test (Phase 4, branch phase4-uk-regions).
// Covers:
//   A. CSV import: GB rows use the County column -> isoSubdivision "GB-<County>"
//      + readable subdivisionLabel; non-GB rows keep their ISO code.
//   B. Regions modal under the UK shows county rows (readable names), no nations.
//   C. One-time migration: legacy GB-ENG entries with coords are re-resolved to
//      county level via (mocked) Nominatim; a coord-less entry buckets to
//      "Somewhere in England".
// Needs an HTTP origin:  python3 -m http.server 8777   (or preview "birden")
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

const CSV = [
  'Submission ID,Common Name,Scientific Name,Taxonomic Order,Count,State/Province,County,Location,Latitude,Longitude,Date,Time',
  'S1,Great Tit,Parus major,100,3,GB-ENG,Greater Manchester,Heaton Park,53.52,-2.25,2026-11-02,09:00',
  'S2,European Robin,Erithacus rubecula,101,1,GB-ENG,Greater Manchester,Heaton Park,53.52,-2.25,2026-11-03,09:10',
  'S3,Eurasian Siskin,Spinus spinus,102,1,GB-ENG,Norfolk,Whitlingham,52.62,1.33,2026-11-10,08:30',
  'S4,Northern Cardinal,Cardinalis cardinalis,103,2,US-CA,Alameda,Lake Merritt,37.80,-122.25,2026-10-01,07:30',
].join('\n');

const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;

async function newCtx(browser, { nominatim = false } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errors.push(String(e)); });
  if (nominatim) {
    // Mock reverse geocode: county depends on latitude.
    await page.route('**/reverse**', route => {
      const u = new URL(route.request().url());
      const lat = parseFloat(u.searchParams.get('lat'));
      const county = lat > 53 ? 'Greater Manchester' : 'Norfolk';
      route.fulfill({
        status: 200, contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ address: { country_code: 'gb', county, state: 'England' } }),
      });
    });
  }
  await page.route('**://**', r => {
    const u = r.request().url();
    if (u.includes('localhost') || (nominatim && u.includes('/reverse'))) return r.continue();
    return r.abort().catch(() => {});
  });
  return { ctx, page, errors };
}

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const results = {};

  // ---- A + B : CSV parse + modal county display ----
  {
    const { page, errors } = await newCtx(browser);
    await page.addInitScript(() => {
      localStorage.setItem('birden_ob_v', '78');
      localStorage.setItem('birden_gb_migrated', '1'); // don't let boot migration run here
      // Seed county-level life list (post-import/migration state).
      localStorage.setItem('birden_ll', JSON.stringify([
        { name: 'Great Tit', sci: 'Parus major', date: '2026-11-02', city: 'Manchester', isoSubdivision: 'GB-Greater Manchester', subdivisionLabel: 'Greater Manchester', count: 2, history: [] },
        { name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-11-03', city: 'Manchester', isoSubdivision: 'GB-Greater Manchester', subdivisionLabel: 'Greater Manchester', count: 1, history: [] },
        { name: 'Eurasian Siskin', sci: 'Spinus spinus', date: '2026-11-10', city: 'Norwich', isoSubdivision: 'GB-Norfolk', subdivisionLabel: 'Norfolk', count: 1, history: [] },
      ]));
    });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window._parseEbirdCSV === 'function', null, { timeout: 15000 });

    // A — parse the CSV.
    results.csv = await page.evaluate((csv) => {
      const rows = window._parseEbirdCSV(csv);
      const gb = rows.filter(r => (r.isoSubdivision || '').startsWith('GB'));
      const us = rows.find(r => r.name === 'Northern Cardinal');
      return {
        gbAllCountyKeyed: gb.length === 3 && gb.every(r => /^GB-(Greater Manchester|Norfolk)$/.test(r.isoSubdivision) && r.subdivisionLabel === r.isoSubdivision.slice(3)),
        noNationCodes: !rows.some(r => /^GB-(ENG|SCT|WLS|NIR)$/.test(r.isoSubdivision || '')),
        usKept: !!us && us.isoSubdivision === 'US-CA',
      };
    }, CSV);

    // B — regions modal.
    results.modal = await page.evaluate(() => {
      openRegionsModal();
      const list = document.getElementById('regions-list');
      const rowNames = [...list.querySelectorAll('.reg-region-row')].map(r => r.querySelector('div > div')?.textContent?.trim());
      const txt = list.innerText;
      return {
        rowNames,
        showsCounties: rowNames.some(n => /Greater Manchester/.test(n)) && rowNames.some(n => /Norfolk/.test(n)),
        noNations: !/\b(England|Scotland|Wales|Northern Ireland)\b/.test(txt),
        noBars: list.querySelectorAll('.reg-bar-track, .reg-bar-fill').length === 0,
      };
    });
    results.errorsAB = errors;
    await page.context().close();
  }

  // ---- C : migration ----
  {
    const { page, errors } = await newCtx(browser, { nominatim: true });
    await page.addInitScript(() => {
      localStorage.setItem('birden_ob_v', '78');
      localStorage.removeItem('birden_gb_migrated');
      localStorage.setItem('birden_ll', JSON.stringify([
        { name: 'Great Tit', sci: 'Parus major', date: '2026-11-02', city: 'Manchester', lat: 53.52, lng: -2.25, isoSubdivision: 'GB-ENG', count: 1, history: [{ date: '2026-11-02', city: 'Manchester', lat: 53.52, lng: -2.25, isoSubdivision: 'GB-ENG' }] },
        { name: 'Eurasian Siskin', sci: 'Spinus spinus', date: '2026-11-10', city: 'Norwich', lat: 52.62, lng: 1.33, isoSubdivision: 'GB-ENG', count: 1, history: [{ date: '2026-11-10', city: 'Norwich', lat: 52.62, lng: 1.33, isoSubdivision: 'GB-ENG' }] },
        { name: 'Carrion Crow', sci: 'Corvus corone', date: '2026-09-01', city: 'Unknown', isoSubdivision: 'GB-ENG', count: 1, history: [] }, // no coords
      ]));
    });
    await page.goto(BASE, { waitUntil: 'load' });
    // Boot kicks off migration at ~1.8s; 2 unique coords throttled ~1.1s each.
    await page.waitForFunction(
      () => Array.isArray(window.LL) && window.LL.every(e => !!e.subdivisionLabel),
      null, { timeout: 15000 }
    );
    results.migration = await page.evaluate(() => {
      const by = n => window.LL.find(e => e.name === n);
      return {
        manchester: by('Great Tit')?.isoSubdivision === 'GB-Greater Manchester' && by('Great Tit')?.subdivisionLabel === 'Greater Manchester',
        norfolk: by('Eurasian Siskin')?.isoSubdivision === 'GB-Norfolk',
        noCoordsBucket: by('Carrion Crow')?.isoSubdivision === 'GB-Somewhere in England',
        historyUpdated: by('Great Tit')?.history?.[0]?.subdivisionLabel === 'Greater Manchester',
      };
    });
    results.errorsC = errors;
    await page.context().close();
  }

  await browser.close();

  const A = results.csv, M = results.modal, C = results.migration;
  const pass =
    A.gbAllCountyKeyed && A.noNationCodes && A.usKept &&
    M.showsCounties && M.noNations && M.noBars &&
    C.manchester && C.norfolk && C.noCoordsBucket && C.historyUpdated &&
    results.errorsAB.length === 0 && results.errorsC.length === 0;

  console.log(JSON.stringify(results, null, 2));
  console.log(pass ? '\n✅ UK REGIONS PASSED' : '\n❌ UK REGIONS FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
