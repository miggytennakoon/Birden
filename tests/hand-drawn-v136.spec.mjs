// v136: everything drawn by hand: scenes in the quiet places, painted flags, a redrawn profile bird.
//   python3 -m http.server 8777 & node tests/hand-drawn-v136.spec.mjs
import pkg from 'playwright'; import fs from 'fs';
const { chromium } = pkg, BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [];
const b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const B = (name, sci, city, dates) => ({ name, sci, rarity: 'common', count: dates.length, date: dates.at(-1), city, history: dates.map(date => ({ date, city, ...(city === 'London' ? { isoSubdivision: 'GB-Camden', subdivisionLabel: 'Camden' } : {}) })) });
const LL = [B('European Robin', 'Erithacus rubecula', 'London', ['2026-12-02', '2026-12-04', '2026-12-07']), B('Lilac-breasted Roller', 'Coracias caudatus', 'Nairobi', ['2026-12-20']), B('Northern Cardinal', 'Cardinalis cardinalis', 'Boston', ['2026-11-20'])];
async function open(ll, { ob = true, look = 'off', w = 390, h = 844, noScenes = false } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.route('**://**', r => { const u = r.request().url(); return u.includes('localhost') && !(noScenes && u.includes('scenes.js')) ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(([l, ob, look]) => Object.assign(localStorage, { birden_nointro: '1', birden_gb_migrated: '1', birden_look: look, birden_ll: JSON.stringify(l) }, ob ? { birden_ob_v: '78' } : {}), [ll, ob, look]);
  await p.goto(BASE); await p.waitForFunction(() => window._drawQuiet && typeof _TRAITS === 'object' && _TRAITS); return p;
}
const has = (p, sel, k) => p.evaluate(([sel, k]) => { const e = document.querySelector(`${sel} .d-scene[data-art="${k}"]`), r = e?.getBoundingClientRect(); return !!r && r.width > 90 && r.left >= 0 && r.right <= innerWidth + 1 && e.querySelectorAll('path').length > 20 && e.getAttribute('aria-hidden') === 'true'; }, [sel, k]);

let p = await open(LL); await p.evaluate(() => go('achievements'));
R.pair = await has(p, '#reflect-regulars .fv-none', 'pair'); R.holiday = await has(p, '#reflect-places .fv-none', 'holiday'); R.sleepy = await has(p, '#reflect-end', 'sleepy');
R.miles = await p.$$eval('.mile svg', e => e.length > 4 && e.every(s => s.querySelector('path[fill="var(--pencil)"]')));
R.wholeDrawings = await p.$$eval('.mile svg', e => e.length > 4 && e.every(s => /meet/.test(s.getAttribute('preserveAspectRatio')))); // wide tiles don't crop the nest
// Reflections has no small title; the screen reader still hears one. Discover opens without the tagline.
R.noTitle = await p.evaluate(() => { const t = document.getElementById('ach-title'); return t.textContent === 'Reflections' && t.getBoundingClientRect().width <= 1 && !document.querySelector('.app-tagline'); });
await p.evaluate(() => go('profile')); R.post = await has(p, '.idea-hd', 'post');
R.postClear = await p.evaluate(() => { const a = document.querySelector('.idea-hd .d-scene').getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(document.querySelector('.idea-box .idea-line')); return [...t.getClientRects()].every(r => r.right <= a.left + 4) && a.bottom <= document.getElementById('idea-txt').getBoundingClientRect().top + 2; });
R.profile = await p.evaluate(() => { const s = document.querySelector('#prof-av-el svg'); return s.dataset.like === 'European Robin' && s.innerHTML.includes('#E0905A') && /coloured like the European Robin/.test(s.getAttribute('aria-label')); });
await p.evaluate(() => openSearch()); await p.fill('#search-overlay input', 'flamingoose').catch(() => {}); R.hiding = await p.waitForSelector('.so-empty .d-scene[data-art=hiding]', { timeout: 5000 }).then(() => true, () => false);
await p.evaluate(() => closeSearch()); await p.evaluate(() => { go('discover'); document.getElementById('radar-list').innerHTML = _radarOfflineMsg(); }); R.rain = await has(p, '#radar-offline', 'rain');

// The bird that looks over the card wears the saved bird's colours, and changes with the bird.
const peek = n => p.evaluate(async n => { showLogged(LL.find(b => b.name === n)); await new Promise(r => setTimeout(r, 350)); const e = document.getElementById('lm-peek'), a = e.getBoundingClientRect(), c = document.querySelector('.logged-inner').getBoundingClientRect(); return { h: e.innerHTML, one: e.querySelectorAll('svg').length === 1, sits: Math.abs(a.bottom - c.top) < 3 && a.top >= 0 && a.right <= innerWidth }; }, n);
const r1 = await peek('Lilac-breasted Roller'), r2 = await peek('Northern Cardinal');
R.peek = r1.one && r2.one && r1.sits && r2.sits && r1.h !== r2.h && r1.h.includes('#9B82B8') && r2.h.includes('#C9574E') && !r2.h.includes('#9B82B8');
await p.evaluate(() => closeLogged());

// Flags: painted, no stamp paper; a globe where there's no country; nothing for a bad code. Every flag is one size.
R.flags = await p.evaluate(async () => { const d = document.createElement('div'); d.innerHTML = ['gb', 'ke', 'br', 'jp', 'np', 'gb-sct'].map(c => _stamp(c)).join(''); document.body.append(d); const i = [...d.querySelectorAll('img')]; i.forEach(x => x.loading = 'eager'); await Promise.all(i.map(x => x.decode())); const ok = i.length === 6 && i.every(x => x.naturalWidth === 160 && x.naturalHeight === 112) && !d.querySelector('svg'); d.remove(); return ok && /<svg/.test(_stamp('world')) && _stamp('x"y') === ''; });
const dir = new URL('../vendor/flags/', import.meta.url), fl = fs.readdirSync(dir).filter(f => f.endsWith('.webp')); R.flagSize = fl.length >= 268 && fl.reduce((n, f) => n + fs.statSync(new URL(f, dir)).size, 0) < 8e5;

// Same bird, same feather. Different birds differ. A leaf a day.
R.steady = await p.evaluate(() => { const r = { sci: 'Erithacus rubecula' }, f = b => Hand.feather(b, 0, 0, 0); return f(r) === f(r) && f(r) !== f({ sci: 'Coracias caudatus' }) && Hand.portrait(['red', 'black']) === Hand.portrait(['red', 'black']); });
R.leaves = await p.evaluate(() => [1, 7, 31].every(n => (Hand.branch(322, 210, n, 1).match(/<g>/g) || []).length === n));
R.allColours = await p.evaluate(() => { const c = [..._INKS]; return c.every(a => c.every(b => [[a], [a, b], [b, a, 'yellow']].every(l => !/undefined|NaN/.test(Hand.portrait(l) + Hand.peek({ name: 'x', colors: l }) + Hand.feather({ name: 'x', colors: l }, 0, 0, 0))))); });
R.everyScene = await p.evaluate(() => 'sleepy hiding rain pair holiday tea nesty post sunrise'.split(' ').every(k => _scene(k, 100) && !/undefined|NaN/.test(_scene(k, 100))) && _scene('nope', 10) === '');

// Larger text on a small phone: the branch makes room for the longest month instead of crossing it.
p = await open(LL, { w: 320, h: 568 }); await p.addStyleTag({ content: 'html{font-size:23px!important}' });
R.branchClear = await p.evaluate(() => { go('achievements'); const h = document.querySelector('.rc-hd h2'); h.lastChild.textContent = 'September'; const r = document.createRange(); r.selectNodeContents(h); const s = document.querySelector('#ach-sprig svg').getBoundingClientRect(); return Math.max(...[...r.getClientRects()].map(x => x.right)) <= s.left && s.right <= innerWidth + 1 && s.width > 40; });
// The two sheets still fit a small phone, or scroll.
p = await open(LL, { w: 320, h: 568 }); await p.evaluate(() => openNudgeSheet()); await p.waitForTimeout(400); R.tea = await has(p, '#nudge-sheet', 'tea');
await p.locator('#nudge-no').scrollIntoViewIfNeeded(); R.smallPhone = await p.evaluate(() => { const r = document.getElementById('nudge-no').getBoundingClientRect(); return r.bottom <= innerHeight && r.height > 30 && document.documentElement.scrollWidth <= 320; });
await p.evaluate(() => { document.getElementById('nudge-sheet').classList.remove('open'); document.getElementById('invite-sheet').classList.add('open'); }); R.nesty = await has(p, '#invite-sheet', 'nesty');
p = await open([], { ob: false }); await p.evaluate(() => { obNext(); obNext(); }); R.sunrise = await has(p, '#ob2', 'sunrise') && !(await p.$('#ob0 svg'));

// Evening: lighter pencil on the page, but the profile bird keeps its day colours, as its circle is always pale.
p = await open(LL, { look: 'on' }); R.evening = await p.evaluate(() => { const v = e => getComputedStyle(e).getPropertyValue('--pencil').trim(); go('profile'); return v(document.body) === '#E9DFCF' && v(document.querySelector('#prof-av-el svg')) === '#4A423A'; });
R.pictures = await p.evaluate(() => !/var\(|%2C%2C/.test(decodeURIComponent(_plumeImg(LL[1]))));
// If the scenes file never arrives the app carries on without them.
p = await open(LL, { noScenes: true }); await p.evaluate(() => { go('achievements'); openNudgeSheet(); }); R.withoutScenes = await p.evaluate(() => !document.querySelector('.d-scene') && /everything for now/.test(document.getElementById('reflect-end').textContent));
R.offlineShell = /scenes\.js/.test(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'));
R.noErrors = errs.length === 0; await b.close(); console.log(R, errs.slice(0, 5));
const ok = Object.values(R).every(x => x === true); console.log(ok ? '✅ HAND-DRAWN PASSED' : '❌ HAND-DRAWN FAILED'); process.exit(ok ? 0 : 1);
