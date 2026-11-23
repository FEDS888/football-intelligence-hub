import { describe, expect, it } from "vitest";
import { BUDGET, MAX_PER_TEAM, optimizeSquad, predictPoints } from "@/lib/fantasy";
import { buildRatings, buildTable, predictMatch } from "@/lib/predict";
import { recentMinutes } from "@/lib/forecast";
import type { Fixture, LiveStat, Player } from "@/lib/types";

const mk = (id: number, team: number, pos: 1 | 2 | 3 | 4, cost: number, ep: number): Player => ({
  id, code: id, name: `P${id}`, fullName: `P${id}`, team, pos, cost, totalPoints: 0, form: ep, epNext: ep, ppg: 0,
  selected: 1, minutes: 900, starts: 10, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0,
  tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status: "a", news: "", chance: null,
});

const players: Player[] = [];
let id = 1;
for (let team = 1; team <= 20; team++)
  for (const pos of [1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4] as const)
    players.push(mk(id++, team, pos, 40 + ((id * 7) % 100), ((id * 13) % 90) / 10));

describe("fantasy optimizer", () => {
  const r = optimizeSquad(players);
  it("picks 2 GK, 5 DEF, 5 MID, 3 FWD", () => {
    const c = (p: number) => r.squad.filter((x) => x.pos === p).length;
    expect([c(1), c(2), c(3), c(4)]).toEqual([2, 5, 5, 3]);
  });
  it("stays within £100m", () => expect(r.spent).toBeLessThanOrEqual(BUDGET));
  it("max 3 players per club", () => {
    const counts = new Map<number, number>();
    r.squad.forEach((p) => counts.set(p.team, (counts.get(p.team) ?? 0) + 1));
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(MAX_PER_TEAM);
  });
  it("starting XI has 11 with exactly 1 GK and at least 3 DEF", () => {
    expect(r.xi).toHaveLength(11);
    expect(r.xi.filter((p) => p.pos === 1)).toHaveLength(1);
    expect(r.xi.filter((p) => p.pos === 2).length).toBeGreaterThanOrEqual(3);
  });
});

const fx = (h: number, a: number, hs: number, as: number): Fixture => ({
  id: Math.random(), event: 1, kickoff: "2026-01-01", home: h, away: a, hs, as, finished: true, started: true, minutes: 90, hDiff: 3, aDiff: 3,
});

describe("predictions & table", () => {
  const games = [fx(1, 2, 3, 0), fx(2, 1, 0, 2), fx(1, 3, 2, 0), fx(3, 2, 1, 1)];
  it("probabilities sum to 1 and stronger team is favoured", () => {
    const p = predictMatch(buildRatings(games), 1, 2);
    expect(p.home + p.draw + p.away).toBeCloseTo(1, 5);
    expect(p.home).toBeGreaterThan(p.away);
  });
  it("win = 3 pts, draw = 1 pt", () => {
    const t = buildTable(games, [1, 2, 3]);
    expect(t[0]).toMatchObject({ team: 1, pts: 9 });
    expect(t.find((r) => r.team === 3)?.pts).toBe(1);
  });
});

describe("points prediction", () => {
  const base = mk(999, 1, 4, 80, 5);
  const ctx = { gamesPlayed: 10, teamXg: 1.5, oppXg: 1.2, leagueAvgXg: 1.4, fixtures: 1 };
  const striker = { ...base, minutes: 900, xg: 6, xa: 2, form: 6 };
  it("injured/suspended (0% chance) players predict 0", () => {
    expect(predictPoints({ ...striker, chance: 0 }, ctx)).toBe(0);
    expect(predictPoints({ ...striker, status: "s", chance: null }, ctx)).toBe(0);
  });
  it("higher xG means more predicted points", () => {
    expect(predictPoints({ ...striker, xg: 9 }, ctx)).toBeGreaterThan(predictPoints(striker, ctx));
  });
  it("a double gameweek doubles the forecast", () => {
    expect(predictPoints(striker, { ...ctx, fixtures: 2 })).toBeCloseTo(2 * predictPoints(striker, ctx), 5);
  });
  it("blank gameweek predicts 0", () => expect(predictPoints(striker, { ...ctx, fixtures: 0 })).toBe(0));
});

describe("points prediction with recent minutes", () => {
  const base = mk(998, 1, 3, 80, 5);
  const ctx = { gamesPlayed: 10, teamXg: 1.5, oppXg: 1.2, leagueAvgXg: 1.4, fixtures: 1 };
  const regular = { minutes: 900, xg: 3, xa: 2, form: 5 };
  const player = { ...base, ...regular };
  it("a regular predicts more than a player who has barely played lately", () => {
    const playing = predictPoints(player, { ...ctx, recent: { share: 1, playedLast: true } });
    const benched = predictPoints(player, { ...ctx, recent: { share: 0.1, playedLast: false } });
    expect(playing).toBeGreaterThan(benched);
    expect(playing).toBeLessThan(15);
  });
  it("still returns 0 for unavailable players and blank gameweeks, and doubles for two fixtures", () => {
    const recent = { share: 1, playedLast: true };
    expect(predictPoints({ ...player, chance: 0 }, { ...ctx, recent })).toBe(0);
    expect(predictPoints(player, { ...ctx, fixtures: 0, recent })).toBe(0);
    expect(predictPoints(player, { ...ctx, fixtures: 2, recent })).toBeCloseTo(2 * predictPoints(player, { ...ctx, recent }), 5);
  });
  it("never goes negative", () => {
    expect(predictPoints({ ...player, form: 0, xg: 0, xa: 0 }, { ...ctx, oppXg: 4, recent: { share: 0, playedLast: false } })).toBeGreaterThanOrEqual(0);
  });
  it("recentMinutes: share of the last gameweeks' minutes; absent players count as 0", () => {
    const live = (id: number, minutes: number) => ({ id, minutes }) as LiveStat;
    const r = recentMinutes([[live(1, 90), live(2, 45)], [live(1, 90)], [live(1, 90), live(2, 90)]]);
    expect(r.get(1)).toEqual({ share: 1, playedLast: true });
    expect(r.get(2)?.share).toBeCloseTo(135 / 270, 8);
    expect(r.get(3)).toBe(undefined);
  });
});
