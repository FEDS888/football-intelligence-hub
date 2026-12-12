import type { Fixture } from "./types";
import { PRIOR_HOME_ADVANTAGE, PRIOR_RATINGS } from "./priors";

export type ScoreProb = { score: [number, number]; p: number };
export type Prediction = {
  home: number; draw: number; away: number; xgH: number; xgA: number;
  /** Headline score: the likeliest scoreline with the likeliest result, so it always agrees with the probability bar. */
  score: [number, number];
  /** The three likeliest exact scores (any result). */
  top: ScoreProb[];
  /** P(3 or more goals in total). */
  over25: number;
  /** P(both teams score). */
  btts: number;
};
export type RatingModel = {
  /** Expected away goals for an average team; home goals = mu * homeAdv. */
  mu: number;
  homeAdv: number;
  att: Map<number, number>;
  /** Defensive weakness: > 1 concedes more than average. */
  def: Map<number, number>;
  /** League-average home / away goals (kept for callers that need a scale). */
  avgH: number;
  avgA: number;
};

/** Tuned by walk-forward backtest on 2020-23, confirmed on held-out 2023-26 (see scripts/backtest or the PR notes). */
export const MODEL = {
  /** Pseudo-games of prior strength before this season's results take over. */
  K: 14,
  /** How much of last season's strength carries over (0 = none, 1 = all). */
  carry: 0.8,
  /** Prior for teams with no previous Premier League season (promoted). */
  promoted: { att: 0.8, def: 1.15 },
  /** League-wide scoring rates are shrunk toward these. */
  mu0: 1.25,
  homeAdv0: 1.2,
  Kg: 20,
  iterations: 25,
  /**
   * Ratings are fitted on a blend of actual goals and expected goals (xG): goalsWeight × goals + (1 − goalsWeight) × xG.
   * xG is less noisy than goals. Chosen on 2023-24, then checked on 2024-25 and 2025-26 (760 matches the weight
   * was not tuned on): RPS 0.2067 → 0.2037, log loss 1.0099 → 1.0018, right result 50.3% → 51.7%. See docs/accuracy.md.
   */
  goalsWeight: 0.4,
  /** Recency half-life in days for fitting ratings (Infinity = every match counts the same). */
  halfLifeDays: Infinity as number,
} as const;

/** Observed scoring used to fit ratings: goals blended with xG when the match has it. */
const obsH = (f: Fixture) => (f.xgH != null ? MODEL.goalsWeight * f.hs! + (1 - MODEL.goalsWeight) * f.xgH : f.hs!);
const obsA = (f: Fixture) => (f.xgA != null ? MODEL.goalsWeight * f.as! + (1 - MODEL.goalsWeight) * f.xgA : f.as!);

const poisson = (k: number, l: number) => {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return (Math.exp(-l) * Math.pow(l, k)) / f;
};

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/**
 * Poisson attack/defence strengths from finished fixtures. Each team starts from last season's strength
 * (looked up by team NAME, so pass `teams`) and moves toward this season's results as games are played.
 * Without `teams` the prior is neutral, which behaves like a plain shrunk-to-average model.
 */
export function buildRatings(
  fixtures: Fixture[],
  teams?: { id: number; name: string }[],
  prior: Record<string, [number, number]> = PRIOR_RATINGS,
  priorHomeAdv: number = PRIOR_HOME_ADVANTAGE,
  opts: { halfLifeDays?: number; asOf?: number } = {},
): RatingModel {
  const done = fixtures.filter((f) => f.finished && f.hs != null && f.as != null);
  const halfLife = opts.halfLifeDays ?? MODEL.halfLifeDays;
  const times = done.map((f) => (f.kickoff ? Date.parse(f.kickoff) : NaN));
  const asOf = opts.asOf ?? Math.max(...times.filter(Number.isFinite), 0);
  // Recency weight: a match halfLife days before the latest one counts half as much (recent form matters more).
  const wt = new Map(done.map((f, i) => [f, Number.isFinite(halfLife) && Number.isFinite(times[i]!) ? Math.pow(0.5, Math.max(0, asOf - times[i]!) / 86_400_000 / halfLife) : 1]));
  const ids = new Set<number>(teams?.map((t) => t.id));
  for (const f of done) { ids.add(f.home); ids.add(f.away); }
  const list = [...ids];
  const nameOf = new Map(teams?.map((t) => [t.id, t.name]));
  const usePrior = !!teams && Object.keys(prior).length > 0;
  const priorOf = (id: number): [number, number] => {
    if (!usePrior) return [1, 1];
    const r = prior[nameOf.get(id) ?? ""];
    return r ? [1 + MODEL.carry * (r[0] - 1), 1 + MODEL.carry * (r[1] - 1)] : [MODEL.promoted.att, MODEL.promoted.def];
  };

  const { K, Kg } = MODEL;
  const n = done.reduce((s, f) => s + wt.get(f)!, 0);
  const gh = done.reduce((s, f) => s + wt.get(f)! * obsH(f), 0);
  const ga = done.reduce((s, f) => s + wt.get(f)! * obsA(f), 0);
  const mu = (ga + Kg * MODEL.mu0) / (n + Kg);
  const homeAdv0 = usePrior ? priorHomeAdv : MODEL.homeAdv0;
  const ha = (gh + Kg * MODEL.mu0 * homeAdv0) / (n + Kg) / mu;

  const pa = new Map(list.map((id) => [id, priorOf(id)[0]]));
  const pd = new Map(list.map((id) => [id, priorOf(id)[1]]));
  // Dense arrays + one pass over the matches per update (O(matches), not O(teams x matches)); same sums as team by team.
  const ix = new Map(list.map((id, i) => [id, i]));
  const T = list.length;
  const PA = Float64Array.from(list, (id) => pa.get(id)!), PD = Float64Array.from(list, (id) => pd.get(id)!);
  let A = Float64Array.from(PA), D = Float64Array.from(PD);
  const R = done.length;
  const H = new Int32Array(R), W = new Int32Array(R), WT = new Float64Array(R), OH = new Float64Array(R), OA = new Float64Array(R);
  done.forEach((f, r) => { H[r] = ix.get(f.home)!; W[r] = ix.get(f.away)!; WT[r] = wt.get(f)!; OH[r] = obsH(f); OA[r] = obsA(f); });
  const num = new Float64Array(T), den = new Float64Array(T);
  for (let it = 0; it < MODEL.iterations && n > 0; it++) {
    for (let t = 0; t < T; t++) { num[t] = K * mu * PA[t]!; den[t] = K * mu; }
    for (let r = 0; r < R; r++) {
      const h = H[r]!, a = W[r]!, w = WT[r]!;
      num[h]! += w * OH[r]!; den[h]! += w * mu * ha * D[a]!;
      num[a]! += w * OA[r]!; den[a]! += w * mu * D[h]!;
    }
    let s = 0;
    for (let t = 0; t < T; t++) { num[t] = num[t]! / den[t]!; s += num[t]!; }
    A = Float64Array.from(num, (v) => v / (s / T));
    for (let t = 0; t < T; t++) { num[t] = K * mu * PD[t]!; den[t] = K * mu; }
    for (let r = 0; r < R; r++) {
      const h = H[r]!, a = W[r]!, w = WT[r]!;
      num[h]! += w * OA[r]!; den[h]! += w * mu * A[a]!;
      num[a]! += w * OH[r]!; den[a]! += w * mu * ha * A[h]!;
    }
    s = 0;
    for (let t = 0; t < T; t++) { num[t] = num[t]! / den[t]!; s += num[t]!; }
    D = Float64Array.from(num, (v) => v / (s / T));
  }
  const att = new Map(list.map((id, i) => [id, A[i]!])), def = new Map(list.map((id, i) => [id, D[i]!]));
  return { mu, homeAdv: ha, att, def, avgH: mu * ha, avgA: mu };
}

/** Match outcome probabilities and predicted scores from the two teams' expected goals (independent Poisson). */
export function outcomeFromXg(xgH: number, xgA: number): Prediction {
  let pH = 0, pD = 0, pA = 0, over = 0, both = 0;
  const grid: ScoreProb[] = [];
  for (let i = 0; i <= 7; i++)
    for (let j = 0; j <= 7; j++) {
      const p = poisson(i, xgH) * poisson(j, xgA);
      grid.push({ score: [i, j], p });
      if (i > j) pH += p; else if (i === j) pD += p; else pA += p;
      if (i + j >= 3) over += p;
      if (i > 0 && j > 0) both += p;
    }
  const tot = pH + pD + pA;
  grid.sort((a, b) => b.p - a.p);
  // Headline score: likeliest scoreline among those with the likeliest result. Rounding xG (the old rule) gave 2-1 / 1-1 /
  // 1-2 for ~90% of matches and disagreed with the bar's favourite in half of them; this matches the bar and varies
  // (1-0, 2-0, 2-1, ...). Backtest 2023-26: exact score 10.1% -> 9.8%, result agreeing with the outcome 50.0% -> 54.5%.
  const pick = pH >= pD && pH >= pA ? 1 : pA >= pD ? -1 : 0;
  const score = grid.find((g) => Math.sign(g.score[0] - g.score[1]) === pick)!.score;
  const top = grid.slice(0, 3).map((g) => ({ score: g.score, p: g.p / tot }));
  return { home: pH / tot, draw: pD / tot, away: pA / tot, xgH, xgA, score, top, over25: over / tot, btts: both / tot };
}

/** Likeliest scoreline with a given result (1 home win, 0 draw, -1 away win) under independent Poisson goals. */
export function scoreWithResult(xgH: number, xgA: number, pick: number): [number, number] {
  let best: [number, number] = pick > 0 ? [1, 0] : pick < 0 ? [0, 1] : [1, 1], bp = -1;
  for (let i = 0; i <= 7; i++)
    for (let j = 0; j <= 7; j++) {
      if (Math.sign(i - j) !== pick) continue;
      const p = poisson(i, xgH) * poisson(j, xgA);
      if (p > bp) { bp = p; best = [i, j]; }
    }
  return best;
}

export function predictMatch(model: RatingModel, home: number, away: number): Prediction {
  const xgH = model.mu * model.homeAdv * (model.att.get(home) ?? 1) * (model.def.get(away) ?? 1);
  const xgA = model.mu * (model.att.get(away) ?? 1) * (model.def.get(home) ?? 1);
  return outcomeFromXg(xgH, xgA);
}

export type StandingRow = { team: number; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: ("W" | "D" | "L")[] };

export function buildTable(fixtures: Fixture[], teamIds: number[]): StandingRow[] {
  const rows = new Map<number, StandingRow>(
    teamIds.map((id) => [id, { team: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]),
  );
  const done = fixtures
    .filter((f) => f.finished && f.hs != null && f.as != null)
    .sort((x, y) => (x.kickoff ?? "").localeCompare(y.kickoff ?? ""));
  for (const f of done) {
    const h = rows.get(f.home), a = rows.get(f.away);
    if (!h || !a) continue;
    h.p++; a.p++;
    h.gf += f.hs!; h.ga += f.as!; a.gf += f.as!; a.ga += f.hs!;
    if (f.hs! > f.as!) { h.w++; h.pts += 3; a.l++; h.form.push("W"); a.form.push("L"); }
    else if (f.hs! < f.as!) { a.w++; a.pts += 3; h.l++; h.form.push("L"); a.form.push("W"); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push("D"); a.form.push("D"); }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
    .sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf);
}
