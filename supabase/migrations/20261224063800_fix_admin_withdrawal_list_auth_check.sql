create or replace function public.admin_list_withdrawals(p_admin_id uuid)
returns table(id uuid,user_id uuid,amount numeric,payout_method text,account_name text,gcash_number text,status text,admin_note text,payout_reference text,requested_at timestamptz,reviewed_at timestamptz,paid_at timestamptz)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is distinct from p_admin_id or not exists(select 1 from public.admin_roles ar where ar.user_id=p_admin_id and ar.role='admin') then raise exception 'Admin access required'; end if;
 return query select w.id,w.user_id,w.amount,w.payout_method,w.account_name,coalesce(v.decrypted_secret,'') as gcash_number,w.status,w.admin_note,w.payout_reference,w.requested_at,w.reviewed_at,w.paid_at
 from public.withdrawals w left join vault.decrypted_secrets v on v.id::text=w.account_number_encrypted order by w.requested_at desc limit 100;
end; $$;