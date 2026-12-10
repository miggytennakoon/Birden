// identify-bird: photo → top 3 bird species via Claude vision.
// Secrets: ANTHROPIC_API_KEY (set by the owner). SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are built in.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const DAILY_CAP = 10;
const UNLIMITED = new Set(["miggy"]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
        required: ["common_name", "scientific_name", "confidence", "why"],
        properties: {
          common_name: { type: "string" },
          scientific_name: { type: "string" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          why: { type: "string" },
        },
      },
    },
  },
};

const SYSTEM = `You identify wild birds from a single photo for beginner birdwatchers.
Return up to 3 candidate species, most likely first. Use eBird/Clements common names.
If a checklist of species recorded in the user's area is given, strongly prefer species on it,
but you may name an off-list species if the photo clearly shows it.
"why" is one short, plain sentence naming the visible features that point to it.
If there is no bird in the photo, set is_bird false and return no candidates.
Be honest about uncertainty: blurry or distant birds should get "low" confidence.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "signin" }, 401);

  let body: { image?: string; media_type?: string; lat?: number; lng?: number; place?: string; month?: number; checklist?: string[] };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const image = (body.image || "").replace(/^data:[^,]+,/, "");
  const mediaType = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(body.media_type || "") ? body.media_type! : "image/jpeg";
  if (!image || image.length > 7_000_000) return json({ error: "bad_image" }, 400);

  const { data: prof } = await admin.from("profiles").select("username").eq("id", user.id).maybeSingle();
  const unlimited = UNLIMITED.has(String(prof?.username || "").toLowerCase());
  let used = 0;
  if (!unlimited) {
    const { data: c, error } = await admin.rpc("claim_photo_id", { p_user: user.id, p_cap: DAILY_CAP });
    if (error) return json({ error: "usage" }, 500);
    if (c === -1) return json({ error: "limit", limit: DAILY_CAP }, 429);
    used = c as number;
  }

  const where: string[] = [];
  if (body.place) where.push(`Place: ${String(body.place).slice(0, 120)}`);
  if (typeof body.lat === "number" && typeof body.lng === "number") where.push(`Coordinates: ${body.lat.toFixed(2)}, ${body.lng.toFixed(2)}`);
  if (body.month) where.push(`Month: ${body.month}`);
  const list = Array.isArray(body.checklist) ? body.checklist.slice(0, 1200).map((s) => String(s).slice(0, 60)) : [];
  if (list.length) where.push(`Species recorded in this area (eBird):\n${list.join("; ")}`);

  const client = new Anthropic();
  try {
    const msg = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          { type: "text", text: (where.join("\n") || "Location unknown.") + "\n\nWhich bird is this?" },
        ],
      }],
    } as Anthropic.MessageCreateParamsNonStreaming);
    if (msg.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const text = msg.content.find((b) => b.type === "text");
    const out = JSON.parse(text && text.type === "text" ? text.text : "{}");
    out.candidates = (out.candidates || []).slice(0, 3);
    return json({ ...out, used, limit: unlimited ? null : DAILY_CAP });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "upstream", status: e.status }, 502);
    return json({ error: "server" }, 500);
  }
});
