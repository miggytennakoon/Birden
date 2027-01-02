// v94: photo ID. Choose → crop → up to three cards → the bird's normal log step.
//   python3 -m http.server 8777 & node tests/photo-id.spec.mjs      (the server's reply is faked)
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const SHOTS = process.env.SHOTS; // a folder: keep a picture of each step
const R = {}, errs = [], urls = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const cand = (common_name, scientific_name, confidence, on_local_list, features) => ({ common_name, scientific_name, confidence, on_local_list, features });
const THREE = { is_bird: true, used: 1, limit: 5, candidates: [
  cand('Great Tit', 'Parus major', 'high', true, ['black cap', 'yellow belly']),
  cand('Eurasian Blue Tit', 'Cyanistes caeruleus', 'medium', false, ['blue <b>cap</b>']),
  cand('Madeupbird', 'Fictus avis', 'low', null, ['long tail'])] };
const month = [...Array(400)].map((_, i) => ({ sciName: `Genus${i} species`, comName: `Bird ${i}`, speciesCode: 'x' + i, lat: 51.4, lng: -2.5, obsDt: '2026-12-10 08:00', locName: 'A park' }));
month[0] = { ...month[0], sciName: 'Parus major', comName: 'Great Tit' }; month[1].sciName = 'Larus sp.'; month[399].sciName = 'Cyanistes caeruleus';

async function open({ signedIn = false, note = true, list = true, account } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 800 }, serviceWorkers: 'block', hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.stack || e)));
  p.sent = []; p.reply = [200, THREE];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' };
  await p.route('**/*', async r => { const u = r.request().url(); urls.push(u);
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (u.includes('/functions/v1/identify-bird')) {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
      p.sent.push({ body: r.request().postDataJSON(), headers: r.request().headers() });
      const reply = p.reply; if (p.slow) await new Promise(x => setTimeout(x, p.slow));
      return reply ? r.fulfill({ status: reply[0], headers: cors, contentType: 'application/json', body: JSON.stringify(reply[1]) }).catch(() => {}) : r.abort();
    }
    if (list && /geo\/recent\?.*back=30/.test(u)) return r.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(month) });
    return u.includes('localhost') || /^(data|blob):/.test(u) ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([signedIn, note, account]) => {
    window.__keepDb = true; window.__seedDb = { profiles: [{ id: 'u-a', username: 'a', ...account }], sightings: [], sighting_private: [] };
    if (localStorage.getItem('__seeded')) return; localStorage.setItem('__seeded', '1');
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_swipe_hint: '1', birden_invite_v1: '{"shown":"2026-01-01","reminded":"2026-01-02"}',
      birden_loc: JSON.stringify({ loc: { lat: 51.45678, lng: -2.58791, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }) }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (note) localStorage.setItem('birden_photo_note', '1');
    if (signedIn) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } }));
  }, [signedIn, note, account]);
  await p.goto(BASE, { waitUntil: 'load' });
  if (list) await p.waitForFunction(() => ebMonth.length > 0, null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(400);
  // A 4000×3000 photo: green, with a red square at the centre.
  p.photo = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const x = c.getContext('2d'); x.fillStyle = '#9db8a0'; x.fillRect(0, 0, 4000, 3000); x.fillStyle = '#c00'; x.fillRect(1800, 1300, 400, 400); return c.toDataURL('image/jpeg', .8).split(',')[1]; })), 'base64');
  return p;
}
const see = (p, t) => p.locator('#ai-modal').getByText(t, { exact: false }).first().isVisible();
const sheetOpen = p => p.evaluate(() => document.getElementById('ai-modal').classList.contains('open'));
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const choose = async p => { // through the real button and file picker
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.id-compact .ai-gal')]);
  await fc.setFiles({ name: 'bird.jpg', mimeType: 'image/jpeg', buffer: p.photo });
  await p.waitForSelector('#ai-step-crop', { state: 'visible' });
};
const identify = async (p, button = 'Use the whole photo') => {
  if (await p.locator('#id-retry').isVisible()) await p.click('#id-retry'); else if (!(await sheetOpen(p))) await p.click('#id-fab'); else await p.click('#ai-modal >> text="Close"');
  await p.waitForTimeout(150);
  await choose(p); await p.click(`text=${button}`); await p.waitForTimeout(500);
};
const size = (p, b64) => p.evaluate(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  const red = (a, b) => { const d = x.getImageData(a * i.width | 0, b * i.height | 0, 1, 1).data; return d[0] > 150 && d[1] < 60; }; return { w: i.width, h: i.height, centre: red(.5, .5), out: red(.38, .5), corner: red(.05, .05) }; }, b64);
const badges = p => p.evaluate(() => [FL.aiCount || 0, !!FL.usedAI].join());

// 1. Signed out, the very first photo.
let p = await open({ note: false });
R.discoverHasPhotoButtons = await p.locator('.id-compact .ai-btn').count() === 2;
await p.setViewportSize({ width: 393, height: 560 }); await p.evaluate(() => go('profile')); await p.click('#id-fab'); await p.waitForTimeout(1200);
R.binocularsShowTheCard = !(await sheetOpen(p)) && await p.evaluate(() => { const c = document.querySelector('.id-compact').getBoundingClientRect(), h = document.getElementById('header').getBoundingClientRect(); return document.querySelector('#p-discover.active') && c.top >= h.bottom && c.top <= h.bottom + 20; }); await p.setViewportSize({ width: 393, height: 800 }); await shot(p, '1-binoculars');
R.binocularsLabel = await p.getAttribute('#id-fab', 'aria-label') === 'Go to Identify a bird' && !(await p.locator('#ai-step-choose').count());
R.tiles = await p.evaluate(() => [...document.querySelectorAll('.id-compact .ai-btn')].every(b => { const h = b.getBoundingClientRect().height, s = getComputedStyle(b); return h >= 44 && h <= 70 && s.fontSize === '14px' && s.borderTopStyle === 'dashed' && b.querySelector('svg').clientWidth === 22; }));
await choose(p); await shot(p, '2-crop');
// Zoom in with the slider, then compare: the red middle now fills more of the square.
await p.locator('#ai-zoom').evaluate(e => { e.value = 60; e.dispatchEvent(new Event('input', { bubbles: true })); });
await p.click('text=Use this crop');
R.noteBeforeSending = p.sent.length === 0 && await see(p, 'made by Anthropic'); await shot(p, '3-note');
await p.click('#ai-step-note >> text=Continue'); await p.waitForTimeout(500); await shot(p, '4-results');
const s = p.sent[0], im = await size(p, s.body.image);
R.cropIsSquareAndSmall = im.w === im.h && im.w <= 1568 && im.w > 400;
R.cropFollowsTheFrame = im.centre && im.out && !im.corner;
R.sendsDateAndRoughPlace = /^\d{4}-\d\d-\d\d$/.test(s.body.date) && s.body.lat === 51.46 && s.body.lng === -2.59 && s.body.place === 'Bristol';
R.sendsNearbyList = s.body.nearby.length === 300 && s.body.nearby[0].sci === 'Parus major' && s.body.nearby[0].name === 'Great Tit' && !s.body.nearby.some(n => /sp\./.test(n.sci));
R.signedOutDevice = /^[\w-]{16,64}$/.test(s.headers['x-birden-device'] || '');
const cards = await p.locator('.ai-card').allInnerTexts();
R.threeCards = cards.length === 3 && /Great Tit[\s\S]*Good match[\s\S]*black cap, yellow belly[\s\S]*Seen near here recently/.test(cards[0]) && /Possible/.test(cards[1]) && /Less likely/.test(cards[2]);
R.localLineUsesFullList = /Seen near here recently/.test(cards[1]);          // it was number 400, past the 300 we send
R.noLocalLineWhenUnknown = !/near here/.test(cards[2]);
R.textIsEscaped = /blue <b>cap<\/b>/.test(cards[1]);
R.noPercentNoHint = !/%/.test(cards.join()) && !(await see(p, 'hard to tell'));

// Nothing saved until confirmed; closing the bird comes back to the cards.
await p.click('.ai-card >> nth=1'); await p.waitForTimeout(400);
R.cardOpensBird = /Blue Tit/.test(await p.locator('#dp-name').innerText()) && !(await sheetOpen(p)); await shot(p, '5-log-step');
R.nothingSavedYet = await p.evaluate(() => LL.length) === 0 && await badges(p) === '0,false';
await p.click('#det-sticky-footer >> text="Close"'); await p.waitForTimeout(200);
R.backToCards = await sheetOpen(p) && await p.locator('.ai-card').count() === 3 && await p.evaluate(() => LL.length) === 0;
await p.click('.ai-card >> nth=0'); await p.waitForTimeout(300); await p.click('#sticky-log-btn'); await p.waitForTimeout(700);
R.confirmLogsIt = await p.evaluate(() => LL.map(b => b.sci).join()) === 'Parus major' && !(await sheetOpen(p)) && await badges(p) === '1,true';
await p.evaluate(() => document.querySelectorAll('.overlay.open,.modal.open,#first-modal.open,#logged-modal.open').forEach(e => e.classList.remove('open')));

// Whole photo, no second note, same device id. Seeing a known bird again counts; a Describe log doesn't.
await identify(p);
const im2 = await size(p, p.sent[1].body.image);
R.noteOnlyOnce = p.sent.length === 2; R.wholePhoto = im2.w === 1568 && im2.h === 1176;
R.sameDevice = p.sent[1].headers['x-birden-device'] === s.headers['x-birden-device'];
await p.click('.ai-card >> nth=0'); await p.waitForTimeout(300); await p.click('.rs-pill'); await p.waitForTimeout(300);
R.seenAgainCounts = await badges(p) === '2,true' && await p.evaluate(() => LL[0].count) === 2;
await p.evaluate(() => { closeDet(); curBird = { ...POOL.find(b => b.sci === 'Erithacus rubecula') }; logBird(); }); await p.waitForTimeout(300);
R.otherLogsDontCount = await badges(p) === '2,true' && !(await sheetOpen(p));
await p.evaluate(() => document.querySelectorAll('.overlay.open,.modal.open,#first-modal.open,#logged-modal.open').forEach(e => e.classList.remove('open')));

// A species Birden doesn't know can be logged too.
await identify(p); await p.click('.ai-card >> nth=2'); await p.waitForTimeout(300); await p.click('#sticky-log-btn'); await p.waitForTimeout(400);
R.unknownSpeciesLogs = await p.evaluate(() => LL.some(b => b.sci === 'Fictus avis'));
await p.evaluate(() => document.querySelectorAll('.overlay.open,.modal.open,#logged-modal.open').forEach(e => e.classList.remove('open')));

// None of these → Describe, from another tab.
await p.evaluate(() => go('profile')); await identify(p); await p.click('text=None of these'); await p.waitForTimeout(600);
R.noneOpensDescribe = !(await sheetOpen(p)) && await p.locator('#p-discover.active').count() === 1 && await p.locator('.id-compact').isVisible();

// 2. The gentle states.
const state = async (reply, ...text) => {
  p.reply = reply; await identify(p);
  const t = await p.locator('#ai-modal .sheet').innerText();
  const ok = text.every(x => t.includes(x)) && !/error|!/i.test(t) && await p.locator('#ai-fail-inner .ai-handoff-btn').isVisible();
  if (!ok) console.log(t); return ok;
};
R.lowOpensWithHint = await (async () => { p.reply = [200, { ...THREE, candidates: [{ ...THREE.candidates[0], confidence: 'low' }] }]; await identify(p); return see(p, "This one's hard to tell from the photo. Compare the options, or describe what you saw."); })();
R.noBird = await state([200, { is_bird: false, candidates: [] }], "Birden couldn't find a bird in this photo", 'A closer crop may help.'); await shot(p, '6-no-bird');
await p.click('text=Crop it again'); R.cropAgain = await p.locator('#ai-step-crop').isVisible();
p.reply = [200, THREE]; await p.click('text=Use this crop'); await p.waitForTimeout(400); R.cropAgainSends = await p.locator('.ai-card').count() === 3;
R.limit = await state([429, { error: 'limit', scope: 'you' }], "That's today's five photo IDs", 'Describe still works, and photo ID is back tomorrow.');
R.limitForEveryone = await state([429, { error: 'limit', scope: 'everyone' }], 'reached its limit for today', 'back tomorrow');
R.busy = await state([503, { error: 'busy' }], "Couldn't check this photo just now", 'Try again in a moment, or describe what you saw.');
p.reply = [200, THREE]; await p.click('#ai-fail-inner .ai-link'); await p.waitForTimeout(400); R.tryAgainWorks = await p.locator('.ai-card').count() === 3;
R.networkFails = await state(null, "Couldn't check this photo just now");
// A late answer to a closed sheet is ignored.
p.reply = [200, THREE]; p.slow = 900; await identify(p); await p.click('#ai-modal >> text="Close"'); await p.waitForTimeout(800);
R.lateAnswerIgnored = !(await sheetOpen(p)) && !(await p.locator('.ai-card').first().isVisible()); p.slow = 0;
// No answer at all: gives up after about 20 seconds.
p.slow = 60000; const t0 = Date.now(); await identify(p); await p.waitForSelector('#ai-fail-inner .ai-handoff', { state: 'visible', timeout: 25000 });
R.timesOut = await see(p, "Couldn't check this photo just now") && Date.now() - t0 > 18000; p.slow = 0; await p.click('#ai-modal >> text="Close"');
// Offline: says so before asking for a photo.
const n = p.sent.length; await p.context().setOffline(true); await p.click('.id-compact .ai-cam'); await p.waitForTimeout(300);
R.offline = await see(p, 'Photo ID needs a connection') && await p.locator('#ai-fail-inner .ai-handoff-btn').isVisible() && p.sent.length === n;
await p.context().setOffline(false); await p.context().close();

// 3. Pinch and drag move the frame, and the photo always fills it.
p = await open(); await p.click('#id-fab'); await choose(p);
const fills = () => p.evaluate(() => { const f = document.getElementById('ai-crop').getBoundingClientRect(), i = document.getElementById('ai-crop-img').getBoundingClientRect(); return { z: i.width / f.width, x: i.left - f.left, ok: i.left <= f.left + 1 && i.top <= f.top + 1 && i.right >= f.right - 1 && i.bottom >= f.bottom - 1 }; });
const ptr = (type, id, dx, dy) => p.evaluate(([type, id, dx, dy]) => { const b = document.getElementById('ai-crop'), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(type, { pointerId: id, bubbles: true, clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy })); }, [type, id, dx, dy]);
const a = await fills(); await ptr('pointerdown', 1, -30, 0); await ptr('pointerdown', 2, 30, 0); await ptr('pointermove', 1, -90, 0); await ptr('pointermove', 2, 90, 0); await ptr('pointerup', 2, 90, 0);
const b = await fills(); await ptr('pointermove', 1, -50, 0); const c = await fills(); await ptr('pointermove', 1, 3000, 3000); const d = await fills(); await ptr('pointerup', 1, 0, 0);
R.pinchZooms = Math.abs(b.z / a.z - 3) < .1; R.dragMoves = Math.abs(c.x - b.x - 40) < 1; R.alwaysFilled = [a, b, c, d].every(v => v.ok);
await p.context().close();

// 4. Signed in, with no nearby list: the account's token goes, no list does.
const u0 = urls.length; p = await open({ signedIn: true, list: false }); await identify(p);
R.nearbyListRetried = urls.slice(u0).filter(u => /geo\/recent\?.*back=30/.test(u)).length >= 2;
R.signedIn = p.sent[0].headers.authorization === 'Bearer token-u-a' && !('nearby' in p.sent[0].body);
R.wordsAreCalm = await p.evaluate(() => !/\bAI\b/.test([...document.querySelectorAll('#ai-modal,.id-compact')].map(e => e.textContent).join(' ').replace('train AI models', '')) && !ACH.some(a => /\bAI\b/.test(a.desc + a.icon)));
R.ebirdCreditInProfile = await p.evaluate(() => /Bird sightings from eBird\.org/.test(document.getElementById('p-profile').textContent));
R.noRepeatInProfile = await p.evaluate(() => !/isn't used to train/.test(document.getElementById('p-profile').textContent));
R.privacyInProfile = await p.evaluate(() => /Claude, made by Anthropic/.test(document.getElementById('p-profile').textContent));
await p.context().close();

// 5. The switch (v96): hides the tiles, sends nothing, sticks, and follows the account.
const sw = p => p.evaluate(() => [document.getElementById('set-photo-sw').getAttribute('aria-checked'), getComputedStyle(document.getElementById('photo-tiles')).display !== 'none', localStorage.getItem('birden_photo_id')].join());
const flip = async p => { await p.evaluate(() => { go('profile'); _profFold('settings', true); }); await p.click('#set-photo-sw'); await p.waitForTimeout(200); };
p = await open(); R.switchOnByDefault = await sw(p) === 'true,true,';
await p.evaluate(() => { go('profile'); _profFold('settings', true); });
R.switchIsFirst = await p.evaluate(() => document.querySelector('#prof-settings .set-sw').id === 'set-photo-sw'); await p.locator('#fold-settings').scrollIntoViewIfNeeded(); await shot(p, '7-switch');
await flip(p); R.switchOff = await sw(p) === 'false,false,off';
let opened = 0; p.on('filechooser', () => opened++);
await p.evaluate(async () => { triggerUpload(); triggerCamera(); _aiPick('PHOTOS', 'upl-in'); await handleImg({ files: [new Blob(['x'])], value: '' }); _ai.b64 = 'x'; await _aiSend(); }); await p.waitForTimeout(300);
R.offSendsNothing = p.sent.length === 0 && opened === 0 && !(await sheetOpen(p));
await p.reload(); await p.waitForTimeout(500); R.staysOff = await sw(p) === 'false,false,off';
await p.click('#id-fab'); await p.waitForTimeout(1000); R.offStillDescribes = await p.locator('.id-compact').getByText('How big was it?').isVisible() && !(await p.locator('.id-compact .ai-cam').isVisible()); await shot(p, '8-off');
await flip(p); R.backOn = await sw(p) === 'true,true,on'; await p.evaluate(() => go('discover')); await choose(p);
await p.evaluate(() => togglePhotoId()); R.offClosesSheet = !(await sheetOpen(p)); await p.context().close();
const acct = p => p.evaluate(() => [__db.profiles[0].photo_id_on, localStorage.getItem('birden_photo_id_unsaved')].join());
p = await open({ signedIn: true, account: { photo_id_on: true } }); await flip(p); R.savedToAccount = await acct(p) === 'false,';
await p.evaluate(() => { __fail['profiles:update'] = true; }); await flip(p); R.failedSaveKept = await acct(p) === 'false,1' && await sw(p) === 'true,true,on';
await p.reload(); await p.waitForTimeout(700); R.savedNextTime = await acct(p) === 'true,' && await sw(p) === 'true,true,on'; await p.context().close();
p = await open({ account: { photo_id_on: false } }); const before = await sw(p);
await p.evaluate(() => supa.auth.signInWithPassword({ email: 'a@x' })); await p.waitForTimeout(600);
R.accountTurnsItOff = before === 'true,true,' && await sw(p) === 'false,false,off' && await acct(p) === 'false,'; await p.context().close();
// Before the new column exists, the profile has no value: the phone's own choice stands.
p = await open({ signedIn: true }); R.noColumnYet = await sw(p) === 'true,true,'; await p.context().close();

R.neverAsksINatForIds = !urls.some(u => /score_image|computervision/.test(u));
R.noPageErrors = errs.length === 0;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
