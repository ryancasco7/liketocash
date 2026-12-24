alter table public.withdrawals add column if not exists payout_reference text;
create index if not exists withdrawals_user_requested_idx on public.withdrawals(user_id, requested_at desc);
create index if not exists withdrawals_status_requested_idx on public.withdrawals(status, requested_at);

create or replace function public.request_gcash_withdrawal(p_amount numeric,p_account_name text,p_gcash_number text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_user_id uuid:=auth.uid(); v_amount numeric(12,2); v_name text:=btrim(coalesce(p_account_name,'')); v_number text:=regexp_replace(coalesce(p_gcash_number,''),'[^0-9+]','','g'); v_secret_id uuid; v_withdrawal_id uuid:=gen_random_uuid(); v_wallet public.wallets%rowtype;
begin
 if v_user_id is null then raise exception 'Authentication required'; end if;
 if p_amount is null or p_amount<>round(p_amount,2) then raise exception 'Enter an amount with up to 2 decimal places'; end if;
 v_amount:=p_amount;
 if v_amount<100 then raise exception 'Minimum withdrawal is ₱100'; end if;
 if v_amount>100000 then raise exception 'Maximum withdrawal per request is ₱100,000'; end if;
 if length(v_name)<2 or length(v_name)>100 then raise exception 'Enter the GCash account holder name'; end if;
 if v_number like '+639%' then v_number:='0'||substr(v_number,4); end if;
 if v_number !~ '^09[0-9]{9}$' then raise exception 'Enter a valid 11-digit Philippine GCash mobile number'; end if;
 select * into v_wallet from public.wallets where user_id=v_user_id for update;
 if not found then raise exception 'Wallet not found'; end if;
 if exists(select 1 from public.withdrawals where user_id=v_user_id and status in ('pending','approved')) then raise exception 'You already have a withdrawal request being processed'; end if;
 if v_wallet.available_balance<v_amount then raise exception 'Insufficient available balance'; end if;
 v_secret_id:=vault.create_secret(v_number,'withdrawal_gcash_'||v_withdrawal_id::text,'Encrypted GCash number for withdrawal '||v_withdrawal_id::text,null);
 update public.wallets set available_balance=available_balance-v_amount,pending_withdrawal=pending_withdrawal+v_amount,updated_at=now() where user_id=v_user_id;
 insert into public.withdrawals(id,user_id,amount,payout_method,account_name,account_number_encrypted,status)
 values(v_withdrawal_id,v_user_id,v_amount,'GCash',v_name,v_secret_id::text,'pending');
 insert into public.transactions(user_id,transaction_type,amount,status,description)
 values(v_user_id,'withdrawal_hold',-v_amount,'posted','GCash withdrawal request held for admin review');
 return jsonb_build_object('success',true,'withdrawal_id',v_withdrawal_id,'amount',v_amount,'status','pending');
end; $$;

create or replace function public.admin_review_withdrawal(p_withdrawal_id uuid,p_action text,p_admin_note text default null,p_payout_reference text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_admin_id uuid:=auth.uid(); v_withdrawal public.withdrawals%rowtype;
begin
 if v_admin_id is null or not exists(select 1 from public.admin_roles where user_id=v_admin_id and role='admin') then raise exception 'Admin access required'; end if;
 if p_action not in ('approve','reject','paid') then raise exception 'Invalid withdrawal action'; end if;
 select * into v_withdrawal from public.withdrawals where id=p_withdrawal_id for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if p_action='approve' then
  if v_withdrawal.status<>'pending' then raise exception 'Only pending requests can be approved'; end if;
  update public.withdrawals set status='approved',admin_note=nullif(btrim(p_admin_note),''),reviewed_by=v_admin_id,reviewed_at=now() where id=p_withdrawal_id;
 elsif p_action='reject' then
  if v_withdrawal.status not in ('pending','approved') then raise exception 'This request can no longer be rejected'; end if;
  update public.wallets set available_balance=available_balance+v_withdrawal.amount,pending_withdrawal=greatest(0,pending_withdrawal-v_withdrawal.amount),updated_at=now() where user_id=v_withdrawal.user_id;
  update public.withdrawals set status='rejected',admin_note=nullif(btrim(p_admin_note),''),reviewed_by=v_admin_id,reviewed_at=now() where id=p_withdrawal_id;
  insert into public.transactions(user_id,transaction_type,amount,status,description) values(v_withdrawal.user_id,'withdrawal_release',v_withdrawal.amount,'posted','Rejected GCash withdrawal; held funds returned');
 elsif p_action='paid' then
  if v_withdrawal.status<>'approved' then raise exception 'Only approved requests can be marked paid'; end if;
  if nullif(btrim(p_payout_reference),'') is null then raise exception 'Enter the GCash transaction reference before marking paid'; end if;
  update public.wallets set pending_withdrawal=greatest(0,pending_withdrawal-v_withdrawal.amount),updated_at=now() where user_id=v_withdrawal.user_id;
  update public.withdrawals set status='paid',payout_reference=btrim(p_payout_reference),admin_note=nullif(btrim(p_admin_note),''),reviewed_by=v_admin_id,reviewed_at=now(),paid_at=now() where id=p_withdrawal_id;
  insert into public.transactions(user_id,transaction_type,amount,status,description) values(v_withdrawal.user_id,'withdrawal_paid',-v_withdrawal.amount,'posted','GCash withdrawal paid manually; reference: '||btrim(p_payout_reference));
 end if;
 return jsonb_build_object('success',true,'withdrawal_id',p_withdrawal_id,'status',case when p_action='paid' then 'paid' else p_action||'d' end);
end; $$;

create or replace function public.admin_list_withdrawals(p_admin_id uuid)
returns table(id uuid,user_id uuid,amount numeric,payout_method text,account_name text,gcash_number text,status text,admin_note text,payout_reference text,requested_at timestamptz,reviewed_at timestamptz,paid_at timestamptz)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is distinct from p_admin_id or not exists(select 1 from public.admin_roles ar where ar.user_id=p_admin_id and ar.role='admin') then raise exception 'Admin access required'; end if;
 return query select w.id,w.user_id,w.amount,w.payout_method,w.account_name,coalesce(v.decrypted_secret,'') as gcash_number,w.status,w.admin_note,w.payout_reference,w.requested_at,w.reviewed_at,w.paid_at
 from public.withdrawals w left join vault.decrypted_secrets v on v.id::text=w.account_number_encrypted order by w.requested_at desc limit 100;
end; $$;

revoke all on function public.request_gcash_withdrawal(numeric,text,text) from public,anon;
grant execute on function public.request_gcash_withdrawal(numeric,text,text) to authenticated;
revoke all on function public.admin_review_withdrawal(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_withdrawal(uuid,text,text,text) to authenticated;
revoke all on function public.admin_list_withdrawals(uuid) from public,anon;
grant execute on function public.admin_list_withdrawals(uuid) to authenticated;
