// Build data/avonet-mass.json  { "eBird sci name": grams }  for every eBird species.
// Mass: AVONET (Tobias et al. 2022, Ecology Letters 25:581–597, CC BY 4.0), eBird-taxonomy sheet.
// Names are mapped onto the CURRENT eBird taxonomy: exact sci name → same epithet in the same
// family (genus moved) → epithet unique across AVONET. Unmatched species are left out (size then
// falls back to the name-based guess in the app).
// Needs: scripts/.cache/avonet.json (scripts/avonet-extract.py) + taxonomy.json (fetch-checklists.mjs)
import fs from "node:fs"; import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, "scripts/.cache", f)));
const av = C("avonet.json"), tax = C("taxonomy.json");
const byEp = {}; for (const k in av) (byEp[k.split(" ")[1]] ||= []).push(k);
const out = {}; let exact = 0, moved = 0, miss = 0;
for (const t of tax) {
  let a = av[t.sci];
  if (a) exact++;
  else {
    const c = byEp[t.sci.split(" ")[1]] || [];
    const fam = c.filter((k) => av[k].fam === t.fam);
    const k = fam.length === 1 ? fam[0] : c.length === 1 ? c[0] : null;
    if (k) { a = av[k]; moved++; } else { miss++; continue; }
  }
  out[t.sci] = a.m < 10 ? Math.round(a.m * 10) / 10 : Math.round(a.m);
}
fs.writeFileSync(path.join(root, "data/avonet-mass.json"), JSON.stringify(out));
console.log(`mass: ${Object.keys(out).length} (exact ${exact}, renamed ${moved}, missing ${miss})`);
