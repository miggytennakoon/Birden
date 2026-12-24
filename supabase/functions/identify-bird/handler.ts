// identify-bird: one photo in, up to three likely birds out. All the logic is here and takes
// its outside world as `deps`, so handler_test.ts runs it with no network. index.ts wires it up.
// The photo and the exact place are never stored or logged.

export const DEFAULT_MODEL = "claude-sonnet-5-5"; // PHOTO_ID_MODEL changes it, e.g. claude-haiku-5-5
export const DAILY_CAP = 5; // per account, or per device when signed out
export const IP_CAP = 30; // signed out: backstop for cleared device ids
const DAILY_TOTAL = 500; // PHOTO_ID_DAILY_TOTAL changes it: everyone together
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type Kind = "user" | "device" | "ip" | "total";
export type LogRow = {
  subject: string; kind: Kind; user_id: string | null; at: string; model: string;
  input_tokens: number; output_tokens: number;
  outcome: "ok" | "not_bird" | "limit" | "refused" | "error"; top_sci: string | null;
};
export type Deps = {
  // deno-lint-ignore no-explicit-any
  anthropic: any | null; // Anthropic client; null when ANTHROPIC_API_KEY isn't set
  errorKind: (e: unknown) => "timeout" | "busy" | "other";
  db: {
    getUser(token: string): Promise<{ id: string } | null>;
    getUsername(userId: string): Promise<string | null>;
    claim(subject: string, kind: Kind, cap: number, userId: string | null): Promise<number>; // new count, -1 at the cap
    release(subject: string): Promise<void>;
    log(row: LogRow): Promise<void>;
  };
  env: (name: string) => string | undefined;
  now: () => Date;
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-birden-device",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_bird", "candidates"],
  properties: {
    is_bird: { type: "boolean" },
    candidates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["common_name", "scientific_name", "confidence", "features"],
        properties: {
          common_name: str,
          scientific_name: str,
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          features: { type: "array", items: str },
        },
      },
    },
  },
};

const SYSTEM = `You identify wild birds from a single photo for beginner birdwatchers.
Return up to 3 different candidate species, most likely first. Use eBird/Clements common and scientific names.
"features" is 1 to 4 short phrases, such as "white wing bar", naming field marks you can actually see in this photo that point to that species. Leave out marks that are hidden or that you only expect to be there.
If a list of species reported nearby is given, weigh it: prefer a listed species when two look alike, but name an unlisted one if the photo clearly shows it.
The date and place are where the person is now. An older photo may have been taken somewhere else, so trust what you can see first.
Be honest about uncertainty. Use "high" only when the visible marks rule out similar species. Blurry, distant or partly hidden birds should get "low".
If there is no bird in the photo, set is_bird to false and return no candidates.`;

const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

// "Columba livia (Feral Pigeon)" and "Columba livia domestica" are both Columba livia.
const sciKey = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).join(" ");
const nameKey = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/grey/g, "gray").replace(/[^a-z]/g, "");
const clean = (v: unknown, max: number) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

type Input = { image: string; date: string; place: string; lat: number | null; lng: number | null; nearby: { sci: string; name: string }[] };

// A well-formed request, or the reason it isn't one.
function readInput(b: Record<string, unknown> | null): Input | string {
  if (!b || typeof b !== "object") return "bad_json";
  const image = typeof b.image === "string" ? b.image.replace(/^data:image\/jpeg;base64,/, "") : "";
  if (image.length * 0.75 > MAX_IMAGE_BYTES) return "image_too_large";
  // Every JPEG starts FF D8 FF, which is "/9j/" in base64.
  if (!image.startsWith("/9j/") || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return "bad_image";
  const num = (v: unknown, max: number) => typeof v === "number" && Math.abs(v) <= max ? Math.round(v * 100) / 100 : null;
  const nearby = (Array.isArray(b.nearby) ? b.nearby : []).slice(0, 300)
    .map((r) => ({ sci: clean(r?.sci, 60), name: clean(r?.name, 60) })).filter((r) => r.sci || r.name);
  return {
    image, nearby, place: clean(b.place, 120), lat: num(b.lat, 90), lng: num(b.lng, 180),
    date: typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : "",
  };
}

function askFor(i: Input, model: string) {
  const about = [
    i.date && `Date: ${i.date}`,
    i.place && `Place: ${i.place}`,
    i.lat != null && i.lng != null && `Approximate coordinates: ${i.lat}, ${i.lng}`,
    i.nearby.length && `Species reported within 50 km in the last 30 days (eBird):\n${i.nearby.map((r) => `${r.name} (${r.sci})`).join("; ")}`,
  ].filter(Boolean).join("\n");
  return {
    model,
    max_tokens: 4000, // the answer is small; the rest is room for thinking, which counts too
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    // If Sonnet's safety check declines, the API retries on another model in the same call. Haiku has no such fallback.
    ...(model.startsWith("claude-sonnet-5-5") ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    system: SYSTEM,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.image } },
        { type: "text", text: `${about || "Date and place unknown."}\n\nWhich bird is this?` },
      ],
    }],
  };
}

// deno-lint-ignore no-explicit-any
function readAnswer(content: any[], nearby: Input["nearby"]) {
  // After a fallback, only what follows the switch is the answer.
  const from = content.map((b) => b.type).lastIndexOf("fallback") + 1;
  const out = JSON.parse(content.slice(from).filter((b) => b.type === "text").map((b) => b.text).join(""));
  const scis = new Set(nearby.map((r) => sciKey(r.sci)).filter(Boolean));
  const names = new Set(nearby.map((r) => nameKey(r.name)).filter(Boolean));
  // deno-lint-ignore no-explicit-any
  const candidates = out.is_bird ? out.candidates.slice(0, 3).map((c: any) => ({
    common_name: clean(c.common_name, 80),
    scientific_name: clean(c.scientific_name, 80),
    confidence: c.confidence,
    features: c.features.slice(0, 4).map((f: unknown) => clean(f, 80)).filter(Boolean),
    on_local_list: nearby.length ? scis.has(sciKey(c.scientific_name)) || names.has(nameKey(c.common_name)) : null,
  })) : [];
  return { is_bird: candidates.length > 0, candidates };
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { db, env } = deps;
  const model = env("PHOTO_ID_MODEL")?.trim() || DEFAULT_MODEL;

  if (Number(req.headers.get("content-length") || 0) > 8_000_000) return json({ error: "image_too_large" }, 400);
  const input = readInput(await req.json().catch(() => null));
  if (typeof input === "string") return json({ error: input }, 400);
  if (!deps.anthropic) return json({ error: "setup" }, 503);

  const claimed: string[] = []; // given back if Claude never answers
  const giveBack = () => Promise.all(claimed.splice(0).map((s) => db.release(s))).catch(() => {});
  let who: { subject: string; kind: Kind; user_id: string | null } | null = null;
  // Logging must never break an answer.
  const log = (outcome: LogRow["outcome"], more: Partial<LogRow> = {}) =>
    db.log({ ...who!, at: deps.now().toISOString(), model, input_tokens: 0, output_tokens: 0, top_sci: null, ...more, outcome }).catch(() => {});

  try {
    // ── Who is asking, and have they any left today? ──
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const user = token ? await db.getUser(token) : null;
    let cap: number | null = DAILY_CAP;
    const caps: [string, Kind, number][] = [];
    if (user) {
      who = { subject: user.id, kind: "user", user_id: user.id };
      const free = (env("PHOTO_ID_UNLIMITED") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
      if (free.length && free.includes((await db.getUsername(user.id) || "").toLowerCase())) cap = null;
      else caps.push([who.subject, "user", DAILY_CAP]);
    } else {
      const device = req.headers.get("x-birden-device") || "";
      if (!/^[\w-]{16,64}$/.test(device)) return json({ error: "no_device" }, 400);
      const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
      who = { subject: await sha256("device:" + device), kind: "device", user_id: null };
      caps.push([who.subject, "device", DAILY_CAP], [await sha256("ip:" + ip), "ip", IP_CAP]);
    }
    // Everyone together, unlimited accounts included: a mistake can't run up a large bill.
    const total = Number(env("PHOTO_ID_DAILY_TOTAL") ?? DAILY_TOTAL);
    caps.push(["total", "total", Number.isFinite(total) ? total : DAILY_TOTAL]);

    let used = 0;
    for (const [subject, kind, max] of caps) {
      const n = await db.claim(subject, kind, max, kind === "user" ? subject : null);
      if (n < 0) {
        await giveBack();
        await log("limit");
        return json({ error: "limit", scope: kind === "user" || kind === "device" ? "you" : "everyone", limit: DAILY_CAP }, 429);
      }
      claimed.push(subject);
      if (kind === "user" || kind === "device") used = n;
    }

    // ── Ask Claude ──
    // deno-lint-ignore no-explicit-any
    let msg: any;
    try {
      msg = await deps.anthropic.beta.messages.create(askFor(input, model));
    } catch (e) {
      const kind = deps.errorKind(e);
      // A timeout may still be billed, so it counts. Anything else never got an answer.
      if (kind !== "timeout") await giveBack();
      await log("error");
      return json({ error: kind === "other" ? "upstream" : kind }, kind === "other" ? 502 : 503);
    }
    claimed.length = 0; // it counts from here
    const spent = { model: msg.model || model, input_tokens: msg.usage?.input_tokens || 0, output_tokens: msg.usage?.output_tokens || 0 };

    if (msg.stop_reason === "refusal") { await log("refused", spent); return json({ error: "refused" }, 422); }
    let answer;
    try { answer = readAnswer(msg.content, input.nearby); } catch {
      await log("error", spent);
      return json({ error: "upstream" }, 502);
    }
    await log(answer.is_bird ? "ok" : "not_bird", { ...spent, top_sci: answer.candidates[0]?.scientific_name || null });
    return json({ ...answer, used, limit: cap });
  } catch {
    await giveBack();
    return json({ error: "server" }, 500);
  }
}
