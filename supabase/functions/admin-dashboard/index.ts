import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: role, error: roleError } = await admin.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (roleError || !role || role.role !== "admin") {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });
  }

  const [users, taps, withdrawals, wallets, reserve, recent, tapAnalytics, withdrawalDetails, financialOverview, fraudOverview] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("tap_events").select("id", { count: "exact", head: true }),
    admin.from("withdrawals").select("id, amount, status, requested_at", { count: "exact" }).order("requested_at", { ascending: false }).limit(20),
    admin.from("wallets").select("lifetime_earned, available_balance, pending_withdrawal"),
    admin.from("platform_reserve").select("balance").eq("id", 1).maybeSingle(),
    admin.from("transactions").select("amount, transaction_type, status, created_at").order("created_at", { ascending: false }).limit(10),
    userClient.rpc("admin_tap_analytics"),
    userClient.rpc("admin_list_withdrawals", { p_admin_id: user.id }),
    userClient.rpc("admin_financial_overview"),
    userClient.rpc("admin_fraud_overview"),
  ]);

  const firstError = [users.error, taps.error, withdrawals.error, wallets.error, reserve.error, recent.error, tapAnalytics.error, withdrawalDetails.error, financialOverview.error, fraudOverview.error].find(Boolean);
  if (firstError) return new Response(JSON.stringify({ error: "Could not load admin metrics", detail: firstError.message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });

  const totals = (wallets.data ?? []).reduce((a, w) => ({
    lifetimeEarned: a.lifetimeEarned + Number(w.lifetime_earned ?? 0),
    availableBalance: a.availableBalance + Number(w.available_balance ?? 0),
    pendingWithdrawal: a.pendingWithdrawal + Number(w.pending_withdrawal ?? 0),
  }), { lifetimeEarned: 0, availableBalance: 0, pendingWithdrawal: 0 });

  return new Response(JSON.stringify({
    role: role.role,
    metrics: {
      totalUsers: users.count ?? 0,
      tapBatches: taps.count ?? 0,
      lifetimeEarned: totals.lifetimeEarned,
      availableBalance: totals.availableBalance,
      pendingWithdrawal: totals.pendingWithdrawal,
      platformReserve: Number(reserve.data?.balance ?? 0),
      pendingRequests: (withdrawals.data ?? []).filter(w => w.status === "pending").length,
    },
    withdrawals: (withdrawalDetails.data ?? []).map(w => ({
      id: w.id, userId: w.user_id, amount: Number(w.amount), payoutMethod: w.payout_method,
      accountName: w.account_name, gcashNumber: w.gcash_number, status: w.status,
      adminNote: w.admin_note, payoutReference: w.payout_reference,
      requestedAt: w.requested_at, reviewedAt: w.reviewed_at, paidAt: w.paid_at,
    })),
    recentTransactions: recent.data ?? [],
    tapAnalytics: tapAnalytics.data ?? null,
    financialOverview: financialOverview.data ?? null,
    fraudOverview: fraudOverview.data ?? null,
  }), { headers: { ...cors, "Content-Type": "application/json" } });
});