# Forecast accuracy — how it was measured

Walk-forward backtest on the public vaastav/Fantasy-Premier-League dataset (MIT): every match/gameweek is predicted using
only data from before it. Weights were tuned on 2020-23 (matches) and fitted leave-one-season-out on 2023-26 (fantasy),
so the numbers below are on seasons the model did not train on.

## Match results (1,140 matches, 2023-24 → 2025-26)
| | before | now |
|---|---|---|
| RPS (lower is better) | 0.2151 | 0.2026 |
| log loss | 1.0281 | 0.9881 |
| accuracy | 49.7% | 52.1% |

Most of the gain is early in the season (RPS GW1-8: 0.2278 → 0.1943) because teams now start from last season's strength
(`src/lib/priors.ts`, regenerate each summer with `scripts/build-priors.py`). Promoted teams start weaker than average.
Tried and rejected (no held-out gain): time decay, Dixon-Coles draw correction, home-advantage tuning.

### Update: ratings on goals + xG (December 2026)
Ratings are now fitted on `0.4 × goals + 0.6 × xG` per team per match (xG = players' FPL expected goals summed by side;
the season prior is built the same way). The weight was chosen on 2023-24 only and then checked on 2024-25 and 2025-26:

| held-out (760 matches) | goals only | goals + xG |
|---|---|---|
| RPS | 0.2067 | 0.2037 |
| log loss | 1.0099 | 1.0018 |
| accuracy | 50.3% | 51.7% |

Better in both held-out seasons. Over all three seasons: RPS 0.2026 → 0.1998 (some of that is in-sample for 2023-24).
Live, team xG comes from the gameweek live data (`teamXgByFixture`); if FPL is unavailable the model falls back to goals.
Forecasts logged by the snapshot job are tagged `poisson-xg-v2`.
Football is noisy: even a good model gets about half of matches right, so treat outputs as probabilities, not certainties.

## Fantasy points (49.5k player-gameweeks, GW5+, 2023-24 → 2025-26)
| | old formula | calibrated |
|---|---|---|
| RMSE | 2.60 | 2.41 |
| MAE | 1.93 | 1.50 |
| rank correlation | 0.49 | 0.61 |
| best-15 players' actual pts | 71 | 76 |

Better on all three seasons. The gain comes from recent minutes (last 3 gameweeks): the old formula assumed a player
always plays. Injury/suspension flags (status, chance) are still applied on top; the backtest data has no historical flags,
so that part is untested.

Caveat: FPL's own `xP` still ranks players better than we do (it knows lineups and injuries), so use ours alongside it, not instead of it.

### Update: team news — injuries, suspensions and official lineups (December 2026)
The team ratings assume each side's usual full-strength XI. Forecasts for the coming round are now adjusted for team news
(`src/lib/match-context.ts`): before the lineups are out, players FPL flags as out/doubtful are removed (doubtful ones
count by their chance of playing); once ESPN publishes the starting XIs (~1 hour before kick-off,
`src/lib/lineups.functions.ts`), the announced XI is used. The size of the change comes from the What-if lineup model,
scaled by `WHATIF.lineupWeight = 0.5` (the full effect overreacts).

Walk-forward check with each match's real starting XI (`scripts/backtest.ts lineup`), weight chosen on 2023-24:

| | no team news | with starting XI |
|---|---|---|
| 2023-24 (tuning) RPS / log loss / right result | 0.1925 / 0.9387 / 57.1% | 0.1921 / 0.9375 / 57.6% |
| 2024-25 | 0.1974 / 0.9711 / 53.9% | 0.1967 / 0.9695 / 55.8% |
| 2025-26 | 0.2099 / 1.0325 / 49.5% | 0.2096 / 1.0313 / 49.5% |
| held-out 2024-26 (760 matches) | 0.2037 / 1.0018 / 51.7% | 0.2032 / 1.0004 / 52.6% |

The dataset has no historical injury flags, so the pre-lineup (flags only) path is not backtested on its own; it uses the
same model with less certain inputs. Live forecasts are logged as `poisson-xg-v3-news` next to `poisson-xg-v2`.

Tested again and still not used (no held-out gain, `scripts/backtest.ts hl` / `rest`):
- Recency weighting (half-life 60-365 days): never better than equal weights; the season prior already handles early form.
- Rest days between Premier League matches: tiny effect in the wrong direction (midweek European games, the usual cause
  of short rest, are not in the FPL data).
Not modelled for lack of free data: manager changes, referees, weather, match importance.
