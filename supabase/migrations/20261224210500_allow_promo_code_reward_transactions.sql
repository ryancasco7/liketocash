alter table public.transactions drop constraint if exists transactions_transaction_type_check;
alter table public.transactions add constraint transactions_transaction_type_check
check (transaction_type = any (array['tap_reward','referral_commission','daily_login_reward','withdrawal_hold','withdrawal_release','withdrawal_paid','admin_adjustment','promo_code_reward']));
