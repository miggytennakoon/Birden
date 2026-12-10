// eBird import/export (v84).
//   • Import reads eBird's emailed .zip directly (and plain csv), survives
//     multi-line quoted comments and "" escapes, drops spuhs/slashes/hybrids,
//     folds subspecies/groups into species.
//   • Export writes eBird Record Format (Extended): no header, 19 columns,
//     MM/DD/YYYY, only Birden sightings eBird doesn't have yet, and nothing twice.
//   python3 -m http.server 8777 & node tests/ebird-io.spec.mjs
import pkg from 'playwright';
import { deflateRawSync, crc32 } from 'node:zlib';
const { chromium } = pkg;
const BASE = process.env.BIRDEN_URL || 'http://localhost:8777/';

const HEAD = 'Submission ID,Common Name,Scientific Name,Taxonomic Order,Count,State/Province,County,Location ID,Location,Latitude,Longitude,Date,Time,Protocol,Duration (Min),All Obs Reported,Distance Traveled (km),Area Covered (ha),Number of Observers,Breeding Code,Observation Details,Checklist Comments,ML Catalog Numbers';
const CSV = [HEAD,
  'S1,Milky Stork,Mycteria cinerea,1,2,MY-04,,L1,"Melaka, river mouth",2.19,102.25,2026-12-09,08:00 AM,eBird - Casual Observation,,N,,,1,,"big, white","Lovely morning.\nSaw ""lots"" of storks",',
  'S1,Asian Openbill,Anastomus oscitans,2,X,MY-04,,L1,"Melaka, river mouth",2.19,102.25,2026-12-09,08:00 AM,eBird - Casual Observation,,N,,,1,,,,',
  'S1,gull sp.,Larinae sp.,3,1,MY-04,,L1,Melaka,2.19,102.25,2026-12-09,08:00 AM,Incidental,,N,,,1,,,,',
  'S1,Great/Intermediate Egret,Ardea alba/intermedia,4,1,MY-04,,L1,Melaka,2.19,102.25,2026-12-09,08:00 AM,Incidental,,N,,,1,,,,',
  'S2,Western Yellow Wagtail (flava),Motacilla flava flava,5,1,GB-ENG,Norfolk,L2,Cley,52.95,1.05,2026-05-02,07:00 AM,Traveling,60,Y,2,,1,,,,',
].join('\r\n');

function zipOf(name, text) {
  const data = Buffer.from(text), comp = deflateRawSync(data), crc = crc32(data), fn = Buffer.from(name);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
  lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(fn.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(fn.length, 28); cd.writeUInt32LE(0, 42);
  const cdOff = 30 + fn.length + comp.length, cdLen = 46 + fn.length;
  const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(1, 8); eo.writeUInt16LE(1, 10);
  eo.writeUInt32LE(cdLen, 12); eo.writeUInt32LE(cdOff, 16);
  return Buffer.concat([lh, fn, comp, cd, fn, eo]);
}

const run = async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await page.addInitScript(() => {
    localStorage.setItem('birden_ob_v', '77');
    localStorage.setItem('birden_ll', JSON.stringify([{ name: 'Collared Kingfisher', sci: 'Todiramphus chloris', date: '2026-12-08', city: 'Melaka', lat: 2.2, lng: 102.24,
      count: 2, isoSubdivision: 'MY-04', history: [
        { date: '2026-12-08', city: 'Melaka', subLocation: 'Jetty', isoSubdivision: 'MY-04', lat: 2.2, lng: 102.24 },
        { date: '2026-12-09', city: 'Melaka, Malaysia', lat: 2.2, lng: 102.24 }] }]));
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof openEbirdSheet === 'function');

  // 1) Import from the zip
  await page.evaluate(() => openEbirdSheet());
  await page.setInputFiles('#ebird-file-input', { name: 'ebird_1234.zip', mimeType: 'application/zip', buffer: zipOf('MyEBirdData.csv', CSV) });
  await page.waitForSelector('#ebird-confirm-btn', { state: 'visible', timeout: 5000 });
  const preview = await page.textContent('#ebird-preview-txt');
  console.log('preview:', preview);
  await page.evaluate(() => importEbirdSightings());
  const ll = await page.evaluate(() => LL.map(b => [b.name, b.sci, b.history.length]));
  console.log('life list:', ll);
  const names = ll.map(x => x[0]);
  const importOk = names.includes('Milky Stork') && names.includes('Asian Openbill') && names.includes('Western Yellow Wagtail')
    && ll.find(x => x[0] === 'Western Yellow Wagtail')[1] === 'Motacilla flava'
    && !names.some(n => /sp\.|\//.test(n)) && /2 "sp\." or hybrid records left out/.test(preview);

  // 2) Plain csv re-import → nothing new
  await page.evaluate(() => openEbirdSheet());
  await page.setInputFiles('#ebird-file-input', { name: 'MyEBirdData.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForFunction(() => getComputedStyle(document.getElementById('ebird-error')).display !== 'none');
  const reimport = await page.textContent('#ebird-error');
  console.log('re-import:', reimport);

  // 3) Export: only the two Birden kingfisher sightings, record format
  const out = await page.evaluate(async () => {
    const csv = _ebRecordCSV(_ebPending(false));
    let shared = null;
    window._shareFile = async (name, text) => { shared = { name, text }; return 'shared'; };
    await exportToEbird(false);
    const again = _ebPending(false).length;
    const status = document.getElementById('ebird-out-status').textContent;
    return { csv, shared, again, status, all: _ebPending(true).length, inL: localStorage.getItem('birden_ebird_in') };
  });
  console.log(out.csv);
  const lines = out.csv.split('\r\n');
  const exportOk = lines.length === 2 && lines.every(l => l.split(',').length === 19) && !/Common Name/.test(out.csv)
    && lines[0].startsWith('Collared Kingfisher,Todiramphus,chloris,X,,Jetty - Melaka,2.20000,102.24000,12/08/2026,,04,MY,incidental')
    && lines[1].includes('Melaka Malaysia') && !/"/.test(out.csv)
    && out.shared && out.again === 0 && out.all === 2 && /Record Format/.test(out.status);
  console.log({ importOk, reimportOk: /already in your list/.test(reimport), exportOk, again: out.again, all: out.all, inL: out.inL, errs });

  // 4) "Share → Birden" path: the native handler hands the zip straight to
  //    _ebImportBuffer. Fresh page, empty list → preview ready, nothing imported yet.
  const p2 = await (await browser.newContext()).newPage();
  await p2.addInitScript(() => { try { localStorage.setItem("birden_nointro", "1"); } catch (_) {} }); // v86: skip the launch intro
  p2.on('pageerror', e => errs.push(String(e)));
  await p2.route('**://**', r => r.request().url().includes('localhost') ? r.continue() : r.abort().catch(() => {}));
  await p2.addInitScript(() => localStorage.setItem('birden_ob_v', '77'));
  await p2.goto(BASE, { waitUntil: 'load' });
  await p2.waitForFunction(() => typeof _ebImportBuffer === 'function');
  const zipB64 = zipOf('MyEBirdData.csv', CSV).toString('base64');
  const share = await p2.evaluate(async (b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    openEbirdSheet();
    await _ebImportBuffer(u.buffer, 'ebird.zip');
    const btn = document.getElementById('ebird-confirm-btn');
    const shown = getComputedStyle(btn).display !== 'none';
    const before = LL.length;
    await _ebImportBuffer(new TextEncoder().encode('hello,world\n1,2').buffer, 'notes.csv');
    const notEbird = document.getElementById('ebird-error').textContent;
    return { shown, label: btn.textContent, before, notEbird };
  }, zipB64);
  console.log('share path:', share);
  const shareOk = share.shown && /Import 3 sightings/.test(share.label) && share.before === 0
    && /doesn't look like eBird data/.test(share.notEbird);

  const ok = importOk && /already in your list/.test(reimport) && exportOk && shareOk && !errs.length;
  console.log(ok ? '\n✅ EBIRD IMPORT/EXPORT PASSED' : '\n❌ EBIRD IMPORT/EXPORT FAILED');
  await browser.close();
  process.exit(ok ? 0 : 1);
};
run().catch(e => { console.error(e); process.exit(1); });
