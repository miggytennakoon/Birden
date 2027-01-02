// v101: "Forgot password?" explains plainly that there is no reset link, and sends nothing.
//   python3 -m http.server 8777 & node tests/forgot-password.spec.mjs   (SHOTS=<dir> also saves a screenshot)
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS;
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [], dialogs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1',
  birden_ll: JSON.stringify([{ name: 'Robin', sci: 'Erithacus rubecula', date: '2026-12-10', count: 1, xp: 10, rarity: 'common', history: [{ date: '2026-12-10' }] }]) }).forEach(([k, v]) => localStorage.setItem(k, v)));
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
await p.evaluate(() => { openAuth(); showAuthView('login'); }); await p.waitForTimeout(500);
const open = () => p.evaluate(() => document.getElementById('bconfirm').classList.contains('open'));
await p.evaluate(() => { __net.length = 0; window.__auth = 0; for (const k of Object.keys(supa.auth)) { const f = supa.auth[k]; supa.auth[k] = (...a) => { window.__auth++; return f(...a); }; } });
await p.click('text=Forgot password?'); await p.waitForTimeout(450);
const t = await p.locator('#bconfirm').innerText();
R.opens = await open(); R.says = /no email/.test(t) && /no reset link/.test(t) && /birds on this phone are safe/.test(t) && /copied to it/.test(t) && /Profile → Settings/.test(t);
R.oneButton = await p.locator('#bconfirm button:visible').count() === 1 && (await p.locator('#bconfirm button:visible').innerText()) === 'OK';
R.onTop = await p.evaluate(() => { const b = document.getElementById('bconfirm-yes').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2).id === 'bconfirm-yes'; });
if (SHOTS) await p.screenshot({ path: SHOTS + '/forgot.png' });
await p.click('#bconfirm-yes'); R.closes = !await open() && await p.evaluate(() => document.getElementById('auth-modal').classList.contains('open'));
R.sendsNothing = await p.evaluate(() => __net.length === 0 && window.__auth === 0); R.noBrowserDialogs = !dialogs.length;
// Other confirm sheets keep their two buttons.
await p.evaluate(() => { birdenConfirm({ title: 'x', body: '' }); }); R.othersKeepTwo = await p.locator('#bconfirm button:visible').count() === 2; await p.click('#bconfirm-no');
// The promise in the sheet: a new account on this phone gets the birds that are here.
await p.evaluate(() => { showAuthView('signup'); }); await p.fill('#signup-username', 'newbie'); await p.fill('#signup-password', 'longenough1'); await p.fill('#signup-password2', 'longenough1'); await p.click('#signup-btn'); await p.waitForTimeout(1500);
R.newAccountGetsBirds = await p.evaluate(() => __db.sightings.length === 1 && __db.sightings[0].bird_sci === 'Erithacus rubecula' && __db.sightings[0].user_id === 'u-newbie');
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
