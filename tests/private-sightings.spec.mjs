// v102: the community stays hidden until 10 people have joined.  v99: the app never reads other people's sightings; community numbers and the feed come from two functions.
//   python3 -m http.server 8777 & node tests/private-sightings.spec.mjs
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
const SQL = fs.readFileSync(new URL('../supabase/migrations/20261220_private_sightings.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
const R = {}, errs = [];
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(String(e)));
await p.route('**/*', r => { const u = r.request().url();
  if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
  return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
await p.addInitScript(() => {
  Object.entries({ birden_nointro: '1', birden_ob_v: '78', birden_nudge_asked: '1' }).forEach(([k, v]) => localStorage.setItem(k, v));
  window.__rpc = { community_stats: { data: { birders: 3, sightings: 1234, species: 87, week: 5 }, error: null },
    community_feed: { data: [{ username: 'a<b>x', location_name: 'Melaka', sightings: 2, latest: new Date().toISOString() }, { username: 'sam', location_name: null, sightings: 1, latest: new Date().toISOString() }], error: null } };
});
await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1000);
const text = s => p.evaluate(s => document.querySelector(s).textContent, s);
const load = birders => p.evaluate(async n => { if (n !== null) __rpc.community_stats.data.birders = n; __net.length = 0; await loadCommunitySightings(); }, birders);
const shown = () => p.evaluate(() => ['comm-wrap', 'comm-stats', 'comm-feed-wrap'].map(i => document.getElementById(i).getClientRects().length > 0).join());
const askedFeed = () => p.evaluate(() => __net.some(n => n.rpc === 'community_feed'));
const raw = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
R.hiddenFromTheStart = /id="comm-wrap" hidden/.test(raw) && /id="comm-feed-wrap" hidden/.test(raw) && raw.indexOf('id="comm-wrap"') < raw.indexOf('The figures below reflect');
await p.click('#n-profile'); await p.waitForTimeout(400);
R.threeIsHidden = await shown() === 'false,false,false' && !await askedFeed();
await load(9); R.nineIsHidden = await shown() === 'false,false,false' && !await askedFeed();
await load(10); R.tenIsShown = await shown() === 'true,true,true';
await load(12); R.twelveIsShown = await shown() === 'true,true,true';
R.numbers = await p.evaluate(() => ['birders', 'sightings', 'species', 'week'].map(k => document.getElementById('cs-' + k).textContent).join()) === '12,1.2k,87,5';
const feed = await text('#comm-feed');
R.feed = /@a<b>x/.test(feed) && /2 sightings in Melaka/.test(feed) && /1 sighting in somewhere/.test(feed);
R.neverReadsTheTable = await p.evaluate(() => !__net.some(n => n.table === 'sightings' || n.table === 'profiles'));
await p.evaluate(async () => { __rpc.community_feed = { data: null, error: { message: 'x' } }; await loadCommunitySightings(); });
R.calmWhenItFails = /Couldn't load feed/.test(await text('#comm-feed')) && await text('#cs-birders') === '12';
const good = await p.evaluate(() => JSON.parse(JSON.stringify(__rpc.community_stats)));
await p.evaluate(() => { __rpc.community_stats = { data: null, error: { message: 'x' } }; }); await load(null); R.errorHides = await shown() === 'false,false,false' && !await askedFeed();
await p.evaluate(g => { __rpc.community_stats = g; }, good); await load(12); await p.context().setOffline(true); await load(12); R.offlineHides = await shown() === 'false,false,false'; await p.context().setOffline(false);
await p.evaluate(() => { window.BirdenNative = { ...window.BirdenNative, on: true }; }); await load(12); R.iosShowsNumbersOnly = await shown() === 'true,true,false' && !await askedFeed();
// The migration itself: no coordinates leave the functions, and reading is for the owner only.
R.sqlNoCoords = !/\b(lat|lng|sub_location|notes)\b/.test(SQL) && !/select \*/i.test(SQL);
R.sqlOwnerOnly = /drop policy if exists "Public sightings"/.test(SQL) && /for select to authenticated using \(\(select auth\.uid\(\)\) = user_id\)/.test(SQL);
R.noPageErrors = !errs.length;
await browser.close();
let bad = 0; for (const [k, v] of Object.entries(R)) { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', k); }
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
