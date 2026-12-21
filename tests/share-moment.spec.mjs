// v100: Share moment opens, shows the finished picture, credits the photo, and leaves the place off by default.
//   python3 -m http.server 8777 & node tests/share-moment.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS;
const R = {}, errs = [], asked = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(String(e)));
const SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='900' height='600'><rect width='900' height='600' fill='#4477aa'/></svg>";
const J = (r, b) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
let photoOK = true, wiki = null;
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('localhost') || /^(data|blob):/.test(u)) return r.continue();
  if (/inaturalist.*\/taxa\?/.test(u)) return J(r, { results: [{ id: 7, name: new URL(u).searchParams.get('q') }] });
  if (/inaturalist.*\/taxa\/7/.test(u)) return J(r, { results: [{ id: 7, taxon_photos: [{ photo: { license_code: 'cc-by-nc', medium_url: 'https://static.test/photos/1/medium.jpg', attribution: 'NC person' } }, { photo: { license_code: 'cc-by', medium_url: 'https://static.test/photos/2/medium.jpg', attribution: '(c) Ana Lee, some rights reserved (CC BY)' } }] }] });
  if (/en\.wikipedia.*pageimages/.test(u) && wiki) { asked.push(u); return J(r, { query: { redirects: [{ from: 'x', to: 'y', ...(wiki.section ? { tofragment: 'z' } : {}) }], pages: { 1: { pageimage: 'G.jpg', thumbnail: { source: 'https://static.test/wiki.jpg' } } } } }); }
  if (/commons.*extmetadata/.test(u) && wiki) return J(r, { query: { pages: { 1: { imageinfo: [{ extmetadata: { LicenseShortName: { value: wiki.licence }, Artist: { value: '<a>Wiki Person</a>' } } }] } } } });
  if (u.includes('static.test') && photoOK) return r.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: SVG });
  return r.abort().catch(() => {}); });
await p.addInitScript(() => Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_invite_v1: '{"done":1}', birden_ll: JSON.stringify([{ name: 'Old Bird', sci: 'Vetus avis', date: '2026-12-01', count: 1, xp: 10, history: [{ date: '2026-12-01' }] }]) }).forEach(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }));
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1000);
await p.evaluate(() => { const f = CanvasRenderingContext2D.prototype.fillText; window.__t = []; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__t.push(t); return f.call(this, t, ...a); };
  window.__sent = []; navigator.canShare = () => true; navigator.share = async d => { if (window.__cancel) { const e = new Error('x'); e.name = 'AbortError'; throw e; } window.__sent.push([d.files[0].name, d.files[0].type, d.files[0].size]); }; });
const ready = () => p.waitForFunction(() => !document.getElementById('share-go').disabled, null, { timeout: 12000 });
const texts = () => p.evaluate(() => { const t = window.__t.join('|'); window.__t = []; return t; });

// Through the real buttons: log, Share moment.
await p.evaluate(() => { loc = { label: 'Home Street', lat: 1, lng: 1 }; curBird = { ...POOL.find(b => b.sci === 'Alcedo atthis') || POOL[0] }; logBird(); });
await p.click('#lm-share-btn'); await ready();
let t = await texts(); const name = await p.evaluate(() => _share.name);
R.opensWithTheBird = t.includes(name) && await p.evaluate(() => document.getElementById('share-modal').classList.contains('open') && !document.getElementById('logged-modal').classList.contains('open'));
R.creditOnPicture = t.includes('Photo: (c) Ana Lee'); R.openLicenceOnly = !t.includes('NC person');
R.placeOffByDefault = !t.includes('Home Street') && await p.getAttribute('#share-place-sw', 'aria-checked') === 'false';
R.pictureShape = await p.evaluate(async () => { const i = document.getElementById('share-preview-img'); await i.decode(); return i.naturalWidth === 1080 && i.naturalHeight === 1350; });
await p.waitForTimeout(400); // the sheet slides up
R.fitsTheScreen = await p.evaluate(() => { const r = document.querySelector('.share-sheet').getBoundingClientRect(); return r.top >= 40 && r.bottom <= innerHeight + 1; });
if (SHOTS) { await p.screenshot({ path: SHOTS + '/share.png' }); }
await p.click('#share-place-sw'); await ready(); R.placeWhenAsked = (await texts()).includes('Home Street');
await p.evaluate(() => { window.__cancel = true; }); await p.click('#share-go'); await p.waitForTimeout(200);
R.cancelKeepsThePicture = await p.evaluate(() => document.getElementById('share-modal').classList.contains('open') && !document.getElementById('share-go').disabled);
await p.evaluate(() => { window.__cancel = false; }); await p.click('#share-go'); await p.waitForTimeout(200);
R.sharesAJpeg = await p.evaluate(() => __sent.length === 1 && /^Birden-.*\.jpg$/.test(__sent[0][0]) && __sent[0][1] === 'image/jpeg' && __sent[0][2] > 5000 && !document.getElementById('share-modal').classList.contains('open'));

// Wikipedia's lead photo comes first (follows the scientific name's redirect), but only with an open licence.
const wikiShare = async w => { wiki = w; await texts(); await p.evaluate(() => openShare({ name: 'Goldfinch', sci: 'Carduelis carduelis' })); await ready(); await p.evaluate(() => closeShareModal()); return texts(); };
R.wikipediaFirst = (await wikiShare({ licence: 'CC BY-SA 4.0' })).includes('Photo: © Wiki Person, CC BY-SA 4.0') && asked[0].includes('redirects=1') && asked[0].includes('Carduelis%20carduelis');
R.closedLicenceSkipped = (await wikiShare({ licence: 'Fair use' })).includes('Photo: (c) Ana Lee');
R.otherArticleSkipped = (await wikiShare({ licence: 'CC BY 4.0', section: true })).includes('Photo: (c) Ana Lee');
wiki = null;

// No photo to be had: still a picture, no credit line.
photoOK = false; await texts();
await p.evaluate(() => openShare({ name: 'Old Bird', sci: 'Vetus avis' })); await ready(); t = await texts();
R.worksWithoutAPhoto = t.includes('Old Bird') && t.includes('1 December 2026') && !t.includes('Photo:');
await p.waitForTimeout(400); await p.setViewportSize({ width: 375, height: 667 });
R.fitsASmallPhone = await p.evaluate(() => { const r = document.querySelector('.share-sheet').getBoundingClientRect(); return r.top >= 10 && r.bottom <= innerHeight + 1; });
if (SHOTS) await p.screenshot({ path: SHOTS + '/share-nophoto.png' });
await p.evaluate(() => closeShareModal());

// The very first bird's button, and the iPhone's own share sheet.
await p.evaluate(() => { window.__native = []; const real = window.BirdenNative; window.BirdenNative = { ...real, on: true, feel() {}, plugin: n => ({ Filesystem: { writeFile: async o => { window.__native.push(o); return { uri: 'file:///' + o.path }; } }, Share: { share: async o => { window.__native.push(o); } } })[n] || null };
  showFirstModal({ name: 'Old Bird', sci: 'Vetus avis' }); });
await p.click('#first-modal >> text=Share this sighting'); await p.waitForTimeout(300); await ready(); await p.click('#share-go'); await p.waitForTimeout(300);
R.firstBirdAndNative = await p.evaluate(() => { const [w, s] = window.__native.filter(o => o.path !== 'birden_guest.json'); /* v108: a guest's list is saved to a file too */ return w && !w.encoding && w.data.startsWith('/9j/') && s.files[0].endsWith('.jpg'); });
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
