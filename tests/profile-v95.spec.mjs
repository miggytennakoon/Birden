// v95 Profile: Settings and Offline regions fold, Share an idea, eBird credit.
//   python3 -m http.server 8777 & node tests/profile-v95.spec.mjs   (SHOTS=<dir> also saves screenshots)
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', SHOTS = process.env.SHOTS;
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const open = async (signedIn = false) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url(); if (u.includes('/vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(si => { localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_nudge_asked', '1');
    if (si) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } })); }, signedIn);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(700); return p;
};
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const vis = (p, s) => p.locator(s).isVisible();

let p = await open();
R.creditOnDiscover = /^Sightings from eBird\.org$/.test((await p.locator('#p-discover .ebird-credit').innerText()).trim()) && await vis(p, '#p-discover .ebird-credit')
  && await p.evaluate(() => { let u; const o = window.open; window.open = x => { u = x; }; document.querySelector('#p-discover .ebird-credit a').click(); window.open = o; return u === 'https://ebird.org/' && getComputedStyle(document.querySelector('.ebird-credit')).fontSize === '12px'; });
await p.click('#n-profile');
R.creditOnProfile = /Bird sightings from eBird\.org \(Cornell Lab of Ornithology\)/.test(await p.locator('#p-profile').innerText());

// Folding
const st = async () => (await p.waitForTimeout(400), [await vis(p, '#prof-settings'), await vis(p, '#offr-list'), await vis(p, '.offr-intro'), await p.getAttribute('#fold-settings', 'aria-expanded'), await p.getAttribute('#fold-offline', 'aria-expanded')].join());
R.startClosed = await st() === 'false,false,false,false,false'; await p.locator('#fold-settings').scrollIntoViewIfNeeded(); await shot(p, 'profile-closed');
R.tapTarget = await p.locator('#fold-settings').evaluate(e => e.getBoundingClientRect().height >= 44);
await p.click('#fold-settings'); R.oneOpens = await st() === 'true,false,false,true,false';
await p.click('#fold-offline'); R.bothOpen = await st() === 'true,true,true,true,true'; await shot(p, 'profile-open');
await p.reload(); await p.waitForTimeout(700); await p.click('#n-profile'); R.staysOpen = await st() === 'true,true,true,true,true';
await p.click('#fold-settings'); await p.reload(); await p.waitForTimeout(700); await p.click('#n-profile'); R.staysClosed = await st() === 'false,true,true,false,true';

// Share an idea
const rows = () => p.evaluate(() => window.__db.suggestions), msg = () => p.locator('#idea-msg').innerText(), send = async t => { await p.fill('#idea-txt', t); await p.click('#idea-send'); await p.waitForTimeout(120); };
R.emptyCantSend = await p.locator('#idea-send').isDisabled(); await p.fill('#idea-txt', '   '); R.blankCantSend = await p.locator('#idea-send').isDisabled(); await p.evaluate(() => sendIdea());
R.nothingSentYet = (await rows()).length === 0;
await send('  A map of quiet parks  '); await p.locator('#idea-msg').scrollIntoViewIfNeeded(); await shot(p, 'idea-sent');
const one = await rows();
R.oneRow = one.length === 1 && one[0].body === 'A map of quiet parks' && one[0].user_id === null && one[0].app_version === 'v100' && one[0].platform === 'web';
R.thanks = await msg() === "Thank you, it's on its way." && await p.inputValue('#idea-txt') === '' && await p.locator('#idea-send').isDisabled();
await p.evaluate(() => { window.__fail['suggestions:insert'] = true; }); await send('Keep me');
R.failureKeepsText = await msg() === "Couldn't send just now. Try again when you're online." && await p.inputValue('#idea-txt') === 'Keep me' && await p.locator('#idea-send').isEnabled();
await p.evaluate(() => { window.__fail = {}; }); await p.context().setOffline(true); await p.click('#idea-send'); R.offlineKeepsText = /Couldn't send/.test(await msg()) && await p.inputValue('#idea-txt') === 'Keep me'; await p.context().setOffline(false);
for (let i = 2; i <= 4; i++) await send('Idea ' + i);
R.threeADay = (await rows()).length === 3 && /three for today/.test(await msg()) && await p.inputValue('#idea-txt') === 'Idea 4';
R.limits = await p.getAttribute('#idea-txt', 'maxlength') === '1000' && await p.evaluate(() => getComputedStyle(document.getElementById('idea-txt')).fontSize === '16px');
R.aboveFooter = await p.evaluate(() => !!(document.getElementById('idea-txt').compareDocumentPosition(document.querySelector('.prof-footer')) & 4));
await p.context().close();
p = await open(true); await p.click('#n-profile'); await send('Signed in idea'); R.signedInId = (await rows())[0]?.user_id === 'u-a';
R.deleteIsLast = await vis(p, '#prof-delete-wrap') && await p.evaluate(() => document.getElementById('prof-delete-wrap') === document.querySelector('.prof-end').lastElementChild && !document.querySelector('.prof-end').nextElementSibling);
await p.waitForTimeout(6000); await p.evaluate(() => window.scrollTo(0, 1e6)); await p.mouse.move(195, 400); await p.mouse.wheel(0, 9000); await p.waitForTimeout(500); await shot(p, 'profile-end');
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
