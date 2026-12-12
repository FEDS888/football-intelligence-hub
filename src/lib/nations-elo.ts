// Nations League match predictions from an Elo rating built on every Nations League result ESPN has (2018 onward).
// Pure functions only; ESPN reads live in nations.functions.ts. These are model estimates, labelled as such in the UI.

export type EloMatch = {
  id: string;
  date: string;
  homeId: string;
  awayId: string;
  /** null until the match is finished */
  hg: number | null;
  ag: number | null;
  /** Finals-week matches are played at one venue; everything else has a real home side. */
  neutral: boolean;
  /** League (A-D) of the group the match belongs to, used to seed a team's first rating. */
  tier: "A" | "B" | "C" | "D" | null;
};

export type Prediction = {
  id: string; home: number; draw: number; away: number;
  /** Likeliest scoreline with the likeliest result (agrees with the bar). */
  score: [number, number];
  homeRating: number; awayRating: number;
  /** Three likeliest exact scores, P(3+ goals), P(both teams score). */
  top?: { score: [number, number]; p: number }[];
  over25?: number;
  btts?: number;
};

export const SEED: Record<"A" | "B" | "C" | "D", number> = { A: 1750, B: 1600, C: 1450, D: 1300 };
const DEFAULT_SEED = 1500;
export const K = 40;
export const HOME_ADV = 80;

/** Win expectancy for the home side (draw counts as half). */
export const expectancy = (diff: number) => 1 / (1 + 10 ** (-diff / 400));

/** World Football Elo goal-difference multiplier. */
export const goalMultiplier = (gd: number) => {
  const n = Math.abs(gd);
  return n <= 1 ? 1 : n === 2 ? 1.5 : (11 + n) / 8;
};

const factorials = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800];
const poisson = (k: number, l: number) => (Math.exp(-l) * l ** k) / factorials[k]!;
const MAX_GOALS = 10;

/** Win/draw/loss only (used inside the goal-split search, so kept cheap). */
function outcomeLite(lh: number, la: number) {
  let home = 0, draw = 0, away = 0;
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    const p = poisson(i, lh) * poisson(j, la);
    if (i > j) home += p; else if (i === j) draw += p; else away += p;
  }
  const total = home + draw + away;
  return { home: home / total, draw: draw / total, away: away / total };
}

/**
 * Win/draw/loss from independent Poisson goals, plus the headline score: the likeliest scoreline among those with the
 * likeliest result, so it agrees with the bar (the single likeliest scoreline is 1-1 or 1-0 almost every time).
 * Also the three likeliest scores, P(3+ goals) and P(both teams score).
 */
export function outcome(lh: number, la: number) {
  let home = 0, draw = 0, away = 0, over = 0, both = 0;
  const grid: { score: [number, number]; p: number }[] = [];
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    const p = poisson(i, lh) * poisson(j, la);
    grid.push({ score: [i, j], p });
    if (i > j) home += p; else if (i === j) draw += p; else away += p;
    if (i + j >= 3) over += p;
    if (i > 0 && j > 0) both += p;
  }
  const total = home + draw + away;
  grid.sort((a, b) => b.p - a.p);
  const res = { home: home / total, draw: draw / total, away: away / total };
  const pick = pickOf(res);
  const score = grid.find((g) => Math.sign(g.score[0] - g.score[1]) === pick)!.score;
  return { ...res, score, top: grid.slice(0, 3).map((g) => ({ score: g.score, p: g.p / total })), over25: over / total, btts: both / total };
}

/**
 * Split the average number of goals between the sides so that the Poisson model agrees with the Elo expectancy:
 * P(home win) + P(draw)/2 = expectancy.
 */
export function goalsFor(exp: number, totalGoals: number) {
  let lo = 0.02, hi = 0.98;
  for (let i = 0; i < 40; i++) {
    const s = (lo + hi) / 2;
    const o = outcomeLite(totalGoals * s, totalGoals * (1 - s));
    if (o.home + o.draw / 2 < exp) lo = s; else hi = s;
  }
  const s = (lo + hi) / 2;
  return [totalGoals * s, totalGoals * (1 - s)] as const;
}

export function predict(homeRating: number, awayRating: number, neutral: boolean, totalGoals: number, homeAdv = HOME_ADV) {
  const exp = expectancy(homeRating - awayRating + (neutral ? 0 : homeAdv));
  const [lh, la] = goalsFor(exp, totalGoals);
  return outcome(lh, la);
}

/** The single result the model would pick: 1 home win, 0 draw, -1 away win. */
export const pickOf = (p: { home: number; draw: number; away: number }) => (p.home >= p.draw && p.home >= p.away ? 1 : p.away >= p.draw ? -1 : 0);

export type EloResult = {
  ratings: Map<string, number>;
  predictions: Map<string, Prediction>;
  /** Walk-forward check: each finished match predicted before its result was known. */
  backtest: { n: number; correct: number };
  totalGoals: number;
};

/**
 * Run Elo through all finished matches in date order and predict the rest.
 * `backtestFrom` limits the honesty check to recent matches (ratings need a few seasons to settle).
 */
export type EloOptions = { k?: number; homeAdv?: number; seed?: number };

export function runElo(matches: EloMatch[], backtestFrom = "2024-01-01", opts: EloOptions = {}): EloResult {
  const k = opts.k ?? K, homeAdv = opts.homeAdv ?? HOME_ADV, seed = opts.seed ?? DEFAULT_SEED;
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  const done = sorted.filter((m) => m.hg != null && m.ag != null);
  const totalGoals = done.length ? done.reduce((s, m) => s + m.hg! + m.ag!, 0) / done.length : 2.6;
  const ratings = new Map<string, number>();
  const rating = (id: string, tier: EloMatch["tier"]) => {
    if (!ratings.has(id)) ratings.set(id, tier ? SEED[tier] : seed);
    return ratings.get(id)!;
  };
  const predictions = new Map<string, Prediction>();
  const backtest = { n: 0, correct: 0 };
  for (const m of sorted) {
    const rh = rating(m.homeId, m.tier), ra = rating(m.awayId, m.tier);
    const p = predict(rh, ra, m.neutral, totalGoals, homeAdv);
    predictions.set(m.id, { id: m.id, home: p.home, draw: p.draw, away: p.away, score: p.score, homeRating: Math.round(rh), awayRating: Math.round(ra), top: p.top, over25: p.over25, btts: p.btts });
    if (m.hg == null || m.ag == null) continue;
    if (m.date >= backtestFrom) {
      backtest.n++;
      if (pickOf(p) === Math.sign(m.hg - m.ag)) backtest.correct++;
    }
    const exp = expectancy(rh - ra + (m.neutral ? 0 : homeAdv));
    const result = m.hg > m.ag ? 1 : m.hg === m.ag ? 0.5 : 0;
    const delta = k * goalMultiplier(m.hg - m.ag) * (result - exp);
    ratings.set(m.homeId, rh + delta);
    ratings.set(m.awayId, ra - delta);
  }
  return { ratings, predictions, backtest, totalGoals };
}
