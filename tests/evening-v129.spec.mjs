// v129: evening colours. The setting (Off, Automatic, On), no flash on opening, live switching, the map, and words that
// can be read against what's behind them on the main screens.
//   python3 -m http.server 8777 & node tests/evening-v129.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/', R = {}, errs = [];
const at = (date, city, iso, lat, lng) => ({ date, city, isoSubdivision: iso, subdivisionLabel: city, lat, lng });
const H = [at('2025-12-30', 'Norfolk', 'GB-Norfolk', 52.6, 1.3), at('2026-03-11', 'Nairobi', 'KE-30', -1.29, 36.8), at('2026-04-19', 'Kandy', 'LK-2', 7.29, 80.6)];
const LIST = [['European Robin', 'Erithacus rubecula', 'common'], ['Hadada Ibis', 'Bostrychia hagedash', 'uncommon'], ['Sri Lanka Junglefowl', 'Gallus lafayettii', 'rare'], ['Grey Heron', 'Ardea cinerea', 'epic']]
  .map(([name, sci, rarity]) => ({ name, sci, rarity, xp: 20, count: 3, ...H[2], history: H }));
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

async function open({ look, phone = 'light', native, storage = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: phone, serviceWorkers: 'block', hasTouch: true }), p = await ctx.newPage();
  p.on('pageerror', e => { if (!/Failed to load|ERR_|net::|CORS/i.test(String(e))) errs.push(String(e.stack || e)); });
  await p.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort());
  await p.addInitScript(({ ll, look, native, storage }) => {
    if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1');
      Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', birden_prof_settings_open: '1', birden_ll: JSON.stringify(ll), ...(look ? { birden_look: look } : {}), ...storage }).forEach(([k, v]) => localStorage.setItem(k, v)); }
    // what the page looked like at the very first frame
    requestAnimationFrame(() => { window.__first = document.documentElement.dataset.look || 'day'; });
    if (native) { window.__bar = []; window.__look = []; window.Capacitor = { isNativePlatform: () => true, Plugins: { StatusBar: { setStyle: async o => { window.__bar.push(o.style); } }, BirdenLook: { set: async o => { window.__look.push(o.choice); } }, SplashScreen: { hide: async () => {} } } }; }
  }, { ll: LIST, look, native, storage });
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(700); return p;
}
const now = p => p.evaluate(() => document.documentElement.dataset.look || 'day');
const bg = p => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
const checked = p => p.locator('#look-row [aria-checked=true]').innerText();
const done = p => p.context().close();

// Every visible word against what's behind it. Words over photos are left out.
const faint = p => p.evaluate(() => {
  const P = s => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] === undefined ? 1 : m[3]]; };
  const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), out = [];
  document.querySelectorAll('body *').forEach(e => {
    const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(''); if (!t || e.closest('svg')) return;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) return;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!top || !(e.contains(top) || top.contains(e))) return;
    const st = []; let photo = false, op = 1;
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const k = getComputedStyle(n); op *= +k.opacity;
      const g = k.backgroundImage.includes('gradient') && k.backgroundImage.match(/rgba?\([^)]+\)/g); if (g) { st.push(P(g[0])); if (P(g[0])[3] >= 1) break; } else if (k.backgroundImage !== 'none') photo = true;
      const b = P(k.backgroundColor); if (b[3] > 0) { st.push(b); if (b[3] >= 1) break; } }
    if (photo || op < .6) return;
    const b = st.reverse().reduce((a, x) => over(x, a), [23, 27, 24, 1]), f = over(P(getComputedStyle(e).color), b), x = lum(f), y = lum(b), c = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
    if (c < 4.5) out.push(`${t.slice(0, 30)} ${c.toFixed(2)}`);
  }); return out; });

const tests = {
  async choices() {
    for (const [look, phone, want] of [[undefined, 'light', 'day'], [undefined, 'dark', 'evening'], ['auto', 'dark', 'evening'], ['auto', 'light', 'day'], ['off', 'dark', 'day'], ['on', 'light', 'evening'], ['nonsense', 'light', 'day']]) {
      const p = await open({ look, phone }); R[`${look}_${phone}`] = await now(p) === want && await p.evaluate(() => window.__first) === want
        && await bg(p) === (want === 'day' ? 'rgb(247, 244, 239)' : 'rgb(26, 27, 23)'); await done(p); } },
  async setting() {
    const p = await open(); await p.evaluate(() => go('profile')); R.startsAutomatic = await checked(p) === 'Automatic';
    R.bigEnough = (await p.locator('#look-row button').evaluateAll(l => l.every(b => b.getBoundingClientRect().height >= 44)));
    await p.click('[data-look-set=on]'); R.onNow = await now(p) === 'evening' && await checked(p) === 'On';
    await p.reload(); await p.waitForTimeout(600); R.kept = await p.evaluate(() => window.__first) === 'evening';
    await p.emulateMedia({ colorScheme: 'dark' }); await p.evaluate(() => go('profile')); await p.click('[data-look-set=off]'); R.offWins = await now(p) === 'day';
    await p.click('[data-look-set=auto]'); R.followsPhone = await now(p) === 'evening';
    await p.emulateMedia({ colorScheme: 'light' }); await p.waitForTimeout(100); R.followsLive = await now(p) === 'day';
    await p.focus('[data-look-set=auto]'); await p.keyboard.press('ArrowRight'); R.arrows = await checked(p) === 'On' && await p.evaluate(() => document.activeElement.dataset.lookSet) === 'on';
    R.themeColour = await p.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#1A1B17'; await done(p); },
  async phoneShell() {
    const p = await open({ look: 'on', native: true }); R.lightClock = await p.evaluate(() => window.__bar.at(-1) === 'DARK' && window.__look.at(-1) === 'on');
    await p.evaluate(() => setLook('off')); await p.waitForTimeout(60); R.darkClock = await p.evaluate(() => window.__bar.at(-1) === 'LIGHT' && window.__look.at(-1) === 'off'); await done(p); },
  async readable() {
    const p = await open({ look: 'on' }); const see = async (n, f) => { await p.evaluate(f); await p.waitForTimeout(350); const l = await faint(p); R['reads_' + n] = l.length === 0; if (l.length) console.log(n, l.slice(0, 8)); };
    await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    await see('discover', () => go('discover')); await see('describe', () => { toggleMoreFilters(); document.querySelector('.chip').click(); document.getElementById('p-discover').scrollTop = document.querySelector('.id-compact').offsetTop - 90; });
    { await p.evaluate(() => { const b = document.querySelector('.cswatch[data-c=black]'); if (!b.classList.contains('on')) b.click(); }); const ring = c => p.evaluate(c => getComputedStyle(document.querySelector(`.cswatch[data-c=${c}]`)).boxShadow, c); const black = await ring('black'); await p.click('.cswatch[data-c=grey]'); await p.waitForTimeout(250); R.blackShowsChosen = black === await ring('grey'); }
    await see('birds', () => go('lifelist')); await see('grid', () => setView('grid')); await see('reflections', () => go('achievements')); await see('profile', () => go('profile'));
    await see('card', () => openDet(LL[2])); await see('newCard', () => { closeDet(); openDet({ name: 'Atlantic Puffin', sci: 'Fratercula arctica' }); });
    await see('signIn', () => { closeDet(); openAuth(); }); await see('confirm', () => { document.getElementById('auth-modal').classList.remove('open'); document.getElementById('auth-modal').style.display = 'none'; birdenConfirm({ title: 'Remove this sighting?', body: 'Kandy, 19 April', yes: 'Remove', danger: true }); });
    await see('photoNote', () => { _bconfirmDone(false); document.getElementById('ai-modal').classList.add('open'); _aiShow('note'); }); await see('toast', () => { document.getElementById('ai-modal').classList.remove('open'); toast('Added to your favourites'); });
    await done(p); const o = await open({ look: 'on', storage: { birden_ob_v: '0', birden_ll: '[]' } }); for (const i of [0, 1, 2, 3]) { await o.evaluate(i => { document.querySelectorAll('.ob-slide').forEach((s, k) => s.classList.toggle('active', k === i)); }, i); await o.waitForTimeout(250); const l = await faint(o); R['reads_welcome' + i] = l.length === 0; if (l.length) console.log('welcome', i, l); } await done(o); },
  async sharePicture() { // the shared picture is the same whichever look is on
    const pic = async look => { const p = await open({ look }); await p.evaluate(() => openShare(LL[0])); await p.waitForFunction(() => !document.getElementById('share-go').disabled, null, { timeout: 15000 });
      const d = await p.evaluate(async () => { const im = document.querySelector('#share-modal .share-preview-wrap img'), c = document.createElement('canvas'); await im.decode(); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return c.toDataURL(); }); await done(p); return d; };
    const [a, b] = [await pic('on'), await pic('off')]; R.samePicture = a === b && a.length > 5000; },
};
const only = process.argv.slice(2);
await Promise.all(Object.entries(tests).filter(([n]) => !only.length || only.includes(n)).map(([n, f]) => f().catch(e => { R[n + '_ran'] = false; console.log(n, String(e).slice(0, 300)); })));
await browser.close();
R.noErrors = errs.length === 0; if (errs.length) console.log(errs.slice(0, 3));
const bad = Object.entries(R).filter(([, v]) => v !== true); console.log(bad.length ? 'FAIL ' + bad.map(([k]) => k).join(', ') : `PASS ${Object.keys(R).length} checks`);
process.exit(bad.length ? 1 : 0);
