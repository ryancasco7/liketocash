# LikeToCash

A mobile-first heart-tap rewards app built with React, TypeScript, Vite, Tailwind CSS and Supabase.

## Confirmed rules

- Player earns ₱0.0001 per valid server-accepted heart tap.
- Referral rewards are additional: Level 1 receives 70% (₱0.00007), Level 2 receives 30% (₱0.00003).
- Missing referral-level shares go to the platform reserve.
- No daily tap cap; server-side anti-bot and rate limits still apply.
- Minimum withdrawal: ₱100. Withdrawals require admin review.
- No joining fee. Currency: PHP.

With both referral levels, total liability per tap is ₱0.0002. At 1,000,000 taps this is ₱200 total: ₱100 player rewards + ₱70 Level 1 + ₱30 Level 2, before fees and operating costs. Fund rewards from verified revenue; never promise guaranteed income.

## Supabase setup

The connected LikeToCash Supabase project already has the database reward procedures and two Edge Functions deployed:

- `start-tap-session`
- `record-taps`

The React client calls these functions using the signed-in user's JWT. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting provider. Use only the publishable/anon key in browser configuration. Never place the service-role/secret key in Vite environment variables.

For a fresh Supabase project, first run `supabase/schema.sql`, then apply the database migrations recorded in the Supabase project's migration history before deploying the Edge Functions.

## Hosting

1. Import this repository into Vercel.
2. Set `VITE_SUPABASE_URL=https://hpnxtdlykvmvcygnmkwf.supabase.co`.
3. Set `VITE_SUPABASE_ANON_KEY` to the project's publishable/anon key (retrieve it from Supabase API settings; do not paste it into GitHub).
4. Deploy the Vite app.
5. Test sign-up, sign-in, tap session creation, verified tap batches, wallet refresh, and referral signup using test accounts.

## Development

- `npm install`
- `npm run dev`
- `npm run build`

## Important

The tap reward backend is implemented and verified with rolled-back database tests, but this is not a production-certified financial system. Advanced anti-bot monitoring, admin tools, withdrawals, payout settlement, audit logs, wallet reconciliation, hosting deployment, and real-device end-to-end testing remain outstanding. Do not enable real payouts until those controls and revenue funding are verified. See `docs/SECURITY_AND_LAUNCH.md`.
