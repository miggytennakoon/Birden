// ebird: passes the app's few kinds of bird-sighting requests on to eBird, so the key stays on the server.
// All the logic is here and takes its outside world as `deps`, so handler_test.ts runs it with no network.
// Nothing about the request is stored, except a daily count against a hashed IP address.

export const IP_CAP = 1500; // new questions a day per address: a busy day is under 100, but phones can share one
export const TOTAL_CAP = 20000; // new questions a day for everyone together, so the key never sees heavy use (EBIRD_DAILY_TOTAL)
const EBIRD = "https://api.ebird.org/v2";
const AGENT = "bird-sightings-app/1.0"; // eBird answers 418 to Deno's default User-Agent, even with a good key
const MIN = 60, DAY = 86400;

export type Deps = {
  key: string | undefined; // EBIRD_API_KEY
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  claim: (subject: string, kind: "ip" | "total", cap: number) => Promise<number>; // today's new count, -1 at the cap
  totalCap?: number; // defaults to TOTAL_CAP
  cache: Map<string, { body: string; until: number }>; // answers shared by everyone, while this instance is warm
  now: () => number;
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const reply = (body: string, status: number, cache: string) =>
  new Response(body, { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": cache } });
const fail = (error: string, status: number) => reply(JSON.stringify({ error }), status, "no-store");

// What the app asks for, and nothing else. Each parameter is checked; unknown ones are dropped.
type Check = (v: string) => string | null; // the value to send, or null when it's no good
const coord = (max: number): Check => (v) => /^-?\d{1,3}(\.\d+)?$/.test(v) && Math.abs(+v) <= max ? (+v).toFixed(2) : null; // about 1 km
const int = (max: number): Check => (v) => /^\d{1,5}$/.test(v) && +v >= 1 && +v <= max ? String(+v) : null;
const AREA = { lat: coord(90), lng: coord(180), dist: int(50), back: int(30) };
const REGION = "[A-Z]{2}(?:-[A-Z0-9]{1,3}){0,2}";
const ROUTES: { path: RegExp; need?: string[]; params: Record<string, Check>; ttl: number; fixed?: string }[] = [
  { path: /^\/data\/obs\/geo\/recent$/, need: ["lat", "lng"], params: { ...AREA, maxResults: int(10000) }, ttl: 5 * MIN },
  { path: /^\/data\/obs\/geo\/recent\/notable$/, need: ["lat", "lng"], params: AREA, ttl: 5 * MIN },
  // One species near you, public hotspots only ("Where to look" on a bird's card). Never "notable" (matched above).
  { path: /^\/data\/obs\/geo\/recent\/[a-z0-9]{3,12}$/, need: ["lat", "lng"], params: { ...AREA, hotspot: (v) => v === "true" ? "true" : null }, ttl: 60 * MIN },
  { path: new RegExp(`^/data/obs/${REGION}/historic/\\d{4}/\\d{1,2}/\\d{1,2}$`), params: {}, ttl: DAY },
  // Places to explore: public hotspots around a point, then one hotspot's birds. L123456 is eBird's id for a place.
  { path: /^\/ref\/hotspot\/geo$/, need: ["lat", "lng"], params: AREA, ttl: DAY, fixed: "fmt=json" },
  { path: /^\/data\/obs\/L\d{1,10}\/recent$/, params: { back: int(30) }, ttl: 60 * MIN },
  { path: /^\/data\/obs\/L\d{1,10}\/historic\/\d{4}\/\d{1,2}\/\d{1,2}$/, params: {}, ttl: DAY },
  { path: new RegExp(`^/product/spplist/${REGION}$`), params: {}, ttl: 7 * DAY },
  { path: /^\/ref\/region\/list\/subnational1\/[A-Z]{2}$/, params: {}, ttl: 30 * DAY },
  { path: /^\/ref\/taxonomy\/ebird$/, params: { species: (v) => /^[a-z0-9,]{1,4000}$/.test(v) ? v : null }, ttl: 30 * DAY, fixed: "fmt=json" },
];

const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

const CACHE_CHARS = 20_000_000; // well inside the function's memory
function remember(cache: Deps["cache"], k: string, body: string, until: number) {
  cache.delete(k);
  cache.set(k, { body, until });
  let size = 0;
  for (const v of cache.values()) size += v.body.length;
  for (const [old, v] of cache) { if (size <= CACHE_CHARS) break; cache.delete(old); size -= v.body.length; } // oldest first
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
  if (req.method !== "GET") return fail("method", 405);
  const url = new URL(req.url);
  const path = url.pathname.replace(/^(\/functions\/v1)?\/ebird(?=\/)/, "");
  const route = ROUTES.find((r) => r.path.test(path));
  if (!route) return fail("not_allowed", 404);

  const q: string[] = route.fixed ? [route.fixed] : [];
  for (const [name, check] of Object.entries(route.params)) {
    const raw = url.searchParams.get(name);
    if (raw === null) { if (route.need?.includes(name)) return fail("bad_request", 400); continue; }
    const v = check(raw);
    if (v === null) return fail("bad_request", 400);
    q.push(`${name}=${v}`);
  }
  if (!deps.key) return fail("setup", 503);

  const ask = path + (q.length ? "?" + q.join("&") : "");
  const good = `public, max-age=${route.ttl}`;
  const kept = deps.cache.get(ask);
  if (kept && kept.until > deps.now()) return reply(kept.body, 200, good);

  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const who = await sha256("ebird-ip:" + ip), over = "over:" + who + new Date(deps.now()).toISOString().slice(0, 10);
  if (deps.cache.has(over)) return fail("limit", 429); // already over today: don't spend everyone's total on them
  // Both counts at once (v123): one after the other, they took longer than eBird did.
  // One count for everyone, under its own name so it never touches photo ID's total.
  // If the counter itself is down, people still get their birds.
  const [mine, all] = await Promise.all([
    deps.claim(who, "ip", IP_CAP).catch(() => 0),
    deps.claim("ebird-total", "total", deps.totalCap || TOTAL_CAP).catch(() => 0),
  ]);
  if (mine < 0) remember(deps.cache, over, "", deps.now() + DAY * 1000);
  if (mine < 0 || all < 0) return fail("limit", 429);

  try {
    const r = await deps.fetch(EBIRD + ask, { headers: { "X-eBirdApiToken": deps.key, "User-Agent": AGENT }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) { console.error("ebird", r.status, path.split("/").slice(0, 4).join("/")); return fail("upstream", 502); } // never the place
    const body = await r.text();
    JSON.parse(body); // an error page must not be kept for a month
    remember(deps.cache, ask, body, deps.now() + route.ttl * 1000);
    return reply(body, 200, good);
  } catch {
    return fail("upstream", 502);
  }
}
