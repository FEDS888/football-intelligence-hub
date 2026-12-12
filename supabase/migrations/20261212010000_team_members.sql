-- FEDS team members: people who can open the private Studio page (/studio) to pick what to post on social media.
-- Each signed-in user can only check whether they themselves are on the list; nobody can read the whole list from the site.
-- Add a member (run in the Supabase SQL editor, after they have created an account on the site):
--   insert into public.team_members (user_id) select id from auth.users where email = 'name@example.com';

create table public.team_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.team_members enable row level security;

create policy "team: read own membership" on public.team_members
  for select to authenticated using (auth.uid() = user_id);

grant select on public.team_members to authenticated;
grant all on public.team_members to service_role;
