# Database (Supabase, owned by the team)

- Schema: `supabase/migrations/*.sql` (plain Postgres). With the Supabase GitHub integration on, merging to `main` applies new migrations.
- `scripts/snapshot.ts` copies FPL data into the tables and logs each gameweek's forecasts *before* kickoff.
  Run locally: `npx tsx --env-file=.env scripts/snapshot.ts` (add `--dry` to test without writing).
  Scheduled: `.github/workflows/snapshot.yml` every 6 hours; needs repo secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- Accuracy: `select model_version, avg(rps), avg(log_loss), avg(correct::int) from match_accuracy group by 1;`
  and `select model_version, avg(abs_error) from player_accuracy group by 1;`
- Never commit the service-role key. Only `SUPABASE_URL` and the publishable key may ever reach the browser.
