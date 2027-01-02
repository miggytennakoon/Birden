// Match current eBird species to AVONET rows (shared by build-mass.mjs and build-traits.mjs). v111
// exact name -> same family + same species name -> same family + same stem (badius/badia) -> the median of its genus.
// Never across families: that once gave Northern Yellow Warbler a parrot's weight and Eastern Cattle-Egret a kingfisher's.
// Families that eBird has since split: old rows still count.
const OLD_FAM = { Paradoxornithidae: "Sylviidae", Psittaculidae: "Psittacidae" };
// New splits that moved into a genus of much bigger birds: use their closest relative instead of the genus.
const SAME_AS = { "Eastern Cattle-Egret": "Western Cattle-Egret", "Yellow-billed Egret": "Medium Egret", "Plumed Egret": "Medium Egret" };
const stem = (e) => e.replace(/(us|um|a|is|e|er|ra|rum|os|on|i|ii|ae)$/, "");
const med = (v) => { v = v.filter((x) => x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
export function matcher(av, tax) {
  const byEp = {}, byStem = {};
  for (const k in av) { const e = k.split(" ")[1]; (byEp[e] ||= []).push(k); (byStem[stem(e)] ||= []).push(k); }
  const taken = new Set(tax.filter((t) => av[t.sci]).map((t) => t.sci));
  const one = (list, t) => {
    const f = (list || []).filter((k) => av[k].fam === t.fam || av[k].fam === OLD_FAM[t.fam]); if (f.length === 1) return f[0];
    const free = f.filter((k) => !taken.has(k)); return free.length === 1 ? free[0] : null; // the row no current species already uses
  };
  const direct = (t) => { if (av[t.sci]) return [t.sci, "exact"]; const [, e] = t.sci.split(" ");
    const a = one(byEp[e], t); if (a) return [a, "moved"]; const b = one(byStem[stem(e)], t); return b ? [b, "stem"] : null; };
  const genus = {}; for (const t of tax) { const d = direct(t); if (d) (genus[t.sci.split(" ")[0]] ||= []).push(av[d[0]]); }
  const byCom = new Map(tax.map((t) => [t.com, t]));
  const find = (t) => { const d = direct(t); if (d) return { ...av[d[0]], how: d[1], from: d[0] };
    const g = genus[t.sci.split(" ")[0]]; if (!g) return null;
    return { m: med(g.map((x) => x.m)), t: med(g.map((x) => x.t)), b: med(g.map((x) => x.b)), l: med(g.map((x) => x.l)), hab: g[0].hab, life: g[0].life, fam: t.fam, how: "genus" }; };
  return (t) => find(SAME_AS[t.com] ? byCom.get(SAME_AS[t.com]) : t);
}
// Rough length in cm, bill to tail, from weight + tail + bill + legs (checked against published lengths).
export const lookLength = (a) => a && a.m && a.t ? 2.8 * Math.cbrt(a.m) + 0.095 * a.t + 0.1 * (a.b || 0) + 0.08 * (a.l || 0) : null;
export const SIZES = ["tiny", "small", "medium", "large"];
export const massSize = (g) => (g < 30 ? 0 : g < 250 ? 1 : g < 800 ? 2 : 3);
export const lengthSize = (cm) => (cm < 21 ? 0 : cm < 38 ? 1 : cm < 64 ? 2 : 3);
