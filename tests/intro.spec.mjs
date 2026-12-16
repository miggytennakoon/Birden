// v86 launch intro. The app skips the intro under webdriver, so this spec forces it with ?intro.
//   python3 -m http.server 8777 & node tests/intro.spec.mjs
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';
const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const R = {}, errs = [];
  const open = async (opts = {}, init) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 759 }, ...opts });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e)));
    await page.route('**://**', r => (r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {})));
    await page.addInitScript(() => localStorage.setItem('birden_ob_v', '78'));
    if (init) await page.addInitScript(init);
    return page;
  };
  const present = p => p.evaluate(() => !!document.getElementById('intro'));

  // 1. Visible at boot, gone by 3 s (the app is underneath the whole time).
  let p = await open();
  await p.goto(BASE + '?intro', { waitUntil: 'domcontentloaded' });
  R.visibleAtBoot = await p.evaluate(() => { const e = document.getElementById('intro'); return !!e && getComputedStyle(e).opacity !== '0'; });
  R.appUnderneath = await p.evaluate(() => !!document.getElementById('app'));
  R.lineText = await p.evaluate(() => document.getElementById('intro-line')?.textContent);
  await p.waitForTimeout(800);
  R.breathing = await p.evaluate(() => getComputedStyle(document.getElementById('intro-logo')).animationName === 'introBreath');
  R.lineShown = await p.evaluate(() => { const ln = document.getElementById('intro-line'), lg = document.getElementById('intro-logo'); return getComputedStyle(ln).opacity === '1' && ln.getBoundingClientRect().top >= lg.offsetTop + lg.offsetHeight; });
  // Logo centred on the viewport (= safe area in the app), 200 px wide, with and without the tagline.
  const geo = () => p.evaluate(() => { const l = document.getElementById('intro-logo');
    const cx = l.offsetLeft + l.offsetWidth / 2, cy = l.offsetTop + l.offsetHeight / 2;
    return { dx: Math.abs(cx - innerWidth / 2), dy: Math.abs(cy - innerHeight / 2), w: l.offsetWidth }; });
  const g1 = await geo();
  await p.evaluate(() => document.getElementById('intro-line').remove());
  const g2 = await geo();
  R.logoCentred = g1.dx <= 1 && g1.dy <= 1 && g2.dx <= 1 && g2.dy <= 1;
  R.logoWidth200 = g1.w === 200 && g2.w === 200;
  await p.waitForTimeout(2200);
  R.goneBy3s = !(await present(p));
  // Same browser session → not shown again on reload.
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  R.oncePerSession = !(await present(p));

  // 2. A tap dismisses it at once (200 ms fade).
  p = await open();
  await p.goto(BASE + '?intro', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(150);
  await p.mouse.click(200, 300);
  await p.waitForTimeout(320);
  R.tapDismisses = !(await present(p));

  // 3. Reduced motion: no transform animation; logo + line shown, then one fade.
  p = await open({ reducedMotion: 'reduce' });
  await p.goto(BASE + '?intro', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(500);
  R.reducedNoTransform = await p.evaluate(() => { const l = getComputedStyle(document.getElementById('intro-logo')); return l.animationName === 'none' && !/matrix\([^)]*1\.0[1-4]/.test(l.transform); });
  R.reducedLineShown = await p.evaluate(() => getComputedStyle(document.getElementById('intro-line')).opacity === '1');
  await p.waitForTimeout(2100);
  R.reducedGone = !(await present(p));

  // 4. birden_nointro set → never appears, even when forced.
  p = await open({}, () => localStorage.setItem('birden_nointro', '1'));
  await p.goto(BASE + '?intro', { waitUntil: 'domcontentloaded' });
  R.flagNever = !(await present(p));
  // 5. ?nointro, and plain test runs (webdriver), never show it.
  p = await open();
  await p.goto(BASE + '?nointro', { waitUntil: 'domcontentloaded' });
  R.queryNever = !(await present(p));
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  R.webdriverNever = !(await present(p));

  R.noPageErrors = errs.length === 0;
  console.log(JSON.stringify({ R, errs }, null, 2));
  const pass = Object.values(R).every(v => v === true || typeof v === 'string') && R.lineText === 'Notice more. Worry less.';
  console.log(pass ? '\n✅ INTRO PASSED' : '\n❌ INTRO FAILED');
  await browser.close(); process.exit(pass ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
