-- FEDS core schema: league data + every forecast we make, logged BEFORE the match so accuracy can be measured honestly.
-- Plain Postgres: portable to any server later (pg_dump / psql).

create table public.teams (
  season text not null,
  id int not null,
  code int not null,
  name text not null,
  short text not null,
  primary key (season, id)
);

create table public.players (
  season text not null,
  id int not null,
  name text not null,
  full_name text not null,
  team int not null,
  pos smallint not null check (pos between 1 and 4),
  primary key (season, id)
);

create table public.fixtures (
  season text not null,
  id int not null,
  event int,
  kickoff timestamptz,
  home int not null,
  away int not null,
  home_score int,
  away_score int,
  finished boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (season, id)
);
create index fixtures_event_idx on public.fixtures (season, event);

-- One row per fixture and model version. The script only writes while kickoff is in the future,
-- so the stored row is the last forecast made before the match.
create table public.match_predictions (
  season text not null,
  fixture_id int not null,
  model_version text not null,
  made_at timestamptz not null default now(),
  p_home double precision not null,
  p_draw double precision not null,
  p_away double precision not null,
  xg_home double precision not null,
  xg_away double precision not null,
  pred_home_goals smallint not null,
  pred_away_goals smallint not null,
  primary key (season, fixture_id, model_version)
);

create table public.player_predictions (
  season text not null,
  event int not null,
  player_id int not null,
  model_version text not null,
  made_at timestamptz not null default now(),
  predicted_points double precision not null,
  primary key (season, event, player_id, model_version)
);

-- Players who did not play have no row in the live feed: treat a missing row as 0 points.
create table public.player_actuals (
  season text not null,
  event int not null,
  player_id int not null,
  minutes int not null,
  points int not null,
  primary key (season, event, player_id)
);

-- Accuracy views (security_invoker: they obey the caller's row-level security).
create view public.match_accuracy with (security_invoker = true) as
select
  p.season, p.fixture_id, f.event, p.model_version,
  case when f.home_score > f.away_score then 0 when f.home_score = f.away_score then 1 else 2 end as outcome,
  -ln(greatest(case when f.home_score > f.away_score then p.p_home
                    when f.home_score = f.away_score then p.p_draw else p.p_away end, 1e-9)) as log_loss,
  0.5 * (power(p.p_home - (case when f.home_score > f.away_score then 1 else 0 end), 2)
       + power(p.p_home + p.p_draw - (case when f.home_score >= f.away_score then 1 else 0 end), 2)) as rps,
  (case when p.p_home >= p.p_draw and p.p_home >= p.p_away then 0
        when p.p_draw >= p.p_away then 1 else 2 end)
    = (case when f.home_score > f.away_score then 0 when f.home_score = f.away_score then 1 else 2 end) as correct
from public.match_predictions p
join public.fixtures f on f.season = p.season and f.id = p.fixture_id
where f.finished and f.home_score is not null and f.away_score is not null;

create view public.player_accuracy with (security_invoker = true) as
select
  p.season, p.event, p.player_id, p.model_version, p.predicted_points,
  coalesce(a.points, 0) as actual_points,
  abs(p.predicted_points - coalesce(a.points, 0)) as abs_error
from public.player_predictions p
join public.fixtures f on f.season = p.season and f.event = p.event
left join public.player_actuals a on a.season = p.season and a.event = p.event and a.player_id = p.player_id
group by p.season, p.event, p.player_id, p.model_version, p.predicted_points, a.points
having bool_and(f.finished);

-- Public read, writes only through the service key (which bypasses RLS).
do $$
declare t text;
begin
  foreach t in array array['teams','players','fixtures','match_predictions','player_predictions','player_actuals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;
grant select on public.match_accuracy, public.player_accuracy to anon, authenticated;
