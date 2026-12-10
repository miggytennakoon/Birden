// Build data/traits.json from scripts/traits-src/*.txt (hand-written, see header there).
//  { "v":1, "sp": { "<eBird sci>": { c:[...], f?:[...], h?:[...] } } }
// c = adult plumage colours, dominant first (max 4), using the app's colour names.
// f = colours seen in flight / from below (raptors, storks, herons, gulls, terns, seabirds…).
// h = habitats, mapped from AVONET's "Habitat" field (Tobias et al. 2022, CC BY 4.0).
// Coverage = every species on the eBird checklists of the countries passed to
// scripts/fetch-checklists.mjs. Species with no line of their own get their family's "*" line.
import fs from "node:fs"; import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, "scripts/.cache", f)));
const tax = C("taxonomy.json"), av = C("avonet.json");
const CODE = { w: "white", k: "black", g: "grey", b: "brown", r: "red", o: "orange", y: "yellow", n: "green", u: "blue", p: "purple", i: "pink" };
const OVERHEAD = new Set(["Accipitridae", "Pandionidae", "Cathartidae", "Falconidae", "Ciconiidae", "Ardeidae", "Laridae", "Stercorariidae",
  "Pelecanidae", "Threskiornithidae", "Gruidae", "Sulidae", "Fregatidae", "Phalacrocoracidae", "Anhingidae", "Diomedeidae", "Procellariidae",
  "Hydrobatidae", "Oceanitidae", "Phaethontidae", "Apodidae", "Hirundinidae", "Phoenicopteridae"]);
const HAB = { Forest: ["forest"], Woodland: ["forest", "garden"], Shrubland: ["garden", "open"], Grassland: ["open"], Wetland: ["wetland"],
  Riverine: ["river", "wetland"], Coastal: ["coastal"], Marine: ["coastal"], "Human Modified": ["garden", "open"], Desert: ["open"], Rock: ["open"] };
const byCom = new Map(tax.map((t) => [t.com.toLowerCase(), t]));
const codes = (s) => (s || "").trim().split(/\s+/).filter(Boolean).map((x) => { if (!CODE[x]) throw new Error("bad colour code " + x); return CODE[x]; }).slice(0, 4);
const famDefault = {}, explicit = {}, unknown = [];
for (const f of fs.readdirSync(path.join(root, "scripts/traits-src")).sort()) {
  let fam = null;
  for (const raw of fs.readFileSync(path.join(root, "scripts/traits-src", f), "utf8").split("\n")) {
    const line = raw.trim(); if (!line || line.startsWith("#")) continue;
    if (line.startsWith("@")) { fam = line.slice(1).trim(); continue; }
    const i = line.lastIndexOf(":"); const name = line.slice(0, i).trim(); const [c, fl] = line.slice(i + 1).split("/");
    const e = { c: codes(c) }; if (fl) e.f = codes(fl);
    if (name === "*") { famDefault[fam] = e; continue; }
    const t = byCom.get(name.toLowerCase()); if (!t) { unknown.push(`${f}: ${name}`); continue; }
    explicit[t.sci] = e;
  }
}
// Union of species on the cached country checklists.
const dir = path.join(root, "scripts/.cache"); const union = new Set();
const byCode = new Map(tax.map((t) => [t.code, t]));
for (const f of fs.readdirSync(dir).filter((f) => /^spplist-[A-Z]{2}\.json$/.test(f))) for (const c of JSON.parse(fs.readFileSync(path.join(dir, f)))) if (byCode.has(c)) union.add(byCode.get(c).sci);
const avByEp = {}; for (const k in av) (avByEp[k.split(" ")[1]] ||= []).push(k);
const avFor = (t) => av[t.sci] || (() => { const c = avByEp[t.sci.split(" ")[1]] || []; const f = c.filter((k) => av[k].fam === t.fam); return av[f.length === 1 ? f[0] : c.length === 1 ? c[0] : ""]; })();
const sp = {}; let nExp = 0, nDef = 0, nNone = 0;
for (const t of tax) {
  if (!union.has(t.sci) && !explicit[t.sci]) continue;
  let e = explicit[t.sci]; if (e) nExp++; else if ((e = famDefault[t.fam])) nDef++; else { nNone++; continue; }
  const o = { c: e.c.slice() };
  if (e.f) o.f = e.f.slice(); else if (OVERHEAD.has(t.fam)) o.f = e.c.slice(0, 3);
  const a = avFor(t); if (a && HAB[a.hab]) o.h = HAB[a.hab];
  sp[t.sci] = o;
}
const out = { v: 1, about: "Birden plumage colours (hand-written from standard field-guide descriptions, adult plumage; family defaults for species without their own line) + habitat from AVONET (Tobias et al. 2022, CC BY 4.0). Rebuild: node scripts/build-traits.mjs", sp };
fs.writeFileSync(path.join(root, "data/traits.json"), JSON.stringify(out));
console.log(`traits: ${Object.keys(sp).length} species (own line ${nExp}, family default ${nDef}, no data ${nNone}); unknown names: ${unknown.length}`);
if (unknown.length) console.log(unknown.join("\n"));
