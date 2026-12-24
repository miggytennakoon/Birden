// v108: legal and privacy.
//  - Bird photos: only openly licensed ones (iNaturalist or Commons), each with its own credit; no Macaulay Library
//  - Old thumbnails saved before licences were checked are dropped
//  - Profiles are private: a username is checked with username_available(), which answers only yes or no
//  - On iPhone a guest's birds are also kept in a file, and come back if iOS clears web storage
//  - New accounts use name@birden.invalid; older @birden.app accounts still sign in
//  - The account picture is a kingfisher, a slightly different colour for every account
//  - OSM tiles without a/b/c subdomains; "Near you" instead of bare coordinates; no eBird in App Store keywords
//   python3 -m http.server 8777 & node tests/fixes-v108.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const RAW = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const S = 'Columba livia';
const ph = (n, lic, who) => ({ id: n, license_code: lic, medium_url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${n}/medium.jpg`, attribution: lic ? `(c) ${who}, some rights reserved (${lic.toUpperCase()})` : `(c) ${who}, all rights reserved`, attribution_name: who });
const TAXON = { id: 3017, name: S, preferred_common_name: 'Rock Pigeon',
  default_photo: ph(1, null, 'Ann Arr'),
  taxon_photos: [ph(1, null, 'Ann Arr'), ph(2, 'cc-by-nd', 'Nora Nd'), ph(3, 'cc-by', 'Jane Doe'), ph(4, 'cc-by-sa', 'Sam Sa'), ph(5, 'cc-by-nc', 'Nico Nc')].map(photo => ({ photo })) };

async function open({ storage = {} } = {}) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Kuala_Lumpur', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); p.reqs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url(); p.reqs.push(u);
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    if (/api\.inaturalist\.org\/v1\/taxa/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [TAXON] }) });
    if (/inaturalist-open-data/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: PX });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(storage => {
    window.__seedDb = { profiles: [{ id: 'u-z', username: 'taken_one' }], sightings: [], sighting_private: [], suggestions: [] };
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1',
      birden_ll: JSON.stringify([{ name: 'Rock Pigeon', sci: 'Columba livia', history: [{ date: '2026-12-10T10:00:00' }] }]), ...storage }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, storage);
  await p.goto(BASE); await p.waitForTimeout(1500);
  return p;
}

// ── 1. No Macaulay Library anywhere
R.noMacaulayInCode = !/macaulaylibrary\.org|cdn\.download\.ams/.test(RAW) && !/_getMacaulayPhotos|_prefetchMacaulayTaxonomy/.test(RAW);
R.ncSwitchIsOneConstant = /var ALLOW_NC = true;/.test(RAW) && /false before any paid plan/.test(RAW);

// ── 2. Old unchecked thumbnails are dropped
let p = await open({ storage: { [`bth:${S}`]: 'https://static.inaturalist.org/photos/999/medium.jpg' } });
R.oldThumbDropped = await p.evaluate(s => localStorage.getItem('bth:' + s) === null, S);

// ── 3. The bird card: only open licences, each slide with its own credit
const card = await p.evaluate(async s => {
  openDet(LL.find(b => b.sci === s));
  for (let i = 0; i < 40 && !document.getElementById('dp-slide-wrap'); i++) await new Promise(r => setTimeout(r, 100));
  const imgs = [...document.querySelectorAll('#dp-slide-wrap img')].map(i => i.src || i.dataset.lazySrc);
  const first = document.getElementById('dp-photo-credit')?.textContent;
  const cs = getComputedStyle(document.getElementById('dp-photo-credit'));
  const dots = document.querySelector('.dp-dots')?.getBoundingClientRect(), cr = document.getElementById('dp-photo-credit').getBoundingClientRect();
  document.querySelector('.dp-arrow-r')?.click(); await new Promise(r => setTimeout(r, 400));
  const second = document.getElementById('dp-photo-credit')?.textContent;
  return { imgs, first, second, size: parseFloat(cs.fontSize), clear: !dots || cr.top >= dots.bottom || cr.bottom <= dots.top };
}, S);
R.onlyOpenPhotos = card.imgs.length === 3 && !card.imgs.some(u => /photos\/(1|2)\//.test(u));
R.creditOnFirstSlide = card.first === 'Photo: © Jane Doe, CC BY';
R.creditFollowsSlide = card.second === 'Photo: © Sam Sa, CC BY-SA';
R.credit12pxClearOfDots = card.size >= 12 && card.clear;
// the thumbnail comes from the same rules, and is saved with its credit
const th = await p.evaluate(async s => { localStorage.removeItem('bth2:' + s); _photoCache.delete(s); const u = await _fetchOneThumb({ sci: s, name: 'Rock Pigeon' }); return { u, c: _creditOf(u) }; }, S);
R.thumbSkipsAllRightsReserved = /photos\/3\//.test(th.u) && th.c === '© Jane Doe, CC BY';
R.neverAsksMacaulay = !p.reqs.some(u => /macaulaylibrary|download\.ams/.test(u));
// full screen shows the credit too
R.fullScreenCredit = await p.evaluate(() => { document.getElementById('dp-expand')?.click(); return document.querySelector('#fs-scroll .fs-credit')?.textContent === 'Photo: © Jane Doe, CC BY'; });

// ── 4. Commons licences are read carefully: NC is not plain CC BY, ND is never used
R.commonsReading = await p.evaluate(() => {
  const m = v => _licFromMeta({ LicenseShortName: { value: v }, Artist: { value: '<a href="x">Kim</a>' } });
  return m('CC BY-NC 4.0')?.code === 'cc-by-nc' && m('CC BY-NC-SA 3.0')?.code === 'cc-by-nc-sa' && m('CC BY-ND 4.0') === null
    && m('CC BY-SA 4.0')?.code === 'cc-by-sa' && m('CC BY-SA 4.0').credit === '© Kim, CC BY-SA 4.0' && m('Public domain')?.code === 'cc0'
    && !_PACK_CLEAN_LICENSES.has('cc-by-nc');
});
await p.context().close();

// ── 5. Username checks ask the server yes or no, and sign up still works
p = await open();
const un = await p.evaluate(async () => {
  const ask = async v => { const i = document.getElementById('signup-username'); i.value = v; onUsernameInput(); await new Promise(r => setTimeout(r, 700)); return document.getElementById('signup-username-status').textContent; };
  const taken = await ask('taken_one'), free = await ask('new_birder');
  const asked = __net.filter(n => n.rpc === 'username_available').map(n => n.args.name).join();
  const readOthers = __net.some(n => n.table === 'profiles' && n.op === 'select');
  document.getElementById('signup-password').value = document.getElementById('signup-password2').value = 'longenough1';
  document.getElementById('signup-username').value = 'taken_one'; await doSignUp(); await new Promise(r => setTimeout(r, 300));
  const refused = document.getElementById('signup-err').textContent;
  document.getElementById('signup-username').value = 'new_birder';
  document.getElementById('signup-btn').disabled = false; await doSignUp(); await new Promise(r => setTimeout(r, 800));
  return { taken, free, asked, readOthers, refused, made: !!sbUser && __db.profiles.some(x => x.username === 'new_birder') };
});
R.usernameTakenSaysSo = /taken/.test(un.taken) && /available/.test(un.free) && un.asked === 'taken_one,new_birder' && !un.readOthers;
R.signUpRefusesTakenName = /taken/.test(un.refused);
R.signUpStillWorks = un.made;
// before the migration runs, the old check is used
R.fallsBackBeforeMigration = await p.evaluate(async () => { window.__rpc = { username_available: { data: null, error: { message: 'not found' } } }; return (await _usernameFree('taken_one')) === false && (await _usernameFree('zz_free')) === true; });
await p.context().close();
const MIG = fs.readFileSync(new URL('../supabase/migrations/20261224_private_profiles.sql', import.meta.url), 'utf8');
R.migrationOwnerOnly = /drop policy if exists "Public profiles"/.test(MIG) && /to authenticated\s+using \(\(select auth\.uid\(\)\) = id\)/.test(MIG) && /grant execute on function public\.username_available\(text\) to anon, authenticated/.test(MIG);

// ── 6. Guests' list on iPhone (faked native bridge with Filesystem)
async function native({ files = {}, storage = {}, session = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(({ files, storage, session }) => {
    window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sightings: [], sighting_private: [], suggestions: [] };
    window.__files = { ...files };
    if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.clear();
      Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1', ...storage }).forEach(([k, v]) => localStorage.setItem(k, v));
      if (session) localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } })); }
    window.Capacitor = { isNativePlatform: () => true, Plugins: {
      StatusBar: { setStyle: async () => {} }, SplashScreen: { hide: async () => {} },
      Filesystem: {
        writeFile: async ({ path, directory, data }) => { window.__files[directory + '/' + path] = data; return { uri: 'file:///' + path }; },
        readFile: async ({ path, directory }) => { const d = window.__files[directory + '/' + path]; if (d == null) throw new Error('File does not exist'); return { data: d }; },
      } } };
  }, { files, storage, session });
  await p.goto(BASE); await p.waitForTimeout(1500);
  return p;
}
const bird = { name: 'Rock Pigeon', sci: S, history: [{ date: '2026-12-20T09:00:00' }] };
p = await native();
const files = await p.evaluate(async b => { LL.push(b); save(); await new Promise(r => setTimeout(r, 500)); return window.__files; }, bird);
R.guestBirdsWrittenToFile = JSON.parse(files['DATA/birden_guest.json'] || '{}').ll?.[0]?.sci === S;
await p.context().close();
// iOS cleared web storage: the app starts with nothing, finds the file, and the bird is back
p = await native({ files });
R.guestBirdsComeBack = await p.evaluate(s => LL.some(b => b.sci === s) && JSON.parse(localStorage.getItem('birden_ll')).some(b => b.sci === s), S);
await p.context().close();
// a list already in web storage is never replaced by the file
p = await native({ files, storage: { birden_ll: JSON.stringify([{ name: 'Robin', sci: 'Erithacus rubecula', history: [] }]) } });
R.fileNeverOverwritesAList = await p.evaluate(() => LL.length === 1 && LL[0].sci === 'Erithacus rubecula');
await p.context().close();
// signed in: the account keeps the birds, so no file is written
p = await native({ session: true });
R.signedInWritesNoFile = await p.evaluate(async b => { await new Promise(r => setTimeout(r, 800)); LL.push(b); save(); await new Promise(r => setTimeout(r, 500)); return !!sbUser && !window.__files['DATA/birden_guest.json']; }, bird);
await p.context().close();

// ── 7. Made-up sign-in addresses: new accounts use .invalid, older @birden.app accounts still sign in
p = await open();
const au = await p.evaluate(async () => {
  window.__accounts = { 'old_one@birden.app': 'pw-old-123', 'new_one@birden.invalid': 'pw-new-123' };
  const signIn = async (u, pw) => { document.getElementById('login-username').value = u; document.getElementById('login-password').value = pw;
    __net.length = 0; await doSignIn(); const tried = __net.filter(n => n.auth === 'signIn').map(n => n.email).join(); const who = sbUser?.email || null;
    await supa.auth.signOut(); sbUser = null; return { tried, who, err: document.getElementById('login-err').textContent }; };
  const oldAcc = await signIn('old_one', 'pw-old-123'), newAcc = await signIn('new_one', 'pw-new-123'), wrong = await signIn('old_one', 'nope');
  __net.length = 0;
  document.getElementById('signup-username').value = 'fresh_one';
  document.getElementById('signup-password').value = document.getElementById('signup-password2').value = 'longenough1';
  await doSignUp(); await new Promise(r => setTimeout(r, 500));
  return { oldAcc, newAcc, wrong, signUp: __net.filter(n => n.auth === 'signUp').map(n => n.email).join() };
});
R.newAccountsUseInvalid = au.signUp === 'fresh_one@birden.invalid' && !/un\s*\+\s*["']@birden\.app/.test(RAW);
R.newFormSignsInFirst = au.newAcc.who === 'new_one@birden.invalid' && au.newAcc.tried === 'new_one@birden.invalid';
R.oldAccountsStillSignIn = au.oldAcc.who === 'old_one@birden.app' && au.oldAcc.tried === 'old_one@birden.invalid,old_one@birden.app';
R.wrongPasswordStillSaysSo = !au.wrong.who && /Wrong username or password/.test(au.wrong.err);
await p.context().close();

// ── 8. Map tiles, "Near you", App Store keywords
R.osmTilesNoSubdomains = /tileLayer\('https:\/\/tile\.openstreetmap\.org\/\{z\}\/\{x\}\/\{y\}\.png'/.test(RAW) && !/\{s\}\.tile\.openstreetmap/.test(RAW) && /&copy; OpenStreetMap contributors/.test(RAW);
p = await open();
R.nearYouNotNumbers = await p.evaluate(() => {
  setLocUI('3.14, 101.69'); const a = document.getElementById('loc-txt').textContent;
  setLocUI(''); const b = document.getElementById('loc-txt').textContent;
  setLocUI('Finzels Reach'); const c = document.getElementById('loc-txt').textContent;
  return a === 'Near you' && b === 'Near you' && c === 'Finzels Reach';
});
await p.context().close();
const LISTING = fs.readFileSync(new URL('../docs/APPSTORE_LISTING.md', import.meta.url), 'utf8');
const kw = (LISTING.split('## Keywords')[1] || '').split('```')[1].trim();
R.keywordsNoBrands = kw.length <= 100 && !/ebird|merlin/i.test(kw) && /birdsong|birdwatch/.test(kw) && /## Age rating[\s\S]*4\+/.test(LISTING);

// ── 9. The kingfisher account picture
p = await open();
const av = await p.evaluate(() => {
  const look = id => { const d = document.createElement('div'); d.innerHTML = generateBirdAvatar(id); const svg = d.querySelector('svg');
    const fills = [...svg.querySelectorAll('path')].map(x => x.getAttribute('fill'));
    return { bg: svg.querySelector('circle').getAttribute('fill'), back: fills[2], breast: fills[3], bird: fills.length === 9 && fills.includes('#263648') }; };
  const ids = ['u-1', 'u-2', 'u-3', 'u-4', 'u-5', 'u-6'].map(look), again = look('u-1'), guest = look('guest');
  updateAuthUI(); const shown = document.getElementById('prof-av-el').innerHTML.includes('#263648');
  return { ids, again, guest, shown };
});
R.kingfisherPicture = av.ids.every(x => x.bird) && av.guest.bird && av.shown;
const hue = c => +(/hsl\((\d+)/.exec(c) || [])[1];
R.colourPerAccount = new Set(av.ids.map(x => x.bg + x.back)).size === av.ids.length && av.again.bg === av.ids[0].bg && av.again.back === av.ids[0].back
  && av.ids.every(x => hue(x.back) >= 155 && hue(x.back) <= 235 && hue(x.breast) >= 19 && hue(x.breast) <= 39) && av.guest.back === '#087DA5' && av.guest.breast === '#EC8D35';
await p.context().close();

R.noErrors = errs.length === 0;
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
let ok = true;
for (const [k, v] of Object.entries(R)) { console.log((v ? 'PASS ' : 'FAIL ') + k); if (!v) ok = false; }
console.log(ok ? '\nall passed' : '\nSOME FAILED'); process.exit(ok ? 0 : 1);
