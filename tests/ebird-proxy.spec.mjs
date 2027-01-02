// v103: every eBird call goes to our edge function. No key in the app, and only a rough location leaves the phone.
//   python3 -m http.server 8777 & node tests/ebird-proxy.spec.mjs   (the function itself: tests/run-handler-tests.mjs)
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const SRC = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const R = {}, errs = [], asked = [], direct = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(String(e)));
let down = false;
await p.route('**/*', r => { const req = r.request(), u = req.url();
  if (u.includes('localhost') || /^(data|blob):/.test(u)) return r.continue();
  if (u.includes('api.ebird.org')) { direct.push(u); return r.abort(); }
  const m = u.match(/\/functions\/v1\/ebird(\/.*)/);
  if (m) { asked.push({ path: m[1], headers: req.headers() });
    return down ? r.fulfill({ status: 502, headers: { 'access-control-allow-origin': '*' }, body: '{"error":"upstream"}' })
      : r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(/geo\/recent\?/.test(m[1]) ? [{ speciesCode: 'eurrob1', comName: 'European Robin', sciName: 'Erithacus rubecula', lat: 51.46, lng: -2.59, locName: 'Park', obsDt: '2026-12-19 08:00', howMany: 1 }] : /taxonomy/.test(m[1]) ? [{ sciName: 'Erithacus rubecula', comName: 'European Robin', speciesCode: 'eurrob1', category: 'species' }] : /spplist/.test(m[1]) ? ['eurrob1'] : []) }); }
  return r.abort().catch(() => {}); });
await p.addInitScript(() => Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1',
  birden_loc: JSON.stringify({ loc: { lat: 51.456789, lng: -2.587912, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }) }).forEach(([k, v]) => localStorage.setItem(k, v)));
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(2500);
R.nearbyBirdsLoad = /European Robin|Robin/.test(await p.locator('#radar-list').innerText());
const near = asked.filter(a => a.path.includes('lat='));
R.roughPlaceOnly = near.length >= 2 && near.every(a => /lat=51\.46&lng=-2\.59&/.test(a.path));
await p.evaluate(async () => { await _packFetchSpeciesList('NL'); await _fetchSubnationalNames('NL'); });
R.packsAndRegionsToo = asked.some(a => a.path === '/product/spplist/NL') && asked.some(a => a.path.startsWith('/ref/taxonomy/ebird?species=eurrob1')) && asked.some(a => a.path === '/ref/region/list/subnational1/NL');
R.nothingGoesStraightToEbird = direct.length === 0;
R.noKeySent = asked.every(a => !a.headers['x-ebirdapitoken'] && !a.path.includes('key='));
R.noKeyInTheApp = !/EBIRD_KEY|X-eBirdApiToken|api\.ebird\.org/i.test(SRC);
down = true; await p.evaluate(() => fetchEB()); await p.waitForTimeout(400);
R.calmWhenItFails = /\S/.test(await p.locator('#radar-list').innerText()) && !/undefined|502|upstream/.test(await p.locator('#p-discover').innerText());
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (bad) console.log(asked.map(a => a.path.slice(0, 90)).join('\n'), errs.slice(0, 5));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
