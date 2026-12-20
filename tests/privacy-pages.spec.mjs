// /privacy and /support pages + the Profile footer links (v82).
// Static checks: no scripts, no third-party resources, the required disclosures
// are present. Runtime: both pages render with the local fonts; the app's
// Profile footer links to them.
// Run: node tests/privacy-pages.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
import { readFileSync } from 'fs';
const { chromium } = pkg;
const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');

const run = async () => {
  const priv = read('privacy/index.html'), sup = read('support/index.html'), app = read('index.html');
  const noScripts = h => !/<script/i.test(h);
  const noRemoteResources = h => !/<(link|img|iframe)[^>]+(href|src)=["']https?:/i.test(h);
  const results = {
    noScripts: noScripts(priv) && noScripts(sup),
    noRemoteResources: noRemoteResources(priv) && noRemoteResources(sup),
    lastUpdated: /Last updated 21 December 2026/.test(priv) && /This goes through our server, so eBird doesn't see your IP address/.test(priv),
    contactReal: !/SUPPORT_EMAIL|hotmail/i.test(priv + sup) && /href="mailto:[^"@]+@[^"]+"/.test(priv) && /href="mailto:[^"@]+@[^"]+"/.test(sup),
    noTodos: !/TODO/.test(priv) && !/TODO/.test(sup),
    communityFeedDisclosed: /username, the region or country of your sightings .*and when they were logged/.test(priv) && /never shows the place names you saved or your exact coordinates/.test(priv),
    deletionExplained: /Profile → Delete account/.test(priv) && /Profile → Delete account/.test(sup),
    ipProviders: /ipwho\.is/.test(priv) && /ipapi\.co/.test(priv) && !/ip-api/.test(priv),
    locationServices: ['eBird', 'iNaturalist', 'OpenStreetMap', 'Open-Meteo'].every(s => priv.includes(s)),
    photosToAnthropic: /Claude<\/strong>, made by <strong>Anthropic/.test(priv) && /Birden doesn't store the photo/.test(priv) && /doesn't use them to train its models/.test(priv) && /anthropic\.com\/legal\/privacy/.test(priv) && !/identified? by iNaturalist/.test(priv),
    packsLocalOnly: /saved <strong>only on your device<\/strong>/.test(priv),
    credits: /CC0, CC BY or CC BY-SA/.test(priv) && /Wikipedia \(CC BY-SA\)/.test(priv),
    noAdsNoSelling: /No ads/.test(priv) && /No selling/.test(priv),
    pagesLinkEachOther: /href="\/support\/"/.test(priv) && /href="\/privacy\/"/.test(sup),
    appFooterLinks: /class="prof-footer"[\s\S]{0,400}\/privacy\/[\s\S]{0,300}\/support\//.test(app),
  };

  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  await ctx.route(u => !/^http:\/\/localhost:8777\//.test(u.href), r => r.abort());
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const path of ['privacy', 'support']) {
    const resp = await page.goto(`http://localhost:8777/${path}/`, { waitUntil: 'load' });
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      return { h1: document.querySelector('h1')?.textContent, lora: [...document.fonts].some(f => f.family.replace(/"/g, '') === 'Lora' && f.status === 'loaded') };
    });
    results[path + '_renders'] = resp.ok() && r.h1 === (path === 'privacy' ? 'Privacy' : 'Support') && r.lora;
  }
  results.noPageErrors = errors.length === 0;
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ PRIVACY PAGES PASSED' : '\n❌ PRIVACY PAGES FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
