// v106 part one: the feed shows only a region or country, place names never carry coordinates, regions reach the
// account, Discover without eBird stays local, Wikipedia is credited and never kept waiting, the website can be
// zoomed, text follows Larger Text in the app, and tap areas are 44 pt.
//   python3 -m http.server 8777 & node tests/safety-v106.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const FAKE = read('./fixtures/fake-supabase.js');
const SQL = read('../supabase/migrations/20261222_feed_and_regions.sql').replace(/--.*$/gm, '');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const COORDS = /-?\d+\.\d{3,}/;

async function open({ loc = { lat: 3.139, lng: 101.687, label: 'Kuala Lumpur', cc: 'MY' }, region = 'asia', ebird = 'fail', wiki = 'ok', native = false, seed = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.includes('/functions/v1/ebird/')) return ebird === 'ok' ? r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(/geo\/recent\?/.test(u) ? [{ speciesCode: 'commyn', comName: 'Common Myna', sciName: 'Acridotheres tristis', lat: 3.14, lng: 101.69, obsDt: '2026-12-20 08:00', locName: 'KLCC Park' }] : []) })
      : r.fulfill({ status: 502, headers: { 'access-control-allow-origin': '*' }, body: '{"error":"upstream"}' });
    if (u.includes('/page/summary/')) return wiki === 'hang' ? null : r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ type: 'standard', title: 'Common myna', extract: 'The common myna is a bird.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Common_myna' } } }) });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([loc, region, native, seed]) => {
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_loc: JSON.stringify({ loc, locRegion: region }), ...seed }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (native) window.Capacitor = { isNativePlatform: () => true, Plugins: {} };
  }, [loc, region, native, seed]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  return p;
}

// ── Place names
let p = await open();
const names = await p.evaluate(() => ['Home garden 6.82574, 80.52310', 'Central Province LK-Central Province (7.1234,80.6234)', 'KLCC Park, Kuala Lumpur MY-Kuala Lumpur (3.1234,101.7123)', '6.82574, 80.52310', 'Hyde Park, London', 'A1 road'].map(_cleanPlace));
R.placeNamesLoseCoordinates = JSON.stringify(names) === JSON.stringify(['Home garden', 'Central Province', 'KLCC Park, Kuala Lumpur', null, 'Hyde Park, London', 'A1 road']);
R.eBirdImportCleans = await p.evaluate(() => {
  const csv = 'Submission ID,Common Name,Scientific Name,Taxonomic Order,Count,State/Province,County,Location ID,Location,Latitude,Longitude,Date,Time\n'
    + 'S1,Common Myna,Acridotheres tristis,1,2,MY-14,,L1,Home garden 3.13912 101.68712,3.13912,101.68712,2026-12-01,08:00 AM\n'
    + 'S2,Common Myna,Acridotheres tristis,1,2,MY-14,,L2,"Taman Tugu 3.13912, 101.68712",3.13912,101.68712,2026-12-02,08:00 AM';
  return (_parseEbirdCSV(csv)||[{city:"1.2345"}]).every(r => !/\d\.\d{3}/.test(r.city || ''));
}).catch(e => String(e));

// ── Discover with eBird down: only this area's birds, and honest words
const dis = await p.evaluate(() => ({ sci: allB.filter(b => b._tag === 'common').map(b => b.sci), desc: document.getElementById('blist-desc').textContent, credit: document.querySelector('#p-discover .ebird-credit').hidden }));
R.noGlobalLeaksInMalaysia = !['Branta canadensis', 'Anas platyrhynchos', 'Gallinula chloropus'].some(s => dis.sci.includes(s)) && dis.sci.length > 0;
R.saysCommonBirdsForTheArea = /^Common birds for Malaysia · common → rare$/.test(dis.desc);
R.noEbirdCreditWithoutEbird = dis.credit === true;

// ── The feed: a region or a country, never numbers
await p.evaluate(async () => {
  window.__rpc = { community_stats: { data: { birders: 12, sightings: 40, species: 20, week: 3 }, error: null },
    community_feed: { data: [{ username: 'sam', location_name: 'Malacca', country: 'MY', sightings: 2, latest: new Date().toISOString() }, { username: 'jo', location_name: null, country: 'LK', sightings: 1, latest: new Date().toISOString() }], error: null } };
  await loadCommunitySightings();
});
const feed = await p.evaluate(() => document.getElementById('comm-feed').textContent.replace(/\s+/g, ' '));
R.feedShowsRegionOrCountry = /in Malacca/.test(feed) && /in Sri Lanka/.test(feed) && !COORDS_TEST(feed);
await p.context().close();
function COORDS_TEST(t) { return COORDS.test(t); }

// ── Regions reach the account, and only the region columns are sent
p = await open({ ebird: 'ok' });
const reg = await p.evaluate(async () => {
  const day = '2026-03-21', at = '2026-03-21T00:00:00+00:00';
  __db.sightings.push({ id: 1, user_id: 'u-me', bird_name: 'Cinereous Tit', bird_sci: 'Parus cinereus', logged_at: at, location_name: 'Kandy', iso_subdivision: null, subdivision_label: null },
    { id: 2, user_id: 'u-me', bird_name: 'Rock Pigeon', bird_sci: 'Columba livia', logged_at: at, location_name: 'Galle', iso_subdivision: 'LK-3', subdivision_label: 'Southern' });
  LL = [{ name: 'Cinereous Tit', sci: 'Parus cinereus', date: day, count: 1, history: [{ date: day, city: 'Kandy', lat: 7.29, lng: 80.63, isoSubdivision: 'LK-2', subdivisionLabel: 'Central Province' }] },
    { name: 'Rock Pigeon', sci: 'Columba livia', date: day, count: 1, history: [{ date: day, city: 'Galle', isoSubdivision: 'LK-9', subdivisionLabel: 'Other' }] },
    { name: 'Common Myna', sci: 'Acridotheres tristis', date: '2026-12-01', count: 1, history: [{ date: '2026-12-01', city: 'Home garden 6.82574, 80.52310', lat: 6.8, lng: 80.5 }] }];
  sbUser = { id: 'u-me' }; __net.length = 0;
  const ok = await syncSightingsToCloud();
  const rows = __db.sightings;
  return { ok, tit: rows.find(r => r.id === 1), pigeon: rows.find(r => r.id === 2), myna: rows.find(r => r.bird_sci === 'Acridotheres tristis'), ups: __net.filter(n => n.table === 'sightings' && n.op === 'update').length };
});
R.regionFilledInTheAccount = reg.ok && reg.tit.iso_subdivision === 'LK-2' && reg.tit.subdivision_label === 'Central Province';
R.existingRegionLeftAlone = reg.pigeon.iso_subdivision === 'LK-3' && reg.ups === 1;
R.newRowsHaveNoCoordinatesInTheName = reg.myna && reg.myna.location_name === 'Home garden';
R.backfillAfterPull = /pullSightingsFromCloud[\s\S]*?_backfillRegions\(\)/.test(read('../index.html'));

// ── Bird page: Wikipedia credited, at least 12 px
const wk = await p.evaluate(async () => {
  await loadBirdWikiInfo({ name: 'Common Myna', sci: 'Acridotheres tristis', learn: 'A familiar bird of towns.' });
  const a = document.querySelector('#dp-learn .wiki-credit a');
  return a && { href: a.getAttribute('href'), size: parseFloat(getComputedStyle(a).fontSize), text: a.closest('.wiki-credit').textContent };
});
R.wikipediaCredited = !!wk && wk.href === 'https://en.wikipedia.org/wiki/Common_myna' && /From Wikipedia \(CC BY-SA\)/.test(wk.text) && wk.size >= 12;
await p.context().close();

// ── Bird page: never more than about 6 seconds of "Loading"
p = await open({ wiki: 'hang' });
const slow = await p.evaluate(async () => {
  for (let i = 0; !supa && i < 50; i++) await new Promise(r => setTimeout(r, 100));
  if (supa) supa.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise(() => {}) }) }) }); // the cache never answers
  const t = Date.now(); loadBirdWikiInfo({ name: 'House Crow', sci: 'Corvus splendens', learn: 'A bold, clever crow of towns and ports.' });
  while (!/About this bird/.test(document.getElementById('dp-learn').textContent) && Date.now() - t < 9000) await new Promise(r => setTimeout(r, 100));
  return { ms: Date.now() - t, text: document.getElementById('dp-learn').textContent };
});
R.builtInFactWithinSixSeconds = /bold, clever crow/.test(slow.text) && slow.ms >= 5500 && slow.ms <= 7000;
await p.context().setOffline(true);
const off = await p.evaluate(async () => { await loadBirdWikiInfo({ name: 'House Sparrow', sci: 'Passer domesticus', learn: 'Lives wherever people do, almost everywhere.' }); return document.getElementById('dp-learn').textContent; });
R.offlineFallsBackAtOnce = /Lives wherever people do/.test(off);
await p.context().close();

// ── Zoom: allowed on the website, not in the app
p = await open();
const web = await p.evaluate(() => ({ ...(() => { document.querySelectorAll('.chip, .set-sw').forEach(e => { for (let n = e; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).display === 'none') n.style.display = 'block'; }); return {}; })(), vp: document.querySelector('meta[name=viewport]').content, chip: (() => { const c = document.querySelector('.chip'); const s = getComputedStyle(c, '::before'); return [parseFloat(s.height), parseFloat(s.width)]; })(),
  sw: parseFloat(getComputedStyle(document.querySelector('.set-sw'), '::before').height), pad: parseFloat(getComputedStyle(document.getElementById('p-discover')).paddingBottom),
  fab: (() => { const r = document.getElementById('id-fab').getBoundingClientRect(); return innerHeight - r.top; })(), root: getComputedStyle(document.documentElement).fontSize, body: getComputedStyle(document.body).fontSize }));
R.websiteCanZoom = !/user-scalable=no|maximum-scale/.test(web.vp);
R.tapAreas44 = web.chip[0] >= 44 && web.chip[1] >= 44 && web.sw >= 44;
R.binocularsNeverCover = web.pad >= web.fab + 8;
R.defaultLookUnchanged = web.root === '16px' && web.body === '14px';
await p.context().close();
p = await open({ native: true });
R.appKeepsFixedScale = await p.evaluate(() => /user-scalable=no/.test(document.querySelector('meta[name=viewport]').content) && !!document.documentElement.dataset.textScale);
await p.context().close();

// ── The migration
R.sqlFeedRegionOnly = /returns table \(username text, location_name text, country text/.test(SQL) && !/x\.location_name/.test(SQL) && /subdivision_label ~ '\[0-9\]'/.test(SQL);
R.sqlRegionColumnsOnly = /grant update \(iso_subdivision, subdivision_label\) on public\.sightings to authenticated/.test(SQL) && /revoke update on public\.sightings from anon, authenticated/.test(SQL);
R.sqlOneStep = /^\s*begin;/.test(SQL) && /commit;\s*$/.test(SQL);
R.privacyPageSaysRegion = /region or country of your sightings/.test(read('../privacy/index.html'));

R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ SAFETY v106 PASSED' : '\n❌ SAFETY v106 FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
