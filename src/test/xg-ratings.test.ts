import { describe, expect, it } from "vitest";
import { teamXgByFixture } from "@/lib/fpl-map";
import { buildRatings, MODEL, predictMatch } from "@/lib/predict";
import type { Fixture } from "@/lib/types";

const fx = (id: number, home: number, away: number, hs: number, as: number, xg?: [number, number]): Fixture => ({
  id, event: 1, kickoff: null, home, away, hs, as, finished: true, started: true, minutes: 90, hDiff: 3, aDiff: 3,
  ...(xg ? { xgH: xg[0], xgA: xg[1] } : {}),
});

describe("team xG per fixture", () => {
  const fixtures = [{ id: 10, home: 1, away: 2, finished: true }, { id: 11, home: 1, away: 3, finished: true }, { id: 12, home: 2, away: 3, finished: false }];
  const teamOf = new Map([[100, 1], [200, 2], [300, 3], [400, 4]]);
  const live = [{ elements: [
    { id: 100, stats: { expected_goals: "1.20" }, explain: [{ fixture: 10 }, { fixture: 11 }] }, // double gameweek: split
    { id: 200, stats: { expected_goals: "0.50" }, explain: [{ fixture: 10 }] },
    { id: 300, stats: { expected_goals: "0.30" }, explain: [{ fixture: 12 }] }, // match not finished
    { id: 400, stats: { expected_goals: "0.90" }, explain: [{ fixture: 10 }] }, // moved clubs: not in this fixture
  ] }, null];
  it("sums players' xG by side, splits double gameweeks and skips unknown sides", () => {
    const m = teamXgByFixture(fixtures, live, teamOf);
    expect(m.get(10)).toEqual({ xgH: 0.6, xgA: 0.5 });
    expect(m.get(11)).toEqual({ xgH: 0.6, xgA: 0 });
    expect(m.has(12)).toBe(false);
  });
});

describe("ratings from goals blended with xG", () => {
  it("uses xG to temper lucky results", () => {
    // Team 1 wins 3-0 twice but on poor chances (xG 0.5 v 2.0); team 2 is the better side by xG.
    const games = [fx(1, 1, 2, 3, 0, [0.5, 2.0]), fx(2, 2, 1, 0, 3, [2.0, 0.5])];
    const goalsOnly = buildRatings(games.map(({ xgH: _h, xgA: _a, ...f }) => f));
    const blended = buildRatings(games);
    const p0 = predictMatch(goalsOnly, 1, 2), p1 = predictMatch(blended, 1, 2);
    expect(p1.home).toBeLessThan(p0.home);
    expect(MODEL.goalsWeight).toBeGreaterThan(0);
    expect(MODEL.goalsWeight).toBeLessThan(1);
  });
  it("falls back to goals when a match has no xG", () => {
    const a = buildRatings([fx(1, 1, 2, 2, 1)]), b = buildRatings([fx(1, 1, 2, 2, 1)]);
    expect(predictMatch(a, 1, 2)).toEqual(predictMatch(b, 1, 2));
  });
});
