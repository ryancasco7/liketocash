
create table if not exists public.user_notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null, message text not null,
 category text not null default 'account' check(category in ('earning','withdrawal','referral','achievement','security','account')),
 is_read boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_created_idx on public.user_notifications(user_id,created_at desc);
alter table public.user_notifications enable row level security;
create policy "Users read own notifications" on public.user_notifications for select to authenticated using((select auth.uid())=user_id);
create policy "Users mark own notifications read" on public.user_notifications for update to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
grant select,update on public.user_notifications to authenticated;

create table if not exists public.achievements(
 id text primary key,title text not null,description text not null,icon text not null default '🏆',
 tap_threshold bigint not null unique check(tap_threshold>0),sort_order integer not null default 0
);
create table if not exists public.user_achievements(
 user_id uuid not null references auth.users(id) on delete cascade,
 achievement_id text not null references public.achievements(id) on delete cascade,
 unlocked_at timestamptz not null default now(),primary key(user_id,achievement_id)
);
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
create policy "Authenticated users read achievements" on public.achievements for select to authenticated using(true);
create policy "Users read own achievements" on public.user_achievements for select to authenticated using((select auth.uid())=user_id);
grant select on public.achievements,public.user_achievements to authenticated;
revoke insert,update,delete on public.user_achievements from anon,authenticated;
insert into public.achievements(id,title,description,icon,tap_threshold,sort_order) values
('first_1000','First 1,000','Reach 1,000 verified taps.','🌱',1000,1),
('tap_10000','10K Taps','Reach 10,000 verified taps.','🔥',10000,2),
('tap_100000','100K Taps','Reach 100,000 verified taps.','💎',100000,3),
('tap_1000000','Tap Legend','Reach 1,000,000 verified taps.','👑',1000000,4)
on conflict(id) do update set title=excluded.title,description=excluded.description,icon=excluded.icon,tap_threshold=excluded.tap_threshold,sort_order=excluded.sort_order;

create or replace function public.notify_transaction_event() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.status<>'posted' then return new; end if;
 if new.transaction_type='daily_login_reward' then
  insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Daily login bonus received','₱0.50 was added to your wallet for today.','earning');
 elsif new.transaction_type='referral_commission' then
  insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Referral commission received','You received a referral commission of ₱'||to_char(new.amount,'FM999999990.00')||'.','referral');
 elsif new.transaction_type='promo_code_reward' then
  insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Promo reward credited','Your promo code reward of ₱'||to_char(new.amount,'FM999999990.00')||' was credited.','earning');
 end if;
 return new;
end; $$;
drop trigger if exists trg_notify_transaction_event on public.transactions;
create trigger trg_notify_transaction_event after insert on public.transactions for each row execute function public.notify_transaction_event();

create or replace function public.notify_withdrawal_status() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.status is distinct from old.status then
  if new.status='approved' then
   insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Withdrawal approved','Your ₱'||to_char(new.amount,'FM999999990.00')||' GCash withdrawal has been approved.','withdrawal');
  elsif new.status='rejected' then
   insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Withdrawal rejected','Your withdrawal was rejected. Any reserved funds have been returned to your available balance.','withdrawal');
  elsif new.status='paid' then
   insert into public.user_notifications(user_id,title,message,category) values(new.user_id,'Withdrawal paid','Your GCash withdrawal of ₱'||to_char(new.amount,'FM999999990.00')||' was marked as paid.','withdrawal');
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists trg_notify_withdrawal_status on public.withdrawals;
create trigger trg_notify_withdrawal_status after update of status on public.withdrawals for each row execute function public.notify_withdrawal_status();

create or replace function public.award_tap_achievements() returns trigger language plpgsql security definer set search_path=''
as $$
declare v_total bigint; v_award record;
begin
 select coalesce(sum(accepted_taps),0) into v_total from public.tap_events where user_id=new.user_id;
 for v_award in
  insert into public.user_achievements(user_id,achievement_id)
  select new.user_id,a.id from public.achievements a where a.tap_threshold<=v_total
  on conflict(user_id,achievement_id) do nothing returning achievement_id
 loop
  insert into public.user_notifications(user_id,title,message,category)
  select new.user_id,'Achievement unlocked: '||a.title,a.description,'achievement' from public.achievements a where a.id=v_award.achievement_id;
 end loop;
 return new;
end; $$;
drop trigger if exists trg_award_tap_achievements on public.tap_events;
create trigger trg_award_tap_achievements after insert on public.tap_events for each row execute function public.award_tap_achievements();

create or replace function public.get_leaderboard(p_period text default 'weekly')
returns table(rank_no bigint,nickname text,verified_taps bigint,is_me boolean)
language plpgsql stable security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_start timestamptz;
begin
 if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_period not in ('daily','weekly','monthly','all_time') then raise exception 'Invalid leaderboard period' using errcode='22023'; end if;
 v_start:=case p_period
  when 'daily' then date_trunc('day',now() at time zone 'Asia/Manila') at time zone 'Asia/Manila'
  when 'weekly' then date_trunc('week',now() at time zone 'Asia/Manila') at time zone 'Asia/Manila'
  when 'monthly' then date_trunc('month',now() at time zone 'Asia/Manila') at time zone 'Asia/Manila'
  else '-infinity'::timestamptz end;
 return query with totals as (
  select p.id,coalesce(nullif(p.nickname,''),nullif(p.username,''),'Player')::text display_name,
   coalesce(sum(te.accepted_taps),0)::bigint taps
  from public.profiles p join public.tap_events te on te.user_id=p.id and te.created_at>=v_start
  where p.account_status='active' group by p.id,p.nickname,p.username
 ), ranked as (
  select row_number() over(order by t.taps desc,t.display_name)::bigint rn,t.id,t.display_name,t.taps from totals t
 )
 select r.rn,r.display_name,r.taps,(r.id=v_user) from ranked r where r.rn<=50 or r.id=v_user order by r.rn;
end; $$;
revoke all on function public.get_leaderboard(text) from public;
grant execute on function public.get_leaderboard(text) to authenticated;

create or replace function public.admin_financial_overview() returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
 if v_user is null or not exists(select 1 from public.admin_roles ar where ar.user_id=v_user and ar.role='admin') then raise exception 'Admin access required' using errcode='42501'; end if;
 select jsonb_build_object(
  'available_wallets',coalesce((select sum(available_balance) from public.wallets),0),
  'pending_withdrawals',coalesce((select sum(pending_withdrawal) from public.wallets),0),
  'user_liability',coalesce((select sum(available_balance+pending_withdrawal) from public.wallets),0),
  'lifetime_earned',coalesce((select sum(lifetime_earned) from public.wallets),0),
  'tap_rewards',coalesce((select sum(amount) from public.transactions where transaction_type='tap_reward' and status='posted'),0),
  'referral_commissions',coalesce((select sum(amount) from public.transactions where transaction_type='referral_commission' and status='posted'),0),
  'login_bonuses',coalesce((select sum(amount) from public.transactions where transaction_type='daily_login_reward' and status='posted'),0),
  'promo_rewards',coalesce((select sum(amount) from public.transactions where transaction_type='promo_code_reward' and status='posted'),0),
  'platform_reserve',coalesce((select balance from public.platform_reserve where id=1),0)
 ) into v_result; return v_result;
end; $$;
revoke all on function public.admin_financial_overview() from public;
grant execute on function public.admin_financial_overview() to authenticated;

create or replace function public.admin_fraud_overview() returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
 if v_user is null or not exists(select 1 from public.admin_roles ar where ar.user_id=v_user and ar.role='admin') then raise exception 'Admin access required' using errcode='42501'; end if;
 select jsonb_build_object(
  'last_24h',(select count(*) from public.fraud_logs where created_at>=now()-interval '24 hours'),
  'last_7d',(select count(*) from public.fraud_logs where created_at>=now()-interval '7 days'),
  'by_type',coalesce((select jsonb_agg(jsonb_build_object('event_type',x.event_type,'total',x.total) order by x.total desc) from (select event_type,count(*)::bigint total from public.fraud_logs where created_at>=now()-interval '7 days' group by event_type) x),'[]'::jsonb),
  'recent',coalesce((select jsonb_agg(jsonb_build_object('event_type',f.event_type,'created_at',f.created_at,'user_id',f.user_id,'details',f.details) order by f.created_at desc) from (select * from public.fraud_logs order by created_at desc limit 30) f),'[]'::jsonb)
 ) into v_result; return v_result;
end; $$;
revoke all on function public.admin_financial_overview() from public;
grant execute on function public.admin_financial_overview() to authenticated;
revoke all on function public.admin_fraud_overview() from public;
grant execute on function public.admin_fraud_overview() to authenticated;
