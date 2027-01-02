// deno test supabase/functions/identify-bird/        (no network, no packages)
// No Deno? node tests/run-handler-tests.mjs runs the same file.
import { handle } from "./handler.ts";

const KEY = "sk-ant-test-secret-value";
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD";
const eq = (a: unknown, b: unknown, what = "") => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
};
const cand = (common_name: string, scientific_name: string) => ({ common_name, scientific_name, confidence: "high", features: ["yellow belly"] });
const answer = (is_bird: boolean, candidates: unknown[]) => ({
  model: "claude-sonnet-5-5", stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 120 },
  content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify({ is_bird, candidates }) }],
});
const TIT = answer(true, [cand("Great Tit", "Parus major")]);

// deno-lint-ignore no-explicit-any
function world({ reply = TIT as any, env = {} as Record<string, string>, users = { tok: "u-1" } as Record<string, string>, names = {} as Record<string, string>, day = "2026-12-17" } = {}) {
  // deno-lint-ignore no-explicit-any
  const w = { calls: [] as any[], logs: [] as any[], counts: new Map<string, number>(), kinds: new Map<string, string>(), reply, day, deps: null as any };
  const at = (s: string) => w.day + "|" + s;
  const vars: Record<string, string> = { ANTHROPIC_API_KEY: KEY, ...env };
  w.deps = {
    // deno-lint-ignore no-explicit-any
    anthropic: { beta: { messages: { create: async (p: any) => { w.calls.push(p); if (w.reply instanceof Error) throw w.reply; return await w.reply; } } } },
    errorKind: (e: Error) => e.name === "Timeout" ? "timeout" : e.name === "Busy" ? "busy" : "other",
    db: {
      getUser: (t: string) => Promise.resolve(users[t] ? { id: users[t] } : null),
      getUsername: (id: string) => Promise.resolve(names[id] ?? null),
      claim: (s: string, kind: string, cap: number) => {
        const n = w.counts.get(at(s)) || 0;
        if (n >= cap) return Promise.resolve(-1);
        w.counts.set(at(s), n + 1); w.kinds.set(s, kind); return Promise.resolve(n + 1);
      },
      release: (s: string) => { w.counts.set(at(s), w.counts.get(at(s))! - 1); return Promise.resolve(); },
      log: (r: unknown) => { w.logs.push(r); return Promise.resolve(); },
    },
    env: (n: string) => vars[n],
    now: () => new Date(w.day + "T12:00:00Z"),
  };
  return w;
}
// deno-lint-ignore no-explicit-any
type W = any;
const body = (o = {}) => ({ image: JPEG, date: "2026-12-17", lat: 51.4567, lng: -2.5879, place: "Bristol", ...o });
const send = async (w: W, b: unknown = body(), headers: Record<string, string> = { authorization: "Bearer tok" }) => {
  const r = await handle(new Request("http://x/", { method: "POST", headers, body: typeof b === "string" ? b : JSON.stringify(b) }), w.deps);
  return { status: r.status, body: await r.json() };
};
const device = (n: number, ip = "9.9.9.9") => ({ authorization: "Bearer sb_publishable_x", "x-birden-device": `device-number-${String(n).padStart(6, "0")}`, "x-forwarded-for": ip });

Deno.test("model: Sonnet with the fallback by default, Haiku by setting", async () => {
  let w = world(); await send(w);
  eq([w.calls[0].model, w.calls[0].fallbacks, w.calls[0].betas.length], ["claude-sonnet-5-5", "default", 1]);
  eq([w.calls[0].output_config.effort, w.calls[0].output_config.format.type], ["low", "json_schema"]);
  w = world({ env: { PHOTO_ID_MODEL: "claude-haiku-5-5" } });
  eq((await send(w)).status, 200);
  eq([w.calls[0].model, "fallbacks" in w.calls[0], "betas" in w.calls[0]], ["claude-haiku-5-5", false, false]);
});

Deno.test("signed in: five a day, the sixth is refused, back at midnight UTC", async () => {
  const w = world();
  for (let i = 1; i <= 5; i++) { const r = await send(w); eq([r.status, r.body.used, r.body.limit], [200, i, 5]); }
  const r = await send(w);
  eq([r.status, r.body.error, r.body.scope], [429, "limit", "you"]);
  eq(w.calls.length, 5); eq(w.logs[5].outcome, "limit");
  eq(w.counts.get("2026-12-17|total"), 5, "a refused attempt doesn't use up the total");
  w.day = "2026-12-18"; eq((await send(w)).status, 200);
});

Deno.test("signed out: five per device, and 30 per address", async () => {
  let w = world();
  for (let i = 0; i < 5; i++) eq((await send(w, body(), device(1))).status, 200);
  eq((await send(w, body(), device(1))).body.scope, "you");
  eq((await send(w, body(), device(2))).status, 200, "another device");
  w = world();
  for (let i = 0; i < 30; i++) eq((await send(w, body(), device(i))).status, 200);
  const r = await send(w, body(), device(99));
  eq([r.status, r.body.error, r.body.scope], [429, "limit", "everyone"]);
  eq((await send(w, body(), device(99, "8.8.8.8"))).body.used, 1, "the refused try gave its use back");
  eq((await send(w, body(), { authorization: "Bearer x" })).status, 400, "no device id");
  for (const s of w.kinds.keys()) if (s !== "total" && !/^[0-9a-f]{64}$/.test(s)) throw new Error("stored unhashed: " + s);
});

Deno.test("unlimited usernames have no personal cap", async () => {
  const w = world({ env: { PHOTO_ID_UNLIMITED: "someone, Miggy" }, names: { "u-1": "miggy" } });
  for (let i = 0; i < 12; i++) eq([(await send(w)).status], [200]);
  eq((await send(w)).body.limit, null);
});

Deno.test("daily total stops everyone", async () => {
  const w = world({ env: { PHOTO_ID_DAILY_TOTAL: "2" } });
  await send(w); await send(w, body(), device(1));
  const r = await send(w, body(), device(2));
  eq([r.status, r.body.scope, w.calls.length], [429, "everyone", 2]);
});

Deno.test("bad input is a 400 and doesn't count", async () => {
  const w = world();
  eq((await send(w, "{nope")).body.error, "bad_json");
  eq((await send(w, "null")).status, 400);
  for (const image of ["", "iVBORw0KGgo", "/9j/ not base64", 5]) eq((await send(w, body({ image }))).body.error, "bad_image");
  eq((await send(w, body({ image: "/9j/" + "A".repeat(7_000_000) }))).body.error, "image_too_large");
  eq([w.calls.length, w.counts.size, w.logs.length], [0, 0, 0]);
});

Deno.test("a refusal is a 422, logged, and never read", async () => {
  const w = world({ reply: { ...TIT, stop_reason: "refusal", content: [] } });
  eq([(await send(w)).status, w.logs[0].outcome], [422, "refused"]);
});

Deno.test("no bird counts as a use", async () => {
  const w = world({ reply: answer(false, []) });
  const r = await send(w);
  eq([r.status, r.body.is_bird, r.body.candidates, r.body.used, w.logs[0].outcome], [200, false, [], 1, "not_bird"]);
});

Deno.test("no answer from Claude gives the use back; a timeout counts", async () => {
  const err = (name: string) => Object.assign(new Error(`failed with ${KEY}`), { name });
  let w = world({ reply: err("Busy") });
  eq([(await send(w)).status, w.counts.get("2026-12-17|u-1"), w.counts.get("2026-12-17|total"), w.logs[0].outcome], [503, 0, 0, "error"]);
  w = world({ reply: err("Other") }); eq((await send(w)).status, 502);
  w = world({ reply: err("Timeout") }); eq([(await send(w)).status, w.counts.get("2026-12-17|u-1")], [503, 1]);
  w = world({ reply: { ...TIT, stop_reason: "max_tokens", content: [{ type: "text", text: '{"is_bi' }] } });
  eq([(await send(w)).status, w.logs[0].outcome], [502, "error"]);
});

Deno.test("at most three, matched to the nearby list by either name", async () => {
  const w = world({ reply: answer(true, [cand("Grey Heron", "Ardea nova"), cand("Rock Pigeon", "Columba livia"), cand("Dodo", "Raphus cucullatus"), cand("Emu", "Dromaius novaehollandiae")]) });
  const nearby = [{ sci: "Ardea cinerea", name: "Gray Heron" }, { sci: "Columba livia (Feral Pigeon)", name: "Feral" }];
  // deno-lint-ignore no-explicit-any
  const local = (r: any) => r.body.candidates.map((c: any) => c.on_local_list);
  eq(local(await send(w, body({ nearby }))), [true, true, false]);
  eq(local(await send(w)), [null, null, null]);
});

Deno.test("after a fallback, the second model's answer is used", async () => {
  const w = world({ reply: { ...TIT, model: "claude-sonnet-5", content: [{ type: "text", text: "{half" }, { type: "fallback" }, ...TIT.content] } });
  eq([(await send(w)).body.candidates.length, w.logs[0].model], [1, "claude-sonnet-5"]);
});

Deno.test("the key, photo and exact place never come back or get logged", async () => {
  const w = world({ reply: Object.assign(new Error(KEY), { name: "Other" }) });
  const out = [await send(w)];
  w.reply = TIT; out.push(await send(w), await send(w, body(), device(1)));
  const all = JSON.stringify([out, w.logs]);
  for (const s of [KEY, JPEG, "51.4", "2.58", "Bristol", "device-number", "9.9.9.9"]) if (all.includes(s)) throw new Error("leaked " + s);
  const asked = w.calls[1].messages[0].content[1].text;
  eq([asked.includes("51.46, -2.59"), asked.includes("51.4567")], [true, false], "Claude gets the rounded place");
  eq(w.logs[1].top_sci, "Parus major"); eq(w.logs[1].input_tokens, 900);
});

Deno.test("no API key set: says so, counts nothing", async () => {
  const w = world(); w.deps.anthropic = null;
  eq([(await send(w)).status, w.counts.size], [503, 0]);
});
