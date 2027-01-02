// v105: text from the network can't run code on a bird page or in a list, the app never writes to the
// shared bird cache, and the old Friends code is gone.
//   python3 -m http.server 8777 & node tests/lock-down.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const FAKE = read('./fixtures/fake-supabase.js'), SRC = read('../index.html');
const SQL = read('../supabase/migrations/20261221_lock_down.sql').replace(/--.*$/gm, '');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(String(e)));
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
  if (u.includes('/page/summary/')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'standard', extract: 'The robin is a small bird. It is listed as least concern.' }) });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => {
  Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1' }).forEach(([k, v]) => localStorage.setItem(k, v));
  window.__hit = 0; window.BAD = '<img src=x onerror="window.__hit++">';
  window.__seedDb = { profiles: [], sightings: [], sighting_private: [], suggestions: [],
    bird_info_cache: [{ bird_sci: 'Badus birdus', bird_name: 'Bad Bird', description: BAD, habitat: BAD, range: BAD, behaviour: BAD, conservation_status: BAD }] };
});
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1000);

// ── A poisoned row in the shared cache
const page = await p.evaluate(async () => {
  await loadBirdWikiInfo({ name: 'Bad Bird', sci: 'Badus birdus' });
  await new Promise(r => setTimeout(r, 300));
  const el = document.getElementById('dp-learn');
  return { imgs: el.querySelectorAll('img').length, seen: el.textContent.split(BAD).length - 1, status: !!el.querySelector('.wiki-conservation') };
});
R.badRowIsPlainText = page.imgs === 0 && page.seen === 4;
R.unknownStatusDropped = !page.status;

// ── A bird the cache doesn't have: shown from Wikipedia, and nothing is written back
const fresh = await p.evaluate(async () => {
  __net.length = 0;
  await loadBirdWikiInfo({ name: 'European Robin', sci: 'Erithacus rubecula' });
  await new Promise(r => setTimeout(r, 200));
  return { text: document.getElementById('dp-learn').textContent, status: document.querySelector('#dp-learn .wiki-conservation')?.textContent, ops: __net.filter(n => n.table === 'bird_info_cache').map(n => n.op).join() };
});
R.wikipediaStillWorks = /The robin is a small bird/.test(fresh.text) && fresh.status === 'Least Concern';
R.cacheOnlyRead = fresh.ops === 'select';

// ── Bad bird and place names everywhere a saved bird is listed
const names = await p.evaluate(async () => {
  const day = _localDay(), old = `${+day.slice(0, 4) - 1}${day.slice(4)}`, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
  LL = [{ name: BAD, sci: BAD, rarity: 'common', date: old, count: 4, city: BAD, lat: 51.5, lng: -0.1, endemic: true, country: BAD, isoSubdivision: 'GB-"><img src=x onerror=window.__hit++>', subdivisionLabel: BAD,
    history: [{ date: old, city: BAD, lat: 51.5, lng: -0.1 }] }];
  const bad = id => document.getElementById(id).querySelectorAll('img[src="x"]').length;
  updateUI(); updateLL(); go('achievements'); buildReflections(); await wait(150);
  out.regulars = document.getElementById('reflect-regulars').textContent.includes(BAD) && !bad('reflect-regulars');
  out.onThisDay = document.getElementById('reflect-onthisday').textContent.includes(BAD) && !bad('reflect-onthisday');
  openRegionsModal(); out.regions = document.getElementById('regions-list').textContent.includes(BAD) && !bad('regions-list');
  openEndemics(); out.endemics = document.getElementById('end-list').textContent.includes(BAD) && !bad('end-list');
  const d = document.createElement('div'); d.innerHTML = buildKeyFeaturesCard({ name: BAD, learn: null }); out.offlineCard = !d.querySelector('img');
  _renderDetNote(LL[0]); out.note = document.querySelector('#dp-note a').dataset.key === BAD && !bad('dp-note');
  allB = [{ name: BAD, sci: 'Listus birdus', rarity: 'common', xp: 5, colors: [], beh: [], hab: [], regions: [] }]; window.allB = allB;
  go('discover'); try { renderBirds(); } catch (_) {} out.birdList = !bad('blist');
  await wait(300);
  return out;
});
for (const k in names) R['names_' + k] = names[k];
R.nothingRan = await p.evaluate(() => window.__hit === 0);

// ── Tapping an endemic opens it (its old link was broken by its own quotes)
R.endemicOpens = await p.evaluate(async () => {
  const b = POOL.find(x => x.endemic); LL = [{ ...b, date: _localDay(), count: 1, history: [{ date: _localDay() }] }];
  openEndemics(); document.querySelector('#end-list [data-key]').click(); await new Promise(r => setTimeout(r, 500));
  return document.getElementById('det-modal').classList.contains('open') && document.getElementById('dp-name').textContent === b.name;
});

// ── The map popup: the place title is plain text, and tapping a bird still opens it
R.mapPopup = await p.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), name = "Bad' " + BAD;
  closeDet(); LL = [{ name, sci: '', rarity: 'common', date: _localDay(), count: 1, city: BAD, lat: 51.5, lng: -0.1, history: [{ date: _localDay(), city: BAD, lat: 51.5, lng: -0.1 }] }];
  go('lifelist'); await wait(900);
  _llMarkers[0].openPopup(); await wait(200);
  const el = document.querySelector('.birden-popup'), plain = !el.querySelector('img') && el.textContent.split(BAD).length === 3;
  el.querySelector('[data-key]').click(); await wait(300);
  return plain && document.getElementById('dp-name').textContent === name;
});
R.nothingRanOnTheMap = await p.evaluate(() => window.__hit === 0);

// ── Friends is gone
R.friendsGone = await p.evaluate(() => !document.getElementById('friend-modal') && !document.getElementById('together-anim')
  && ['openFriendModal', 'searchFriends', 'addFriend', 'checkLoggedTogether', 'loadFriendFeed', 'startFriendPresence'].every(f => typeof window[f] === 'undefined'))
  && !/friendships|with_friend_id:/.test(SRC);

// ── The migration
R.sqlOneStep = /^\s*begin;/.test(SQL) && /commit;\s*$/.test(SQL);
R.sqlCacheServerOnly = /drop policy if exists "Authenticated cache write"/.test(SQL) && /drop policy if exists "Authenticated cache update"/.test(SQL) && !/create policy/.test(SQL);
const fn = SQL.slice(SQL.indexOf('function public.delete_my_account'), SQL.indexOf('revoke all on function'));
R.sqlDeleteAccountSafe = !/friendships/.test(fn) && /delete from auth\.users/.test(fn) && SQL.indexOf('delete_my_account') < SQL.indexOf('drop table public.friendships');
R.sqlUsernames = SQL.includes("check (username ~ '^[a-z0-9_]{3,20}$')");

R.noPageErrors = errs.length === 0;
await browser.close();
console.log(JSON.stringify(R, null, 1)); errs.forEach(e => console.log('ERR', e));
const pass = Object.values(R).every(Boolean);
console.log(pass ? '\n✅ LOCK DOWN PASSED' : '\n❌ LOCK DOWN FAILED: ' + Object.keys(R).filter(k => !R[k]));
process.exit(pass ? 0 : 1);
