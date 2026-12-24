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
// v106: the credit shows only when eBird sent birds
await p.evaluate(() => { ebBirds = [{ sci: 'Erithacus rubecula', name: 'European Robin' }]; renderBirds(); });
R.creditOnDiscover = /^Sightings from eBird\.org$/.test((await p.locator('#p-discover .ebird-credit').innerText()).trim()) && await vis(p, '#p-discover .ebird-credit')
  && await p.evaluate(() => { ebBirds = []; renderBirds(); return document.querySelector('#p-discover .ebird-credit').hidden; })
  && await p.evaluate(() => { let u; const o = window.open; window.open = x => { u = x; }; document.querySelector('#p-discover .ebird-credit a').click(); window.open = o; return u === 'https://ebird.org/' && getComputedStyle(document.querySelector('.ebird-credit')).fontSize === '12px'; });
await p.click('#n-profile');
R.creditOnProfile = /Bird sightings from eBird\.org \(Cornell Lab of Ornithology\)/.test(await p.locator('#p-profile').innerText());

// Folding
const st = async () => (await p.waitForTimeout(400), [await vis(p, '#prof-settings'), await vis(p, '#offr-list'), await vis(p, '.offr-intro'), await p.getAttribute('#fold-settings', 'aria-expanded'), await p.getAttribute('#fold-offline', 'aria-expanded')].join());
R.startClosed = await st() === 'false,false,false,false,false'; await p.locator('#fold-settings').scrollIntoViewIfNeeded(); await shot(p, 'profile-closed');
R.tapTarget = await p.locator('#fold-settings').evaluate(e => e.getBoundingClientRect().height >= 44);
await p.click('#fold-settings'); R.pwHiddenSignedOut = !await vis(p, '#set-pw-btn'); R.oneOpens = await st() === 'true,false,false,true,false';
await p.click('#fold-offline'); R.bothOpen = await st() === 'true,true,true,true,true'; await shot(p, 'profile-open');
await p.reload(); await p.waitForTimeout(700); await p.click('#n-profile'); R.staysOpen = await st() === 'true,true,true,true,true';
await p.click('#fold-settings'); await p.reload(); await p.waitForTimeout(700); await p.click('#n-profile'); R.staysClosed = await st() === 'false,true,true,false,true';

// Share an idea
const rows = () => p.evaluate(() => window.__db.suggestions), msg = () => p.locator('#idea-msg').innerText(), send = async t => { await p.fill('#idea-txt', t); await p.click('#idea-send'); await p.waitForTimeout(120); };
R.emptyCantSend = await p.locator('#idea-send').isDisabled(); await p.fill('#idea-txt', '   '); R.blankCantSend = await p.locator('#idea-send').isDisabled(); await p.evaluate(() => sendIdea());
R.nothingSentYet = (await rows()).length === 0;
await send('  A map of quiet parks  '); await p.locator('#idea-msg').scrollIntoViewIfNeeded(); await shot(p, 'idea-sent');
const one = await rows();
R.oneRow = one.length === 1 && one[0].body === 'A map of quiet parks' && one[0].user_id === null && one[0].app_version === 'v111' && one[0].platform === 'web';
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
// Change password (v101): in Settings, signed in only.
await p.evaluate(() => _profFold('settings', true)); await p.evaluate(() => { __net.length = 0; });
const logs = []; p.on('console', m => logs.push(m.text()));
const pw = async (x, y) => { await p.fill('#pw-new', x); await p.fill('#pw-new2', y); await p.click('#pw-save'); await p.waitForTimeout(150); return p.locator('#pw-err').innerText(); };
const calls = () => p.evaluate(() => __net.filter(n => n.auth === 'updateUser'));
await p.click('#set-pw-btn'); await p.waitForTimeout(400); await shot(p, 'password');
R.pwShort = /at least 8/.test(await pw('seven77', 'seven77')) && !(await calls()).length;
R.pwMismatch = /don't match/.test(await pw('longenough1', 'longenough2')) && !(await calls()).length;
R.pw16px = await p.evaluate(() => ['pw-new', 'pw-new2'].every(i => getComputedStyle(document.getElementById(i)).fontSize === '16px'));
await p.evaluate(() => { window.__authFail = 'unexpected_failure'; }); R.pwFailCalm = /couldn't change it just now/.test(await pw('longenough1', 'longenough1')) && await vis(p, '#pw-sheet');
await p.evaluate(() => { window.__authFail = null; __net.length = 0; }); await pw('longenough1', 'longenough1');
R.pwSaved = (await calls()).length === 1 && (await calls())[0].keys === 'password' && (await calls())[0].len === 11 && !await vis(p, '#pw-sheet') && await p.locator('#toast-msg').innerText() === 'Password changed.';
R.pwNotKept = await p.inputValue('#pw-new') === '' && !logs.some(l => l.includes('longenough')) && await p.evaluate(() => !JSON.stringify({ ...localStorage }).includes('longenough'));
await p.waitForTimeout(6000); await p.evaluate(() => window.scrollTo(0, 1e6)); await p.mouse.move(195, 400); await p.mouse.wheel(0, 9000); await p.waitForTimeout(500); await shot(p, 'profile-end');
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
