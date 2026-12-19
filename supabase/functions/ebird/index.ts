// Wires handler.ts to eBird and the database.
// Secret: EBIRD_API_KEY. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in. Steps: docs/EBIRD_PROXY.md
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle } from "./handler.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cache = new Map();

Deno.serve((req) => handle(req, {
  key: Deno.env.get("EBIRD_API_KEY")?.trim(),
  fetch,
  cache,
  now: Date.now,
  // The same daily counter photo ID uses. The subject is already a hash.
  claim: async (subject, cap) => {
    const { data, error } = await admin.rpc("claim_photo_id", { p_subject: subject, p_kind: "ip", p_cap: cap, p_user: null });
    if (error) throw new Error("database");
    return data as number;
  },
}));
