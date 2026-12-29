// Build data/traits.json from scripts/traits-src/*.txt (hand-written, see header there).
//  { "v":1, "sp": { "<eBird sci>": { c:[...], f?:[...], h?:[...] } } }
// c = adult plumage colours, dominant first (max 4), using the app's colour names.
// f = colours seen in flight / from below (raptors, storks, herons, gulls, terns, seabirds…).
// h = habitats, mapped from AVONET's "Habitat" field (Tobias et al. 2022, CC BY 4.0).
// Coverage = every species on the eBird checklists of the countries passed to
// scripts/fetch-checklists.mjs. Species with no line of their own get their family's "*" line.
import fs from "node:fs"; import path from "node:path";
import { matcher, lookLength, massSize, lengthSize, SIZES } from "./avonet-match.mjs";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, "scripts/.cache", f)));
const tax = C("taxonomy.json"), av = C("avonet.json");
const CODE = { w: "white", k: "black", g: "grey", b: "brown", r: "red", o: "orange", y: "yellow", n: "green", u: "blue", p: "purple", i: "pink" };
const OVERHEAD = new Set(["Accipitridae", "Pandionidae", "Cathartidae", "Falconidae", "Ciconiidae", "Ardeidae", "Laridae", "Stercorariidae",
  "Pelecanidae", "Threskiornithidae", "Gruidae", "Sulidae", "Fregatidae", "Phalacrocoracidae", "Anhingidae", "Diomedeidae", "Procellariidae",
  "Hydrobatidae", "Oceanitidae", "Phaethontidae", "Apodidae", "Hirundinidae", "Phoenicopteridae"]);
const HAB = { Forest: ["forest"], Woodland: ["forest", "garden"], Shrubland: ["garden", "open"], Grassland: ["open"], Wetland: ["wetland"],
  Riverine: ["river", "wetland"], Coastal: ["coastal"], Marine: ["coastal"], "Human Modified": ["garden", "open"], Desert: ["open"], Rock: ["open"] };
// v122: d = what people see it doing, from AVONET's main lifestyle, plus what whole families are known for.
// It's rough: enough to rank birds by, not to print on a bird's page.
const LIFE = { Insessorial: ["tree"], Terrestrial: ["ground"], Generalist: ["tree", "ground"], Aerial: ["flying"], Aquatic: ["water"] };
const FAM_DOES = Object.entries({
  tree: "Corvidae Sturnidae Columbidae Turdidae Passeridae Fringillidae Icteridae Parulidae Passerellidae Thraupidae Cacatuidae Threskiornithidae Ardeidae Ciconiidae Accipitridae Pandionidae Picidae Cathartidae Artamidae Falconidae Mimidae Cuculidae Estrildidae Emberizidae Phalacrocoracidae Trochilidae Strigidae Tytonidae",
  ground: "Corvidae Sturnidae Columbidae Turdidae Passeridae Motacillidae Icteridae Passerellidae Cacatuidae Threskiornithidae Laridae Anatidae Emberizidae Estrildidae Upupidae",
  perched: "Laniidae Coraciidae Meropidae Alcedinidae Dicruridae Falconidae Accipitridae Hirundinidae Tyrannidae Muscicapidae Artamidae Strigidae Tytonidae Momotidae Bucconidae Galbulidae Pandionidae Phalacrocoracidae Anhingidae Laridae",
  bush: "Pycnonotidae Timaliidae Pellorneidae Leiothrichidae Cisticolidae Sylviidae Acrocephalidae Locustellidae Scotocercidae Phylloscopidae Troglodytidae Maluridae Acanthizidae Zosteropidae Nectariniidae Dicaeidae Paridae Aegithalidae Parulidae Passerellidae Estrildidae Passeridae Emberizidae Prunellidae Thamnophilidae Furnariidae Regulidae Malaconotidae Mimidae Muscicapidae Coliidae Aegithinidae",
  water: "Anatidae Anhimidae Podicipedidae Gaviidae Phalacrocoracidae Anhingidae Pelecanidae Ardeidae Ciconiidae Threskiornithidae Phoenicopteridae Laridae Scolopacidae Charadriidae Recurvirostridae Haematopodidae Jacanidae Rallidae Alcedinidae Heliornithidae Aramidae Scopidae Alcidae Spheniscidae Sulidae Procellariidae Diomedeidae Pandionidae Cinclidae Rostratulidae",
  flying: "Hirundinidae Apodidae Hemiprocnidae Fregatidae Laridae Sulidae Procellariidae Diomedeidae Accipitridae Pandionidae Ciconiidae Cathartidae Falconidae Pelecanidae Meropidae Psittacidae Psittaculidae Cacatuidae Bucerotidae Phaethontidae",
  soaring: "Accipitridae Cathartidae Ciconiidae Pelecanidae Fregatidae Pandionidae Diomedeidae",
  hovering: "Trochilidae Nectariniidae",
  feeder: "Paridae Aegithalidae Sittidae Fringillidae Passeridae Emberizidae Passerellidae Cardinalidae Icteridae Columbidae Picidae Trochilidae Sturnidae Corvidae Psittacidae Psittaculidae Cacatuidae Psittrichasiidae Mimidae Turdidae Prunellidae Troglodytidae Thraupidae Pycnonotidae Nectariniidae Zosteropidae Estrildidae Ploceidae Viduidae Meliphagidae Ramphastidae Capitonidae Semnornithidae Megalaimidae Lybiidae Artamidae", // v123: families that come to seed, fruit, scraps or sugar water
}).map(([d, f]) => [d, new Set(f.split(" "))]);
const FEEDS = new Set(["Erithacus rubecula", "Sylvia atricapilla"]); // the only ones of their families that often do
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
// v111: looks-src.txt adds species and genus lines, and `a` = colours people also report (gloss, females, young, loose names).
const genus = {}, also = {}, famAlso = {};
{
  let sec = "";
  const parse = (v) => { const a = (/\+([^/]*)/.exec(v) || [])[1]; const [c, fl] = v.replace(/\+[^/]*/, "").split("/"); return { c: codes(c), f: fl ? codes(fl) : null, a: codes(a) }; };
  const add = (sci, cs) => { const s = (also[sci] ||= new Set()); cs.forEach((c) => s.add(c)); };
  for (const raw of fs.readFileSync(path.join(root, "scripts/looks-src.txt"), "utf8").split("\n")) {
    const line = raw.trim(); if (!line || line.startsWith("#") || line.startsWith("@")) continue;
    if (/^\[\w+\]$/.test(line)) { sec = line.slice(1, -1); continue; }
    if (sec === "genera") { for (const e of line.split(";")) { const [g, v] = e.split(":"); if (v) genus[g.trim()] = parse(v); } continue; }
    const i = line.indexOf(":"), name = line.slice(0, i).trim(), v = line.slice(i + 1);
    // v116: [fix] replaces a bird's main colours; [families] adds colours people report for a whole family
    // (`Family: + b`), or with `n>b` only for its birds that already have the first colour.
    if (sec === "families") { const [fam, v] = line.split(":"); famAlso[fam.trim()] = v.split(",").map((x) => { const [a, b] = x.split(">"); return b ? { if: codes(a)[0], add: codes(b) } : { add: codes(a.replace("+", "")) }; }); continue; }
    if (sec === "fix") { const [name, v] = line.split(":"); const t = byCom.get(name.trim().toLowerCase()); if (!t) { unknown.push(`fix: ${name}`); continue; } const e = parse(v); explicit[t.sci] = { ...explicit[t.sci], c: e.c }; add(t.sci, e.a); continue; }
    if (sec === "also") { const c = codes(name); for (const n of v.split(",")) { const t = byCom.get(n.trim().toLowerCase()); if (t) add(t.sci, c); else unknown.push(`also: ${n.trim()}`); } continue; }
    const t = byCom.get(name.toLowerCase()); if (!t) { unknown.push(`species: ${name}`); continue; }
    const e = parse(v);
    if (explicit[t.sci]) add(t.sci, e.c); else { explicit[t.sci] = { c: e.c }; if (e.f) explicit[t.sci].f = e.f; }
    add(t.sci, e.a);
  }
}
// Union of species on the cached country checklists.
const dir = path.join(root, "scripts/.cache"); const union = new Set();
const byCode = new Map(tax.map((t) => [t.code, t]));
for (const f of fs.readdirSync(dir).filter((f) => /^spplist-[A-Z]{2}\.json$/.test(f))) for (const c of JSON.parse(fs.readFileSync(path.join(dir, f)))) if (byCode.has(c)) union.add(byCode.get(c).sci);
const avFor = matcher(av, tax);
const NAMED = Object.entries({
  red: "red|crimson|scarlet|ruby|vermilion", orange: "orange|flame", yellow: "yellow|golden|lemon|citrine|sulphur|sulfur",
  green: "green|emerald|olive|olivaceous", blue: "blue|azure|cobalt|cerulean|sapphire|turquoise|indigo", purple: "purple|violet|amethyst",
  brown: "brown|brownish|chocolate|umber|buff|buffy", black: "black|blackish|sooty|ebony|dusky", white: "white(?!-nest)|snowy|whitish|pied",
  grey: "gray|grey|ashy|silver|silvery|cinereous", pink: "pink|rosy|roseate",
}).map(([c, w]) => [new RegExp(`\\b(${w})\\b`, "i"), c]);
const sp = {}; let nExp = 0, nGen = 0, nDef = 0, nNone = 0;
for (const t of tax) {
  // v111: every species in the world. Genus lines and family defaults are marked r:1 (rough).
  const g = genus[t.sci.split(" ")[0]]; let e = explicit[t.sci], rough = false;
  if (e) nExp++; else if (g) { e = g; rough = true; nGen++; } else if ((e = famDefault[t.fam])) { rough = true; nDef++; } else { nNone++; continue; }
  const o = { c: e.c.slice() };
  if (e.f) o.f = e.f.slice(); else if (OVERHEAD.has(t.fam)) o.f = e.c.slice(0, 3);
  // Names that say chestnut, rufous or slaty: people call the first two brown or orange, the last grey or blue.
  const named = NAMED.filter(([re]) => re.test(t.com)).map(([, c]) => c); // v116: a colour in the bird's own name always counts
  const group = (famAlso[t.fam] || []).filter((x) => !x.if || o.c.includes(x.if)).flatMap((x) => x.add);
  const said = /\b(chestnut|rufous|cinnamon|bay|ruddy|tawny|rusty|russet|ferruginous)\b/i.test(t.com) ? ["brown", "orange"] : /\b(slaty|slate|plumbeous|blue-gray)\b/i.test(t.com) ? ["grey", "blue"] : [];
  const extra = [...new Set([...said, ...named, ...group, ...(also[t.sci] || []), ...(rough && e.a ? e.a : [])])].filter((c) => !o.c.includes(c)); if (extra.length) o.a = extra;
  if (rough) o.r = 1;
  const a = avFor(t); if (a && HAB[a.hab]) o.h = HAB[a.hab];
  // v111: s = bigger sizes its length suggests that its weight doesn't (a malkoha is light but crow-length);
  // z = the size to show when the length says it's bigger than its weight does.
  const d = [...new Set([...((a && LIFE[a.life]) || []), ...FAM_DOES.filter(([, f]) => f.has(t.fam)).map(([x]) => x), ...(FEEDS.has(t.sci) ? ["feeder"] : [])])]; if (d.length) o.d = d;
  const cm = lookLength(a);
  if (cm) {
    const byMass = new Set([0.8, 1, 1.25].map((f) => massSize(a.m * f)));
    const s = [...new Set([0.92, 1, 1.08].map((f) => lengthSize(cm * f)))].filter((x) => !byMass.has(x) && x > massSize(a.m)); // only ever bigger: adding smaller sizes crowds the list
    if (s.length) o.s = s.map((x) => SIZES[x]);
    if (lengthSize(cm) > massSize(a.m)) o.z = SIZES[lengthSize(cm)];
  }
  sp[t.sci] = o;
}
const out = { v: 1, about: "Birden plumage colours (hand-written from standard field-guide descriptions, adult plumage; family defaults for species without their own line) + habitat from AVONET (Tobias et al. 2022, CC BY 4.0). Rebuild: node scripts/build-traits.mjs", sp };
fs.writeFileSync(path.join(root, "data/traits.json"), JSON.stringify(out));
console.log(`traits: ${Object.keys(sp).length} species (own line ${nExp}, genus line ${nGen}, family default ${nDef}, no data ${nNone}); unknown names: ${unknown.length}`);
if (unknown.length) console.log(unknown.join("\n"));
