// How often does photo ID get it right? Sends real photos to the live identify-bird function.
//
// 1. Put photos whose bird you're sure of in photo-eval/uk/, photo-eval/my/ or photo-eval/lk/
//    (git ignores the folder), each named after its bird: "Great Tit.jpg", "Great Tit (2).jpg".
//    Use eBird's names ("Eurasian Blue Tit").
// 2. node tests/photo-id-eval.mjs
//
// Each photo costs about 2 US cents on Sonnet. Signed out, the limit is 5 a day for this Mac and 30 for
// your internet connection. For more: BIRDEN_TOKEN=<access token of an account in PHOTO_ID_UNLIMITED>.
// Good enough to ship: the right bird among the three suggestions for 95% of photos.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process'; import { randomUUID } from 'node:crypto';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const URL_ = process.env.PHOTO_ID_URL || html.match(/SUPA_URL="([^"]+)"/)[1] + '/functions/v1/identify-bird';
const KEY = html.match(/SUPA_KEY="([^"]+)"/)[1];       // the publishable key, already in the app
const EBIRD = html.match(/EBIRD_KEY\s*[:=]\s*"([^"]+)"/)?.[1];
const PLACES = { uk: { place: 'London', lat: 51.5, lng: -0.1 }, my: { place: 'Melaka, Malaysia', lat: 2.2, lng: 102.25 }, lk: { place: 'Sri Lanka', lat: 7.0, lng: 80.0 } };
const token = process.env.BIRDEN_TOKEN;

// Keep one device id, like the app does, so re-running doesn't dodge the daily limit.
const idFile = path.join('photo-eval', '.device');
const deviceId = () => { if (!fs.existsSync(idFile)) fs.writeFileSync(idFile, randomUUID()); return fs.readFileSync(idFile, 'utf8').trim(); };
const norm = s => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/grey/g, 'gray').replace(/[^a-z]/g, '');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'birden-eval-'));
// The same size the app sends: 1568 px at most, JPEG. sips comes with every Mac and reads iPhone photos.
const shrink = f => {
  const out = path.join(tmp, 'p.jpg');
  const long = Math.max(...[...execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', f]).toString().matchAll(/pixel\w+: (\d+)/g)].map(m => +m[1]));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', String(Math.min(long, 1568)), f, '--out', out], { stdio: 'ignore' });
  return fs.readFileSync(out).toString('base64');
};
const nearby = async p => {
  if (!EBIRD) return [];
  const r = await fetch(`https://api.ebird.org/v2/data/obs/geo/recent?lat=${p.lat}&lng=${p.lng}&dist=50&back=30`, { headers: { 'X-eBirdApiToken': EBIRD } }).catch(() => null);
  return r?.ok ? (await r.json()).filter(o => !/\bsp\.|\/| x /.test(o.sciName)).slice(0, 300).map(o => ({ sci: o.sciName, name: o.comName })) : [];
};

if (!fs.existsSync('photo-eval')) { console.log('Put your photos in photo-eval/uk/ or photo-eval/my/ first. See the top of this file.'); process.exit(1); }
const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
let n = 0, top1 = 0, top3 = 0, missed = 0;
run: for (const [cc, where] of Object.entries(PLACES)) {
  const dir = path.join('photo-eval', cc); if (!fs.existsSync(dir)) continue;
  const list = await nearby(where); console.log(`\n${where.place}: ${list.length} nearby species`);
  for (const f of fs.readdirSync(dir).filter(f => /\.(jpe?g|png|webp|heic)$/i.test(f))) {
    const want = norm(f.replace(/\.[^.]+$/, ''));
    const r = await fetch(URL_, { method: 'POST',
      headers: { apikey: KEY, authorization: `Bearer ${token || KEY}`, 'x-birden-device': deviceId(), 'content-type': 'application/json' },
      body: JSON.stringify({ image: shrink(path.join(dir, f)), date, ...where, ...(list.length ? { nearby: list } : {}) }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.status === 429) { console.log('Today\'s limit is reached. The rest can wait for tomorrow, or use BIRDEN_TOKEN.'); break run; }
    if (!r?.ok) { missed++; console.log(`?  ${f}: no answer (${r?.status || 'network'} ${j?.error || j?.message || ''})`); continue; }
    n++;
    const i = j.candidates.findIndex(c => norm(c.common_name) === want);
    if (i === 0) top1++; if (i >= 0) top3++;
    console.log(`${i >= 0 ? '✓' : '✗'}  ${f} → ${j.candidates.map(c => `${c.common_name} (${c.confidence}${c.on_local_list === false ? ', not local' : ''})`).join(' | ') || 'no bird found'}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
const pc = x => n ? Math.round(100 * x / n) + '%' : '–';
console.log(`\n${n} photos · first suggestion right ${top1} (${pc(top1)}) · right bird in the three ${top3} (${pc(top3)})${missed ? ` · ${missed} got no answer` : ''}`);
console.log(n && top3 / n >= 0.95 ? 'PASS' : 'NOT READY (aim for 95% in the three)');
