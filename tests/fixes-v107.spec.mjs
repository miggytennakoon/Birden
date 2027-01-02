// v107: fixes from phone testing.
//  - A sighting removed inside the bird card stays removed, even when iPhone closes the app mid-Undo with no warning
//  - Gallery controls show on first open; a gentle peek, once
//  - One tap works on "Use where I am now" and on Download while the offline list is still filling in
//  - A location arrow before "Use where I am now"; photo ID takes one photo
//  - My Birds: search and Where on one row; the species count under the stats; no Community Sightings feed
//   python3 -m http.server 8777 & node tests/fixes-v108.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const RAW = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const S = 'Columba livia', row = (id, at) => ({ id, user_id: 'u-a', bird_name: 'Rock Pigeon', bird_sci: S, logged_at: at });
const ROWS = [row(1, '2026-12-07T01:10:00+00:00'), row(2, '2026-12-10T02:00:00+00:00'), row(3, '2026-12-14T00:00:00+00:00')];

async function open({ storage = null, signedIn = true, ll = '[]', touch = false } = {}) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Kuala_Lumpur', serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(({ rows, storage, signedIn, ll }) => {
    window.__keepDb = true; window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: rows, sighting_private: [] };
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    if (storage) { localStorage.clear(); Object.entries(storage).forEach(([k, v]) => localStorage.setItem(k, v)); return; }
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_ll: ll }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (signedIn) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } }));
  }, { rows: ROWS, storage, signedIn, ll });
  await p.goto(BASE); await p.waitForTimeout(1500);
  return p;
}
const days = p => p.evaluate(s => (LL.find(x => x.sci === s)?.history || []).map(h => _day(h.date)).sort().join(), S);
const account = p => p.evaluate(() => __db.sightings.map(r => r.logged_at.slice(0, 10)).sort().join());
const removeFromCard = (p, day) => p.evaluate(async ([s, day]) => {
  openDet(LL.find(x => x.sci === s)); await new Promise(r => setTimeout(r, 400));
  const i = LL.find(x => x.sci === s).history.findIndex(h => _day(h.date) === day);
  document.querySelector(`#dp-cta .sh-item[data-h="${i}"] [data-sh=remove]`).click(); await new Promise(r => setTimeout(r, 150));
  document.getElementById('bconfirm-yes').click(); await new Promise(r => setTimeout(r, 150));
}, [S, day]);
// iPhone can end the app with no pagehide or visibilitychange: copy what's on disk straight after, and start again from it
const killed = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));

// ── 1. Remove a sighting in the card, the app is closed at once, then reopened
let p = await open();
R.startsWithThree = await days(p) === '2026-12-07,2026-12-10,2026-12-14';
await removeFromCard(p, '2026-12-10');
const disk = await killed(p);
R.savedAtOnce = !JSON.parse(disk.birden_ll).find(b => b.sci === S).history.some(h => h.date && h.date.startsWith('2026-12-10'));
await p.context().close();
p = await open({ storage: disk }); await p.waitForTimeout(1200);
R.cardRemovalSticksAfterKill = await days(p) === '2026-12-07,2026-12-14' && await account(p) === '2026-12-07,2026-12-14';
await p.reload(); await p.waitForTimeout(1800);
R.andAfterAnotherReopen = await days(p) === '2026-12-07,2026-12-14' && await account(p) === '2026-12-07,2026-12-14';
await p.context().close();

// ── 2. The list's removal: the same, so a whole bird stays gone too
p = await open();
await p.evaluate(async s => { const r = deleteBird(s); await new Promise(r => setTimeout(r, 150)); document.getElementById('bconfirm-yes').click(); await r; }, S);
const disk2 = await killed(p); await p.context().close();
p = await open({ storage: disk2 }); await p.waitForTimeout(1200);
R.listRemovalSticksAfterKill = await days(p) === '' && await account(p) === '';
await p.context().close();

// ── 3. Undo still brings it back, and the account keeps it
p = await open();
await removeFromCard(p, '2026-12-10');
R.accountUntouchedDuringUndo = await account(p) === '2026-12-07,2026-12-10,2026-12-14';
await p.evaluate(() => pullSightingsFromCloud()); await p.waitForTimeout(300);
R.pullDoesntBringItBackMidUndo = await days(p) === '2026-12-07,2026-12-14';
await p.click('#undo-btn'); await p.waitForTimeout(7000);
R.undoKeepsIt = await days(p) === '2026-12-07,2026-12-10,2026-12-14' && await account(p) === '2026-12-07,2026-12-10,2026-12-14'
  && await p.evaluate(() => !(JSON.parse(localStorage.getItem('birden_cloud_stale') || '[]')).length);
await p.reload(); await p.waitForTimeout(1800);
R.undoSurvivesReopen = await days(p) === '2026-12-07,2026-12-10,2026-12-14';
await p.context().close();

// ── 4. Gallery: counter, dots, arrows and the larger-photo button straight away; a gentle peek once
p = await open({ signedIn: false });
const gal = await p.evaluate(async () => {
  ['a', 'b', 'c'].forEach(n => _keepPhoto(`https://x/${n}.jpg`, '© T, CC BY')); // v108: photos are shown only with a credit
  window.getPhotosAllAsync = async () => ['https://x/a.jpg', 'https://x/b.jpg', 'https://x/c.jpg'];
  await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common' }); await new Promise(r => setTimeout(r, 500));
  const vis = sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.5 && cs.display !== 'none'; };
  const above = sel => { const e = document.querySelector(sel); return e && +getComputedStyle(e).zIndex >= 5; };
  const out = { count: document.getElementById('dp-photo-count')?.textContent, countVis: vis('#dp-photo-count'), dots: document.querySelectorAll('#dp-gallery .dp-dot').length, dotsVis: vis('#dp-gallery .dp-dots'),
    arrows: vis('.dp-arrow-l') && vis('.dp-arrow-r'), expand: vis('#dp-expand'), onTop: above('.dp-arrow-r') && above('#dp-gallery .dp-dots'),
    peek: document.getElementById('dp-slide-wrap')?.classList.contains('peek') };
  closeDet(); await openDet({ name: 'Common Myna', sci: 'Acridotheres tristis', rarity: 'common' }); await new Promise(r => setTimeout(r, 500));
  out.peekOnce = !document.getElementById('dp-slide-wrap')?.classList.contains('peek');
  return out;
});
R.galleryControlsAtOnce = gal.count === '1 / 3' && gal.countVis && gal.dots === 3 && gal.dotsVis && gal.arrows && gal.expand && gal.onTop;
R.galleryPeeksOnce = gal.peek && gal.peekOnce;
await p.context().close();

// ── 5. One tap: "Use where I am now" with the keyboard up, and Download while the list fills in
p = await open({ signedIn: false, touch: true });
await p.evaluate(() => { window._placeHere = async () => ({ label: 'Kepong', name: 'Kepong', lat: 3.2, lng: 101.6, cc: 'MY' }); window.__picked = []; });
await p.evaluate(() => { const h = document.createElement('div'); h.id = 'pp-test'; h.style.cssText = 'position:fixed;left:0;right:0;top:300px;z-index:99999;background:#fff'; document.body.append(h); createPlacePicker(h, { onPick: x => window.__picked.push(x.label) }); h.querySelector('.pp-in').focus(); });
const here = p.locator('#pp-test .pp-here');
R.locationArrow = await here.locator('svg.pp-arrow').count() === 1 && (await here.innerText()).trim() === 'Use where I am now';
await here.tap(); await p.waitForTimeout(300);
R.hereOneTap = await p.evaluate(() => window.__picked.join()) === 'Kepong';
// The header's place sheet: "Finding you…" at once while GPS works, back to normal if it fails
const gps = await p.evaluate(async () => {
  let finish; const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:0;right:0;top:450px;z-index:99999;background:#fff'; document.body.append(h);
  createPlacePicker(h, { onHere: () => new Promise(r => { finish = r; }) });
  const row = h.querySelector('.pp-here'); row.click(); await new Promise(r => setTimeout(r, 30));
  const during = row.textContent.trim() + ':' + row.disabled; row.click(); // a second tap does nothing
  finish(false); await new Promise(r => setTimeout(r, 30));
  const after = row.textContent.trim() + ':' + row.disabled; h.remove();
  return { during, after };
});
R.gpsShowsFindingYou = gps.during === 'Finding you…:true' && gps.after === 'Use where I am now:false';
await p.evaluate(() => { window.__realDL = window.offrDownload; window.__dl = []; window.offrDownload = cc => window.__dl.push(cc); _offrCountCache = () => ({}); });
await p.evaluate(() => { const l = document.createElement('div'); l.id = 'offr-list'; l.style.cssText = 'position:fixed;left:0;right:0;top:600px;z-index:99999;background:#fff'; document.getElementById('offr-list')?.remove(); document.body.append(l); l.innerHTML = _offrRowHTML('MY', null, 'About 900 birds'); _oneTap(l); });
const btn = p.locator('#offr-list .offr-btn.primary');
const box = await btn.boundingBox();
// a size estimate arrives between finger down and finger up
await p.evaluate(() => { const l = document.getElementById('offr-list'); l.addEventListener('pointerdown', () => _offrUpdateRow('MY', null), { once: true }); });
await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(300);
R.downloadOneTap = await p.evaluate(() => window.__dl.join()) === 'MY';
R.rowUpdateKeepsButton = await p.evaluate(() => { const b = document.querySelector('#offr-list .offr-btn.primary'); _offrUpdateRow('MY', null); return b === document.querySelector('#offr-list .offr-btn.primary'); });
// The real Download: "Getting the species list…" and Pause show at once, and a second tap doesn't start it twice
const fb = await p.evaluate(async () => {
  let calls = 0, finish; window._packDownload = () => { calls++; return new Promise(r => { finish = r; }); };
  const l = document.getElementById('offr-list'); l.innerHTML = _offrRowHTML('AU', null, 'About 61 MB');
  const go = window.__realDL;
  go('AU'); go('AU'); await new Promise(r => setTimeout(r, 50));
  const row = l.querySelector('.offr-row[data-cc="AU"]').textContent;
  finish(null); await new Promise(r => setTimeout(r, 50));
  return { row, calls };
});
R.downloadShowsAtOnce = /Getting the species list/.test(fb.row) && /Pause/.test(fb.row) && !/Download/.test(fb.row);
R.downloadNeverTwice = fb.calls === 1;
// Cancel: beside Pause on a new download, stops it and keeps nothing; never offered while updating a saved country
const cx = await p.evaluate(async () => {
  let finish, deleted = []; window._packDownload = () => new Promise(r => { finish = r; });
  window._packCancel = () => { finish && finish({ status: 'paused' }); return true; };
  window._packDelete = async cc => { deleted.push(cc); };
  const l = document.getElementById('offr-list'); l.innerHTML = _offrRowHTML('IN', null, 'About 92 MB') + _offrRowHTML('LK', null, '');
  const run = window.__realDL('IN'); await new Promise(r => setTimeout(r, 50));
  const btns = [...l.querySelectorAll('.offr-row[data-cc="IN"] .offr-btn')].map(b => b.textContent).join();
  l.querySelector('.offr-row[data-cc="IN"] .offr-btn:last-child').click();
  const saying = l.querySelector('.offr-row[data-cc="IN"]').textContent; await run; await new Promise(r => setTimeout(r, 50));
  const toastTxt = document.getElementById('toast')?.textContent || '';
  const upd = window.__realDL('LK', true); await new Promise(r => setTimeout(r, 50));
  const updBtns = [...l.querySelectorAll('.offr-row[data-cc="LK"] .offr-btn')].map(b => b.textContent).join();
  finish({ status: 'complete' }); await upd;
  return { btns, deleted: deleted.join(), toastTxt, updBtns, saying };
});
R.cancelBesidePause = cx.btns === 'Pause,Cancel' && /Cancelling…/.test(cx.saying);
R.cancelKeepsNothing = cx.deleted === 'IN' && /Cancelled\. Nothing saved for India/.test(cx.toastTxt);
R.noCancelWhileUpdating = cx.updBtns === 'Pause';
await p.context().close();

// ── 6. Photo ID takes one photo; My Birds layout; no Community Sightings feed
R.onePhotoOnly = /chooseFromGallery\(\{[^}]*limit:1/.test(RAW) && !/id="upl-in"[^>]*multiple/.test(RAW);
p = await open({ signedIn: false, ll: JSON.stringify([{ name: 'Rock Pigeon', sci: S, date: '2026-12-07', count: 1, history: [{ date: '2026-12-07' }] }]) });
await p.click('#n-lifelist'); await p.waitForTimeout(500);
const lay = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); const s = r('ll-search'), w = r('where-chip'), st = document.querySelector('#p-lifelist .stats-row').getBoundingClientRect(), sub = r('ll-sub');
  return { sameRow: Math.abs((s.top + s.bottom) / 2 - (w.top + w.bottom) / 2) < 4, rightOf: w.left >= s.right, inside: w.right <= innerWidth, under: sub.top >= st.bottom - 1, text: document.getElementById('ll-sub').textContent }; });
R.whereBesideSearch = lay.sameRow && lay.rightOf && lay.inside;
R.countUnderStats = lay.under && /^1 species/.test(lay.text);
R.noCommunityFeed = !/comm-feed|loadCommunitySightings|>Community Sightings</.test(RAW) && await p.evaluate(() => !!document.getElementById('comm-stats'));
await p.context().close();

R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
