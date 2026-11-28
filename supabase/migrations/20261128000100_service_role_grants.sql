-- The project was created with "grant API access to new tables automatically" OFF, so the service role
-- (used by scripts/snapshot.ts) needs explicit privileges. Idempotent.
grant usage on schema public to service_role;
grant all on public.teams, public.players, public.fixtures, public.match_predictions,
             public.player_predictions, public.player_actuals to service_role;
grant select on public.match_accuracy, public.player_accuracy to service_role;
