-- Run with psql against a disposable database after migrations 002 and 003.
begin;
insert into public.mv2_fixtures(fixture_id, division, season, home, away, kickoff, kickoff_known, status)
values ('test-versions', 'SP1', 2026, 'A', 'B', now(), true, 'finished');

do $$
declare
  a jsonb := '[{"fixture_id":"test-versions","status":"finished","home_goals":2,"away_goals":1,"source":"test"}]';
  b jsonb := jsonb_set(a, '{0,home_goals}', '1');
  p jsonb := '[{"fixture_id":"test-versions","status":"postponed","source":"test"}]';
  stale timestamptz := clock_timestamp();
begin
  perform public.mv2_append_results(a, clock_timestamp());
  perform public.mv2_append_results(a, clock_timestamp());
  perform public.mv2_append_results(b, clock_timestamp());
  perform public.mv2_append_results(a, clock_timestamp());
  perform public.mv2_append_results(b, stale);
  perform public.mv2_append_results(p, clock_timestamp());
  perform public.mv2_append_results(p, clock_timestamp());
  perform public.mv2_append_results(a, clock_timestamp());
  perform public.mv2_append_results(jsonb_set(a, '{0,fixture_id}', '"unknown-versions"'), clock_timestamp());
  if (select array_agg(home_goals order by recorded_at, id) from public.mv2_results
      where fixture_id='test-versions') is distinct from array[2,1,2,null,2] then
    raise exception 'Unexpected result history';
  end if;
  if has_function_privilege('anon', 'public.mv2_append_results(jsonb,timestamptz)', 'execute')
      or has_function_privilege('authenticated', 'public.mv2_append_results(jsonb,timestamptz)', 'execute')
      or not has_function_privilege('service_role', 'public.mv2_append_results(jsonb,timestamptz)', 'execute') then
    raise exception 'Unexpected result writer privileges';
  end if;
end;
$$;
rollback;
