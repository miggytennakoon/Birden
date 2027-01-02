// v132: ⋯ on a bird's card reports the photo that's showing. Saved beside the ideas, never with the account.
//   python3 -m http.server 8777 & node tests/photo-report.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
  if (/inaturalist-open-data|(upload|thumb)\.wikimedia/.test(u)) return r.fulfill({ contentType: 'image/png', body: PX });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => { window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: [], sighting_private: [], suggestions: [] };
  Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1' }).forEach(([k, v]) => localStorage.setItem(k, v)); });
await p.goto(BASE); await p.waitForTimeout(1200);

// Wikipedia's own answers use thumb.wikimedia.org, with a ?utm_… tail
const WIKI = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Some_hornbill.jpg/960px-Some_hornbill.jpg?utm_source=en.wikipedia.org', INAT = n => `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/medium.jpg`;
const BIRD = { name: 'Oriental Pied-Hornbill', sci: 'Anthracoceros albirostris', rarity: 'common' };
const openCard = async urls => { await p.evaluate(async ({ b, urls }) => { closeDet(); window.getPhotosAllAsync = async () => { urls.forEach(u => _packUrlCredit.set(u, '© A, CC BY')); return urls; }; openDet(b); }, { b: BIRD, urls });
  await p.waitForSelector('#dp-slide-wrap', { state: 'attached' }); await p.waitForTimeout(500); };
const rows = () => p.evaluate(() => window.__db.suggestions), toastIs = re => p.evaluate(() => document.getElementById('toast-msg').textContent).then(t => re.test(t));
const sheetOpen = () => p.evaluate(() => document.getElementById('photo-sheet').classList.contains('open'));
const pick = async t => { await p.click('#dp-more'); await p.waitForTimeout(350); await p.click(`#photo-sheet button:has-text("${t}")`); await p.waitForTimeout(300); };

await openCard([WIKI, INAT(61), 'blob:http://localhost/saved']);
R.threeButtonsFit = await p.evaluate(() => { const b = ['dp-more', 'dp-expand', 'dp-close'].map(i => document.getElementById(i).getBoundingClientRect()), n = document.getElementById('dp-photo-count').getBoundingClientRect();
  return b.every(x => x.width === 36 && Math.abs(x.top - b[0].top) < 1) && b[1].left - b[0].right >= 8 && b[2].left - b[1].right >= 8 && n.right < b[0].left; });
await p.click('#dp-more'); await p.waitForTimeout(350);
R.sheetOnTop = await p.evaluate(() => { const b = document.querySelector('#photo-sheet .ghost-btn'), r = b.getBoundingClientRect(); return r.height >= 44 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
await p.click('#photo-sheet .photo-sheet-no'); await p.waitForTimeout(300);
R.goBackSendsNothing = !(await sheetOpen()) && (await rows()).length === 0;
await pick('hard to see');
let all = await rows();
R.reportSaved = all.length === 1 && all[0].body === `[photo] hard to see | ${BIRD.sci} | ${BIRD.name} | Some_hornbill.jpg | ${WIKI}` && all[0].platform === 'web' && /^v\d+$/.test(all[0].app_version);
R.thanks = await toastIs(/Thank you\. I'll take a look/) && !(await sheetOpen());
await p.click('#dp-more'); R.onceAPhoto = !(await sheetOpen()) && await toastIs(/already told me/) && (await rows()).length === 1;
// the next photo is reported as itself, and never with the account
await p.evaluate(() => { sbUser = { id: 'u-a' }; }); await p.click('.dp-arrow-r'); await p.waitForTimeout(400);
await pick('drawing'); all = await rows();
R.reportsThePhotoShowing = all.length === 2 && all[1].body.includes(' | 61 | ' + INAT(61));
R.neverWithTheAccount = all.every(x => x.user_id === null);
await p.click('.dp-arrow-r'); await p.waitForTimeout(400);
R.hiddenForSavedPhoto = await p.evaluate(() => document.getElementById('dp-more').hidden && !document.getElementById('dp-expand').hidden);
// a failure or no signal says so, and it can be tried again
await openCard([INAT(62)]);
await p.evaluate(() => { window.__fail['suggestions:insert'] = true; }); await pick('wrong bird');
R.failureSaysSo = (await rows()).length === 2 && await toastIs(/Couldn't send just now/);
await p.evaluate(() => { window.__fail = {}; }); await pick('upsetting'); R.canTryAgain = (await rows()).length === 3;
// a double tap sends one
await openCard([INAT(63)]); await p.click('#dp-more'); await p.waitForTimeout(350);
await p.evaluate(() => { reportPhoto('upsetting'); reportPhoto('upsetting'); }); await p.waitForTimeout(300); R.doubleTapSendsOne = (await rows()).length === 4;
await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('birden_photo_reports')); v.n = 20; localStorage.setItem('birden_photo_reports', JSON.stringify(v)); });
await openCard([INAT(64)]); await p.click('#dp-more'); R.twentyADay = !(await sheetOpen()) && await toastIs(/plenty for today/);
// ideas still have their own three a day
R.ideasSeparate = await p.evaluate(() => localStorage.getItem('birden_ideas') === null);
R.noErrors = errs.length === 0; if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
