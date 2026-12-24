# Security and launch checklist

## Deployed tap engine (December 24, 2026)

The linked LikeToCash Supabase project now has the following backend components deployed:

- `start-tap-session` Edge Function: authenticated session creation; one open session per user; previous open sessions are closed.
- `record-taps` Edge Function: authenticated batch submission, UUID validation, and delegation to the atomic database reward procedure.
- `public.record_taps`: validates account status, session ownership and expiry, batch size, and minimum elapsed time; serializes session/wallet updates; applies idempotency; writes tap events, wallet balances, transaction ledger entries, referral commissions, and reserve allocations in one transaction.
- `public.start_tap_session`: only the signed-in user's active profile can start a session.
- Client roles have no direct write permissions on wallet, ledger, tap, reserve, admin, fraud, or settings tables.

### Reward calculation

- Player: ₱0.0001 per accepted tap.
- Level 1 sponsor: 70% of the player's tap reward (₱0.00007 per tap).
- Level 2 sponsor: 30% (₱0.00003 per tap).
- Missing referral-level shares are assigned to the platform reserve.
- No daily cap. Current server cadence validation allows no more than one tap per 100 ms on average (the web client uses a 120 ms safety margin), and a maximum of 100 taps per batch.
- Tap sessions expire after two hours. A new session is created when the client renews an expired session.

### Verification performed

- Both Edge Functions deployed and listed as ACTIVE; JWT verification is enabled.
- Database functions compiled and were exercised in a rolled-back test transaction.
- A three-account test referral chain verified player, Level 1 and Level 2 balances of ₱0.001, ₱0.0007 and ₱0.0003 respectively for 10 accepted taps.
- The retry test used the same idempotency key; resulting balances remained at the single-credit amounts.
- Test data was rolled back. The project currently has zero profiles, tap events, transactions and tap sessions.
- Authenticated users can execute the two reward functions; anonymous users cannot.

## Remaining launch blockers

- The Supabase security advisor reports two SECURITY DEFINER function warnings because authenticated users can invoke the reward procedures. This is intentional for the authenticated Edge Function flow; both procedures use a fixed empty search path, derive the user from `auth.uid()`, validate ownership/status, and do not accept a client-supplied reward amount. Review this design before production.
- Current anti-bot protection is server-side cadence and session validation, not advanced bot detection or device attestation. Add stronger abuse detection before large-scale operation.
- The current frontend submits authenticated tap batches, but the app still needs an actual deployed hosting URL and end-to-end browser testing with a real account.
- Admin dashboards, withdrawal request/review, payout settlement verification, audit logs, and wallet reconciliation are not yet implemented. Withdrawals remain disabled.
- Confirm ad revenue and available funds cover all player/referral liabilities, fees, taxes and operating costs before enabling real payouts.
- Obtain Philippine legal, tax, privacy, advertising and consumer-protection advice before real-money launch.

## Security and operations checklist

- Never expose service-role/secret keys in browser code or GitHub.
- Provision admin roles only from trusted SQL Editor/server-side tooling; never trust user-editable metadata.
- Keep client roles read-only on financial tables; all credits must be server-side.
- Preserve idempotency on retries and use atomic database transactions.
- Review fraud logs and add durable monitoring/alerting.
- Restrict withdrawal review to authorized finance/admin roles and audit every decision.
- Encrypt payout identifiers and verify provider settlement before marking paid.
- Reconcile every wallet to its posted ledger.
- Test concurrency, referral edge cases, suspended users, session expiry, and withdrawal races.

## Financial model

1,000,000 accepted taps creates ₱100 player rewards, plus ₱70 Level 1 and ₱30 Level 2 when both levels exist. Total liability is ₱200 before fees and operations. No daily cap does not mean unlimited requests per second: anti-bot throttling is mandatory.
