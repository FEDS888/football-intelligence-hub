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
Bookmakers still sit around 0.19-0.20 RPS, so there is headroom we cannot reach with results alone.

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

Caveats: the backtest uses xG from the dataset for player stats but FPL's own `xP` is not beaten (it knows lineups and
injuries). 2022-23 xG is incomplete in the source, so it was not used.
