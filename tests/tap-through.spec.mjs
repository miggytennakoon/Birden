// v119: a tap that closes the place search must not also open whatever is behind it.
//   python3 -m http.server 8777 & node tests/tap-through.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e)));
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('photon.komoot.io')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ features: [{ properties: { name: 'Maskeliya', state: 'Central Province', country: 'Sri Lanka', countrycode: 'LK' }, geometry: { coordinates: [80.57, 6.83] } }] }) });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => { Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_loc: JSON.stringify({ loc: { lat: 52.63, lng: 1.29, label: 'Norwich, United Kingdom', cc: 'GB' }, locRegion: 'europe' }) }).forEach(([k, v]) => localStorage.setItem(k, v)); });
await p.goto(BASE); await p.waitForTimeout(1500);
// The bird of the day, stretched to sit behind the whole box
await p.evaluate(() => { const b = document.getElementById('botd'); b.style.cssText = 'position:fixed;inset:0;height:auto;z-index:1'; document.body.appendChild(b);
  window.__down = 0; b.addEventListener('mousedown', () => window.__down++); });
const cardOpen = () => p.evaluate(() => document.getElementById('det-modal').classList.contains('open'));
const tap = async sel => { const b = await p.locator(sel).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); return [b.x + b.width / 2, b.y + b.height / 2]; };
const search = async () => { await p.evaluate(() => openLoc()); await p.waitForTimeout(350); await p.fill('#loc-in', 'Maskeliya'); await p.waitForSelector('#loc-picker .pp-first'); };

await search(); const at = await tap('#loc-picker .pp-first'); await p.waitForTimeout(500);
R.placeChanged = await p.evaluate(() => /^Maskeliya/.test(loc.label) && !document.getElementById('loc-modal').classList.contains('open'));
R.nothingBehindOpens = !(await cardOpen()) && await p.evaluate(() => window.__down === 0);
await p.evaluate(() => closeDet()); await p.waitForTimeout(400);

// A second, real tap straight afterwards still counts
await search(); await tap('#loc-picker .pp-first'); await p.waitForTimeout(60); await p.touchscreen.tap(...at); await p.waitForTimeout(500);
R.nextTapStillWorks = await cardOpen(); await p.evaluate(() => closeDet()); await p.waitForTimeout(400);

// With a mouse, one click still picks the place and opens nothing
await search(); await p.locator('#loc-picker .pp-first').click(); await p.waitForTimeout(500);
R.mouseStillPicks = !(await cardOpen()) && await p.evaluate(() => !document.getElementById('loc-modal').classList.contains('open'));

R.noErrors = !errs.length; if (errs.length) console.log(errs);
await browser.close();
for (const [k, v] of Object.entries(R)) console.log(v ? 'PASS' : 'FAIL', k);
const ok = Object.values(R).every(Boolean); console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
