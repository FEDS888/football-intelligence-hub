import type { Fixture, Player } from "./types";

export const SQUAD_SLOTS = { 1: 2, 2: 5, 3: 5, 4: 3 } as const;
export const MAX_PER_TEAM = 3;
export const BUDGET = 1000; // £100.0m in tenths

/** Expected-points score used for ranking; blends FPL's projection with form. */
export function fantasyScore(p: Player) {
  const avail = p.chance == null ? 1 : p.chance / 100;
  return (p.epNext * 0.7 + p.form * 0.3) * avail;
}

export function optimizeSquad(players: Player[], budget = BUDGET, score: (p: Player) => number = fantasyScore) {
  const pool = players.filter((p) => p.status !== "u" && p.status !== "n");
  const minCost = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<1 | 2 | 3 | 4, number>;
  for (const pos of [1, 2, 3, 4] as const) {
    const costs = pool.filter((p) => p.pos === pos).map((p) => p.cost).sort((a, b) => a - b);
    const cheap = costs.slice(0, SQUAD_SLOTS[pos] + 4);
    minCost[pos] = cheap.length ? cheap.reduce((a, b) => a + b, 0) / cheap.length : 40;
  }
  const ranked = [...pool].sort((a, b) => score(b) - score(a));
  const squad: Player[] = [];
  const open = { ...SQUAD_SLOTS } as Record<1 | 2 | 3 | 4, number>;
  const perTeam = new Map<number, number>();
  let spent = 0;
  const reserve = (excludePos: 1 | 2 | 3 | 4) =>
    ([1, 2, 3, 4] as const).reduce((s, pos) => s + (open[pos] - (pos === excludePos ? 1 : 0)) * minCost[pos], 0);

  const tryAdd = (p: Player, needReserve: boolean) => {
    if (squad.length === 15 || open[p.pos] <= 0 || squad.includes(p)) return;
    if ((perTeam.get(p.team) ?? 0) >= MAX_PER_TEAM) return;
    if (spent + p.cost + (needReserve ? reserve(p.pos) : 0) > budget) return;
    squad.push(p);
    open[p.pos]--;
    perTeam.set(p.team, (perTeam.get(p.team) ?? 0) + 1);
    spent += p.cost;
  };
  for (const p of ranked) tryAdd(p, true);
  // Fallback: fill any slot left open with the best affordable player.
  for (const p of ranked) tryAdd(p, false);

  // Starting XI: 1 GK, ≥3 DEF, ≥2 MID, ≥1 FWD, best remaining outfield fill.
  const byScore = (a: Player, b: Player) => score(b) - score(a);
  const of = (pos: number) => squad.filter((p) => p.pos === pos).sort(byScore);
  const xi: Player[] = [of(1)[0], ...of(2).slice(0, 3), ...of(3).slice(0, 2), ...of(4).slice(0, 1)].filter((p): p is Player => !!p);
  const rest = squad.filter((p) => p.pos !== 1 && !xi.includes(p)).sort(byScore);
  xi.push(...rest.slice(0, 11 - xi.length));
  const bench = [...of(1).slice(1), ...squad.filter((p) => p.pos !== 1 && !xi.includes(p)).sort(byScore)];
  const sortedXi = [...xi].sort(byScore);
  return {
    squad,
    xi: xi.sort((a, b) => a.pos - b.pos),
    bench,
    captain: sortedXi[0],
    vice: sortedXi[1],
    spent,
    expected: xi.reduce((s, p) => s + score(p), 0) + (sortedXi[0] ? score(sortedXi[0]) : 0),
  };
}

/** Count fixtures per team per gameweek to detect double / blank gameweeks. */
export function gameweekShape(fixtures: Fixture[], teamIds: number[], fromEvent: number, span = 8) {
  const out: { event: number; doubles: number[]; blanks: number[] }[] = [];
  for (let ev = fromEvent; ev < fromEvent + span && ev <= 38; ev++) {
    const counts = new Map<number, number>(teamIds.map((id) => [id, 0]));
    for (const f of fixtures) if (f.event === ev) {
      counts.set(f.home, (counts.get(f.home) ?? 0) + 1);
      counts.set(f.away, (counts.get(f.away) ?? 0) + 1);
    }
    out.push({
      event: ev,
      doubles: [...counts].filter(([, c]) => c >= 2).map(([id]) => id),
      blanks: [...counts].filter(([, c]) => c === 0).map(([id]) => id),
    });
  }
  return out;
}

export const GOAL_PTS = { 1: 10, 2: 6, 3: 5, 4: 4 } as const;
export const CS_PTS = { 1: 4, 2: 4, 3: 1, 4: 0 } as const;

/** Recent playing time: share of the last few gameweeks' minutes (0-1) and whether he played the latest gameweek. */
export type RecentMinutes = { share: number; playedLast: boolean };
export type PointsContext = { gamesPlayed: number; teamXg: number; oppXg: number; leagueAvgXg: number; fixtures: number; recent?: RecentMinutes };

/**
 * Weights fitted on 2023-24..2025-26 gameweek data (49.5k player-gameweeks). Leave-one-season-out, the fitted model beat the
 * old formula on every season: RMSE 2.60 -> 2.41, MAE 1.93 -> 1.50, rank correlation 0.49 -> 0.61, top-15 picks 71 -> 76 pts.
 * Per fixture: attack/clean-sheet/saves scaled by recent minutes, plus recent minutes, "played last week", form.
 */
export const RECENT_MODEL = { attack: 0.86, cleanSheet: 0.49, saves: 0.28, minutes: 0.82, playedLast: 1.02, form: 0.12, base: 0.075 } as const;

/**
 * Next-gameweek points forecast from underlying data: xG/90, xA/90, minutes share,
 * clean-sheet probability (Poisson from opponent xG), saves, bonus rate, blended 75/25 with form.
 */
export function predictPoints(p: Player, c: PointsContext) {
  if (c.fixtures === 0) return 0;
  const avail = p.chance != null ? p.chance / 100 : p.status === "a" ? 1 : p.status === "d" ? 0.5 : 0;
  if (avail === 0) return 0;
  const games = Math.max(c.gamesPlayed, 1);
  const share = Math.min(1, p.minutes / (games * 90));
  const per90 = (v: number) => (p.minutes > 0 ? (v / p.minutes) * 90 : 0);
  const attackScale = c.teamXg / Math.max(c.leagueAvgXg, 0.1);
  const expG = per90(p.xg) * share * attackScale;
  const expA = per90(p.xa) * share * attackScale;
  const cs = Math.exp(-c.oppXg) * share;
  const appearance = share > 0.66 ? 2 : share > 0 ? 1 + share : 0;
  const saves = p.pos === 1 ? p.saves / games / 3 : 0;
  const bonus = (p.bonus / games) * 0.8;
  if (c.recent) {
    // Calibrated model: the old formula assumed a player always plays; recent minutes tell us how likely he is to.
    const r = c.recent, w = RECENT_MODEL;
    const perFixture =
      w.base + w.attack * (expG * GOAL_PTS[p.pos] + expA * 3) * r.share + w.cleanSheet * cs * CS_PTS[p.pos] * r.share +
      w.saves * saves * r.share + w.minutes * r.share + w.playedLast * (r.playedLast ? 1 : 0) + w.form * p.form;
    return avail * c.fixtures * Math.max(perFixture, 0);
  }
  const model = appearance + expG * GOAL_PTS[p.pos] + expA * 3 + cs * CS_PTS[p.pos] + saves + bonus;
  return avail * c.fixtures * (0.75 * model + 0.25 * p.form);
}
