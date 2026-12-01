import type { Fixture } from "./types";
import { PRIOR_HOME_ADVANTAGE, PRIOR_RATINGS } from "./priors";

export type Prediction = { home: number; draw: number; away: number; xgH: number; xgA: number; score: [number, number]; /** Chance each team scores 3 or more goals. */ p3H: number; p3A: number };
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
} as const;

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
): RatingModel {
  const done = fixtures.filter((f) => f.finished && f.hs != null && f.as != null);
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
  const n = done.length;
  const gh = done.reduce((s, f) => s + f.hs!, 0);
  const ga = done.reduce((s, f) => s + f.as!, 0);
  const mu = (ga + Kg * MODEL.mu0) / (n + Kg);
  const homeAdv0 = usePrior ? priorHomeAdv : MODEL.homeAdv0;
  const ha = (gh + Kg * MODEL.mu0 * homeAdv0) / (n + Kg) / mu;

  const pa = new Map(list.map((id) => [id, priorOf(id)[0]]));
  const pd = new Map(list.map((id) => [id, priorOf(id)[1]]));
  let att = new Map(pa), def = new Map(pd);
  for (let it = 0; it < MODEL.iterations && n > 0; it++) {
    const nextAtt = new Map<number, number>();
    for (const id of list) {
      let num = K * mu * pa.get(id)!, den = K * mu;
      for (const f of done) {
        if (f.home === id) { num += f.hs!; den += mu * ha * def.get(f.away)!; }
        if (f.away === id) { num += f.as!; den += mu * def.get(f.home)!; }
      }
      nextAtt.set(id, num / den);
    }
    const am = mean([...nextAtt.values()]);
    att = new Map([...nextAtt].map(([id, v]) => [id, v / am]));
    const nextDef = new Map<number, number>();
    for (const id of list) {
      let num = K * mu * pd.get(id)!, den = K * mu;
      for (const f of done) {
        if (f.home === id) { num += f.as!; den += mu * att.get(f.away)!; }
        if (f.away === id) { num += f.hs!; den += mu * ha * att.get(f.home)!; }
      }
      nextDef.set(id, num / den);
    }
    const dm = mean([...nextDef.values()]);
    def = new Map([...nextDef].map(([id, v]) => [id, v / dm]));
  }
  return { mu, homeAdv: ha, att, def, avgH: mu * ha, avgA: mu };
}

/** Match outcome probabilities and likeliest score from the two teams' expected goals (independent Poisson). */
export function outcomeFromXg(xgH: number, xgA: number): Prediction {
  let pH = 0, pD = 0, pA = 0, best = 0;
  let score: [number, number] = [1, 1];
  for (let i = 0; i <= 7; i++)
    for (let j = 0; j <= 7; j++) {
      const p = poisson(i, xgH) * poisson(j, xgA);
      if (i > j) pH += p; else if (i === j) pD += p; else pA += p;
      if (p > best) { best = p; score = [i, j]; }
    }
  const tot = pH + pD + pA;
  const atLeast3 = (l: number) => 1 - poisson(0, l) - poisson(1, l) - poisson(2, l);
  return { home: pH / tot, draw: pD / tot, away: pA / tot, xgH, xgA, score, p3H: atLeast3(xgH), p3A: atLeast3(xgA) };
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
