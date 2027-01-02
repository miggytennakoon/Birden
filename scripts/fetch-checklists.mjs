// Fetch eBird country/region species lists + taxonomy once (no runtime calls).
// Usage: EBIRD_API_KEY=... node scripts/fetch-checklists.mjs LK IN MY ... [US-NJ US-CO MY-04]
// Writes scripts/.cache/spplist-<code>.json and scripts/.cache/taxonomy.json
import fs from "node:fs"; import path from "node:path";
const KEY = process.env.EBIRD_API_KEY; const H = { headers: { "X-eBirdApiToken": KEY } };
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), ".cache");
fs.mkdirSync(dir, { recursive: true });
const tp = path.join(dir, "taxonomy.json");
if (!fs.existsSync(tp)) {
  const r = await fetch("https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=json&cat=species", H);
  const t = await r.json();
  fs.writeFileSync(tp, JSON.stringify(t.map(x => ({ code: x.speciesCode, sci: x.sciName, com: x.comName, fam: x.familySciName, famCom: x.familyComName, order: x.order }))));
  console.log("taxonomy", t.length);
}
for (const cc of process.argv.slice(2)) {
  const p = path.join(dir, `spplist-${cc}.json`); if (fs.existsSync(p)) continue;
  const r = await fetch(`https://api.ebird.org/v2/product/spplist/${cc}`, H);
  const j = await r.json(); fs.writeFileSync(p, JSON.stringify(j)); console.log(cc, j.length);
}
