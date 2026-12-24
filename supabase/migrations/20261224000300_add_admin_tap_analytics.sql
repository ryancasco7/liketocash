create index if not exists tap_events_created_at_idx on public.tap_events (created_at);
create index if not exists tap_events_user_created_at_idx on public.tap_events (user_id, created_at);

create or replace function public.admin_tap_analytics()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null or not exists (
    select 1 from public.admin_roles ar
    where ar.user_id = v_user and ar.role = 'admin'
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  with overall as (
    select coalesce(sum(te.accepted_taps), 0)::bigint as total_taps,
           count(*)::bigint as tap_batches
    from public.tap_events te
  ),
  per_user as (
    select p.id as user_id,
           coalesce(p.username, '') as username,
           coalesce(sum(te.accepted_taps), 0)::bigint as total_taps,
           count(te.id)::bigint as tap_batches
    from public.profiles p
    left join public.tap_events te on te.user_id = p.id
    group by p.id, p.username
  ),
  daily as (
    select (te.created_at at time zone 'Asia/Manila')::date as period,
           sum(te.accepted_taps)::bigint as total_taps
    from public.tap_events te
    where te.created_at >= (date_trunc('day', now() at time zone 'Asia/Manila') - interval '29 days') at time zone 'Asia/Manila'
    group by 1
  ),
  daily_series as (
    select d::date as period
    from generate_series(
      date_trunc('day', now() at time zone 'Asia/Manila') - interval '29 days',
      date_trunc('day', now() at time zone 'Asia/Manila'),
      interval '1 day'
    ) d
  ),
  monthly as (
    select date_trunc('month', te.created_at at time zone 'Asia/Manila')::date as period,
           sum(te.accepted_taps)::bigint as total_taps
    from public.tap_events te
    where te.created_at >= (date_trunc('month', now() at time zone 'Asia/Manila') - interval '11 months') at time zone 'Asia/Manila'
    group by 1
  ),
  monthly_series as (
    select d::date as period
    from generate_series(
      date_trunc('month', now() at time zone 'Asia/Manila') - interval '11 months',
      date_trunc('month', now() at time zone 'Asia/Manila'),
      interval '1 month'
    ) d
  ),
  yearly as (
    select date_trunc('year', te.created_at at time zone 'Asia/Manila')::date as period,
           sum(te.accepted_taps)::bigint as total_taps
    from public.tap_events te
    group by 1
  )
  select jsonb_build_object(
    'overall', (select to_jsonb(o) from overall o),
    'perUser', coalesce((select jsonb_agg(to_jsonb(u) order by u.total_taps desc, u.username) from per_user u), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('period', s.period, 'total_taps', coalesce(d.total_taps,0)) order by s.period) from daily_series s left join daily d using(period)), '[]'::jsonb),
    'monthly', coalesce((select jsonb_agg(jsonb_build_object('period', s.period, 'total_taps', coalesce(m.total_taps,0)) order by s.period) from monthly_series s left join monthly m using(period)), '[]'::jsonb),
    'yearly', coalesce((select jsonb_agg(jsonb_build_object('period', y.period, 'total_taps', y.total_taps) order by y.period) from yearly y), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.admin_tap_analytics() from public, anon, authenticated;
grant execute on function public.admin_tap_analytics() to authenticated;