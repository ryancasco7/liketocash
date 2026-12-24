// Secure placeholder: deliberately does not credit rewards yet.
// Implement rate-limited session validation + atomic database ledger transaction before launch.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return Response.json({ error: "Server configuration missing" }, { status: 500 });
  const auth = req.headers.get("Authorization");
  if (!auth) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  // serviceClient is reserved for the future transactional reward procedure.
  // Never accept a client-computed reward amount or update wallet balances directly.
  const serviceClient = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  void serviceClient;
  return Response.json({ error: "Tap reward engine is not enabled. No balance was changed.", userId: user.id }, { status: 501 });
});
