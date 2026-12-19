// App Store compliance (v80): account deletion, community feed hidden in the iOS
// app, honest sign-in copy, no ip-api.com, in-app confirm instead of window.confirm.
// Supabase is faked in-page (window.supa / sbUser) so nothing touches the real DB.
// Run: node tests/compliance.spec.mjs   (server on :8777 serving repo root)
import pkg from 'playwright';
import { readFileSync } from 'fs';
const { chromium } = pkg;
const FILE = 'birden_v103.html';
const BASE = 'http://localhost:8777/' + FILE;

const run = async () => {
  const src = readFileSync(new URL('../' + FILE, import.meta.url), 'utf8');
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  let nativeConfirmCalled = false;
  page.on('dialog', d => { nativeConfirmCalled = true; d.dismiss(); });
  await ctx.route(/supabase|ipwho|ipapi|ip-api|ebird|inaturalist|wikipedia|nominatim|sunrise|open-meteo/, r =>
    r.fulfill({ contentType: 'application/json', body: '{}' }));
  await page.addInitScript(() => {
    localStorage.setItem('birden_loc', JSON.stringify({ loc: { lat: 51.45, lng: -2.59, label: 'Bristol', cc: 'GB' }, locRegion: 'uk' }));
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.openDeleteAccount === 'function' || typeof openDeleteAccount === 'function', null, { timeout: 10000 });
  await page.evaluate(() => { localStorage.setItem('birden_ob_v', APP_VER); document.querySelectorAll('.overlay.open').forEach(e => e.classList.remove('open')); });

  const r = await page.evaluate(async () => {
    const out = {};
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const vis = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none'; };
    const toastText = () => document.getElementById('toast-msg')?.textContent || '';
    const calls = [];
    const fakeSupa = (rpcError) => ({
      rpc: async name => { calls.push('rpc:' + name); if (name === 'community_stats') return { data: { birders: 12, sightings: 40, species: 20, week: 3 }, error: null }; return { error: rpcError || null }; },
      auth: { signOut: async () => { calls.push('signOut'); return {}; } },
      from: () => ({ select: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }), eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
    });

    // 1. hidden when signed out
    sbUser = null; updateAuthUI();
    out.hiddenSignedOut = !vis('prof-delete-wrap');

    // 2. visible when signed in
    supa = fakeSupa(); sbUser = { id: 'u1' }; sbProfile = { username: 'tester' }; updateAuthUI();
    out.visibleSignedIn = vis('prof-delete-wrap');

    // 3. cancel → nothing happens
    let p = openDeleteAccount(); await wait(50);
    out.sheetOpens = document.getElementById('bconfirm').classList.contains('open');
    out.sheetExplains = /permanently removed/.test(document.getElementById('bconfirm-body').innerText) && /offline regions/.test(document.getElementById('bconfirm-body').innerText);
    document.getElementById('bconfirm-no').click(); await p;
    out.cancelNoCalls = calls.length === 0 && !!sbUser;

    // 4. rpc error → calm toast, still signed in
    supa = fakeSupa({ message: 'boom' });
    p = openDeleteAccount(); await wait(50); document.getElementById('bconfirm-yes').click(); await p;
    out.errorCalm = /couldn't delete your account/.test(toastText()) && !!sbUser && !calls.includes('signOut');

    // 5. confirm → rpc, sign out, toast, button hidden
    calls.length = 0; supa = fakeSupa();
    p = openDeleteAccount(); await wait(50); document.getElementById('bconfirm-yes').click(); await p;
    out.deleted = calls[0] === 'rpc:delete_my_account' && calls.includes('signOut') && sbUser === null;
    out.deletedToast = toastText() === 'Your account has been deleted. Your birds are still here on this phone.';
    out.hiddenAfter = !vis('prof-delete-wrap');

    // 6. offline-region Remove uses the in-app sheet
    p = offrRemove('GB'); await wait(50);
    out.removeUsesSheet = document.getElementById('bconfirm').classList.contains('open') && /Remove/.test(document.getElementById('bconfirm-yes').textContent);
    document.getElementById('bconfirm-no').click(); await p;

    // 7. web: feed shown; native: feed hidden, stats kept
    go('profile'); await wait(50); await loadCommunitySightings();
    out.webFeedShown = vis('comm-feed-wrap');
    const realNative = window.BirdenNative;
    window.BirdenNative = { on: true, haptic() {} };
    await loadCommunitySightings();
    out.nativeFeedHidden = !vis('comm-feed-wrap') && vis('comm-stats');
    window.BirdenNative = realNative;

    // 8. copy + IP providers
    const note = document.querySelector('.auth-privacy-note')?.innerText || '';
    out.copy = /Username only\. No email, no ads\./.test(note) && !/No tracking|No nonsense/.test(note);
    out.noIpApi = !API.ipGeo.some(u => /ip-api\.com/.test(u)) && API.ipGeo.length === 2;
    return out;
  });

  const results = {
    ...r,
    noNativeConfirmDialog: !nativeConfirmCalled,
    noWindowConfirmInSource: !/[^A-Za-z_]confirm\(/.test(src.replace(/birdenConfirm\(/g, '')),
    noJokeyCopyInSource: !/No tracking\. No nonsense/.test(src),
    noPageErrors: errors.length === 0,
  };
  await browser.close();
  console.log(JSON.stringify({ results, errors }, null, 2));
  const pass = Object.values(results).every(Boolean);
  console.log(pass ? '\n✅ COMPLIANCE PASSED' : '\n❌ COMPLIANCE FAILED');
  process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
