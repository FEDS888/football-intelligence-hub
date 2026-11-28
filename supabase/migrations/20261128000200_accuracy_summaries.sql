-- Per-gameweek accuracy summaries read by the public /accuracy page.
create view public.match_accuracy_by_event with (security_invoker = true) as
select season, event, model_version,
  count(*)::int as matches, avg(rps) as rps, avg(log_loss) as log_loss, avg(correct::int) as accuracy
from public.match_accuracy group by season, event, model_version;

create view public.player_accuracy_by_event with (security_invoker = true) as
select season, event, model_version,
  count(*)::int as players, avg(abs_error) as mae,
  sqrt(avg(power(predicted_points - actual_points, 2))) as rmse,
  avg(predicted_points) as avg_predicted, avg(actual_points) as avg_actual
from public.player_accuracy group by season, event, model_version;

grant select on public.match_accuracy_by_event, public.player_accuracy_by_event to anon, authenticated, service_role;
