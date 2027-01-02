// v133: the month's cards, drawn milestones, stamps instead of flag emoji, and a profile bird coloured like your top regular.
//   python3 -m http.server 8777 & node tests/drawn-v133.spec.mjs
import fs from 'fs';
import pkg from 'playwright';
const { chromium } = pkg, BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [];
const b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const at = (d, hour, city, iso, label) => ({ date: d, ...(hour == null ? {} : { hour }), city, isoSubdivision: iso, subdivisionLabel: label });
const bird = (name, sci, history, x = {}) => ({ name, sci, rarity: 'common', xp: 20, count: history.length, ...history[history.length - 1], history, ...x });
const LON = ['London', 'GB-Camden', 'Camden'], LIS = ['Lisbon', 'PT-11', 'Lisbon'], NBO = ['Nairobi', 'KE-30', 'Nairobi Area'], BAD = '<img src=x onerror="window.__x=1">';
const DEC = [bird('Common Kingfisher', 'Alcedo atthis', [at('2026-12-20', 8, ...LIS)], { note: BAD }), bird('Lilac-breasted Roller', 'Coracias caudatus', [at('2026-12-24', 9, ...NBO)]),
  bird('European Robin', 'Erithacus rubecula', [at('2026-11-01', 8, ...LON), ...['02', '04', '07'].map(d => at('2026-12-' + d, 8, ...LON))]), bird(BAD, 'Avis mala', [at('2026-12-02', 15, BAD, 'GB-Camden', 'Camden')])];
async function open(ll, iso = '2027-01-02T10:00:00') {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  await p.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await p.addInitScript(([ll, iso]) => { const _R = Date, f = new _R(iso).getTime(); window.Date = class extends _R { constructor(...a) { a.length ? super(...a) : super(f); } static now() { return f; } };
    if (sessionStorage.s) return; sessionStorage.s = 1; Object.assign(localStorage, { birden_nointro: '1', birden_ob_v: '78', birden_gb_migrated: '1', birden_swipe_hint: '1', birden_ll: JSON.stringify(ll) }); }, [ll, iso]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForFunction(() => _TRAITS); await p.waitForTimeout(500); await p.click('#n-achievements'); return p;
}
const done = p => p.context().close(), kinds = p => p.locator('.rc-card').evaluateAll(l => l.map(c => c.dataset.card).join());
const text = (p, k) => p.locator(`[data-card=${k}]`).evaluate(e => e.innerText.replace(/\s+/g, ' ').trim());

let p = await open(DEC);
R.sixCards = await kinds(p) === 'days,new,company,when,places,note'; if (!R.sixCards) console.log(await kinds(p));
R.leafPerDay = await p.locator('[data-card=days] svg g').count() === 5 && /^Five days outside/.test(await text(p, 'days'));
R.featherPerNewBird = await p.locator('[data-card=new] .d-feather').count() === 3 && /^Three new birds/.test(await text(p, 'new'));
R.company = /European Robin kept you company most Seen on three different days/.test(await text(p, 'company'));
R.mornings = await text(p, 'when') === 'Mostly mornings Often around eight.'; if (!R.mornings) console.log(await text(p, 'when'));
R.placesInOrder = /^London .*Lisbon/.test(await text(p, 'places')) || await text(p, 'places');
R.nothingRuns = await p.evaluate(() => !window.__x && !document.querySelector('#p-achievements img[src=x]'));
await p.locator('.rc-dots button').last().click(); await p.waitForTimeout(900);
R.dots = await p.evaluate(() => [...document.querySelectorAll('.rc-dots button')].map(d => d.getAttribute('aria-current')).join() === ',,,,,true' && document.querySelector('.rc-row').scrollLeft > 1000);
R.noSideways = await p.evaluate(() => document.documentElement.scrollWidth <= 390);
R.end = await p.locator('#reflect-end').innerText() === "That's everything for now.";
R.stamps = await p.evaluate(() => { const s = [...document.querySelectorAll('#reflect-places .stamp img')]; return s.length > 0 && s.every(i => /^vendor\/flags\/[a-z]{2}\.webp$/.test(i.getAttribute('src'))); });
R.likeRegular = await p.locator('#prof-av-el svg').getAttribute('data-like') === 'European Robin';
await p.click('.rc-x'); R.dismissed = await p.locator('.rc-card').count() === 0 && await p.evaluate(() => localStorage.birden_recap_dismissed) === '2026-12'; await done(p);

p = await open([bird('Great Tit', 'Parus major', [{ date: '2026-10-01' }, { date: '2026-12-05' }])]); // one day, no hour, no place, not new
R.onlyWhatIsKnown = await kinds(p) === 'days' && /^One day outside A leaf for the day/.test(await text(p, 'days')) && await p.locator('.rc-dots').count() === 0; if (!R.onlyWhatIsKnown) console.log(await kinds(p));
R.kingfisherFirst = await p.locator('#prof-av-el svg').getAttribute('data-like') === ''; await done(p);

p = await open([bird('Great Tit', 'Parus major', Array.from({ length: 31 }, (_, i) => at('2026-12-' + String(i + 1).padStart(2, '0'), i % 2 ? 8 : 19, ...LON)))]);
R.everyDay = await p.locator('[data-card=days] svg g').count() === 31 && /^31 days outside/.test(await text(p, 'days')); R.noFalsePattern = !/when/.test(await kinds(p)) || await p.evaluate(() => _recapMore(2026, 11).when.part === 'evenings'); await done(p);

p = await open([]); R.empty = /will gather here/.test(await p.locator('#reflect-empty').innerText()) && await p.locator('#reflect-end').innerText() === '' && await p.locator('#ach-sprig svg').count() === 0;
R.seasons = await p.evaluate(() => [[1, 51], [4, 51], [7, 51], [10, 51], [1, -34], [4, -34], [7, -34], [1, 3]].map(([m, lat]) => _season(new Date(2026, m - 1, 15), lat)).join() === 'winter,spring,summer,autumn,summer,autumn,winter,leaf');
R.badCodeDrawsNothing = await p.evaluate(() => _stamp('"><b>') === '' && _stamp('') === '' && !/<img/.test(_stamp('world')));
R.everyDrawing = await p.evaluate(() => { LL.push({ name: 'x', sci: '' }); return [..._FAM_ORDER, 'discoveries'].every(f => _mileTile(f, 'x', '').includes('<path')); }); await done(p);

const src = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
R.noFlagEmoji = !/[\u{1F1E6}-\u{1F1FF}]/u.test(src) && !/127397/.test(src);
R.everyCountryHasAStamp = ['gb', 'pt', 'ke', 'lk', 'us', 'br', 'jp', 'my', 'au', 'za', 'eu', 'xk'].every(c => fs.existsSync(new URL(`../vendor/flags/${c}.webp`, import.meta.url)));
await b.close();
if (errs.length) console.log(errs.slice(0, 5)); R.noErrors = !errs.length;
console.log(JSON.stringify(R, null, 1)); const ok = Object.values(R).every(x => x === true);
console.log(ok ? '\n✅ DRAWN REFLECTIONS PASSED' : '\n❌ DRAWN REFLECTIONS FAILED'); process.exit(ok ? 0 : 1);
