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
// Past months: one row, newest first, the last 12 months only; the month at the top isn't repeated until it's put away.
const months = async iso => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), q = await c.newPage(); q.on('pageerror', e => errs.push(String(e)));
  await q.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await q.addInitScript(iso => { const D = Date, f = new D(iso).getTime(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(f); } static now() { return f; } };
    const h = []; for (let i = 0; i < 20; i++) { const d = new D(2026, 11 - i, 5, 12); h.push({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-05`, city: i % 2 ? 'Lisbon' : 'Nairobi' }); }
    Object.assign(localStorage, { birden_nointro: '1', birden_gb_migrated: '1', birden_ob_v: '78', birden_ll: JSON.stringify([{ name: 'Grey Heron', sci: 'Ardea cinerea', rarity: 'common', count: 20, ...h[0], history: h }]) }); }, iso);
  await q.goto(BASE); await q.waitForFunction(() => window.buildPastMonths && LL.length); await q.evaluate(() => { go('achievements'); buildReflections(); });
  return [q, () => q.$$eval('.past-row .mile span', e => e.map(x => x.textContent))]; };
let [q, names] = await months('2027-01-12T10:00:00');
const n12 = await names(); R.twelve = n12.length === 12 && n12[0] === 'December' && n12[11] === 'January';
R.oneRow = await q.$eval('#reflect-past', e => e.offsetHeight < 190 && document.documentElement.scrollWidth <= 390);
await q.click('.past-row .mile'); await q.waitForSelector('#past-modal.open .rc-card');
R.opens = (await q.textContent('#past-title')) === 'Your December 2026' && (await q.textContent('#past-cards')).includes('One day outside');
await q.click('#past-modal .ghost-btn'); R.closes = !(await q.$('#past-modal.open'));
[q, names] = await months('2027-01-02T10:00:00');
R.notTwice = (await names())[0] === 'November' && !!(await q.$('#reflect-recap .rc-card'));
await q.click('.rc-x'); R.putAway = (await names())[0] === 'December' && !(await q.$('#reflect-recap .rc-card'));
R.noErrors = errs.length === 0;
await b.close(); console.log(R, errs);
const ok = Object.values(R).every(Boolean); console.log(ok ? '✅ QUIET PASSED' : '❌ QUIET FAILED'); process.exit(ok ? 0 : 1);
