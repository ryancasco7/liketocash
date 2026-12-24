# LikeToCash

A mobile-first heart-tap rewards app foundation using React, TypeScript, Vite, Tailwind CSS and Supabase.

## Confirmed rules
- Player earns ₱0.0001 per valid server-accepted heart tap.
- Referral rewards are additional: Level 1 receives 70% (₱0.00007), Level 2 receives 30% (₱0.00003).
- If Level 2 does not exist, its 30% share goes to platform reserve.
- No daily tap cap; server-side anti-bot and rate limits still apply.
- Minimum withdrawal: ₱100. Withdrawals require admin review.
- No joining fee. Currency: PHP.

With both referral levels, total liability per tap is ₱0.0002. At 1,000,000 taps this is ₱200 total: ₱100 player rewards + ₱70 Level 1 + ₱30 Level 2, before fees and operating costs. Fund rewards from verified revenue; never promise guaranteed income.

## Setup
1. Create a Supabase project.
2. Run `supabase/schema.sql` in Supabase SQL Editor.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting provider. Use only the publishable/anon key in the browser.
4. Import this repo into Vercel and deploy.
5. Keep service-role/secret keys only in server-side Supabase secrets.

## Development
- `npm install`
- `npm run dev`
- `npm run build`

## Important
This is a development scaffold, not a production-ready financial system. The browser does not credit balances. Server-side tap session validation, idempotency, locking, fraud controls, admin audit logs, ledger reconciliation, and verified payout settlement must be completed and tested before real-money launch. See `docs/SECURITY_AND_LAUNCH.md`.
