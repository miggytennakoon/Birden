// Minimal smoke test (BLUEPRINT 3d): load the app headless and assert it boots
// cleanly — no uncaught JS errors, and the key functions are defined.
// Run:  npm i -D playwright && npx playwright install chromium
//       node tests/smoke.spec.mjs
// (Network/CORS errors under file:// are expected and ignored; we only fail on
//  real JS errors.)
import pkg from 'playwright';
const { chromium } = pkg;
import { pathToFileURL, fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FILE = pathToFileURL(join(__dirname, '..', 'index.html')).href;

const KEY_FUNCTIONS = [
  'fetchJSON', 'updateUI', 'renderBirds', 'fetchEB', 'openDet', 'logBird',
  'buildReflections', 'buildBirdHalves', 'editBirdNote', 'updateLL',
];

const JS_ERROR = /is not defined|Uncaught|ReferenceError|TypeError|SyntaxError|is not a function/i;

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await browser.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const pageErrors = [];
  const consoleJsErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error' && JS_ERROR.test(m.text())) consoleJsErrors.push(m.text());
  });

  await page.goto(FILE);
  await page.waitForTimeout(1500);

  const defined = await page.evaluate((names) =>
    names.map(n => [n, typeof window[n] === 'function']), KEY_FUNCTIONS);
  const missing = defined.filter(([, ok]) => !ok).map(([n]) => n);
  const apiOk = await page.evaluate(() => typeof window.API === 'object' && !!window.API.ebird);

  console.log('key functions missing:', missing.length ? missing : 'none');
  console.log('API config present:', apiOk);
  console.log('page errors:', pageErrors.length ? pageErrors : 'none');
  console.log('console JS errors:', consoleJsErrors.length ? consoleJsErrors : 'none');

  await browser.close();
  const ok = missing.length === 0 && apiOk && pageErrors.length === 0 && consoleJsErrors.length === 0;
  console.log(ok ? '\n✅ SMOKE PASSED — app boots cleanly' : '\n❌ SMOKE FAILED');
  process.exit(ok ? 0 : 1);
};

run().catch(e => { console.error(e); process.exit(1); });
