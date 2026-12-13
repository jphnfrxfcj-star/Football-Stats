-- Model 2.0 · parallelle registratie (taak 3).
-- Apply using the Supabase SQL editor or `supabase db push` after 001_initial.sql.
-- Only the server (service role) writes. Predictions, prices and results are append-only.

create table mv2_fixtures (
  fixture_id text primary key,
  division text not null,
  season integer not null,
  home text not null,
  away text not null,
  kickoff timestamptz not null,
  kickoff_known boolean not null,
  status text not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index mv2_fixtures_kickoff_idx on mv2_fixtures(kickoff);

-- Every change of kickoff or status is kept; the register itself only shows the latest view.
create table mv2_fixture_revisions (
  id bigint generated always as identity primary key,
  fixture_id text not null references mv2_fixtures(fixture_id),
  observed_at timestamptz not null default now(),
  kickoff timestamptz not null,
  kickoff_known boolean not null,
  status text not null
);
create index mv2_fixture_revisions_fixture_idx on mv2_fixture_revisions(fixture_id, observed_at);

create or replace function mv2_record_revision() returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op = 'INSERT'
     or new.kickoff is distinct from old.kickoff
     or new.kickoff_known is distinct from old.kickoff_known
     or new.status is distinct from old.status then
    insert into mv2_fixture_revisions(fixture_id, kickoff, kickoff_known, status)
    values (new.fixture_id, new.kickoff, new.kickoff_known, new.status);
  end if;
  return new;
end; $$;
create trigger mv2_fixtures_revision after insert or update on mv2_fixtures
  for each row execute function mv2_record_revision();

-- One registration per fixture and market: the first valid one wins and never changes.
create table mv2_predictions (
  fixture_id text not null references mv2_fixtures(fixture_id),
  market text not null check (market in ('btts', 'over25')),
  registered_at timestamptz not null,
  kickoff_at_registration timestamptz not null,
  model_hash text not null,
  input_hash text not null,
  history_until date,
  league double precision,
  weighted double precision,
  poisson double precision,
  existing double precision,
  m1 double precision,
  m1_variant text,
  missing jsonb not null default '[]'::jsonb,
  abstain_reason text,
  features jsonb not null,
  primary key (fixture_id, market),
  check (league is null or (league >= 0 and league <= 1)),
  check (existing is null or (existing >= 0 and existing <= 1)),
  check (m1 is null or (m1 >= 0 and m1 <= 1))
);

create table mv2_prices (
  id bigint generated always as identity primary key,
  fixture_id text not null references mv2_fixtures(fixture_id),
  market text not null,
  bookmaker text not null,
  decimal_odds double precision not null check (decimal_odds > 1),
  observed_at timestamptz not null,
  quoted_at timestamptz,
  event_id text,
  outcome_id text,
  unique (fixture_id, market, bookmaker, observed_at)
);

-- Results are versions: a correction adds a row and leaves the original intact.
create table mv2_results (
  id bigint generated always as identity primary key,
  fixture_id text not null references mv2_fixtures(fixture_id),
  status text not null,
  home_goals integer,
  away_goals integer,
  source text not null,
  recorded_at timestamptz not null default now(),
  unique nulls not distinct (fixture_id, status, home_goals, away_goals)
);
create index mv2_results_fixture_idx on mv2_results(fixture_id, recorded_at desc);

create table mv2_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  ok boolean not null,
  report jsonb not null
);
create index mv2_runs_started_idx on mv2_runs(started_at desc);

create or replace function mv2_append_only() returns trigger language plpgsql set search_path=public as $$
begin
  raise exception 'Model 2.0 registraties zijn onveranderlijk (%)', tg_table_name;
end; $$;
do $$ declare t text; begin
  foreach t in array array['mv2_predictions','mv2_prices','mv2_results','mv2_fixture_revisions'] loop
    execute format('create trigger %I before update or delete on %I for each row execute function mv2_append_only()', t || '_append_only', t);
  end loop;
  foreach t in array array['mv2_fixtures','mv2_fixture_revisions','mv2_predictions','mv2_prices','mv2_results','mv2_runs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from anon, authenticated', t);
  end loop;
end $$;
revoke all on function mv2_record_revision() from public, anon, authenticated;
revoke all on function mv2_append_only() from public, anon, authenticated;
