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
same model with less certain inputs. Live forecasts are logged as `poisson-xg-v3` (team news + FPL prices + European congestion) next to `poisson-xg-v2`.

Tested again and still not used (no held-out gain, `scripts/backtest.ts hl` / `rest`):
- Recency weighting (half-life 60-365 days): never better than equal weights; the season prior already handles early form.
- Rest days between Premier League matches: tiny effect in the wrong direction (midweek European games, the usual cause
  of short rest, are not in the FPL data).
Not modelled for lack of free data: manager changes, referees, weather, match importance.

### Update: squad value from FPL prices + market yardstick (December 2026)
FPL prices are a second, independent view of squad quality. Home xG is multiplied (away xG divided) by
(home XI price / away XI price)^b (`PRICE` in `src/lib/match-context.ts`): with the announced XI b = 0.7 in GW1-10 and
0.3 after; before lineups the 11 best-paid available players (1 GK + 10 outfield) with b = 0.6 / 0.1.
Exponents chosen leave-one-season-out (each season scored with values picked on the other two):
RPS 0.1995 → 0.1976, log loss 0.9794 → 0.9724 (announced XI); 0.1986 / 0.9757 before lineups.

Yardstick: betting-market implied probabilities (football-data.co.uk historical files, overround removed). Used only to
measure ourselves — never shown on the site, never a model input. `scripts/backtest-odds.py` + `scripts/backtest-bench.ts`.

| 2023-24 → 2025-26, 1,140 matches | RPS | log loss | right result |
|---|---|---|---|
| FEDS team ratings only | 0.2000 | 0.9808 | 53.5% |
| + team news (real XI) | 0.1995 | 0.9794 | 54.3% |
| + FPL prices, before lineups | 0.1978 | 0.9733 | 54.1% |
| + FPL prices, announced XI | 0.1973 | 0.9713 | 54.3% |
| market, opening odds | 0.1955 | 0.9650 | 54.2% |
| market, closing odds (sharpest) | 0.1940 | 0.9603 | 54.6% |

In GW1-10 FEDS is now level with the closing market (RPS 0.1873 vs 0.1875); the remaining gap is mid/late season.
Also tested, no out-of-sample gain: two-season fits with recency weighting (half-life 120-540 days), blending with a
club Elo, and an ordered-logit stack/recalibration of all features. Market values from Transfermarkt were not used
(its terms forbid scraping).

### Update: European fixture congestion (December 2026)
European matches of Premier League clubs (Champions League, Europa League, Conference League) now feed the model
(`FATIGUE` in `src/lib/match-context.ts`; live from ESPN in `src/lib/europe.functions.ts`). A side that played in Europe
up to 4 days before has its xG × e^-0.12 (≈ −11%); a side with a European match up to 4 days after, × e^-0.06 (rotation).
Backtest data: openfootball/champions-league (CC0, `scripts/backtest-europe.py`); 2025-26 has Champions League only.
Chosen leave-one-season-out on top of team news + prices: RPS 0.1973 → 0.1967, log loss 0.9713 → 0.9699, right result
54.3% → 54.5% (better RPS and log loss in every season; on the 255 matches with a nearby European game RPS 0.2052 → 0.2032).
Opponent effects and plain rest-day differences added nothing. Domestic cups are not included (no free data source yet).
The market (closing odds) is still ahead mid/late season: RPS 0.2004 vs 0.1963 in GW11-38.

### Update: headline score (December 2026)
The predicted score used to be each side's xG rounded, which gave 2-1 / 1-1 / 1-2 for ~90% of matches and disagreed with the
probability bar's favourite in half of them. It is now the likeliest scoreline among those with the likeliest result
(`outcomeFromXg`). 2023-26: spread 1-0 31%, 0-1 20%, 2-1 19%, 1-2 13%, 2-0 12% (actual results are far more varied);
exact score 10.1% → 9.8%, result agreeing with the outcome 50.0% → 54.5%. The match window also lists the three likeliest
scores, P(3+ goals) and P(both teams score). A draw is rarely the single likeliest result, so the headline is rarely a draw;
the draw chance is on the bar and in the top scores.

### Update: other leagues and the Nations League (December 2026)
**Headline score everywhere**: the Elo-based predictions (other leagues, Nations League) used the single likeliest
scoreline, which is 1-1 or 1-0 almost every time; they now use the likeliest scoreline with the likeliest result, plus the
three likeliest scores, P(3+ goals) and P(both teams score), as for the Premier League.

**LaLiga, Serie A, Bundesliga, Ligue 1** (`src/lib/league-model.ts`): 50/50 blend of a club Elo (k 20, home edge 50) and
the Poisson attack/defence model fitted on the last seasons with a 365-day recency half-life, refitted weekly.
Backtest on openfootball results (CC0; 2022-23 → 2025-26, 5,551 matches; blend picked leave-one-season-out):

| | RPS | log loss | right result |
|---|---|---|---|
| old: Elo k 12, home edge 30 | 0.2019 | 0.9952 | 52.4% |
| new blend | 0.2006 | 0.9903 | 52.5% |

Better in every season; by league LaLiga 0.2001 → 0.1978, Bundesliga 0.2038 → 0.2020, Serie A and Ligue 1 about level.
European fixture congestion was tested on these leagues too (European results mapped from openfootball) and did not help
(leave-one-season-out picked no effect), so it is Premier League only. The Saudi league has no backtest data and keeps
the old Elo. `buildRatings` now runs over dense arrays (same results, ~2× faster) and league results are cached 2 minutes.
