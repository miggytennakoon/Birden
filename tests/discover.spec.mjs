// Discover "describe" ranking test.
// The old describe filters were hard ANDs — one slightly-off answer gave
// "0 matches" (e.g. Tiny + black + flying hid the Siskin). Now describe chips
// RANK instead of exclude. This test mocks a realistic December Manchester eBird
// list (~60 species), then checks that:
//   1. Tiny + black + "only saw it flying" puts a small black-ish finch/tit
//      (Siskin / Goldfinch / Great Tit / Coal Tit) in the top 10.
//   2. Every individual chip (and a few combos) still returns results.
//   3. No console errors anywhere.
// Needs an HTTP origin (so eBird fetch can be route-mocked with CORS headers):
//   python3 -m http.server 8777    # or: preview "birden"
//   node tests/discover.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;

const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

// A realistic-ish December Manchester (UK) list. sciName drives POOL/trait
// matching; many of these are intentionally NOT in POOL to exercise enrichment.
const MANCHESTER = [
  ['Eurasian Siskin', 'Spinus spinus'],
  ['European Goldfinch', 'Carduelis carduelis'],
  ['European Greenfinch', 'Chloris chloris'],
  ['Common Chaffinch', 'Fringilla coelebs'],
  ['Eurasian Bullfinch', 'Pyrrhula pyrrhula'],
  ['Lesser Redpoll', 'Acanthis cabaret'],
  ['Eurasian Blue Tit', 'Cyanistes caeruleus'],
  ['Great Tit', 'Parus major'],
  ['Coal Tit', 'Periparus ater'],
  ['Long-tailed Tit', 'Aegithalos caudatus'],
  ['European Robin', 'Erithacus rubecula'],
  ['Eurasian Blackbird', 'Turdus merula'],
  ['Song Thrush', 'Turdus philomelos'],
  ['Redwing', 'Turdus iliacus'],
  ['Fieldfare', 'Turdus pilaris'],
  ['European Starling', 'Sturnus vulgaris'],
  ['Eurasian Wren', 'Troglodytes troglodytes'],
  ['Dunnock', 'Prunella modularis'],
  ['House Sparrow', 'Passer domesticus'],
  ['Eurasian Magpie', 'Pica pica'],
  ['Carrion Crow', 'Corvus corone'],
  ['Eurasian Jackdaw', 'Coloeus monedula'],
  ['Rook', 'Corvus frugilegus'],
  ['Eurasian Jay', 'Garrulus glandarius'],
  ['Common Wood-Pigeon', 'Columba palumbus'],
  ['Feral Pigeon', 'Columba livia'],
  ['Collared Dove', 'Streptopelia decaocto'],
  ['Common Chiffchaff', 'Phylloscopus collybita'],
  ['Goldcrest', 'Regulus regulus'],
  ['Pied Wagtail', 'Motacilla alba'],
  ['Grey Wagtail', 'Motacilla cinerea'],
  ['Great Spotted Woodpecker', 'Dendrocopos major'],
  ['Green Woodpecker', 'Picus viridis'],
  ['Eurasian Nuthatch', 'Sitta europaea'],
  ['Eurasian Treecreeper', 'Certhia familiaris'],
  ['Common Kingfisher', 'Alcedo atthis'],
  ['Grey Heron', 'Ardea cinerea'],
  ['Little Egret', 'Egretta garzetta'],
  ['Mute Swan', 'Cygnus olor'],
  ['Canada Goose', 'Branta canadensis'],
  ['Greylag Goose', 'Anser anser'],
  ['Mallard', 'Anas platyrhynchos'],
  ['Eurasian Teal', 'Anas crecca'],
  ['Tufted Duck', 'Aythya fuligula'],
  ['Common Moorhen', 'Gallinula chloropus'],
  ['Eurasian Coot', 'Fulica atra'],
  ['Black-headed Gull', 'Chroicocephalus ridibundus'],
  ['Common Gull', 'Larus canus'],
  ['Herring Gull', 'Larus argentatus'],
  ['Lesser Black-backed Gull', 'Larus fuscus'],
  ['Common Buzzard', 'Buteo buteo'],
  ['Eurasian Sparrowhawk', 'Accipiter nisus'],
  ['Common Kestrel', 'Falco tinnunculus'],
  ['Eurasian Collared-Dove', 'Streptopelia decaocto'],
  ['Common Pheasant', 'Phasianus colchicus'],
  ['Grey Partridge', 'Perdix perdix'],
  ['Meadow Pipit', 'Anthus pratensis'],
  ['Reed Bunting', 'Emberiza schoeniclus'],
  ['Yellowhammer', 'Emberiza citrinella'],
  ['Stonechat', 'Saxicola rubicola'],
];

const obs = MANCHESTER.map(([comName, sciName], i) => ({
  speciesCode: 'sp' + i,
  comName, sciName,
  locName: 'Manchester area',
  obsDt: '2026-12-05 09:' + String(10 + (i % 50)).padStart(2, '0'),
  howMany: 1 + (i % 4),
  lat: 53.4808 + (i % 7) * 0.01,
  lng: -2.2426 - (i % 5) * 0.01,
  obsReviewed: false,
}));

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro

  // Only real JS errors fail the test — network aborts (the external resources we
  // deliberately block below) and CORS noise are expected and ignored.
  const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) consoleErrors.push(m.text()); });
  page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) consoleErrors.push(String(e)); });

  // Mock eBird recent-observations with CORS headers so the cross-origin fetch succeeds.
  await page.route('**/data/obs/geo/recent**', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(obs),
    })
  );
  // Stop any other external calls (photos, wiki, geocode) from hanging the test.
  await page.route('**://**', r => {
    const u = r.request().url();
    if (u.includes('localhost') || u.includes('/functions/v1/ebird')) return r.continue();
    return r.abort().catch(() => {});
  });

  // Seed Manchester as the saved location + skip onboarding, THEN load.
  await page.addInitScript(() => {
    localStorage.setItem('birden_ob_v', '77');
    localStorage.setItem('birden_loc', JSON.stringify({
      loc: { lat: 53.4808, lng: -2.2426, label: 'Manchester, United Kingdom' }, locRegion: 'uk',
    }));
  });
  await page.goto(BASE, { waitUntil: 'load' });

  // Wait for the radar fetch to populate the master list.
  await page.waitForFunction(() => Array.isArray(window.allB) && window.allB.length > 40, null, { timeout: 15000 });

  // Helper: set describe chips and read the ranked card names.
  const rank = (size, colors, beh, hab) => page.evaluate(({ size, colors, beh, hab }) => {
    filt = { size: size || [], colors: colors || [], beh: beh || [], hab: hab || [] };
    window._describeShowAll = false;
    window._describeQ = '';
    renderBirds();
    return [...document.querySelectorAll('#blist .bcard .bcard-name')].map(e => e.textContent);
  }, { size, colors, beh, hab });

  // 1) The headline case: Tiny + black + only-saw-it-flying.
  const names = await rank(['tiny'], ['black'], ['flying'], []);
  const top10 = names.slice(0, 10);
  const wanted = ['Siskin', 'Goldfinch', 'Great Tit', 'Coal Tit'];
  const hit = top10.find(n => wanted.some(w => n.includes(w)));
  console.log('Top 10 (tiny+black+flying):', top10);
  console.log('target in top 10:', hit || 'NONE');

  // 2) Every chip returns at least one result (ranking never empties the list).
  const sizes = ['tiny', 'small', 'medium', 'large'];
  const behs = ['flying', 'soaring', 'tree', 'perched', 'ground', 'bush', 'water', 'hovering'];
  const habs = ['garden', 'open', 'forest', 'wetland', 'river', 'coastal'];
  const colorsAll = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'black', 'white', 'grey'];
  let emptyCombo = null;
  for (const s of sizes) if (!(await rank([s], [], [], [])).length) emptyCombo = 'size:' + s;
  for (const c of colorsAll) if (!emptyCombo && !(await rank([], [c], [], [])).length) emptyCombo = 'color:' + c;
  for (const b of behs) if (!emptyCombo && !(await rank([], [], [b], [])).length) emptyCombo = 'beh:' + b;
  for (const h of habs) if (!emptyCombo && !(await rank([], [], [], [h])).length) emptyCombo = 'hab:' + h;
  // A couple of awkward combos that used to return nothing.
  if (!emptyCombo && !(await rank(['tiny'], ['black'], ['flying'], ['open'])).length) emptyCombo = 'tiny+black+flying+open';
  if (!emptyCombo && !(await rank(['large'], ['purple'], ['hovering'], ['coastal'])).length) emptyCombo = 'large+purple+hovering+coastal';
  console.log('empty combo:', emptyCombo || 'none — every chip returns results');

  // Confirm the empty state text never shows while birds are loaded.
  const emptyShown = await page.evaluate(() => getComputedStyle(document.getElementById('no-birds')).display !== 'none');

  console.log('console errors:', consoleErrors.length ? consoleErrors : 'none');

  const pass = !!hit && !emptyCombo && !emptyShown && consoleErrors.length === 0;
  console.log(pass ? '\n✅ DISCOVER RANKING PASSED' : '\n❌ DISCOVER RANKING FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
