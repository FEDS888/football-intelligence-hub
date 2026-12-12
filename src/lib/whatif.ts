import { outcomeFromXg, type Prediction } from "./predict";
import type { Player } from "./types";

/**
 * What-if lineup simulator.
 *
 * The team-level match model (`predict.ts`) is fitted on results, so its expected goals describe the
 * team's *usual* lineup. This module estimates how those expected goals move when the XI changes:
 *
 *  - Attack: share of the team's chance creation (xG + 0.7·xA per 90, shrunk toward the position
 *    average for small samples) that the new XI carries versus the usual XI.
 *  - Defence: weighted defensive-action rate (defcon per 90, relative to the position average) of
 *    defenders and midfielders. Goalkeepers are not modelled (the feed has no shot-stopping quality).
 *
 * The constants below are modelling assumptions, not fitted values. Treat the output as an
 * estimate of direction and rough size, not a guarantee.
 */
export const WHATIF = {
  /** Prior weight, in 90-minute games, pulling small samples toward the position average. */
  shrinkNineties: 5,
  /** Players with fewer 90s than this are ignored when computing position averages. */
  minNinetiesForAverage: 5,
  assistWeight: 0.7,
  attackClamp: [0.7, 1.3] as const,
  /** Opponent xG is scaled by defenceRatio^-sensitivity. */
  defenceSensitivity: 0.5,
  defenceClamp: [0.85, 1.15] as const,
  /** Defensive rating assumed for the unseen replacement when a player may not play. */
  replacementDefence: 0.7,
  /**
   * Share of the raw lineup effect that is applied (as an exponent on the xG multipliers). Fitted by walk-forward
   * backtest with the real starting XIs: chosen on 2023-24, checked on 2024-25 + 2025-26 (760 matches):
   * RPS 0.2037 -> 0.2032, log loss 1.0018 -> 1.0004, right result 51.7% -> 52.6%. The full effect (1.0) overreacts.
   * See docs/accuracy.md and scripts/backtest.ts.
   */
  lineupWeight: 0.5,
} as const;

const DEFENCE_WEIGHT: Record<number, number> = { 2: 1, 3: 0.5 };

export type PlayerImpact = {
  /** Shrunk goal involvement per 90 (xG + 0.7·xA). Goalkeepers are 0. */
  attack: number;
  /** Shrunk defensive actions per 90 relative to position average (1 = average). Only DEF/MID are rated. */
  defence: number;
};

export type WarningCode = "size" | "duplicate" | "gk" | "def" | "mid" | "fwd" | "shape" | "unavailable" | "doubtful";
export type LineupWarning = { code: WarningCode; playerId: number | null };

export type WhatIfResult = {
  before: Prediction;
  after: Prediction;
  /** Multiplier applied to the selected team's expected goals. */
  attackRatio: number;
  /** Multiplier applied to the opponent's expected goals. */
  oppXgFactor: number;
  delta: { home: number; draw: number; away: number; xgH: number; xgA: number };
  warnings: LineupWarning[];
};

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** Same availability logic as the fantasy points forecast. */
export function availability(p: Player): number {
  if (p.chance != null) return p.chance / 100;
  return p.status === "a" ? 1 : p.status === "d" ? 0.5 : 0;
}

/** Attack and defence impact for every player, shrunk toward the league average of their position. */
export function buildImpacts(players: Player[]): Map<number, PlayerImpact> {
  const K = WHATIF.shrinkNineties;
  const involvement = (p: Player) => p.xg + WHATIF.assistWeight * p.xa;
  const avg = new Map<number, { attack: number; defence: number }>();
  for (const pos of [1, 2, 3, 4] as const) {
    const pool = players.filter((p) => p.pos === pos && p.minutes / 90 >= WHATIF.minNinetiesForAverage);
    const mean = (f: (p: Player) => number) => (pool.length ? pool.reduce((s, p) => s + f(p) / (p.minutes / 90), 0) / pool.length : 0);
    avg.set(pos, { attack: mean(involvement), defence: mean((p) => p.defcon) });
  }
  const out = new Map<number, PlayerImpact>();
  for (const p of players) {
    const a = avg.get(p.pos) ?? { attack: 0, defence: 0 };
    const n90 = p.minutes / 90;
    const attack = p.pos === 1 ? 0 : (involvement(p) + K * a.attack) / (n90 + K);
    const rated = DEFENCE_WEIGHT[p.pos] !== undefined && a.defence > 0;
    const defence = rated ? (p.defcon + K * a.defence) / (n90 + K) / a.defence : 1;
    out.set(p.id, { attack, defence });
  }
  return out;
}

/**
 * The team's most likely XI: most starts per position, a legal shape. By default only fit players;
 * with `ignoreAvailability` it is the full-strength XI the team-level ratings implicitly assume.
 */
export function usualXI(squad: Player[], opts: { ignoreAvailability?: boolean } = {}): Player[] {
  const fit = opts.ignoreAvailability ? squad : squad.filter((p) => availability(p) > 0);
  const rank = (a: Player, b: Player) => b.starts - a.starts || b.minutes - a.minutes;
  const by = (pos: number) => fit.filter((p) => p.pos === pos).sort(rank);
  const xi: Player[] = [...by(1).slice(0, 1), ...by(2).slice(0, 3), ...by(3).slice(0, 2), ...by(4).slice(0, 1)];
  const cap: Record<number, number> = { 2: 5, 3: 5, 4: 3 };
  const count = (pos: number) => xi.filter((p) => p.pos === pos).length;
  for (const p of fit.filter((x) => x.pos !== 1 && !xi.includes(x)).sort(rank)) {
    if (xi.length >= 11) break;
    if (count(p.pos) < (cap[p.pos] ?? 0)) xi.push(p);
  }
  return xi.sort((a, b) => a.pos - b.pos || rank(a, b));
}

export function validateLineup(xi: Player[]): LineupWarning[] {
  const w: LineupWarning[] = [];
  const add = (code: WarningCode, playerId: number | null = null) => w.push({ code, playerId });
  if (xi.length !== 11) add("size");
  if (new Set(xi.map((p) => p.id)).size !== xi.length) add("duplicate");
  const n = (pos: number) => xi.filter((p) => p.pos === pos).length;
  if (n(1) !== 1) add("gk");
  if (n(2) < 3) add("def");
  if (n(3) < 2) add("mid");
  if (n(4) < 1) add("fwd");
  if (n(2) > 5 || n(3) > 5 || n(4) > 3) add("shape");
  for (const p of xi) {
    const a = availability(p);
    if (a === 0) add("unavailable", p.id);
    else if (a < 1) add("doubtful", p.id);
  }
  return w;
}

function lineupStrength(xi: Player[], impacts: Map<number, PlayerImpact>) {
  let attack = 0;
  let defence = 0;
  for (const p of xi) {
    const imp = impacts.get(p.id) ?? { attack: 0, defence: 1 };
    const a = availability(p);
    attack += imp.attack * a;
    const w = DEFENCE_WEIGHT[p.pos] ?? 0;
    if (w > 0) defence += w * (a * imp.defence + (1 - a) * WHATIF.replacementDefence);
  }
  return { attack, defence };
}

/**
 * Re-forecast a match after changing the selected team's XI.
 * `before` is the team-level prediction (which implicitly assumes `baseXI`).
 */
export function simulateLineup(args: {
  before: Prediction;
  side: "home" | "away";
  baseXI: Player[];
  newXI: Player[];
  impacts: Map<number, PlayerImpact>;
}): WhatIfResult {
  const { before, side, baseXI, newXI, impacts } = args;
  const base = lineupStrength(baseXI, impacts);
  const next = lineupStrength(newXI, impacts);
  const w = WHATIF.lineupWeight;
  const attackRatio = Math.pow(clamp(base.attack > 0 ? next.attack / base.attack : 1, WHATIF.attackClamp), w);
  const defenceRatio = base.defence > 0 ? next.defence / base.defence : 1;
  const oppXgFactor = Math.pow(clamp(Math.pow(Math.max(defenceRatio, 0.01), -WHATIF.defenceSensitivity), WHATIF.defenceClamp), w);
  const xgH = side === "home" ? before.xgH * attackRatio : before.xgH * oppXgFactor;
  const xgA = side === "away" ? before.xgA * attackRatio : before.xgA * oppXgFactor;
  const after = outcomeFromXg(xgH, xgA);
  return {
    before,
    after,
    attackRatio,
    oppXgFactor,
    delta: {
      home: after.home - before.home,
      draw: after.draw - before.draw,
      away: after.away - before.away,
      xgH: after.xgH - before.xgH,
      xgA: after.xgA - before.xgA,
    },
    warnings: validateLineup(newXI),
  };
}
