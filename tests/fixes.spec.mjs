// Phase 4 fixes test — covers:
//   #1 sign-in copy is the new plain sentence (no "email address" joke).
//   #3 Regions modal: no progress bars, no "N of M species" totals, just
//      "N species" rows, countries sorted by species count.
//   #4 No user-facing XP in the discover radar / life-list cards.
//   #5 Security: user/remote strings are escaped in innerHTML (stored-XSS guard),
//      and escapeHTML() behaves.
// Needs an HTTP origin:
//   python3 -m http.server 8777    # or: preview "birden"
//   node tests/fixes.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;

const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

// A malicious payload that would execute if NOT escaped.
const XSS = 'Robin<img src=x onerror="window.__xss=true">';
const XSS_CITY = '<b>Man</b>chester';

// Seeded UK life list: multiple distinct GB regions + one non-GB, + the XSS entry.
const LL = [
  { name: 'Great Tit', sci: 'Parus major', date: '2026-11-02', city: 'Manchester', isoSubdivision: 'GB-ENG', count: 3, history: [{ date: '2026-11-02', city: 'Manchester' }] },
  { name: 'European Robin', sci: 'Erithacus rubecula', date: '2026-11-03', city: 'Manchester', isoSubdivision: 'GB-ENG', count: 1, history: [{ date: '2026-11-03', city: 'Manchester' }] },
  { name: 'Eurasian Siskin', sci: 'Spinus spinus', date: '2026-11-10', city: 'Norwich', isoSubdivision: 'GB-SFK', count: 1, history: [{ date: '2026-11-10', city: 'Norwich' }] },
  { name: 'Common Chaffinch', sci: 'Fringilla coelebs', date: '2026-11-12', city: 'Edinburgh', isoSubdivision: 'GB-SCT', count: 1, history: [{ date: '2026-11-12', city: 'Edinburgh' }] },
  { name: 'Barn Swallow', sci: 'Hirundo rustica', date: '2026-10-01', city: 'Lisbon', isoSubdivision: 'PT-11', count: 1, history: [{ date: '2026-10-01', city: 'Lisbon' }] },
  { name: XSS, sci: 'Xss xss', date: '2026-11-20', city: XSS_CITY, isoSubdivision: 'GB-ENG', count: 1, history: [{ date: '2026-11-20', city: XSS_CITY }] },
];

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro

  const NET_NOISE = /Failed to load resource|ERR_FAILED|ERR_INTERNET|net::|CORS|Access-Control|favicon/i;
  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error' && !NET_NOISE.test(m.text())) consoleErrors.push(m.text()); });
  page.on('pageerror', e => { if (!NET_NOISE.test(String(e))) consoleErrors.push(String(e)); });

  // Block all external calls (eBird region lists, photos, geocode) so nothing hangs.
  await page.route('**://**', r => {
    const u = r.request().url();
    if (u.includes('localhost')) return r.continue();
    return r.abort().catch(() => {});
  });

  await page.addInitScript((ll) => {
    localStorage.setItem('birden_ob_v', '78');
    localStorage.setItem('birden_ll', JSON.stringify(ll));
  }, LL);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.updateUI === 'function' && Array.isArray(window.LL) && window.LL.length === 6, null, { timeout: 15000 });

  const results = {};

  // #5a — the XSS payload must NOT have executed, and no injected <img src=x> exists.
  results.xssExecuted = await page.evaluate(() => window.__xss === true);
  results.xssImgInjected = await page.evaluate(() => !!document.querySelector('img[src="x"]'));
  // #5b — escapeHTML unit behaviour.
  results.escHelper = await page.evaluate(() =>
    typeof escapeHTML === 'function' &&
    escapeHTML('<img src=x onerror=1>') === '&lt;img src=x onerror=1&gt;' &&
    escapeHTML("a&b<c>\"d'") === 'a&amp;b&lt;c&gt;&quot;d&#39;');
  // The malicious name must appear as ESCAPED literal text, and no live onerror img.
  results.xssRendersAsText = await page.evaluate(() =>
    document.body.innerHTML.includes('Robin&lt;img') && !document.querySelector('img[onerror]'));

  // #3 — open Regions modal, inspect.
  const reg = await page.evaluate(() => {
    openRegionsModal();
    const list = document.getElementById('regions-list');
    const txt = list.innerText;
    const countryNames = [...list.querySelectorAll('.reg-country-hdr')].map(h => h.innerText.replace(/\s+/g, ' ').trim());
    return {
      bars: list.querySelectorAll('.reg-bar-track, .reg-bar-fill').length,
      hasTotals: /\bof\s+\d+\s+species/i.test(txt),
      hasSpecies: /\d+\s+species/.test(txt),
      regionRows: list.querySelectorAll('.reg-region-row').length,
      countryNames,
    };
  });
  results.reg = reg;
  // GB (4 species) should sort above Portugal (1 species).
  const gbIdx = reg.countryNames.findIndex(n => /United Kingdom/.test(n));
  const ptIdx = reg.countryNames.findIndex(n => /Portugal/.test(n));
  results.gbBeforePt = gbIdx !== -1 && (ptIdx === -1 || gbIdx < ptIdx);

  // #4 — no "+NNxp" / "+NN XP" text in the discover radar or life-list cards.
  results.noXpText = await page.evaluate(() => {
    const scopes = ['#blist', '#p-lifelist', '#radar-list'].map(s => document.querySelector(s)).filter(Boolean);
    return !scopes.some(el => /\+\s*\d+\s*xp/i.test(el.innerText));
  });

  // #1 — sign-in copy.
  results.signInCopy = await page.evaluate(() => {
    const t = document.querySelector('#auth-view-login .auth-tagline');
    return !!t && /keep your sightings safe/i.test(t.textContent) && !/email address/i.test(t.textContent);
  });

  const pass =
    !results.xssExecuted && !results.xssImgInjected && results.escHelper && results.xssRendersAsText &&
    reg.bars === 0 && !reg.hasTotals && reg.hasSpecies && reg.regionRows >= 3 && results.gbBeforePt &&
    results.noXpText && results.signInCopy && consoleErrors.length === 0;

  console.log(JSON.stringify(results, null, 2));
  console.log('console errors:', consoleErrors.length ? consoleErrors : 'none');
  console.log(pass ? '\n✅ PHASE 4 FIXES PASSED' : '\n❌ PHASE 4 FIXES FAILED');
  await browser.close();
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
