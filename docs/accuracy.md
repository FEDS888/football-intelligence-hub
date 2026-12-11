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
