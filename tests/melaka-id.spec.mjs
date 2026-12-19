// "Huge white bird with black wing tips" in Melaka, Malaysia (Dec 2026).
// Merlin had Milky Stork / Asian Openbill / Painted Stork in its top 10; Birden
// didn't. Root causes: Describe only ranked eBird's last-7-days list (80 max,
// 30 km) plus the hand-made POOL, nearby birds with UNKNOWN colours outranked
// birds whose colours actually matched, and Milky Stork wasn't known at all.
//
// This test mocks:
//   • a realistic 7-day Melaka list with NO storks in it,
//   • the 30-day list (adds Asian Openbill), and
//   • the eBird Melaka checklist (product/spplist/MY-04 + taxonomy) with Milky Stork,
// then checks Large + white + black puts Milky Stork AND Asian Openbill in the top 10,
// and that grey/brown nearby herons don't crowd them out.
//   python3 -m http.server 8777 & node tests/melaka-id.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

const WEEK = [
  ['Great Egret','Ardea alba'],['Little Egret','Egretta garzetta'],['Eastern Cattle-Egret','Ardea coromanda'],
  ['Intermediate Egret','Ardea intermedia'],['Gray Heron','Ardea cinerea'],['Purple Heron','Ardea purpurea'],
  ['Striated Heron','Butorides striata'],['Javan Pond-Heron','Ardeola speciosa'],['Chinese Pond-Heron','Ardeola bacchus'],
  ['Black-crowned Night Heron','Nycticorax nycticorax'],['White-bellied Sea-Eagle','Haliaeetus leucogaster'],
  ['Brahminy Kite','Haliastur indus'],['Crested Serpent-Eagle','Spilornis cheela'],['Black-winged Kite','Elanus caeruleus'],
  ['Oriental Pied-Hornbill','Anthracoceros albirostris'],['House Crow','Corvus splendens'],['Large-billed Crow','Corvus macrorhynchos'],
  ['Javan Myna','Acridotheres javanicus'],['Common Myna','Acridotheres tristis'],['Asian Glossy Starling','Aplonis panayensis'],
  ['Spotted Dove','Spilopelia chinensis'],['Zebra Dove','Geopelia striata'],['Rock Pigeon','Columba livia'],
  ['Pink-necked Green-Pigeon','Treron vernans'],['Yellow-vented Bulbul','Pycnonotus goiavier'],['Olive-backed Sunbird','Cinnyris jugularis'],
  ['Brown-throated Sunbird','Anthreptes malacensis'],['Common Tailorbird','Orthotomus sutorius'],['Ashy Tailorbird','Orthotomus ruficeps'],
  ['Pacific Swallow','Hirundo tahitica'],['Barn Swallow','Hirundo rustica'],['Germain\'s Swiftlet','Aerodramus germani'],
  ['Collared Kingfisher','Todiramphus chloris'],['White-throated Kingfisher','Halcyon smyrnensis'],['Stork-billed Kingfisher','Pelargopsis capensis'],
  ['Blue-tailed Bee-eater','Merops philippinus'],['Common Iora','Aegithina tiphia'],['Pied Fantail','Rhipidura javanica'],
  ['Oriental Magpie-Robin','Copsychus saularis'],['Eurasian Tree Sparrow','Passer montanus'],['Scaly-breasted Munia','Lonchura punctulata'],
  ['White-headed Munia','Lonchura maja'],['Baya Weaver','Ploceus philippinus'],['Paddyfield Pipit','Anthus rufulus'],
  ['Common Sandpiper','Actitis hypoleucos'],['Wood Sandpiper','Tringa glareola'],['Common Redshank','Tringa totanus'],
  ['Pacific Golden-Plover','Pluvialis fulva'],['Lesser Sand-Plover','Anarhynchus mongolus'],['White-breasted Waterhen','Amaurornis phoenicurus'],
  ['Black-naped Oriole','Oriolus chinensis'],['Asian Koel','Eudynamys scolopaceus'],['Greater Coucal','Centropus sinensis'],
  ['Lesser Whistling-Duck','Dendrocygna javanica'],['Laced Woodpecker','Picus vittatus'],
];
const MONTH_EXTRA = [['Asian Openbill','Anastomus oscitans'],['Lesser Adjutant','Leptoptilos javanicus']];
const REGION_EXTRA = [['Milky Stork','Mycteria cinerea'],['Painted Stork','Mycteria leucocephala'],
  ['Black-headed Ibis','Threskiornis melanocephalus'],['Woolly-necked Stork','Ciconia episcopus']];

const mk = (list, start) => list.map(([comName, sciName], i) => ({
  speciesCode: 'c' + (start + i), comName, sciName, locName: 'Melaka', obsDt: '2026-12-08 08:00',
  howMany: 2, lat: 2.19 + (i % 5) * 0.01, lng: 102.25 + (i % 3) * 0.01, obsReviewed: false,
}));
const week = mk(WEEK, 0), month = [...week, ...mk(MONTH_EXTRA, 500)];
const ALL = [...WEEK, ...MONTH_EXTRA, ...REGION_EXTRA].map(([n, s], i) => ({ n, s, code: 'r' + i }));
const CORS = { 'Access-Control-Allow-Origin': '*' };
const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) errs.push(m.text()); });
  page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) errs.push(String(e)); });

  await page.route('**://**', r => {
    const u = r.request().url();
    if (u.includes('localhost')) return r.continue();
    if (u.includes('/functions/v1/ebird/')) {
      if (u.includes('/data/obs/geo/recent')) return json(r, /back=30/.test(u) ? month : week);
      if (u.includes('/product/spplist/')) return json(r, ALL.map(x => x.code));
      if (u.includes('/ref/taxonomy/ebird')) {
        const want = new Set((new URL(u).searchParams.get('species') || '').split(','));
        return json(r, ALL.filter(x => want.has(x.code)).map(x => ({ speciesCode: x.code, comName: x.n, sciName: x.s, category: 'species' })));
      }
      return json(r, []);
    }
    return r.abort().catch(() => {});
  });
  await page.addInitScript(() => {
    localStorage.setItem('birden_ob_v', '77');
    localStorage.setItem('birden_loc', JSON.stringify({
      loc: { lat: 2.19, lng: 102.25, label: 'Melaka, Malaysia', cc: 'MY', subdivisionCode: 'MY-04' }, locRegion: 'asia',
    }));
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => Array.isArray(window.allB) && window.allB.length > 40, null, { timeout: 15000 });
  await page.waitForTimeout(2500); // let the 30-day + checklist tiers arrive

  const rank = (size, colors, beh = []) => page.evaluate(({ size, colors, beh }) => {
    filt = { size, colors, beh, hab: [] };
    window._describeShowAll = false; window._describeQ = '';
    renderBirds();
    return [...document.querySelectorAll('#blist .bcard .bcard-name')].map(e => e.textContent);
  }, { size, colors, beh });

  const top = (await rank(['large'], ['white', 'black'])).slice(0, 10);
  console.log('Top 10 (large + white + black):', top);
  const has = n => top.some(t => t.includes(n));
  const top2 = (await rank(['large'], ['white', 'black'], ['flying'])).slice(0, 10);
  console.log('Top 10 (+ only saw it flying):', top2);
  // "Huge" (the word Miggy used) should put storks first.
  const huge = (await rank(['huge'], ['white', 'black'])).slice(0, 10);
  console.log('Top 10 (huge + white + black):', huge);
  const greyHeronHigh = !huge.slice(0, 3).some(t => /Milky Stork|Painted Stork|Asian Openbill/.test(t)) || huge.slice(0,3).some(t => /Gray Heron|Purple Heron/.test(t));
  const hugeHasMilky = huge.slice(0, 5).includes('Milky Stork');

  // What it actually was: a White-bellied Sea-Eagle (white below, grey above,
  // black flight feathers). It must be findable from what a beginner saw.
  const eagleWB = (await rank(['large'], ['white', 'black'])).slice(0, 10);
  const eagleWG = (await rank(['large'], ['white', 'grey'], ['soaring'])).slice(0, 5);
  console.log('Top 5 (large + white + grey, soaring):', eagleWG);
  const eagleOk = eagleWB.some(t => /Sea-Eagle/.test(t)) && eagleWG.some(t => /Sea-Eagle/.test(t));

  // Default list (no chips) stays "near you": checklist-only birds aren't padded in.
  const plain = await page.evaluate(() => { filt = { size: [], colors: [], beh: [], hab: [] }; renderBirds();
    return [...document.querySelectorAll('#blist .bcard .bcard-name')].map(e => e.textContent); });
  const plainHasMilky = plain.includes('Milky Stork');

  const ok = has('Milky Stork') && has('Asian Openbill') && top2.some(t => t.includes('Milky Stork')) && !greyHeronHigh && hugeHasMilky && !plainHasMilky && eagleOk && !errs.length;
  console.log({ eagleOk, hugeHasMilky, milky: has('Milky Stork'), openbill: has('Asian Openbill'), greyHeronHigh, plainHasMilky, errs });
  console.log(ok ? '\n✅ MELAKA ID PASSED' : '\n❌ MELAKA ID FAILED');
  await browser.close();
  process.exit(ok ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
