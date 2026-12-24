create table if not exists public.daily_login_rewards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  reward_date date not null,
  amount numeric(12,2) not null default 0.50 check (amount = 0.50),
  created_at timestamptz not null default now(),
  primary key (user_id, reward_date)
);
alter table public.daily_login_rewards enable row level security;
revoke all on public.daily_login_rewards from anon, authenticated;

alter table public.transactions drop constraint if exists transactions_transaction_type_check;
alter table public.transactions add constraint transactions_transaction_type_check
 check (transaction_type = any (array['tap_reward','referral_commission','daily_login_reward','withdrawal_hold','withdrawal_release','withdrawal_paid','admin_adjustment']));

create or replace function public.claim_daily_login_reward()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_reward_date date := (now() at time zone 'Asia/Manila')::date;
  v_inserted uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  insert into public.daily_login_rewards(user_id, reward_date, amount)
  values (v_user_id, v_reward_date, 0.50)
  on conflict (user_id, reward_date) do nothing
  returning user_id into v_inserted;

  if v_inserted is null then
    return jsonb_build_object('claimed', false, 'already_claimed', true, 'reward_date', v_reward_date, 'amount', 0);
  end if;

  update public.wallets
     set available_balance = available_balance + 0.50,
         lifetime_earned = lifetime_earned + 0.50,
         updated_at = now()
   where user_id = v_user_id;

  if not found then
    raise exception 'wallet_not_found';
  end if;

  insert into public.transactions(user_id, transaction_type, amount, status, description)
  values (v_user_id, 'daily_login_reward', 0.50, 'posted', 'Daily login bonus');

  return jsonb_build_object('claimed', true, 'already_claimed', false, 'reward_date', v_reward_date, 'amount', 0.50);
end;
$$;

revoke all on function public.claim_daily_login_reward() from public, anon;
grant execute on function public.claim_daily_login_reward() to authenticated;
