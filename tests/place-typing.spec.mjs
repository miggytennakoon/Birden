// v121: the place search works while you type, without asking the free service too often.
//   python3 -m http.server 8777 & node tests/place-typing.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const R = {}, errs = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const F = (name, country, cc, lat, lng, state = '') => ({ properties: { name, state, country, countrycode: cc }, geometry: { coordinates: [lng, lat] } });
const NORWICH = F('Norwich', 'United Kingdom', 'GB', 52.63, 1.29, 'England'), WOOD = F('Norwood', 'Sri Lanka', 'LK', 6.83, 80.6), WIN = F('Norwin', 'Australia', 'AU', -27.5, 151.3), SP = F('São Paulo', 'Brazil', 'BR', -23.5, -46.6);
const answer = q => q.startsWith('sao') ? [SP] : q === 'norwich' ? [NORWICH] : 'norwich'.startsWith(q) && q.length >= 5 ? [WIN, NORWICH] : 'norwood'.startsWith(q) ? [WOOD] : [];
async function open() {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
  p.asked = []; p.wait = () => 700; p.fail = 0; p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', async r => { const u = r.request().url();
    if (u.includes('photon.komoot.io')) { const q = new URL(u).searchParams.get('q'); p.asked.push({ q, at: Date.now() }); await sleep(p.wait(q)); if (p.fail-- > 0) return r.fulfill({ status: 503, body: 'busy' }).catch(() => {});
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ features: answer(q.toLowerCase()) }) }).catch(() => {}); }
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(() => Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_loc: JSON.stringify({ loc: { lat: 6.83, lng: 80.57, label: 'Maskeliya, Sri Lanka', cc: 'LK' }, locRegion: 'asia' }) }).forEach(([k, v]) => localStorage.setItem(k, v)));
  await p.goto(BASE); await p.waitForTimeout(1200); await p.evaluate(() => openLoc()); await p.waitForTimeout(350); return p;
}
const names = p => p.locator('#loc-picker .pp-row:not(.pp-here) .pp-name').allInnerTexts(), box = p => p.locator('#loc-in');

let p = await open();
R.connectsOnOpen = await p.evaluate(() => document.querySelector('link[rel=preconnect][href="https://photon.komoot.io"]') !== null) && p.asked.length === 0;
await box(p).pressSequentially('nor', { delay: 120 }); R.saysLooking = (await p.locator('.pp-look').innerText()) === 'Looking…';
await box(p).pressSequentially('wich', { delay: 180 }); const t0 = Date.now();
await p.waitForFunction(() => [...document.querySelectorAll('#loc-picker .pp-name')].some(e => e.textContent === 'Norwich')); const took = Date.now() - t0;
console.log('Norwich shown', took, 'ms after the last letter; asked', p.asked.map(a => a.q).join(', '));
R.quick = took < 1100; R.onlyWhatFits = (await names(p)).join() === 'Norwich';
await p.waitForTimeout(1500);
R.askedGently = p.asked.length <= 4 && p.asked.every((a, i) => !i || a.at - p.asked[i - 1].at >= 560); R.endsOnFullWord = p.asked.at(-1).q === 'norwich' && (await names(p)).join() === 'Norwich';
// Going back over letters already searched asks nothing new
const n = p.asked.length, done = p.asked.map(a => a.q); await box(p).fill(done[0]); await p.waitForTimeout(900); R.keptAnswers = p.asked.length === n && (await names(p)).join() === 'Norwood';
// Accents don't matter
await box(p).fill('sao'); await p.waitForTimeout(1600); await box(p).press('End'); await box(p).pressSequentially(' pau'); await p.waitForTimeout(50); R.accents = (await names(p)).join() === 'São Paulo';
await p.context().close();

// A slow early answer never replaces a newer one; a pick stops everything
p = await open(); p.wait = q => q === 'norwich' ? 100 : 2200;
await box(p).fill('norwi'); await p.waitForTimeout(700); await box(p).fill('norwich'); await p.waitForTimeout(2600);
R.lateAnswerIgnored = p.asked.length === 2 && (await names(p)).join() === 'Norwich';
await p.locator('.pp-row[data-i="0"]').click(); await p.waitForTimeout(300); R.picks = await p.evaluate(() => loc.label.startsWith('Norwich') && !document.getElementById('loc-modal').classList.contains('open'));
await p.context().close();

// Asked too fast: it tries once more by itself. Return waits for the full answer.
p = await open(); p.wait = () => 50; p.fail = 1; await box(p).fill('norwich'); await p.waitForTimeout(700); const early = await p.locator('.pp-note').count(); await p.waitForTimeout(1200);
R.triesAgain = early === 0 && p.asked.length === 2 && (await names(p)).join() === 'Norwich'; await p.context().close();
p = await open(); await box(p).pressSequentially('norwich', { delay: 100 }); await box(p).press('Enter'); await p.waitForFunction(() => loc.label.startsWith('Nor')); R.returnPicksFullAnswer = await p.evaluate(() => loc.label.startsWith('Norwich')); await p.context().close();
// Emptied: nothing late turns up
p = await open(); await box(p).fill('norwich'); await p.waitForTimeout(300); await box(p).fill(''); await p.waitForTimeout(1100); R.emptiedStaysEmpty = (await names(p)).length === 0; await p.context().close();

R.noErrors = !errs.length; if (errs.length) console.log(errs);
await browser.close();
for (const [k, v] of Object.entries(R)) console.log(v ? 'PASS' : 'FAIL', k);
const ok = Object.values(R).every(Boolean); console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
