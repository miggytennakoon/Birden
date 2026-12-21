// v92: no page zoom, quick thumbnails, forgiving Describe, safer removal, Where filter, honest "Rare".
//   python3 -m http.server 8777 & node tests/v92-fixes.spec.mjs   (SHOTS=<dir> also saves screenshots)
import pkg from 'playwright';
import fs from 'node:fs';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const SHOTS = process.env.SHOTS;
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + n, c ? '' : x); };
const today = new Date().toISOString().slice(0, 10);
const ob = (sci, com, reviewed = false, i = 0) => ({ sciName: sci, comName: com, lat: 1.2816 + i * .002, lng: 103.8636, obsDt: today + ' 00:05', locName: 'Marina Gardens', howMany: 1, obsReviewed: reviewed });
const RECENT = [ob('Gallinula chloropus', 'Eurasian Moorhen', true), ob('Acridotheres javanicus', 'Javan Myna', true, 1), ob('Pycnonotus goiavier', 'Yellow-vented Bulbul', false, 2),
  ob('Hieraaetus pennatus', 'Booted Eagle', true, 3), ob('Geokichla sibirica', 'Siberian Thrush', true, 4), ob('Halcyon smyrnensis', 'White-throated Kingfisher', false, 5), ob('Pelargopsis capensis', 'Stork-billed Kingfisher', false, 6)];
const NOTABLE = ['Gallinula chloropus', 'Acridotheres javanicus', 'Hieraaetus pennatus', 'Geokichla sibirica'].map(s => ob(s, s, true));
const LL = [
  { name: 'Common Myna', sci: 'Acridotheres tristis', date: '2026-12-01', city: 'Singapore', lat: 1.3, lng: 103.8, count: 1, history: [{ date: '2026-12-01', city: 'Singapore', lat: 1.3, lng: 103.8 }] },
  { name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-11-03', city: 'Norwich', lat: 52.6, lng: 1.3, isoSubdivision: 'GB-Norfolk', subdivisionLabel: 'Norfolk', count: 2, rarity: 'common',
    history: [{ date: '2025-10-01', city: 'London', lat: 51.5, lng: -.1, isoSubdivision: 'GB-City of Westminster', subdivisionLabel: 'City of Westminster' }, { date: '2026-11-03', city: 'Norwich', lat: 52.6, lng: 1.3, isoSubdivision: 'GB-Norfolk', subdivisionLabel: 'Norfolk' }] },
  { name: 'Great Tit', sci: 'Parus major', date: '2026-11-02', city: 'Brighton', isoSubdivision: 'GB-Brighton and Hove', subdivisionLabel: 'Brighton and Hove', count: 1, history: [] },
  { name: 'Grey Heron', sci: 'Ardea cinerea', date: '2026-05-02', rarity: 'rare', count: 1, history: [{ date: '2026-05-02' }] },
];
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
async function open({ quiet = false } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errs = [], hits = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route('**://**', r => {
    const u = r.request().url(); if (u.includes('localhost') || u.startsWith('data:')) return r.continue();
    hits.push(u);
    const json = b => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(b) });
    if (u.includes('/recent/notable')) return json(NOTABLE);
    if (u.includes('/historic/')) {
      const base = Array.from({ length: quiet ? 5 : 60 }, (_, i) => ({ sciName: 'Filler bird' + i + ' x' }));
      const n = hits.filter(h => h.includes('/historic/')).length;
      return json([...base, { sciName: 'Acridotheres javanicus' }, ...(n <= 4 ? [{ sciName: 'Gallinula chloropus' }, { sciName: 'Geokichla sibirica' }] : [])]);
    }
    if (u.includes('/geo/recent')) return json(RECENT);
    if (u.includes('/reverse')) return json({ address: { city: 'Singapore', country: 'Singapore', country_code: 'sg' } });
    if (u.includes('wikipedia.org/w/api')) { const t = (new URL(u).searchParams.get('titles') || '').split('|'); return json({ query: { pages: Object.fromEntries(t.filter(x => x !== 'Parus major').map((x, i) => [i, { title: x, thumbnail: { source: 'https://upload.wikimedia.org/t/330px-' + encodeURIComponent(x) + '.jpg' } }])) } }); }
    if (u.includes('inaturalist.org/v1/taxa')) { const p = n => ({ medium_url: `https://static.inaturalist.org/photos/${n}/medium.jpg`, license_code: 'cc-by', attribution: `(c) obs${n}, some rights reserved (CC BY)` }); const q = new URL(u).searchParams.get('q') || 'Pelargopsis capensis';
      return json({ results: [{ id: 7, name: q, default_photo: p(1), taxon_photos: [1, 2, 3].map(n => ({ photo: p(n) })) }] }); }
    if (/upload\.wikimedia|static\.inaturalist/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: PX });
    return r.abort().catch(() => {});
  });
  await page.addInitScript(ll => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1; localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_nudge_asked', '1');
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 1.2816, lng: 103.8636, label: 'Marina Gardens', cc: 'SG', subdivisionCode: 'SG', subdivisionLabel: 'Singapore' }, locRegion: 'asia' }));
    localStorage.setItem('birden_ll', JSON.stringify(ll)); }, LL);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelectorAll('.radar-card').length > 3, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  return { ctx, page, errs, hits };
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const stored = p => p.evaluate(() => JSON.parse(localStorage.birden_ll).map(b => b.name));

const { page, errs, hits } = await open();
// 1 — zoom
// v106: the website can be pinch-zoomed; the iPhone app sets its own fixed scale (tests/safety-v106.spec.mjs)
ok('website viewport allows zoom', !/user-scalable=no|maximum-scale/.test(await page.getAttribute('meta[name=viewport]', 'content')));
ok('fields are 16px or more', await page.evaluate(() => [...document.querySelectorAll('input,select,textarea')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)));
ok('double-tap zoom off on buttons', await page.evaluate(() => getComputedStyle(document.querySelector('button')).touchAction === 'manipulation'));
// 6 — rare
const radar = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.radar-card')].map(c => [c.querySelector('.radar-name').textContent, c.querySelector('.rpill')?.textContent || ''])));
ok('common Singapore birds are never Rare', ['Eurasian Moorhen', 'Javan Myna', 'Yellow-vented Bulbul'].every(n => n in radar && !/rare/i.test(radar[n])), JSON.stringify(radar));
ok('a notable, seldom reported bird is Rare', radar['Booted Eagle'] === 'Rare', JSON.stringify(radar));
ok('notable but often reported: no label', radar['Siberian Thrush'] === '', JSON.stringify(radar));
ok('alert names the rare one', /Booted Eagle/.test(await page.textContent('#rare-alert-title')));
await shot(page, 'discover');
// 3 — describe
const bands = await page.evaluate(async () => { await _loadSpeciesData(); buildRender(); filt = { size: ['small'], colors: ['red', 'blue'], beh: [], hab: ['garden'] }; const r = bandBirds(allB);
  const names = [...r.best, ...r.also].map(b => b.name); const ex = enrichTraits({ name: 'Q', sci: 'q q', size: 'medium', colors: ['red', 'green'], _tag: 'region' }); const s = _matchScore(ex); clearFilters(); return { names, s }; });
const w = bands.names.indexOf('White-throated Kingfisher'), sb = bands.names.indexOf('Stork-billed Kingfisher');
ok('Small + red + blue + garden lists both kingfishers, White-throated first', w >= 0 && sb > w, JSON.stringify(bands.names));
// 2 — photos
hits.length = 0;
await page.evaluate(() => openSearch()); await page.fill('#so-input', 'kingfisher'); await page.waitForTimeout(900);
ok('search thumbnails load', await page.evaluate(() => document.querySelectorAll('.so-thumb img.loaded').length > 1));
ok('many birds share one lookup', hits.filter(u => u.includes('wikipedia.org/w/api')).length <= 4, hits.filter(u => u.includes('wikipedia.org')).length);
ok('lists never load full-size photos', !hits.some(u => /\/(large|original|medium)\.jpg/.test(u)), hits.join('\n'));
await page.evaluate(() => [...document.querySelectorAll('.so-item')].find(x => /Stork-billed/.test(x.textContent)).click());
await page.waitForFunction(() => document.querySelectorAll('#dp-slide-wrap img').length === 3, null, { timeout: 5000 }).catch(() => {});
ok('full gallery opens after a thumbnail', await page.evaluate(() => document.querySelectorAll('#dp-slide-wrap img').length) === 3);
ok('opened photo is full size', await page.evaluate(() => /large\.jpg/.test(document.querySelector('#dp-slide-wrap img').src)));
await page.evaluate(() => closeDet());
// 5 — where
await page.evaluate(() => go('lifelist')); await page.waitForTimeout(500);
ok('map keeps its own zoom', await page.evaluate(() => getComputedStyle(document.getElementById('ll-map')).touchAction === 'none'));
await page.click('#where-chip');
await page.waitForFunction(() => /Singapore/.test(document.getElementById('where-list').textContent), null, { timeout: 8000 }).catch(() => {});
const rows = () => page.evaluate(() => [...document.querySelectorAll('.where-item')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
const R = await rows();
ok('countries with counts, unknown last', R.some(r => /United Kingdom 2 species/.test(r)) && R.some(r => /Singapore 1 species/.test(r)) && /Unknown place 1 species/.test(R.at(-1)), JSON.stringify(R));
ok('missing region saved on the sighting', await page.evaluate(() => LL.find(b => b.name === 'Common Myna').history[0].isoSubdivision === 'SG'));
await shot(page, 'where-countries');
await page.click('.where-item:has-text("United Kingdom")');
const U = await rows();
ok('UK shows counties only', ['Norfolk', 'Greater London', 'East Sussex'].every(c => U.some(r => r.startsWith(c + ' 1'))) && !U.some(r => /^(England|City of W|Brighton)/.test(r)), JSON.stringify(U));
await shot(page, 'where-uk');
await page.click('.where-item:has-text("Greater London")');
const names = () => page.evaluate(() => [...document.querySelectorAll('#ll-cards .bcard-name')].map(x => x.textContent));
ok('list and count follow the place', (await names()).join() === 'European Robin' && (await page.textContent('#ll-sub')).startsWith('1 species') && (await page.textContent('#s-log')) === '1');
ok('card shows the sighting from that place', /2025-10-01.*London/.test(await page.evaluate(() => document.querySelector('#ll-cards .bcard-tags').innerText.replace(/\s+/g, ' '))));
await shot(page, 'mybirds-filtered');
await page.evaluate(() => _setLLYr('year'));
ok('year and place must be the same sighting', (await names()).length === 0 && await page.isVisible('#ll-none'));
await page.evaluate(() => _setLLYr('all')); await page.click('#where-clear');
ok('Clear brings everything back', (await names()).length === 4);
ok('an old unchecked "Rare" is gone from My Birds', await page.evaluate(() => ![...document.querySelectorAll('#ll-cards .rpip')].some(x => /rare/i.test(x.textContent))));
// 4 — removal
const swipe = n => page.evaluate(n => { const el = [...document.querySelectorAll('.ll-card-inner')].find(x => x.textContent.includes(n)); const t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
  el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(340)], bubbles: true })); el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(20)], bubbles: true })); el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [t(20)], bubbles: true })); }, n);
await swipe('Common Myna'); await page.waitForTimeout(350);
ok('a full swipe only asks', (await page.evaluate(() => LL.length)) === 4 && await page.isVisible('#bconfirm'));
const sheet = await page.innerText('#bconfirm'); ok('sheet names bird and date', /Common Myna/.test(sheet) && /1 December 2026/.test(sheet), sheet);
await shot(page, 'confirm');
await page.click('#bconfirm-no'); await page.waitForTimeout(100);
ok('Keep it keeps it', (await page.evaluate(() => LL.length)) === 4);
await swipe('Common Myna'); await page.click('#bconfirm-yes'); await page.waitForTimeout(200);
// v107: saved at once (iPhone can close the app mid-Undo with no warning); Undo puts it back
ok('hidden and saved at once', !(await names()).includes('Common Myna') && !(await stored(page)).includes('Common Myna') && await page.isVisible('#undo-btn'));
await shot(page, 'undo');
await page.click('#undo-btn'); await page.waitForTimeout(100);
ok('Undo restores it in place', (await names()).includes('Common Myna') && (await stored(page)).join() === LL.map(b => b.name).join(), await stored(page));
await page.evaluate(() => setView('grid')); await page.waitForTimeout(300); await shot(page, 'grid');
await page.click('.gc:has-text("Grey Heron") .gc-del'); ok('grid ✕ asks first', await page.isVisible('#bconfirm')); await page.click('#bconfirm-yes');
await page.waitForTimeout(4500); ok('still undoable after 4.5 s', await page.isVisible('#undo-btn') && !(await stored(page)).includes('Grey Heron'));
await page.waitForTimeout(2200); ok('gone for good after 6 s', !(await stored(page)).includes('Grey Heron') && !await page.isVisible('#undo-btn'));
await page.evaluate(() => openDet(LL.find(b => b.name === 'European Robin'))); await page.waitForTimeout(200);
await page.evaluate(() => document.querySelector('[data-sh=remove]').click()); await page.waitForTimeout(100);
ok('a single sighting asks too', /3 November 2026/.test(await page.innerText('#bconfirm'))); await page.click('#bconfirm-yes'); await page.waitForTimeout(100);
const rob = () => page.evaluate(() => { const g = l => l.find(b => b.name === 'European Robin'); return [g(LL).history.length, g(LL).count, g(LL).date, g(JSON.parse(localStorage.birden_ll)).history.length].join(); });
ok('sighting hidden and saved at once', await rob() === '1,1,2025-10-01,1', await rob());
await page.evaluate(() => _undoRemoval()); ok('sighting undo', await rob() === '2,2,2026-11-03,2', await rob());
await page.evaluate(() => { document.querySelector('[data-sh=remove]').click(); }); await page.click('#bconfirm-yes'); await page.reload(); await page.waitForTimeout(800);
ok('leaving early makes it final (v93)', await rob() === '1,1,2025-10-01,1', await rob());
ok('place filter is not remembered', await page.evaluate(() => _where === null));
ok('no page errors', !errs.length, errs.join('\n'));
const q = await open({ quiet: true });
// v95: Rare first goes by the labels on the cards, not Birden's own list.
const rareFirst = extra => q.page.evaluate(extra => { go('discover'); const p = s => ({ ...POOL.find(b => b.rarity === s) }), keep = ebBirds; ebBirds = extra.map(p); ebMonth = []; _ebRaw = []; POOL.splice(0, POOL.length, ...window.__pool); window._sortRareFirst = true; buildRender();
  const cards = [...document.querySelectorAll('#blist .bcard')].map(c => ({ n: c.dataset.name, raw: ebBirds.find(b => b.sci === c.dataset.sci)?.rarity, pill: c.querySelector('.rpip')?.textContent || '' })); ebBirds = keep; return { cards, desc: document.getElementById('blist-desc').textContent }; }, extra);
await q.page.evaluate(() => { window.__pool = [...POOL]; });
for (const set of [['rare', 'common', 'uncommon'], ['rare', 'common'], ['rare']]) {
  const r = await rareFirst(set);
  ok(`Rare first, ${set.join('+')}: an unconfirmed rare never leads blank`, (r.cards[0].pill ? r.cards[0].raw !== 'rare' : r.cards.every(c => !c.pill)) && r.cards.find(c => c.raw === 'rare').pill === '', JSON.stringify(r));
  if (set.length === 3) ok('unconfirmed sits between Uncommon and Common', r.cards.map(c => c.raw).filter(Boolean).join() === 'uncommon,rare,common', JSON.stringify(r));
  ok('subtitle follows the sort', /rarer birds first/.test(r.desc), r.desc);
}
ok('subtitle goes back', /common birds first/.test(await q.page.evaluate(() => { window._sortRareFirst = false; buildRender(); return document.getElementById('blist-desc').textContent; })));
ok('thin data: nothing is called Rare', await q.page.evaluate(() => ![...document.querySelectorAll('.rpill')].some(x => /rare/i.test(x.textContent)) && !document.getElementById('rare-alert').classList.contains('show')));
// Signed in: a removed bird leaves the account once undo has passed, and doesn't come back.
{
  const FAKE = fs.readFileSync(new URL('./fixtures/fake-supabase.js', import.meta.url), 'utf8');
  const ctx = await browser.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage();
  await p.route('**/*', r => { const u = r.request().url(); if (u.includes('vendor/supabase.js')) return r.fulfill({ contentType: 'text/javascript', body: FAKE });
    return u.includes('localhost') || u.startsWith('data:') ? r.continue() : r.abort().catch(() => {}); });
  await p.addInitScript(() => { localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_nudge_asked', '1');
    localStorage.setItem('fake_session', JSON.stringify({ user: { id: 'u-a', email: 'a@x', user_metadata: {} } }));
    const row = (id, n, s, d) => ({ id, user_id: 'u-a', bird_name: n, bird_sci: s, logged_at: d + 'T00:00:00.000Z' });
    window.__seedDb = { profiles: [{ id: 'u-a', username: 'a' }], sighting_private: [], sightings: [row(1, 'Great Tit', 'Parus major', '2026-11-02'), row(2, 'Great Tit', 'Parus major', '2026-11-05')] }; });
  await p.goto(BASE); await p.waitForFunction(() => window.LL.length === 1, null, { timeout: 10000 }); await p.waitForTimeout(600);
  await p.evaluate(() => { deleteBird('Parus major'); }); await p.click('#bconfirm-yes'); await p.waitForTimeout(800);
  const n = () => p.evaluate(() => window.__db.sightings.length);
  ok('account untouched while undo is open', await n() === 2, await n());
  await p.waitForTimeout(6500); ok('removed from the account after that', await n() === 0, await n());
  await p.evaluate(() => pullSightingsFromCloud()); ok('and it stays gone', await p.evaluate(() => LL.length) === 0);
}
await browser.close();
console.log(bad ? `\n❌ ${bad} FAILED` : '\n✅ V92 PASSED'); process.exit(bad ? 1 : 0);
