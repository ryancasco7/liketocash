# Security and launch checklist

- Configure Supabase Auth confirmation, password policy and rate limits.
- Never expose service-role/secret keys in browser code.
- Provision admin roles only from trusted SQL Editor/server-side tooling; never trust user-editable metadata.
- Implement server-side tap sessions and recording with session ownership, expiry, tap cadence, batch-size limits and account-status checks.
- Idempotency retries must return the original result and never double-credit.
- Credit player, both referral levels, reserve and ledger atomically in one transaction with consistent wallet locking.
- Ensure suspicious-activity logging survives failed reward transactions.
- Restrict withdrawal review to authorized finance/admin roles and audit every decision.
- Encrypt payout identifiers and verify provider settlement before marking paid.
- Reconcile every wallet to its immutable posted ledger.
- Test duplicate requests, concurrency, referral edge cases, suspended users and withdrawal races.
- Obtain Philippine legal, tax, privacy, advertising and consumer-protection advice before real-money launch.

## Financial model
1,000,000 accepted taps creates ₱100 player rewards, plus ₱70 Level 1 and ₱30 Level 2 when both levels exist. Total liability ₱200 before fees and operations. No daily cap does not mean unlimited requests per second: anti-bot throttling is mandatory.
