// Reflections condense test (BLUEPRINT 2i).
// Run:  npm i -D playwright && npx playwright install chromium
//       node tests/reflections.spec.mjs
// (or launch({ channel: 'chrome' }) to reuse an installed Google Chrome.)
import pkg from 'playwright';
const { chromium } = pkg;
import { pathToFileURL } from 'url';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FILE = pathToFileURL(join(__dirname, '..', 'index.html')).href;

// Build ~220 varied species across years, months, regions, countries, rarities.
function seed() {
  const countries = ['LK','GB','IN'];
  const subs = ['LK-1','LK-2','LK-3','LK-4','GB-ENG','GB-SCT','IN-KA','IN-TN','IN-KL'];
  const cities = ['Colombo','Kandy','Galle','Jaffna','Manchester','Edinburgh','Bengaluru','Chennai','Kochi','Nuwara Eliya','London','Leeds'];
  const rarities = ['common','common','common','uncommon','rare','epic'];
  const base = new Date();
  const ll = [];
  for (let i = 0; i < 220; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() - (i * 2));              // spread across many days
    if (i % 5 === 0) d.setFullYear(d.getFullYear() - 1); // some last year
    const iso = d.toISOString().slice(0, 10);
    const endemic = i % 7 === 0;
    const entry = {
      name: `Test Bird ${i}` + (i % 11 === 0 ? ' Kingfisher' : i % 13 === 0 ? ' Eagle' : ''),
      sci: `Testus specius${i}`,
      rarity: rarities[i % rarities.length],
      xp: 20,
      date: iso,
      city: cities[i % cities.length],
      count: (i % 9 === 0) ? 5 : 1,
      isoSubdivision: subs[i % subs.length],
      endemic,
      size: i % 3 === 0 ? 'tiny' : i % 3 === 1 ? 'large' : 'medium',
      colors: i % 2 === 0 ? ['blue'] : ['yellow'],
      beh: ['soaring'],
      hab: ['wetland'],
      source: i % 10 === 0 ? 'ebird' : undefined,
      botd: i % 12 === 0 ? true : undefined,
      history: []
    };
    // give regulars multi-day history
    if (i % 9 === 0) {
      for (let k = 0; k < 5; k++) { const h = new Date(d); h.setDate(h.getDate() - k * 3); entry.history.push({ date: h.toISOString().slice(0,10), city: entry.city }); }
    }
    ll.push(entry);
  }
  return ll;
}

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await browser.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));

  const ll = seed();
  await page.addInitScript((data) => {
    localStorage.setItem('birden_ll', JSON.stringify(data));
    localStorage.setItem('birden_disc_open', '0'); // collapsed by default
    localStorage.setItem('onboarded', '1');
    localStorage.setItem('birden_onboarded', '1');
  }, ll);

  await page.goto(FILE);
  await page.waitForTimeout(1200);

  // Dismiss onboarding if present
  const skip = page.locator('text=Skip').first();
  if (await skip.count()) { try { await skip.click({ timeout: 1000 }); } catch {} }

  // Go to Reflections
  await page.click('#n-achievements');
  await page.waitForTimeout(600);

  // Count VISIBLE milestone chips (family chips). Discoveries chips are in a
  // collapsed container (display:none) so they shouldn't count as visible.
  const visibleChips = await page.locator('#reflect-milestones .milestone-chip').evaluateAll(
    els => els.filter(e => e.offsetParent !== null).length
  );
  const discRowText = await page.locator('#reflect-milestones').innerText();
  const discCollapsed = await page.locator('#reflect-discoveries').evaluate(e => getComputedStyle(e).display === 'none').catch(() => null);
  const hasRegulars = await page.locator('text=Your regulars').count();

  console.log('visible milestone chips:', visibleChips);
  console.log('has "Little discoveries" row:', /Little discoveries/.test(discRowText));
  console.log('discoveries collapsed:', discCollapsed);
  console.log('has Your regulars:', hasRegulars > 0);

  // Expand discoveries, confirm chips appear, then collapse again
  await page.click('text=Little discoveries');
  await page.waitForTimeout(300);
  const expandedDisc = await page.locator('#reflect-discoveries .milestone-chip').count();
  console.log('discovery chips when expanded:', expandedDisc);

  // Notes: go to My Birds, open first bird, add a note via prompt dialog
  page.on('dialog', async d => { await d.accept('A quiet morning note'); });
  await page.click('#n-lifelist');
  await page.waitForTimeout(500);
  await page.locator('#ll-cards .bcard').first().click();
  await page.waitForTimeout(500);
  const addLink = page.locator('#dp-note a');
  const addLinkText = await addLink.innerText().catch(() => '(none)');
  console.log('detail-sheet note link:', addLinkText);
  await addLink.click();
  await page.waitForTimeout(400);
  const noteAfter = await page.locator('#dp-note').innerText();
  console.log('detail note after edit:', noteAfter.replace(/\n/g,' | '));

  // Close detail, check the list row shows the snippet
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  const listNoteCount = await page.locator('#ll-cards .bcard-note').count();
  console.log('list rows with note snippet:', listNoteCount);

  console.log('PAGE ERRORS:', pageErrors.length ? pageErrors : 'none');

  // Assertions
  const ok =
    visibleChips > 0 && visibleChips <= 10 &&
    /Little discoveries/.test(discRowText) &&
    discCollapsed === true &&
    expandedDisc > 0 &&
    /note|Add a note/i.test(addLinkText) &&
    /quiet morning note/i.test(noteAfter) &&
    listNoteCount >= 1 &&
    pageErrors.length === 0;

  // Your places (v95): councils in one county are one place; one day isn't enough; a tap opens My Birds there.
  const pl = await browser.newPage();
  await pl.addInitScript(() => {
    const s = (date, region, label) => ({ date, city: label, isoSubdivision: region, subdivisionLabel: label }), b = (name, history) => ({ name, sci: name + ' x', rarity: 'common', count: history.length, ...history[0], history });
    localStorage.setItem('birden_nointro', '1'); localStorage.setItem('birden_ob_v', '78'); localStorage.setItem('birden_nudge_asked', '1');
    localStorage.setItem('birden_ll', JSON.stringify([
      b('Robin', [s('2025-03-01', 'GB-Reading', 'Reading'), s('2025-03-02', 'GB-Wokingham', 'Wokingham')]),
      b('Wren', [s('2025-03-02', 'GB-Slough', 'Slough')]),
      b('Coot', [s('2025-04-01', 'GB-Norfolk', 'Norfolk')]),
      { name: 'Myna', sci: 'Myna x', date: '2025-05-01', count: 1, history: [{ date: '2025-05-01' }, { date: '2025-05-02' }] }]));
  });
  await pl.goto(FILE); await pl.waitForTimeout(900); await pl.click('#n-achievements');
  const places = await pl.locator('#reflect-places .place-row').allInnerTexts();
  const notEmpty = await pl.locator('#reflect-empty').innerText() === '';
  if (process.env.SHOTS) await pl.screenshot({ path: process.env.SHOTS + '/places.png' });
  await pl.evaluate(() => _setLLYr('year')); await pl.click('#reflect-places .place-row'); await pl.waitForTimeout(300);
  const there = await pl.evaluate(() => document.querySelector('#p-lifelist.active') && document.getElementById('where-lbl').textContent + ':' + document.getElementById('ll-sub').textContent);
  const placesOk = places.length === 1 && /Berkshire\s+2 days · 2 species/.test(places[0]) && notEmpty && there === 'Berkshire:2 species';
  console.log('your places:', placesOk, places, there);

  await browser.close();
  console.log(ok && placesOk ? '\n✅ ALL ASSERTIONS PASSED' : '\n❌ ASSERTIONS FAILED');
  process.exit(ok && placesOk ? 0 : 1);
};

run().catch(e => { console.error(e); process.exit(1); });
