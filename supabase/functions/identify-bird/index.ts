// Wires handler.ts to the real Anthropic client and database.
// Secrets: ANTHROPIC_API_KEY (needed); PHOTO_ID_MODEL, PHOTO_ID_UNLIMITED, PHOTO_ID_DAILY_TOTAL (optional).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in.
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Deps, handle } from "./handler.ts";

const env = (name: string) => Deno.env.get(name);
const apiKey = env("ANTHROPIC_API_KEY");
const admin = createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const must = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw new Error("database"); return data; };

const deps: Deps = {
  // The app waits about 20 seconds, so one try, and stop before it does.
  anthropic: apiKey ? new Anthropic({ apiKey, timeout: 18_000, maxRetries: 0 }) : null,
  errorKind: (e) => {
    // Why Anthropic said no (bad key, no credit...), for the function's logs. Never the photo, place or key.
    const err = e as { status?: number; error?: { error?: { type?: string; message?: string } } };
    console.error("anthropic", err.status ?? "no status", err.error?.error?.type ?? "", (err.error?.error?.message ?? "").slice(0, 200));
    return e instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : e instanceof Anthropic.RateLimitError ? "busy" : "other";
  },
  db: {
    getUser: async (token) => (await admin.auth.getUser(token)).data?.user ?? null,
    getUsername: async (id) => must(await admin.from("profiles").select("username").eq("id", id).maybeSingle())?.username ?? null,
    claim: async (subject, kind, cap, userId) =>
      must(await admin.rpc("claim_photo_id", { p_subject: subject, p_kind: kind, p_cap: cap, p_user: userId })) as number,
    release: async (subject) => { must(await admin.rpc("release_photo_id", { p_subject: subject })); },
    log: async (row) => { must(await admin.from("photo_id_log").insert(row)); },
  },
  env,
  now: () => new Date(),
};

Deno.serve((req) => handle(req, deps));
