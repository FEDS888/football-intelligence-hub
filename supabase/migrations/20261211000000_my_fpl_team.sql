-- "My Team": a signed-in user's FPL team ID and their edited plan (subs, transfers, captain, chip) for one gameweek.
-- One row per user. Row level security: each user can only see and change their own row; anonymous visitors have no access.

create table public.my_fpl_team (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fpl_team_id int not null check (fpl_team_id > 0),
  plan jsonb,
  updated_at timestamptz not null default now()
);

alter table public.my_fpl_team enable row level security;

create policy "my team: read own" on public.my_fpl_team
  for select to authenticated using (auth.uid() = user_id);
create policy "my team: add own" on public.my_fpl_team
  for insert to authenticated with check (auth.uid() = user_id);
create policy "my team: change own" on public.my_fpl_team
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "my team: remove own" on public.my_fpl_team
  for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.my_fpl_team to authenticated;
grant all on public.my_fpl_team to service_role;
