-- Optional user accounts: a signed-in user can star Premier League teams.
-- Teams are stored by their stable club `code` (the same code the badges use), so favorites survive new seasons.
-- Row level security: each user can only see and change their own rows. Anonymous visitors have no access at all.

create table public.favorite_teams (
  user_id uuid not null references auth.users (id) on delete cascade,
  team_code int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, team_code)
);

alter table public.favorite_teams enable row level security;

create policy "favorites: read own" on public.favorite_teams
  for select to authenticated using (auth.uid() = user_id);
create policy "favorites: add own" on public.favorite_teams
  for insert to authenticated with check (auth.uid() = user_id);
create policy "favorites: remove own" on public.favorite_teams
  for delete to authenticated using (auth.uid() = user_id);

grant select, insert, delete on public.favorite_teams to authenticated;
grant all on public.favorite_teams to service_role;
