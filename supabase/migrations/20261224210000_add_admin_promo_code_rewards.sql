create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[0-9]{6}$'),
  tap_value integer not null check (tap_value between 10000 and 1000000),
  max_redemptions integer not null check (max_redemptions > 0),
  redemption_count integer not null default 0 check (redemption_count >= 0 and redemption_count <= max_redemptions),
  duration_hours integer not null check (duration_hours between 1 and 8760),
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  is_active boolean not null default true
);
create table if not exists public.promo_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_codes(id),
  user_id uuid not null references auth.users(id),
  taps_awarded integer not null,
  reward_amount numeric(14,6) not null,
  redeemed_at timestamptz not null default now(),
  unique (promo_code_id,user_id)
);
alter table public.promo_codes enable row level security;
alter table public.promo_code_redemptions enable row level security;
revoke all on public.promo_codes from anon, authenticated;
revoke all on public.promo_code_redemptions from anon, authenticated;
create or replace function public.admin_create_promo_code(p_tap_value integer,p_slots integer,p_duration_hours integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := auth.uid(); v_code text; v_id uuid; v_attempt integer := 0; v_expiry timestamptz;
begin
 if v_admin is null or not exists(select 1 from public.admin_roles where user_id=v_admin and role='admin') then raise exception 'Admin access required'; end if;
 if p_tap_value < 10000 or p_tap_value > 1000000 then raise exception 'Tap value must be from 10,000 to 1,000,000'; end if;
 if p_slots < 1 or p_slots > 100000 then raise exception 'Slots must be between 1 and 100,000'; end if;
 if p_duration_hours < 1 or p_duration_hours > 8760 then raise exception 'Duration must be between 1 hour and 365 days'; end if;
 loop
  v_code := lpad(floor(random()*1000000)::int::text,6,'0');
  begin
   v_expiry := now()+make_interval(hours=>p_duration_hours);
   insert into public.promo_codes(code,tap_value,max_redemptions,duration_hours,expires_at,created_by)
   values(v_code,p_tap_value,p_slots,p_duration_hours,v_expiry,v_admin)
   returning id into v_id;
   exit;
  exception when unique_violation then
   v_attempt := v_attempt+1;
   if v_attempt >= 20 then raise exception 'Could not generate a unique code. Please try again.'; end if;
  end;
 end loop;
 return jsonb_build_object('id',v_id,'code',v_code,'tap_value',p_tap_value,'slots',p_slots,'duration_hours',p_duration_hours,'expires_at',v_expiry);
end; $$;
create or replace function public.admin_list_promo_codes()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := auth.uid(); v_rows jsonb;
begin
 if v_admin is null or not exists(select 1 from public.admin_roles where user_id=v_admin and role='admin') then raise exception 'Admin access required'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into v_rows
 from (select id,code,tap_value,max_redemptions,redemption_count,duration_hours,expires_at,is_active,created_at from public.promo_codes order by created_at desc limit 100) x;
 return v_rows;
end; $$;
create or replace function public.redeem_promo_code(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_promo public.promo_codes%rowtype; v_reward numeric(14,6);
begin
 if v_user is null then raise exception 'Please sign in to redeem a code'; end if;
 if p_code is null or p_code !~ '^[0-9]{6}$' then raise exception 'Enter a valid 6-digit code'; end if;
 select * into v_promo from public.promo_codes where code=p_code for update;
 if not found or not v_promo.is_active then raise exception 'Code not found or inactive'; end if;
 if now() >= v_promo.expires_at then raise exception 'This code has expired'; end if;
 if v_promo.redemption_count >= v_promo.max_redemptions then raise exception 'All code slots have been used'; end if;
 if exists(select 1 from public.promo_code_redemptions where promo_code_id=v_promo.id and user_id=v_user) then raise exception 'You have already redeemed this code'; end if;
 v_reward := round(v_promo.tap_value * 0.0001,6);
 insert into public.promo_code_redemptions(promo_code_id,user_id,taps_awarded,reward_amount) values(v_promo.id,v_user,v_promo.tap_value,v_reward);
 update public.promo_codes set redemption_count=redemption_count+1 where id=v_promo.id;
 insert into public.wallets(user_id,available_balance,lifetime_earned,updated_at)
 values(v_user,v_reward,v_reward,now())
 on conflict(user_id) do update set available_balance=public.wallets.available_balance+excluded.available_balance,lifetime_earned=public.wallets.lifetime_earned+excluded.lifetime_earned,updated_at=now();
 insert into public.transactions(user_id,transaction_type,amount,status,description)
 values(v_user,'promo_code_reward',v_reward,'posted','Redeemed promo code for '||v_promo.tap_value::text||' bonus taps');
 return jsonb_build_object('success',true,'taps_awarded',v_promo.tap_value,'reward_amount',v_reward);
end; $$;
revoke all on function public.admin_create_promo_code(integer,integer,integer) from public, anon, authenticated;
revoke all on function public.admin_list_promo_codes() from public, anon, authenticated;
revoke all on function public.redeem_promo_code(text) from public, anon;
grant execute on function public.admin_create_promo_code(integer,integer,integer) to authenticated;
grant execute on function public.admin_list_promo_codes() to authenticated;
grant execute on function public.redeem_promo_code(text) to authenticated;

alter table public.transactions drop constraint if exists transactions_transaction_type_check;
alter table public.transactions add constraint transactions_transaction_type_check
check (transaction_type = any (array['tap_reward','referral_commission','daily_login_reward','withdrawal_hold','withdrawal_release','withdrawal_paid','admin_adjustment','promo_code_reward']));
