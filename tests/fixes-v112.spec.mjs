// v112: paintings and plates aren't used as bird photos.
// Giant Pitta's Wikipedia lead image is an 1890s plate (Commons: "Hydrornis caeruleus (illustrations)",
// "Files from the Biodiversity Heritage Library", PD-old). Such files are skipped, so iNaturalist's photo is used,
// in the list thumbnail (single and batch lookups) and on the card's first slide. Real photos are kept.
//   python3 -m http.server 8777 & node tests/fixes-v112.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const J = (r, o) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
const ph = (n, who) => ({ id: n, license_code: 'cc-by', url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/square.jpg`, medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/medium.jpg`, attribution: `(c) ${who}, some rights reserved (CC BY)` });
const TAXA = {
  'Hydrornis caeruleus': [{ id: 500, name: 'Hydrornis caeruleus', preferred_common_name: 'Giant Pitta', default_photo: ph(5, 'Pitta Pia') }],
  'Sturnus vulgaris': [{ id: 14850, name: 'Sturnus vulgaris', preferred_common_name: 'Common Starling', default_photo: ph(1, 'Starling Sue') }],
};
const OBS = { 500: [ph(61, 'Adult Pitta')], 14850: [ph(21, 'Adult Ann')] };
const FILES = { 'Hydrornis caeruleus': 'A_monograph_of_the_Pittidæ,_or_family_of_ant-thrushes_(Plate_V)_(8231504503).jpg', 'Sturnus vulgaris': 'Common_starling_in_London.jpg' };
const META = {
  [FILES['Hydrornis caeruleus']]: { LicenseShortName: { value: 'Public domain' }, Artist: { value: 'Elliot, Daniel Giraud' },
    Categories: { value: 'PD-old-70-expired|Files from the Biodiversity Heritage Library|Hydrornis caeruleus (illustrations)' },
    ObjectName: { value: 'A monograph of the Pittidæ, or family of ant-thrushes (Plate V) (8231504503)' }, DateTimeOriginal: { value: 'between 1893 and 1895' } },
  [FILES['Sturnus vulgaris']]: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'Wiki Will' },
    Categories: { value: 'Sturnus vulgaris in London|Featured pictures' }, ObjectName: { value: 'Common starling in London' }, DateTimeOriginal: { value: '2019-04-02 10:11' } },
};

const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
const p = await ctx.newPage(); const asked = [];
p.on('pageerror', e => errs.push(String(e)));
await p.route('**/*', r => { const u = decodeURIComponent(r.request().url()); asked.push(u);
  if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
  let m = /api\.inaturalist\.org\/v1\/taxa\?q=([^&]+)/.exec(u); if (m) return J(r, { results: TAXA[m[1]] || [] });
  m = /api\.inaturalist\.org\/v1\/taxa\/(\d+)/.exec(u); if (m) return J(r, { results: [{ id: +m[1], taxon_photos: [] }] });
  m = /api\.inaturalist\.org\/v1\/observations\?taxon_id=(\d+)/.exec(u); if (m) return J(r, { results: (OBS[m[1]] || []).map(photo => ({ photos: [photo] })) });
  if (/wikipedia\.org.*pageimages/.test(u)) { const t = /titles=([^&]+)/.exec(u)[1].split('|');
    const pages = {}; t.forEach((title, i) => { if (FILES[title]) pages[i + 1] = { title, pageimage: FILES[title], thumbnail: { source: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${encodeURIComponent(FILES[title])}/400px-x.jpg` } }; });
    return J(r, { query: { pages } }); }
  if (/commons\.wikimedia\.org.*extmetadata/.test(u)) { const files = /titles=([^&]+)/.exec(u)[1].split('|').map(f => f.replace(/^File:/, ''));
    const pages = {}; files.forEach((f, i) => { pages[i + 1] = { title: 'File:' + f, imageinfo: [{ extmetadata: META[f] || {} }] }; });
    return J(r, { query: { pages } }); }
  if (/inaturalist-open-data|upload\.wikimedia/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: PX });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
  Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_photos_v109: '1',
    'bth3:Hydrornis caeruleus': JSON.stringify({ u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/plate.jpg/400px-x.jpg', c: 'Elliot, CC0' }) }).forEach(([k, v]) => localStorage.setItem(k, v)); });
await p.goto(BASE); await p.waitForTimeout(1200);

const PITTA = { sci: 'Hydrornis caeruleus', name: 'Giant Pitta' }, STAR = { sci: 'Sturnus vulgaris', name: 'Common Starling' };
R.oldChoiceCleared = await p.evaluate(() => localStorage.getItem('bth3:Hydrornis caeruleus') === null && !!localStorage.getItem('birden_photos_v112'));
R.asksCommonsForCategories = await p.evaluate(async () => { await _commonsLicenses(['x.jpg']); return true; }) && asked.some(u => /extmetadata.*Categories\|ObjectName\|DateTimeOriginal/.test(u));
const thumb = b => p.evaluate(async b => { const u = await _fetchOneThumb(b); return { u, c: _creditOf(u) }; }, b);
const pt = await thumb(PITTA);
R.thumbSkipsPainting = /photos\/5\/medium/.test(pt.u) && pt.c === '© Pitta Pia, CC BY';
const batch = await p.evaluate(async () => [await _wikiThumb('Hydrornis caeruleus'), await _wikiThumb('Sturnus vulgaris')]);
R.batchSkipsPainting = batch[0] === null && /upload\.wikimedia/.test(batch[1] || '');
const pg = await p.evaluate(async b => { _photoCacheAll.delete(b.sci); _photoCache.delete(b.sci); const u = await getPhotosAllAsync(b); return u.map(x => ({ x, c: _creditOf(x) })); }, PITTA);
R.slideOneSkipsPainting = pg.length >= 1 && !pg.some(s => /upload\.wikimedia/.test(s.x)) && pg[0].c === '© Adult Pitta, CC BY';
const sg = await p.evaluate(async b => { _photoCacheAll.delete(b.sci); _photoCache.delete(b.sci); const u = await getPhotosAllAsync(b); return u.map(x => ({ x, c: _creditOf(x) })); }, STAR);
R.realPhotoKept = /upload\.wikimedia/.test(sg[0]?.x) && sg[0].c === '© Wiki Will, CC BY-SA 4.0' && /upload\.wikimedia/.test((await thumb(STAR)).u || '');
R.ruleCases = await p.evaluate(() => {
  const art = (cats, name, date) => _isArtwork({ Categories: { value: cats || '' }, ObjectName: { value: name || '' }, DateTimeOriginal: { value: date || '' } }, name);
  return art('', 'Anthreptes rhodolaemus, malacensis Keulemans', '') === false // a painter's name alone isn't enough…
    && art('Birds of Asia (illustrations)', 'x', '') && art('', 'Black Scoter From The Crossley ID Guide (Plate 12)', '')
    && art('Bird specimens in Naturalis', 'skin', '') && art('', 'old photo', '1887')
    && !art('Andigena laminirostris|Featured pictures', 'Plate-billed Mountain-Toucan', '2016-05-01')
    && !art('Pica pica in Poland', 'Pica pica 2', '2021-03-01 08:00');
});
R.noErrors = errs.length === 0;
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
