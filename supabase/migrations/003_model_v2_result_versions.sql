-- A correction may restore an earlier score. Only adjacent observations are duplicates.
-- Apply after 002_model_v2_shadow.sql, once the compatible shadow writer has been deployed.
alter table public.mv2_results
  drop constraint mv2_results_fixture_id_status_home_goals_away_goals_key;

-- Lock each register entry before reading the latest result. A concurrent run which
-- started before that version was written cannot overwrite it with stale data.
create function public.mv2_append_results(observations jsonb, run_started_at timestamptz)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  item record;
  previous public.mv2_results%rowtype;
  appended integer := 0;
begin
  for item in
    select * from jsonb_to_recordset(observations)
      as r(fixture_id text, status text, home_goals integer, away_goals integer, source text)
    order by r.fixture_id
  loop
    -- Historical rechecks may encounter fixtures from before the register existed.
    perform 1 from public.mv2_fixtures where fixture_id = item.fixture_id for update;
    if not found then continue; end if;
    select * into previous from public.mv2_results
      where fixture_id = item.fixture_id order by recorded_at desc, id desc limit 1;
    if found and (
      previous.recorded_at > run_started_at or
      (previous.status, previous.home_goals, previous.away_goals)
        is not distinct from (item.status, item.home_goals, item.away_goals)
    ) then continue; end if;

    insert into public.mv2_results(fixture_id, status, home_goals, away_goals, source, recorded_at)
      values(item.fixture_id, item.status, item.home_goals, item.away_goals, item.source, clock_timestamp());
    appended := appended + 1;
  end loop;
  return appended;
end;
$$;
revoke all on function public.mv2_append_results(jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.mv2_append_results(jsonb, timestamptz) to service_role;
