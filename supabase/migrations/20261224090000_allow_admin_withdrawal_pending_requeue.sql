create or replace function public.admin_review_withdrawal(
  p_withdrawal_id uuid,
  p_action text,
  p_admin_note text default null,
  p_payout_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin_id uuid := auth.uid();
  v_withdrawal public.withdrawals%rowtype;
  v_wallet public.wallets%rowtype;
begin
  if v_admin_id is null or not exists (
    select 1 from public.admin_roles where user_id = v_admin_id and role = 'admin'
  ) then raise exception 'Admin access required'; end if;

  if p_action not in ('approve','reject','paid','pending') then
    raise exception 'Invalid withdrawal action';
  end if;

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

  elsif p_action='pending' then
    if v_withdrawal.status not in ('approved','rejected') then raise exception 'Only approved or rejected requests can be moved back to pending'; end if;
    if v_withdrawal.status='rejected' then
      select * into v_wallet from public.wallets where user_id=v_withdrawal.user_id for update;
      if not found then raise exception 'User wallet not found'; end if;
      if v_wallet.available_balance<v_withdrawal.amount then raise exception 'Cannot restore pending status: user no longer has enough available balance'; end if;
      update public.wallets set available_balance=available_balance-v_withdrawal.amount,pending_withdrawal=pending_withdrawal+v_withdrawal.amount,updated_at=now() where user_id=v_withdrawal.user_id;
    end if;
    update public.withdrawals set status='pending',admin_note=nullif(btrim(p_admin_note),''),reviewed_by=v_admin_id,reviewed_at=now(),paid_at=null,payout_reference=null where id=p_withdrawal_id;
  end if;

  return jsonb_build_object('success',true,'withdrawal_id',p_withdrawal_id,'status',case when p_action='approve' then 'approved' else p_action end);
end;
$function$;
