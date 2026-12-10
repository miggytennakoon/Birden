// Accuracy check for the identify-bird function — run BEFORE turning on photo ID.
// Put photos in photo-eval/<country>/<Expected Common Name>.jpg  (country: uk, lk, my)
// Run:  BIRDEN_TOKEN=<a signed-in user's access token> node tests/photo-id-eval.mjs
// Pass bar: right bird in the top 3 for >= 95% of photos.
import fs from "node:fs"; import path from "node:path";
const URL_ = "https://lkbwrphnwanvwgcjkmjd.supabase.co/functions/v1/identify-bird";
const PLACES = { uk: { place: "United Kingdom", lat: 51.5, lng: -0.1 }, lk: { place: "Sri Lanka", lat: 7.0, lng: 80.0 }, my: { place: "Melaka, Malaysia", lat: 2.2, lng: 102.25 } };
const token = process.env.BIRDEN_TOKEN; if (!token) { console.error("Set BIRDEN_TOKEN"); process.exit(1); }
const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
let n = 0, top1 = 0, top3 = 0;
for (const cc of Object.keys(PLACES)) {
  const dir = path.join("photo-eval", cc); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))) {
    const want = norm(f.replace(/\.[^.]+$/, "").replace(/\s*\(\d+\)$/, ""));
    const b64 = fs.readFileSync(path.join(dir, f)).toString("base64");
    const mt = /\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : "image/jpeg";
    const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ image: b64, media_type: mt, month: new Date().getMonth() + 1, ...PLACES[cc] }) });
    const j = await r.json(); n++;
    const names = (j.candidates || []).map((c) => norm(c.common_name));
    const i = names.indexOf(want); if (i === 0) top1++; if (i >= 0) top3++;
    console.log(`${i >= 0 ? "✓" : "✗"} [${cc}] ${f} → ${(j.candidates || []).map((c) => c.common_name).join(" | ") || JSON.stringify(j)}`);
  }
}
console.log(`\n${n} photos · top-1 ${top1}/${n} · top-3 ${top3}/${n} (${n ? Math.round(100 * top3 / n) : 0}%) — ${n && top3 / n >= 0.95 ? "PASS" : "NOT READY"}`);
