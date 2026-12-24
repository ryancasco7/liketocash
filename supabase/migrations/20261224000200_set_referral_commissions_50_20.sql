-- Reduce referral commissions to 50% (Level 1) and 20% (Level 2).
-- The remaining 30% of each tap reward is credited to the platform reserve.
update public.app_settings set value = '0.50'::jsonb where key = 'referral_level_1_rate';
update public.app_settings set value = '0.20'::jsonb where key = 'referral_level_2_rate';

do $migration$
declare
  v_definition text;
  v_old text := 'v_reward := round(p_taps * v_reward_per_tap,8);';
  v_new text := 'v_reward := round(p_taps * v_reward_per_tap,8);
  v_reserve_amount := round(v_reward * greatest(0, 1 - v_l1_rate - v_l2_rate),8);';
begin
  v_definition := pg_get_functiondef('public.record_taps(uuid,uuid,integer)'::regprocedure);
  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate expected reward calculation in record_taps';
  end if;
  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$migration$;
