create or replace function public.get_my_daily_tap_count()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_day_start timestamptz;
  v_total bigint;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  v_day_start := (
    date_trunc('day', now() at time zone 'Asia/Manila')
    at time zone 'Asia/Manila'
  );

  select coalesce(sum(e.accepted_taps), 0)::bigint
    into v_total
    from public.tap_events e
   where e.user_id = v_user
     and e.created_at >= v_day_start
     and e.created_at < v_day_start + interval '1 day';

  return v_total;
end;
$$;

revoke execute on function public.get_my_daily_tap_count() from public, anon;
grant execute on function public.get_my_daily_tap_count() to authenticated;
