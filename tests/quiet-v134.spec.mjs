// v134: drawings where there was nothing: empty lists, missing photos, the first bird, the welcome.
//   python3 -m http.server 8777 & node tests/quiet-v134.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg, BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [];
const b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const LL = [['Eurasian Hoopoe', 'Upupa epops', 'Lisbon'], ['Lilac-breasted Roller', 'Coracias caudatus', 'Nairobi']]
  .map(([name, sci, city]) => ({ name, sci, rarity: 'common', count: 1, date: '2026-12-20', city, history: [{ date: '2026-12-20', city }] }));
async function open(ll, { ob = true, motion = 'no-preference' } = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: motion }), p = await c.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await p.addInitScript(([l, ob]) => Object.assign(localStorage, { birden_nointro: '1', birden_gb_migrated: '1', birden_ll: JSON.stringify(l) }, ob ? { birden_ob_v: '78' } : {}), [ll, ob]);
  await p.goto(BASE); await p.waitForFunction(() => window._drawQuiet && typeof _TRAITS === 'object' && _TRAITS); return p;
}
let p = await open([], { ob: false });
R.welcome = await p.$$eval('[data-ob-art] svg', e => e.length) === 2 && !(await p.$('#ob0 svg')) && !(await p.$('.ob-icon'));
p = await open([]);
await p.evaluate(() => go('lifelist'));
R.emptyList = await p.evaluate(() => { const e = document.getElementById('ll-empty'); return !!e.querySelector('.d-empty') && getComputedStyle(e).textAlign === 'center'; });
await p.evaluate(() => { _drawQuiet(); });
R.drawnOnce = await p.$$eval('#ll-empty .d-empty', e => e.length) === 1;
R.sheets = await p.evaluate(() => { openEndemics(); openRegionsModal(); return [...document.querySelectorAll('.empty .d-empty')].length >= 5; });
const first = b => p.evaluate(b => { showFirstModal(b); return { art: document.querySelectorAll('#first-art .d-feather').length, body: document.getElementById('first-body').textContent, all: document.getElementById('first-modal').textContent, bits: document.querySelectorAll('.confetti-piece,.lc-piece').length }; }, b);
const wood = await first({ name: 'Common Wood-Pigeon', sci: 'Columba palumbus', rarity: 'common' }), rock = await first({ name: 'Rock Pigeon', sci: 'Columba livia', rarity: 'common' });
R.firstBird = wood.art === 1 && wood.bits === 0 && !wood.all.includes('!') && !rock.all.includes('🕊');
R.rightPigeon = !wood.body.includes('Rock Pigeon') && rock.body.includes('Rock Pigeon');
p = await open([], { motion: 'reduce' }); await first({ name: 'Rock Pigeon', sci: 'Columba livia' });
R.still = await p.$eval('.d-settle', e => getComputedStyle(e).animationName) === 'none';
p = await open(LL); await p.context().setOffline(true); await p.evaluate(() => go('lifelist'));
R.listFeathers = await p.waitForFunction(() => [...document.querySelectorAll('#ll-cards .bcard-photo.loaded')].filter(i => i.src.includes('d-feather') && i.naturalWidth && !i.src.includes('var(')).length === 2, null, { timeout: 8000 }).then(() => true, () => false);
await p.evaluate(() => openDet(LL[0]));
R.cardFeather = await p.waitForSelector('#dp-gallery-skeleton .d-plume', { timeout: 8000 }).then(() => true, () => false);
// v135: a photo Birden remembers, but the phone can't load with no signal. It was a blank box.
{ const U = n => `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/medium.jpg`, c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
  let signal = false; const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : signal && /\/photos\/\d+\//.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.abort().catch(() => {}));
  await p.addInitScript(([l, u]) => { Object.assign(localStorage, { birden_nointro: '1', birden_gb_migrated: '1', birden_ob_v: '78', birden_ll: JSON.stringify(l) }); l.forEach((x, i) => localStorage.setItem('bth4:' + x.sci, JSON.stringify({ u: u[i], c: '© Jane Doe, CC BY' }))); }, [LL, [U(111), U(222)]]);
  await p.goto(BASE); await p.waitForFunction(() => typeof _TRAITS === 'object' && _TRAITS); await c.setOffline(true);
  const feathers = n => p.waitForFunction(n => [...document.querySelectorAll('#ll-cards .bcard-photo.loaded')].filter(i => i.src.includes('d-feather') && i.naturalWidth).length === n, n, { timeout: 6000 }).then(() => true, () => false);
  await p.evaluate(() => { LL.forEach(b => _photoCacheAll.set(b.sci, [_thumbCacheGet(b.sci)])); go('lifelist'); }); R.rememberedFeathers = await feathers(2);
  await p.evaluate(() => openDet(LL[0])); R.rememberedCard = await p.waitForSelector('#dp-gallery .d-plume', { timeout: 6000 }).then(() => true, () => false);
  R.noFalseCredit = await p.evaluate(() => !document.getElementById('dp-photo-credit') && document.getElementById('dp-more').hidden && document.getElementById('dp-expand').hidden);
  await p.evaluate(() => { closeDet(); LL.push({ name: 'x', sci: 'x', count: 1 }); showLogged(LL[0]); }); R.rememberedLogged = await p.waitForSelector('#lm-ph .d-plume', { timeout: 6000 }).then(() => true, () => false);
  await p.evaluate(() => { closeLogged(); LL.pop(); }); signal = true; await c.setOffline(false);
  R.photosReturn = await p.waitForFunction(() => { const i = [...document.querySelectorAll('#ll-cards .bcard-photo')]; return i.length === 2 && i.every(x => x.src.includes('/photos/') && x.naturalWidth); }, null, { timeout: 6000 }).then(() => true, () => false); }
// Past months: one row, newest first, the last 12 months only; the month at the top isn't repeated until it's put away.
const months = async iso => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), q = await c.newPage(); q.on('pageerror', e => errs.push(String(e)));
  await q.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await q.addInitScript(iso => { const D = Date, f = new D(iso).getTime(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(f); } static now() { return f; } };
    const h = []; for (let i = 0; i < 20; i++) { const d = new D(2026, 11 - i, 5, 12); h.push({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-05`, city: i % 2 ? 'Lisbon' : 'Nairobi' }); }
    Object.assign(localStorage, { birden_nointro: '1', birden_gb_migrated: '1', birden_ob_v: '78', birden_ll: JSON.stringify([{ name: 'Grey Heron', sci: 'Ardea cinerea', rarity: 'common', count: 20, ...h[0], history: h }]) }); }, iso);
  await q.goto(BASE); await q.waitForFunction(() => window.buildPastMonths && LL.length); await q.evaluate(() => { go('achievements'); buildReflections(); });
  return [q, () => q.$$eval('.past-row .mile span', e => e.map(x => x.textContent))]; };
let [q, names] = await months('2027-01-12T10:00:00');
const n12 = await names(); R.twelve = n12.length === 11 && n12[0] === 'November' && n12[10] === 'January' && !!(await q.$('#reflect-recap .rc-card'));
R.oneRow = await q.$eval('#reflect-past', e => e.offsetHeight < 190 && document.documentElement.scrollWidth <= 390);
await q.evaluate(() => openPastMonth(2026, 11)); await q.waitForSelector('#past-modal.open .rc-card');
R.opens = (await q.textContent('#past-title')) === 'Your December 2026' && (await q.textContent('#past-cards')).includes('One day outside');
await q.click('#past-modal .ghost-btn'); R.closes = !(await q.$('#past-modal.open'));
[q, names] = await months('2027-01-02T10:00:00');
R.notTwice = (await names())[0] === 'November' && !!(await q.$('#reflect-recap .rc-card'));
R.noCross = !(await q.$('.rc-x')); // v136: the month stays until the next one takes its place
// v135: a tap anywhere on "new birds" lists them all, in the order they were met; a bird opens; closing goes back to the month.
await q.evaluate(() => { const B = (name, sci, d) => ({ name, sci, rarity: 'common', count: d.length, date: d.at(-1), city: 'York', history: d.map(date => ({ date, city: 'York' })) });
  LL.push(B('Robin <b>x</b>', 'Erithacus rubecula', ['2026-08-20']), B('Wren', 'Troglodytes troglodytes', ['2026-08-03', '2026-09-01']), B('Dunnock', 'Prunella modularis', ['2026-08-09']), B('Jay', 'Garrulus glandarius', ['2026-08-11']), B('Rook', 'Corvus frugilegus', ['2026-07-30', '2026-08-12'])); openPastMonth(2026, 7); });
R.seeAll = (await q.textContent('#past-cards [data-card="new"] .rc-all')) === 'See all 4';
await q.locator('#past-cards [data-card="new"]').scrollIntoViewIfNeeded(); await q.waitForTimeout(400);
{ const r = await q.locator('#past-cards [data-card="new"]').boundingBox(); await q.mouse.click(r.x + r.width / 2, r.y + 60); } // on the feathers, not the words
await q.waitForSelector('#all-modal.open');
R.newList = await q.evaluate(() => document.getElementById('all-title').textContent === 'New in August' && [...document.querySelectorAll('#all-body .fv-tile')].map(e => e.querySelector('b').textContent + e.querySelector('small').textContent).join('|') === 'Wren3 Aug|Dunnock9 Aug|Jay11 Aug|Robin <b>x</b>20 Aug');
await q.click('#all-body .fv-tile'); R.newOpens = await q.waitForSelector('#det-modal.open', { timeout: 4000 }).then(() => true, () => false);
await q.evaluate(() => closeDet()); await q.click('#all-modal .ghost-btn');
R.newBack = await q.evaluate(() => !document.querySelector('#all-modal.open') && !!document.querySelector('#past-modal.open') && document.activeElement.className === 'rc-all');
const tap = async k => { const c = q.locator(`#past-cards [data-card="${k}"]`); await c.scrollIntoViewIfNeeded(); await q.waitForTimeout(500); const r = await c.boundingBox(); await q.mouse.click(r.x + r.width / 2, r.y + 20); };
const lists = () => q.evaluate(() => [...document.querySelectorAll('#all-body .all-g')].map(h => h.textContent + ': ' + [...h.nextElementSibling.querySelectorAll('.fv-tile')].map(e => e.querySelector('b').textContent + '/' + e.querySelector('small').textContent).join(', ')));
await q.evaluate(() => { const b = LL.find(x => x.name === 'Dunnock'); b.note = 'Under the hedge'; b.history.push({ date: '2026-08-11', city: '<i>Hull</i>' }); b.count = 2; openPastMonth(2026, 7); });
await tap('days'); const dl = await lists();
R.eachDay = (await q.textContent('#all-title')) === 'Your days in August' && dl[0] === 'Monday 3 August: Wren/York' && dl.includes('Tuesday 11 August: Dunnock/<i>Hull</i>, Jay/York') && dl.length === 6;
await q.click('#all-modal .ghost-btn'); await tap('places'); const pl = await lists();
R.eachPlace = (await q.textContent('#all-title')) === 'Your places in August' && pl.some(x => x.startsWith('York: Wren/3 Aug, Dunnock/9 Aug')) && pl.includes('<i>Hull</i>: Dunnock/11 Aug') && !(await q.$('#all-body i'));
await q.click('#all-modal .ghost-btn'); await tap('company'); R.companyOpens = (await q.textContent('#det-modal.open')).includes('Dunnock'); await q.evaluate(() => closeDet());
await tap('note'); R.noteOpens = (await q.textContent('#det-modal.open')).includes('Dunnock'); await q.evaluate(() => closeDet());
R.timeStays = !(await q.$('#past-cards [data-card="when"] button'));
R.noErrors = errs.length === 0;
await b.close(); console.log(R, errs);
const ok = Object.values(R).every(Boolean); console.log(ok ? '✅ QUIET PASSED' : '❌ QUIET FAILED'); process.exit(ok ? 0 : 1);
