-- LikeToCash baseline database. Paste into Supabase SQL Editor.
create extension if not exists pgcrypto;
create table public.profiles(
 id uuid primary key references auth.users(id) on delete cascade,
 username text unique,
 referral_code text not null unique default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
 referred_by uuid references public.profiles(id),
 account_status text not null default 'active' check(account_status in('active','suspended','closed')),
 created_at timestamptz not null default now()
);
create table public.admin_roles(user_id uuid primary key references auth.users(id) on delete cascade,role text not null check(role in('admin','finance','support')),created_at timestamptz not null default now());
create table public.wallets(user_id uuid primary key references public.profiles(id) on delete cascade,available_balance numeric(20,8) not null default 0 check(available_balance>=0),pending_withdrawal numeric(20,8) not null default 0 check(pending_withdrawal>=0),lifetime_earned numeric(20,8) not null default 0 check(lifetime_earned>=0),updated_at timestamptz not null default now());
create table public.referrals(id uuid primary key default gen_random_uuid(),referred_user_id uuid not null unique references public.profiles(id) on delete cascade,sponsor_id uuid not null references public.profiles(id),created_at timestamptz not null default now(),check(referred_user_id<>sponsor_id));
create table public.tap_sessions(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id) on delete cascade,started_at timestamptz not null default now(),last_batch_at timestamptz,ended_at timestamptz,accepted_taps bigint not null default 0 check(accepted_taps>=0));
create table public.tap_events(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),session_id uuid not null references public.tap_sessions(id),idempotency_key uuid not null,accepted_taps integer not null check(accepted_taps between 1 and 100),player_reward numeric(20,8) not null,created_at timestamptz not null default now(),unique(user_id,idempotency_key));
create table public.transactions(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),transaction_type text not null check(transaction_type in('tap_reward','referral_commission','withdrawal_hold','withdrawal_release','withdrawal_paid','admin_adjustment')),amount numeric(20,8) not null,source_user_id uuid references public.profiles(id),tap_event_id uuid references public.tap_events(id),status text not null default 'posted' check(status in('posted','pending','reversed')),description text,created_at timestamptz not null default now());
create table public.platform_reserve(id smallint primary key default 1 check(id=1),balance numeric(20,8) not null default 0,updated_at timestamptz not null default now());
insert into public.platform_reserve(id) values(1) on conflict do nothing;
create table public.withdrawals(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),amount numeric(20,8) not null check(amount>=100),payout_method text not null,account_name text not null,account_number_encrypted text not null,status text not null default 'pending' check(status in('pending','approved','rejected','paid')),admin_note text,reviewed_by uuid references auth.users(id),requested_at timestamptz not null default now(),reviewed_at timestamptz,paid_at timestamptz);
create table public.fraud_logs(id uuid primary key default gen_random_uuid(),user_id uuid references public.profiles(id),event_type text not null,details jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
create table public.app_settings(key text primary key,value jsonb not null,updated_at timestamptz not null default now());
insert into public.app_settings(key,value) values('tap_reward','{"php":0.0001}'),('level_1_rate','{"rate":0.70}'),('level_2_rate','{"rate":0.30}'),('minimum_withdrawal','{"php":100}'),('max_batch_size','{"taps":100}'),('max_taps_per_second','{"taps":10}') on conflict do nothing;
create index on public.transactions(user_id,created_at desc);
create index on public.tap_events(user_id,created_at desc);
create index on public.withdrawals(status,requested_at desc);
-- Data API grants are separate from RLS; explicitly grant required reads.
grant select on public.profiles,public.wallets,public.referrals,public.transactions,public.withdrawals,public.tap_sessions to authenticated;
revoke insert,update,delete on public.wallets,public.transactions,public.tap_events,public.withdrawals,public.platform_reserve,public.admin_roles from anon,authenticated;
revoke insert,update,delete on public.profiles,public.referrals,public.tap_sessions from anon,authenticated;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.wallets enable row level security;
alter table public.referrals enable row level security;
alter table public.tap_sessions enable row level security;
alter table public.tap_events enable row level security;
alter table public.transactions enable row level security;
alter table public.platform_reserve enable row level security;
alter table public.withdrawals enable row level security;
alter table public.fraud_logs enable row level security;
alter table public.app_settings enable row level security;
create policy "read own profile" on public.profiles for select to authenticated using((select auth.uid())=id);
create policy "read own wallet" on public.wallets for select to authenticated using((select auth.uid())=user_id);
create policy "read own referral edges" on public.referrals for select to authenticated using((select auth.uid())=referred_user_id or (select auth.uid())=sponsor_id);
create policy "read own transactions" on public.transactions for select to authenticated using((select auth.uid())=user_id);
create policy "read own withdrawals" on public.withdrawals for select to authenticated using((select auth.uid())=user_id);
create policy "read own tap sessions" on public.tap_sessions for select to authenticated using((select auth.uid())=user_id);
-- Privileged trigger lives outside exposed public schema. No client can execute it.
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create or replace function private.on_user_created() returns trigger language plpgsql security definer set search_path='' as $$
declare sponsor uuid; code text;
begin
 insert into public.profiles(id,username) values(new.id,nullif(new.raw_user_meta_data->>'username',''));
 insert into public.wallets(user_id) values(new.id);
 code:=nullif(new.raw_user_meta_data->>'referral_code','');
 if code is not null then
  select id into sponsor from public.profiles where referral_code=upper(code) and account_status='active';
  if sponsor is null or sponsor=new.id then raise exception 'Invalid referral code'; end if;
  update public.profiles set referred_by=sponsor where id=new.id;
  insert into public.referrals(referred_user_id,sponsor_id) values(new.id,sponsor);
 end if;
 return new;
end; $$;
revoke all on function private.on_user_created() from public,anon,authenticated;
drop trigger if exists on_auth_user_created_liketocash on auth.users;
create trigger on_auth_user_created_liketocash after insert on auth.users for each row execute function private.on_user_created();
-- Intentionally no public balance-credit or withdrawal RPC in this baseline.
-- Implement and test privileged Edge Functions before enabling real payouts.
