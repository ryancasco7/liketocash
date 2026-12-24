import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !anon || !authorization) return json({ error: "Unauthorized" }, 401);

  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return json({ error: "Unauthorized" }, 401);

  let body: { session_id?: unknown; idempotency_key?: unknown; taps?: unknown };
  try { body = await req.json(); }
  catch { return json({ error: "Request body must be valid JSON" }, 400); }

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const sessionId = typeof body.session_id === "string" ? body.session_id : "";
  const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key : "";
  const taps = Number(body.taps);
  if (!uuid.test(sessionId) || !uuid.test(idempotencyKey) ||
      !Number.isInteger(taps) || taps < 1 || taps > 100) {
    return json({ error: "Provide valid UUIDs and an integer tap count from 1 to 100" }, 400);
  }

  const { data, error } = await supabase.rpc("record_taps", {
    p_session_id: sessionId,
    p_idempotency_key: idempotencyKey,
    p_taps: taps,
  });
  if (error) return json({ error: error.message }, 400);

  // A rejected batch is a normal application result, not an HTTP failure:
  // the browser must read reason=session_expired or tap_rate_exceeded and retry safely.
  return json(data, 200);
});
