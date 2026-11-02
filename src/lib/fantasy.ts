import type { Fixture, Player } from "./types";

export const SQUAD_SLOTS = { 1: 2, 2: 5, 3: 5, 4: 3 } as const;
export const MAX_PER_TEAM = 3;
export const BUDGET = 1000; // £100.0m in tenths

/** Expected-points score used for ranking; blends FPL's projection with form. */
export function fantasyScore(p: Player) {
  const avail = p.chance == null ? 1 : p.chance / 100;
  return (p.epNext * 0.7 + p.form * 0.3) * avail;
}

export function optimizeSquad(players: Player[], budget = BUDGET) {
  const pool = players.filter((p) => p.status !== "u" && p.status !== "n");
  const minCost = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<1 | 2 | 3 | 4, number>;
  for (const pos of [1, 2, 3, 4] as const) {
    const costs = pool.filter((p) => p.pos === pos).map((p) => p.cost).sort((a, b) => a - b);
    const cheap = costs.slice(0, SQUAD_SLOTS[pos] + 4);
    minCost[pos] = cheap.length ? cheap.reduce((a, b) => a + b, 0) / cheap.length : 40;
  }
  const ranked = [...pool].sort((a, b) => fantasyScore(b) - fantasyScore(a));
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
  const byScore = (a: Player, b: Player) => fantasyScore(b) - fantasyScore(a);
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
    expected: xi.reduce((s, p) => s + p.epNext, 0) + (sortedXi[0]?.epNext ?? 0),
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
