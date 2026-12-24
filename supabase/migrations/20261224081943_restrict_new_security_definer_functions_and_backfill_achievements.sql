
revoke all on function public.admin_financial_overview() from public,anon;
revoke all on function public.admin_fraud_overview() from public,anon;
grant execute on function public.admin_financial_overview() to authenticated;
grant execute on function public.admin_fraud_overview() to authenticated;
revoke all on function public.get_leaderboard(text) from public,anon;
grant execute on function public.get_leaderboard(text) to authenticated;
revoke all on function public.award_tap_achievements() from public,anon,authenticated;
revoke all on function public.notify_transaction_event() from public,anon,authenticated;
revoke all on function public.notify_withdrawal_status() from public,anon,authenticated;
insert into public.user_achievements(user_id,achievement_id)
select totals.user_id,a.id from (select user_id,sum(accepted_taps)::bigint total from public.tap_events group by user_id) totals
join public.achievements a on a.tap_threshold<=totals.total
on conflict(user_id,achievement_id) do nothing;
