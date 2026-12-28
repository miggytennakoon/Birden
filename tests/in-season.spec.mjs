// Bird of the Day from what's actually about, honest radar errors, human service names, common
// birds first, and "days outside" = days with a sighting (v93: Step outside is gone).
//   python3 -m http.server 8777 & node tests/in-season.spec.mjs   (SHOTS=<dir> saves screenshots)
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const SHOTS = process.env.SHOTS;
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const NOW = new Date('2026-12-09T12:00:00Z'); // a Wednesday in December, London
const ago = d => { const t = new Date(NOW - d * 864e5); return t.toISOString().slice(0, 10) + ' 09:00'; };
const ob = (sci, com, lat, lng, d, extra = {}) => ({ sciName: sci, comName: com, lat, lng, obsDt: ago(d), locName: 'Hyde Park--The Serpentine', howMany: 1, obsReviewed: false, ...extra });
const WEEK = [ob('Erithacus rubecula', 'European Robin', 51.508, -0.165, 1), ob('Turdus merula', 'Eurasian Blackbird', 51.508, -0.165, 2), ob('Parus major', 'Great Tit', 51.508, -0.165, 2),
  ob('Cyanistes caeruleus', 'Eurasian Blue Tit', 51.508, -0.165, 3), ob('Columba palumbus', 'Common Wood-Pigeon', 51.508, -0.165, 1), ob('Botaurus stellaris', 'Great Bittern', 51.508, -0.165, 1, { obsReviewed: true })];
const MONTH = [...WEEK, ob('Turdus iliacus', 'Redwing', 51.6, -0.3, 20), ob('Anas platyrhynchos', 'Mallard', 51.5, -0.12, 25)];

async function open({ ebird = 'ok', ll = [], seed = {}, onboarding = false, clock = true, width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: 'Europe/London', serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.toasts = [];
  p.on('pageerror', e => errs.push(String(e.stack || e)));
  if (clock) await p.clock.install({ time: NOW });
  await p.route('**/*', r => { // one handler: fulfil eBird, abort everything else that isn't ours
    const u = r.request().url();
    if (u.includes('/functions/v1/ebird/') && u.includes('/data/obs/geo/recent')) {
      if (ebird === 'fail') return r.fulfill({ status: 500, body: 'no' });
      if (ebird === 'none') return r.abort();
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(/back=30/.test(u) ? MONTH : WEEK) });
    }
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {});
  });
  await p.addInitScript(([ll, seed, onboarding]) => {
    if (localStorage.getItem('__seeded')) return; localStorage.setItem('__seeded', '1');
    // Count asks ourselves: some test browsers report "denied" from the start, so the permission itself proves nothing.
    window.__asked = 0; if (typeof Notification !== 'undefined') Notification.requestPermission = async () => { window.__asked++; return 'denied'; };
    localStorage.setItem('birden_nointro', '1'); if (!onboarding) localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('birden_nudge_asked', '1'); localStorage.setItem('birden_invite_v1', '{"shown":"2026-01-01","reminded":"2026-01-02"}');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.507, lng: -0.128, label: 'London', cc: 'GB' }, locRegion: 'uk' }));
    localStorage.setItem('birden_ll', JSON.stringify(ll));
    Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [ll, seed, onboarding]);
  await p.exposeFunction('__toast', t => p.toasts.push(t));
  await p.addInitScript(() => { const iv = setInterval(() => { if (typeof toast === 'function' && !toast.__w) { const real = toast; window.toast = function (m) { window.__toast(String(m)); return real.apply(this, arguments); }; window.toast.__w = 1; clearInterval(iv); } }, 5); });
  await p.goto(BASE, { waitUntil: 'load' });
  if (clock) await p.clock.runFor(2500); else await p.waitForTimeout(2500);
  return p;
}
const days = p => p.evaluate(() => _daysOutsideSet().size);

// ── Discover top, BOTD from real nearby data, common first, five radar rows
let p = await open();
const top = await p.evaluate(() => ({ botd: window._botdKey, badge: !!document.getElementById('botd-xp-badge'),
  order: [...document.querySelectorAll('#p-discover > *')].map(e => e.id || e.className).filter(Boolean).join(' '), rows: [...document.querySelectorAll('#radar-list .radar-card')].filter(c => c.style.display !== 'none').length,
  all: document.getElementById('radar-all')?.textContent, sort: document.getElementById('sort-btn').textContent, first: [...document.querySelectorAll('#blist .bcard .rpip')].slice(0, 6).map(e => e.textContent),
  off: document.getElementById('offseason-toggle')?.textContent || '', inv: CHALLENGES.map(c => c.text).join('|') }));
R.botdFromNearby = ['Erithacus rubecula', 'Turdus merula', 'Parus major', 'Cyanistes caeruleus', 'Columba palumbus', 'Turdus iliacus', 'Anas platyrhynchos'].includes(top.botd) && top.botd !== 'Hirundo rustica';
R.botdNeverRarity = top.botd !== 'Botaurus stellaris';
R.lookOutOnlyIfClose = top.badge === ['Erithacus rubecula', 'Turdus merula', 'Parus major', 'Cyanistes caeruleus', 'Columba palumbus'].includes(top.botd);
R.order = /botd.*radar-section.*duo-row.*id-compact/.test(top.order);
R.stepOutsideGone = await p.evaluate(() => !document.querySelector('[id^=step-],[class^=step-]:not(.step-q)') && typeof openStep === 'undefined' && !/step outside/i.test(document.body.innerText));
R.placesButton = await p.locator('button#walking-nudge').isVisible() && (await p.locator('#walking-nudge').innerText()).trim() === 'Places to explore' && await p.evaluate(() => typeof buildWalkingNudge === 'undefined' && document.querySelectorAll('.leaflet-tile').length === 0);
R.fiveRows = top.rows === 5 && top.all === 'Show all 6';
R.commonFirst = top.sort === 'Common first ✓' && top.first.every(x => x === 'Common');
R.offSeasonTucked = /^Not usually here this time of year · \d+$/.test(top.off);
R.invitations = /Pick one bird from Spotted Nearby/.test(top.inv) && !/uncommon|Check the radar|break outside/.test(top.inv);
const stable = await p.evaluate(() => { const k = window._botdKey; initBotd(); buildRender(); initBotd(); return window._botdKey === k; });
R.botdStableAllDay = stable;
if (SHOTS) await p.screenshot({ path: SHOTS + '/discover-top.png' });

// ── Breaks saved by v91 and v92 stay on the phone but no longer count; every sighting day does
const brk = JSON.stringify([{ id: 'a', start: Date.parse('2026-12-08T12:00:00Z'), minutes: 20, birds: [], feeling: 'good' }]);
p = await (async () => { await p.context().close(); return open({ seed: { birden_sessions: brk }, ll: [{ name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-12-05', count: 2, history: [{ date: '2026-12-01' }, { date: '2026-12-05' }] }] }); })();
R.daysAreSightings = (await days(p)) === 2 && (await p.locator('#lv-badge').innerText()) === '2 days out' && await p.evaluate(() => _monthRecap(2026, 11).days) === 2;
R.oldBreaksKept = await p.evaluate(() => localStorage.getItem('birden_sessions')) === brk;
await p.context().close();

// ── No eBird at all: a common bird for the region, in season (never a swallow in December)
p = await open({ ebird: 'none' });
const fb = await p.evaluate(() => ({ k: window._botdKey, common: POOL.find(b => b.sci === window._botdKey)?.rarity, badge: !!document.getElementById('botd-xp-badge'),
  picks: Array.from({ length: 40 }, (_, i) => { localStorage.removeItem('birden_botd'); const d = new Date(2026, 11, 1 + (i % 28)); const real = _localDay; _localDay = () => real(d); initBotd(); _localDay = real; return window._botdKey; }) }));
R.fallbackCommon = fb.common === 'common' && !fb.badge && !fb.picks.includes('Hirundo rustica') && !fb.picks.some(k => ['Apus apus', 'Delichon urbicum'].includes(k));
await p.context().close();

// ── eBird answers 500 while online → "aren't loading", not "offline"; offline still says offline
p = await open({ ebird: 'fail' });
const fail = await p.locator('#radar-list').innerText();
R.radarFailedNotOffline = /Nearby sightings aren't loading right now\. Your birds and Describe still work\./.test(fail) && !/offline/i.test(fail) && await p.locator('#radar-failed .quiet-link').isVisible();
await p.context().setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await p.clock.runFor(300);
R.offlineSaysOffline = /You're offline for now/.test(await p.locator('#radar-list').innerText());
// Service notices: human words only, never a slug
await p.evaluate(() => { _serviceDownOnce('ebird-spplist'); _serviceDownOnce('Bird lists'); });
R.toastLabelsHuman = p.toasts.length > 0 && p.toasts.every(t => !/\b[a-z]+-[a-z]+\b/.test(t.replace(/eBird|Wood-Pigeon/g, ''))) && p.toasts.some(t => t === "Bird lists aren't loading right now. The rest of Birden still works.");
await p.context().close();

// ── Onboarding: one question, no permission asked
p = await open({ onboarding: true, clock: false });
await p.evaluate(() => { obNext(); obNext(); });
const q = await p.locator('#ob2').innerText();
R.onboardingQuestion = /When do you usually get outside\?/.test(q) && /Morning/.test(q) && /Not sure yet/.test(q) && !/eBird/.test(q);
await p.click('#ob2 >> text=Lunchtime'); await p.waitForTimeout(300);
R.prefSavedNoAsk = await p.evaluate(() => localStorage.getItem('birden_nudge_pref') === '12:30' && !localStorage.getItem('birden_nudge') && window.__asked === 0);
await p.evaluate(() => obFinish()); await p.waitForTimeout(300);
// The reminder picker, opened from Profile (lunchtime is preselected from onboarding)
await p.evaluate(() => { go('profile'); openNudgeSheet(); }); await p.waitForTimeout(400);
R.pickerUsesPref = await p.evaluate(() => document.querySelector('input[name=nudge-when]:checked').value === 'lunch' && document.getElementById('nudge-wd').getAttribute('aria-checked') === 'true');
if (SHOTS) await p.screenshot({ path: SHOTS + '/reminder-picker.png' });
await p.context().close();

R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ IN SEASON PASSED' : '\n❌ IN SEASON FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
