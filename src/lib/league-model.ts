// Match model for the ESPN domestic leagues (LaLiga, Serie A, Bundesliga, Ligue 1): an even blend of a club Elo and a
// Poisson attack/defence model fitted on the last seasons with a one-year recency half-life. Pure; see league-model.test.ts.
// Backtest (openfootball, CC0; 2022-23 .. 2025-26, 5,551 matches, blend chosen leave-one-season-out):
// RPS 0.2019 -> 0.2006, log loss 0.9952 -> 0.9903 against the old Elo alone. European fixture congestion was tested
// here too and did not help. See docs/accuracy.md.
import { buildRatings, outcomeFromXg, predictMatch, scoreWithResult } from "./predict";
import { pickOf, runElo, type EloMatch, type EloResult, type Prediction } from "./nations-elo";
import type { Fixture } from "./types";

export const LEAGUE_MODEL = {
  elo: { k: 20, homeAdv: 50, seed: 1450 },
  halfLifeDays: 365,
  eloWeight: 0.5,
} as const;

/** Monday 00:00 UTC of the week of `iso` (predictions are refitted once a week, before that week's matches). */
const weekStart = (iso: string) => {
  const d = new Date(iso);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.getTime();
};

/**
 * Blended predictions for `targets` (match ids), each made only from matches finished before its week started.
 * Returns the Elo result too (ratings for display) with `predictions` replaced by the blend for the targets.
 */
export function blendedLeague(matches: EloMatch[], targets: Set<string>): EloResult {
  const elo = runElo(matches, "9999", LEAGUE_MODEL.elo);
  const num = new Map<string, number>();
  const nid = (id: string) => { if (!num.has(id)) num.set(id, num.size + 1); return num.get(id)!; };
  const fx: (Fixture & { t: number })[] = matches
    .filter((m) => m.hg != null && m.ag != null)
    .map((m, i) => ({ id: i, event: null, kickoff: m.date, home: nid(m.homeId), away: nid(m.awayId), hs: m.hg, as: m.ag, finished: true, started: true, minutes: 90, hDiff: 0, aDiff: 0, t: Date.parse(m.date) }));
  const byWeek = new Map<number, EloMatch[]>();
  for (const m of matches) if (targets.has(m.id)) { const w = weekStart(m.date); (byWeek.get(w) ?? byWeek.set(w, []).get(w)!).push(m); }
  const predictions = new Map(elo.predictions);
  for (const [w, list] of byWeek) {
    const past = fx.filter((f) => f.t < w);
    if (past.length < 50) continue; // not enough history: keep Elo alone
    const model = buildRatings(past, undefined, {}, 1.2, { halfLifeDays: LEAGUE_MODEL.halfLifeDays, asOf: w });
    for (const m of list) {
      const e = elo.predictions.get(m.id);
      if (!e) continue;
      const pois = predictMatch(model, nid(m.homeId), nid(m.awayId));
      const we = LEAGUE_MODEL.eloWeight;
      const p = { home: we * e.home + (1 - we) * pois.home, draw: we * e.draw + (1 - we) * pois.draw, away: we * e.away + (1 - we) * pois.away };
      const full = outcomeFromXg(pois.xgH, pois.xgA);
      predictions.set(m.id, { ...e, ...p, score: scoreWithResult(pois.xgH, pois.xgA, pickOf(p)), top: full.top, over25: full.over25, btts: full.btts });
    }
  }
  return { ...elo, predictions };
}
