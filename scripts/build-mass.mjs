// Build data/avonet-mass.json  { "eBird sci name": grams }  for every eBird species.
// Mass: AVONET (Tobias et al. 2022, Ecology Letters 25:581–597, CC BY 4.0), eBird-taxonomy sheet.
// Names are mapped onto the CURRENT eBird taxonomy by scripts/avonet-match.mjs, always within a family.
// Needs: scripts/.cache/avonet.json (scripts/avonet-extract.py) + taxonomy.json (fetch-checklists.mjs)
import fs from "node:fs"; import path from "node:path";
import { matcher } from "./avonet-match.mjs";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, "scripts/.cache", f)));
const av = C("avonet.json"), tax = C("taxonomy.json"), find = matcher(av, tax);
const out = {}, n = { exact: 0, moved: 0, stem: 0, genus: 0, missing: 0 };
for (const t of tax) {
  const a = find(t); if (!a || !a.m) { n.missing++; continue; }
  n[a.how]++; out[t.sci] = a.m < 10 ? Math.round(a.m * 10) / 10 : Math.round(a.m);
}
fs.writeFileSync(path.join(root, "data/avonet-mass.json"), JSON.stringify(out));
console.log(`mass: ${Object.keys(out).length}`, JSON.stringify(n));
