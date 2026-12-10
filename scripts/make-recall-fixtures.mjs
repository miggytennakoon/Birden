// Build tests/fixtures/recall-<place>.json for tests/describe-recall.spec.mjs (no network at test time).
// Each place = a realistic subset (>=250) of that region's eBird checklist that has traits.json data,
// with ~60 marked "seen nearby this week". Needs scripts/.cache (fetch-checklists.mjs) + data/*.json.
import fs from "node:fs"; import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const C = (f) => JSON.parse(fs.readFileSync(path.join(root, "scripts/.cache", f)));
const tax = C("taxonomy.json"), byCode = new Map(tax.map((t) => [t.code, t])), byCom = new Map(tax.map((t) => [t.com, t]));
const T = JSON.parse(fs.readFileSync(path.join(root, "data/traits.json"))).sp, M = JSON.parse(fs.readFileSync(path.join(root, "data/avonet-mass.json")));
// Hand-written lines first = the species people actually meet (vagrants mostly ride on family defaults).
const own = new Set(); for (const f of fs.readdirSync(path.join(root, "scripts/traits-src"))) for (const l of fs.readFileSync(path.join(root, "scripts/traits-src", f), "utf8").split("\n")) { const n = l.split(":")[0].trim(); if (byCom.has(n)) own.add(byCom.get(n).sci); }
const PLACES = {
  melaka: { code: "MY-04", label: "Melaka, Malaysia", lat: 2.19, lng: 102.25, must: ["White-bellied Sea-Eagle", "Milky Stork", "Painted Stork", "Asian Openbill", "Lesser Adjutant", "Great Egret", "Little Egret", "Eastern Cattle-Egret", "Gray Heron", "Purple Heron", "Brahminy Kite", "Black-winged Kite", "Oriental Pied-Hornbill", "Collared Kingfisher", "White-throated Kingfisher", "Stork-billed Kingfisher", "Yellow-vented Bulbul", "Scaly-breasted Munia", "White-headed Munia", "Ornate Sunbird", "Brown-throated Sunbird"] },
  capemay: { code: "US-NJ", label: "Cape May, New Jersey", lat: 38.94, lng: -74.92, must: ["Osprey", "Bald Eagle", "Laughing Gull", "American Herring Gull", "Great Black-backed Gull", "Royal Tern", "Forster's Tern", "Great Blue Heron", "Snowy Egret", "Great Egret", "Black-bellied Plover", "Sanderling", "Semipalmated Sandpiper", "Yellow-rumped Warbler", "Northern Yellow Warbler", "American Redstart"] },
  denver: { code: "US-CO", label: "Denver, Colorado", lat: 39.74, lng: -104.99, must: ["Red-tailed Hawk", "Black-billed Magpie", "Blue Jay", "Steller's Jay", "Woodhouse's Scrub-Jay", "Dark-eyed Junco", "House Finch", "American Goldfinch", "Mallard", "Gadwall", "Canada Goose", "American Robin"] },
  camargue: { code: "FR", label: "Camargue, France", lat: 43.5, lng: 4.6, must: ["Greater Flamingo", "White Stork", "Little Egret", "Great Egret", "Western Cattle-Egret", "Western Marsh Harrier", "Montagu's Harrier", "European Bee-eater", "Black-winged Stilt", "Pied Avocet", "Gray Heron"] },
  berlin: { code: "DE", label: "Berlin, Germany", lat: 52.52, lng: 13.4, must: ["Great Tit", "Eurasian Blue Tit", "Coal Tit", "Marsh Tit", "Common Chaffinch", "European Greenfinch", "European Goldfinch", "Hooded Crow", "Red Kite", "Gray Heron", "Eurasian Magpie", "Eurasian Blackbird"] },
  norfolk: { code: "GB", label: "Norfolk, UK", lat: 52.95, lng: 0.85, must: ["Eurasian Curlew", "Common Redshank", "Bar-tailed Godwit", "Black-tailed Godwit", "Eurasian Oystercatcher", "Pink-footed Goose", "Brant", "Graylag Goose", "Western Marsh Harrier", "Western Barn Owl", "Northern Lapwing", "Eurasian Wigeon"] },
};
const N = 300, NEAR = 60;
for (const [key, p] of Object.entries(PLACES)) {
  const list = C(`spplist-${p.code}.json`).map((c) => byCode.get(c)).filter((t) => t && T[t.sci]);
  const must = p.must.map((n) => { const t = byCom.get(n); if (!t || !list.includes(t)) throw new Error(`${key}: ${n} not on list`); return t; });
  const pick = [...must, ...list.filter((t) => own.has(t.sci) && !must.includes(t)), ...list.filter((t) => !own.has(t.sci) && !must.includes(t))].slice(0, N);
  const near = new Set([...must, ...pick.filter((t) => !must.includes(t)).filter((_, i) => i % 3 === 0)].slice(0, NEAR).map((t) => t.sci));
  const birds = pick.map((t) => ({ name: t.com, sci: t.sci, fam: t.fam, nearby: near.has(t.sci) }));
  fs.writeFileSync(path.join(root, `tests/fixtures/recall-${key}.json`), JSON.stringify({ place: p.label, code: p.code, lat: p.lat, lng: p.lng, birds }, null, 0));
  console.log(key, birds.length, "nearby", near.size);
}
// A species with NO traits.json entry but with AVONET mass (size-only check).
const noTr = tax.find((t) => !T[t.sci] && M[t.sci] > 300 && M[t.sci] < 700 && /Accipitridae|Corvidae|Columbidae/.test(t.fam));
fs.writeFileSync(path.join(root, "tests/fixtures/recall-notraits.json"), JSON.stringify({ name: noTr.com, sci: noTr.sci, mass: M[noTr.sci] }));
console.log("no-traits species:", noTr.com, noTr.sci, M[noTr.sci]);
