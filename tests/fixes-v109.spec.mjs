// v109: clearer first photos.
//  - The list thumbnail and the card's first slide are Wikipedia's lead photo, when it has one (licence checked)
//  - Then iNaturalist photos of adult birds from research-grade observations; the taxon's own photos if that fails
//  - Every photo keeps its own credit; iNaturalist's other names are found (Wren → Nannus troglodytes)
//   python3 -m http.server 8777 & node tests/fixes-v109.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const J = (r, o) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
const ph = (n, lic, who) => ({ id: n, license_code: lic, url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/square.jpg`, medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/medium.jpg`, attribution: `(c) ${who}, some rights reserved`, attribution_name: who });
// Starling: Wikipedia has a lead photo. Myna: Wikipedia has none. Wren: iNat knows it as Nannus troglodytes.
const TAXA = {
  'Sturnus vulgaris': [{ id: 14850, name: 'Sturnus vulgaris', preferred_common_name: 'Common Starling', default_photo: ph(1, 'cc-by', 'Silhouette Sam') }],
  'Acridotheres tristis': [{ id: 1, name: 'Acridotheres tristis', preferred_common_name: 'Common Myna', default_photo: ph(1, 'cc-by', 'Flying Fay') }],
  'Troglodytes troglodytes': [{ id: 1720028, name: 'Nannus troglodytes', matched_term: 'Troglodytes troglodytes', preferred_common_name: 'Eurasian Wren', default_photo: ph(9, 'cc-by', 'Wren Wendy') },
    { id: 7562, name: 'Troglodytes aedon', matched_term: 'Troglodytes aedon', preferred_common_name: 'Northern House Wren', default_photo: ph(8, 'cc-by', 'Wrong Wren') }],
};
const OBS = { 14850: [ph(21, 'cc-by', 'Adult Ann'), ph(22, 'cc-by-sa', 'Adult Bo')], 1: [ph(31, 'cc-by', 'Perched Pat')], 1720028: [ph(41, 'cc-by', 'Adult Wren')] };

async function open({ obsFail = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); p.asked = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = decodeURIComponent(r.request().url()); p.asked.push(u);
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    let m = /api\.inaturalist\.org\/v1\/taxa\?q=([^&]+)/.exec(u); if (m) return J(r, { results: TAXA[m[1]] || [] });
    m = /api\.inaturalist\.org\/v1\/taxa\/(\d+)/.exec(u); if (m) return J(r, { results: [{ id: +m[1], taxon_photos: [{ photo: ph(51, 'cc-by', 'Taxon Tom') }] }] });
    m = /api\.inaturalist\.org\/v1\/observations\?taxon_id=(\d+)/.exec(u);
    if (m) return obsFail ? r.abort() : J(r, { results: (OBS[m[1]] || []).map(photo => ({ photos: [photo] })) });
    if (/wikipedia\.org.*pageimages/.test(u)) { const t = /titles=([^&]+)/.exec(u)[1].split('|');
      const pages = {}; t.forEach((title, i) => { if (/Sturnus vulgaris|Troglodytes/.test(title)) pages[i + 1] = { title, pageimage: title.replace(/ /g, '_') + '.jpg', thumbnail: { source: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${title.replace(/ /g, '_')}.jpg/500px-x.jpg` } }; else pages[-(i + 1)] = { title, missing: '' }; });
      return J(r, { query: { pages } }); }
    if (/commons\.wikimedia\.org.*extmetadata/.test(u)) { const files = /titles=([^&]+)/.exec(u)[1].split('|');
      const pages = {}; files.forEach((f, i) => { pages[i + 1] = { title: f, imageinfo: [{ extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'Wiki Will' } } }] }; });
      return J(r, { query: { pages } }); }
    if (/inaturalist-open-data|upload\.wikimedia/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: PX });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(() => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', 'bth2:Sturnus vulgaris': JSON.stringify({ u: 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/medium.jpg', c: '© Silhouette Sam, CC BY' }) }).forEach(([k, v]) => localStorage.setItem(k, v)); });
  await p.goto(BASE); await p.waitForTimeout(1200);
  return p;
}
const gallery = (p, b) => p.evaluate(async b => { _photoCacheAll.delete(b.sci); _photoCache.delete(b.sci); const u = await getPhotosAllAsync(b); return u.map(x => ({ x, c: _creditOf(x) })); }, b);
const thumb = (p, b) => p.evaluate(async b => { const u = await _fetchOneThumb(b); return { u, c: _creditOf(u) }; }, b);

let p = await open();
R.oldThumbChoicesCleared = await p.evaluate(() => localStorage.getItem('bth2:Sturnus vulgaris') === null && !!localStorage.getItem('birden_photos_v109'));
// 1. Starling: Wikipedia first, in the thumbnail and on slide 1; then adult observation photos
const st = await thumb(p, { sci: 'Sturnus vulgaris', name: 'Common Starling' });
R.thumbFromWikipedia = /upload\.wikimedia/.test(st.u) && st.c === '© Wiki Will, CC BY-SA 4.0';
const sg = await gallery(p, { sci: 'Sturnus vulgaris', name: 'Common Starling' });
R.slideOneFromWikipedia = /upload\.wikimedia/.test(sg[0]?.x) && sg[0].c === '© Wiki Will, CC BY-SA 4.0';
R.thenAdultObservations = sg.length === 3 && /photos\/21\/medium/.test(sg[1].x) && sg[1].c === '© Adult Ann, CC BY' && sg[2].c === '© Adult Bo, CC BY-SA' && !sg.some(s => /photos\/1\//.test(s.x));
R.asksForAdultsResearchGrade = p.asked.some(u => /observations\?taxon_id=14850&quality_grade=research&photo_license=cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa&term_id=1&term_value_id=2&order_by=votes/.test(u));
R.cardImageIsBig = p.asked.some(u => /pageimages.*pithumbsize=960/.test(u));
// 2. Myna: no Wikipedia photo → iNaturalist for both
const mt = await thumb(p, { sci: 'Acridotheres tristis', name: 'Common Myna' });
R.thumbFallsBackToInat = /photos\/1\/medium/.test(mt.u) && mt.c === '© Flying Fay, CC BY';
const mg = await gallery(p, { sci: 'Acridotheres tristis', name: 'Common Myna' });
R.galleryFallsBackToInat = mg.length === 1 && mg[0].c === '© Perched Pat, CC BY';
// 3. Wren: iNaturalist's other name
const wg = await gallery(p, { sci: 'Troglodytes troglodytes', name: 'Eurasian Wren' });
R.wrenFindsNannus = wg.some(s => s.c === '© Adult Wren, CC BY') && p.asked.some(u => /observations\?taxon_id=1720028/.test(u)) && !p.asked.some(u => /observations\?taxon_id=7562/.test(u));
R.matchByOtherName = await p.evaluate(async () => (await _inatTaxon('Troglodytes troglodytes', 'Eurasian Wren'))?.name === 'Nannus troglodytes');
await p.context().close();

// 4. Observations fail (CORS or time-out): the taxon's own photos
p = await open({ obsFail: true });
const fg = await gallery(p, { sci: 'Sturnus vulgaris', name: 'Common Starling' });
R.observationsFailFallsBack = /upload\.wikimedia/.test(fg[0]?.x) && fg.some(s => s.c === '© Taxon Tom, CC BY') && fg.every(s => s.c);
await p.context().close();

R.noErrors = errs.length === 0;
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
