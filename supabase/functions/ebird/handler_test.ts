// deno test supabase/functions/ebird/        (no network, no packages)
// No Deno? node tests/run-handler-tests.mjs runs the same file.
import { type Deps, handle, IP_CAP, TOTAL_CAP } from "./handler.ts";

const KEY = "test-ebird-key";
const eq = (a: unknown, b: unknown, what = "") => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
};
function world({ key = KEY as string | undefined, status = 200, body = '[{"a":1}]' } = {}) {
  const w = { asked: [] as { url: string; token: string; agent: string }[], counts: new Map<string, number>(), kinds: new Map<string, string>(), t: 1e12, status, body, dbDown: false, deps: null as unknown as Deps };
  w.deps = {
    key, cache: new Map(), now: () => w.t,
    fetch: (url, init) => { const h = init.headers as Record<string, string>; w.asked.push({ url, token: h["X-eBirdApiToken"], agent: h["User-Agent"] }); return Promise.resolve(new Response(w.body, { status: w.status })); },
    claim: (s, kind, cap) => {
      if (w.dbDown) return Promise.reject(new Error("down"));
      w.kinds.set(s, kind);
      const n = w.counts.get(s) || 0; if (n >= cap) return Promise.resolve(-1);
      w.counts.set(s, n + 1); return Promise.resolve(n + 1);
    },
  };
  return w;
}
const get = async (w: ReturnType<typeof world>, path: string, ip = "9.9.9.9", method = "GET") => {
  const r = await handle(new Request("https://x.supabase.co/functions/v1/ebird" + path, { method, headers: { "x-forwarded-for": ip } }), w.deps);
  const text = await r.text();
  if (text.includes(KEY)) throw new Error("the key leaked");
  return { status: r.status, text, cache: r.headers.get("cache-control"), cors: r.headers.get("access-control-allow-origin") };
};
const NEAR = "/data/obs/geo/recent?lat=51.4567&lng=-2.5879&maxResults=80&dist=30&back=7";

Deno.test("every request the app makes goes through, with the key in a header", async () => {
  const w = world();
  for (const p of [NEAR, "/data/obs/geo/recent/notable?lat=51.45&lng=-2.58&dist=30&back=7", "/data/obs/MY-04/historic/2026/12/6", "/data/obs/GB/historic/2025/1/30",
    "/product/spplist/GB", "/product/spplist/MY-04", "/ref/region/list/subnational1/NL", "/ref/taxonomy/ebird?fmt=json", "/ref/taxonomy/ebird?species=eurgol,y00478&fmt=json"]) {
    const r = await get(w, p); eq([r.status, r.text, r.cors], [200, '[{"a":1}]', "*"], p);
  }
  eq(w.asked.every((a) => a.token === KEY && !!a.agent && !/deno/i.test(a.agent) && a.url.startsWith("https://api.ebird.org/v2/") && !a.url.includes(KEY)), true);
  eq(w.asked[8].url, "https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=json&species=eurgol,y00478");
});

Deno.test("works under the short path the function sees in production", async () => {
  const w = world();
  eq((await handle(new Request("http://x/ebird/product/spplist/GB"), w.deps)).status, 200);
});

Deno.test("anything else is refused and never reaches eBird", async () => {
  const w = world();
  for (const p of ["", "/", "/product/lists/GB", "/product/spplist/GB/extra", "/product/spplist/gb", "/data/obs/geo/recent/EURGOL?lat=1&lng=1", "/data/obs/geo/recent/eu?lat=1&lng=1", "/ref/taxonomy/ebird/../../product/top100/GB/2026/1/1", "/data/obs/GB/historic/2026/1/1%2F..", "//evil.test/product/spplist/GB"]) {
    eq((await get(w, p)).status, 404, p);
  }
  eq((await get(w, "/product/spplist/GB", "1.1.1.1", "POST")).status, 405);
  eq([w.asked.length, w.counts.size], [0, 0]);
});

Deno.test("parameters: rounded, checked, and unknown ones dropped", async () => {
  const w = world();
  await get(w, NEAR + "&key=abc&sneaky=1");
  eq(w.asked[0].url, "https://api.ebird.org/v2/data/obs/geo/recent?lat=51.46&lng=-2.59&dist=30&back=7&maxResults=80");
  for (const p of ["/data/obs/geo/recent", "/data/obs/geo/recent?lat=91&lng=1", "/data/obs/geo/recent?lat=1&lng=abc", "/data/obs/geo/recent?lat=1&lng=1&dist=500", "/ref/taxonomy/ebird?species=a%26key%3Db"]) {
    eq((await get(w, p)).status, 400, p);
  }
  eq(w.asked.length, 1);
});

Deno.test("no key set: a calm 503", async () => {
  const r = await get(world({ key: "" }), NEAR);
  eq([r.status, r.text, r.cache], [503, '{"error":"setup"}', "no-store"]);
});

Deno.test("cache headers: minutes for sightings, days for lists", async () => {
  const w = world(), age = async (p: string) => Number((await get(w, p)).cache!.match(/^public, max-age=(\d+)$/)![1]);
  eq([await age(NEAR), await age("/data/obs/geo/recent/notable?lat=1&lng=1")], [300, 300]);
  eq([await age("/product/spplist/GB"), await age("/ref/taxonomy/ebird"), await age("/data/obs/GB/historic/2026/1/1")], [604800, 2592000, 86400]);
});

Deno.test("people in the same place share one answer, until it's old", async () => {
  const w = world();
  await get(w, NEAR); await get(w, NEAR.replace("51.4567", "51.4561"), "8.8.8.8");
  eq([w.asked.length, w.counts.size], [1, 2], "shared"); // one address, and the total
  w.t += 301_000; await get(w, NEAR); eq(w.asked.length, 2, "asked again");
});

Deno.test("the shared answers stay within a size, oldest dropped first", async () => {
  const w = world({ body: JSON.stringify("x".repeat(8_000_000)) });
  for (const c of ["GB", "NL", "LK"]) await get(w, "/product/spplist/" + c);
  eq([...w.deps.cache.keys()], ["/product/spplist/NL", "/product/spplist/LK"]);
});

Deno.test("daily limit per address, stored only as a hash", async () => {
  const w = world(), one = () => { w.deps.cache.clear(); return get(w, NEAR); };
  eq((await one()).status, 200);
  const [s] = w.counts.keys(); eq(/^[0-9a-f]{64}$/.test(s), true, "hashed"); eq(w.kinds.get(s), "ip");
  w.counts.set(s, IP_CAP);
  const r = await one(); eq([r.status, r.text, r.cache], [429, '{"error":"limit"}', "no-store"]);
  eq((await get(w, NEAR, "8.8.8.8")).status, 200, "someone else is fine");
  w.dbDown = true; eq((await one()).status, 200, "the counter being down doesn't stop the birds");
});

Deno.test("eBird failing is a 502 that nobody keeps", async () => {
  for (const o of [{ status: 403, body: "Forbidden" }, { status: 500, body: "{}" }, { status: 200, body: "<html>" }]) {
    const w = world(o), r = await get(w, "/product/spplist/GB");
    eq([r.status, r.text, r.cache, w.deps.cache.size], [502, '{"error":"upstream"}', "no-store", 0]);
  }
});

Deno.test("one daily total for everyone, separate from photo ID's", async () => {
  const w = world(), one = (ip: string) => { w.deps.cache.clear(); return get(w, NEAR, ip); };
  eq(TOTAL_CAP, 20000);
  eq((await one("1.1.1.1")).status, 200);
  eq([w.kinds.get("ebird-total"), w.counts.get("ebird-total")], ["total", 1]);
  w.counts.set("ebird-total", TOTAL_CAP);
  const r = await one("2.2.2.2"); eq([r.status, r.text, r.cache], [429, '{"error":"limit"}', "no-store"]);
  w.deps.totalCap = 5; w.counts.set("ebird-total", 4); eq((await one("3.3.3.3")).status, 200, "a lower cap from the setting");
  eq((await one("4.4.4.4")).status, 429, "and it holds");
  w.deps.cache.clear(); w.deps.cache.set("/product/spplist/GB", { body: "[]", until: w.t + 1e9 });
  eq((await get(w, "/product/spplist/GB", "5.5.5.5")).status, 200, "a shared answer costs nothing, even at the cap");
});

Deno.test("one species near you, at public hotspots: rounded and kept an hour", async () => {
  const w = world();
  const r = await get(w, "/data/obs/geo/recent/eurrob1?lat=51.4567&lng=-2.5879&dist=30&back=30&hotspot=true&sneaky=1");
  eq([r.status, r.cache], [200, "public, max-age=3600"]);
  eq(w.asked[0].url, "https://api.ebird.org/v2/data/obs/geo/recent/eurrob1?lat=51.46&lng=-2.59&dist=30&back=30&hotspot=true");
  eq((await get(w, "/data/obs/geo/recent/eurrob1?lat=51.46&lng=-2.59&hotspot=false")).status, 400, "hotspot is true or left out");
  eq((await get(w, "/data/obs/geo/recent/eurrob1")).status, 400, "needs a place");
  eq((await get(w, "/data/obs/geo/recent/notable?lat=1&lng=1&hotspot=true")).cache, "public, max-age=300", "notable keeps its own rules");
});

Deno.test("places to explore: hotspots around a point, then one hotspot's birds", async () => {
  const w = world();
  const r = await get(w, "/ref/hotspot/geo?lat=5.4212&lng=100.3345&dist=20&back=30&fmt=csv&sneaky=1");
  eq([r.status, r.cache], [200, "public, max-age=86400"]);
  eq(w.asked[0].url, "https://api.ebird.org/v2/ref/hotspot/geo?fmt=json&lat=5.42&lng=100.33&dist=20&back=30");
  eq((await get(w, "/ref/hotspot/geo?lat=5.42")).status, 400, "needs a place");
  const recent = await get(w, "/data/obs/L123456/recent?back=30"), day = await get(w, "/data/obs/L123456/historic/2026/12/6");
  eq([recent.status, recent.cache, day.status, day.cache], [200, "public, max-age=3600", 200, "public, max-age=86400"]);
  eq(w.asked.slice(1).map((a) => a.url), ["https://api.ebird.org/v2/data/obs/L123456/recent?back=30", "https://api.ebird.org/v2/data/obs/L123456/historic/2026/12/6"]);
  for (const p of ["/data/obs/L12x/recent", "/data/obs/L123456/recent/notable", "/ref/hotspot/info/L123456"]) eq((await get(w, p)).status, 404, p);
  eq(w.asked.length, 3);
});
