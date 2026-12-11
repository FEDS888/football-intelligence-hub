-- Lets a signed-in user delete their own account from the site ("Delete my account" on /account).
-- Runs with the owner's rights so it can remove the auth user, but only ever the caller's own row (auth.uid()).
-- favorite_teams and my_fpl_team rows go with it (on delete cascade).

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
