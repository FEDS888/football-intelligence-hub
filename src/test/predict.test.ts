import { describe, expect, it } from "vitest";
import { buildRatings, predictMatch } from "@/lib/predict";
import type { Fixture } from "@/lib/types";

const teams = [
  { id: 1, name: "Man City" },
  { id: 2, name: "Wolves" },
  { id: 3, name: "Hull City" }, // not in the prior table -> treated as promoted
  { id: 4, name: "Arsenal" },
];
const fx = (h: number, a: number, hs: number, as: number): Fixture => ({
  id: Math.random(), event: 1, kickoff: "2026-01-01", home: h, away: a, hs, as, finished: true, started: true, minutes: 90, hDiff: 3, aDiff: 3,
});

describe("rating model with last-season prior", () => {
  it("before any game, last season's strong team is already favoured over a weak one", () => {
    const m = buildRatings([], teams);
    const p = predictMatch(m, 1, 2);
    expect(p.home).toBeGreaterThan(p.away);
    expect(p.home + p.draw + p.away).toBeCloseTo(1, 6);
  });
  it("a promoted team starts weaker than a mid-table one", () => {
    const m = buildRatings([], teams);
    expect(m.att.get(3)!).toBeLessThan(1);
    expect(m.def.get(3)!).toBeGreaterThan(1);
  });
  it("without team names the prior is neutral (symmetric teams, home edge only)", () => {
    const p = predictMatch(buildRatings([]), 1, 2);
    expect(p.xgH).toBeGreaterThan(p.xgA);
    expect(predictMatch(buildRatings([]), 1, 2).xgA).toBeCloseTo(predictMatch(buildRatings([]), 2, 1).xgA, 8);
  });
  it("results move a team's rating toward what it actually did", () => {
    const before = buildRatings([], teams);
    const games = Array.from({ length: 10 }, () => fx(3, 4, 4, 0)); // promoted side thrashes Arsenal 10 times
    const after = buildRatings(games, teams);
    expect(after.att.get(3)!).toBeGreaterThan(before.att.get(3)!);
    expect(after.def.get(4)!).toBeGreaterThan(before.def.get(4)!);
  });
  it("normalises strengths to a league mean of 1", () => {
    const m = buildRatings([fx(1, 2, 2, 0), fx(3, 4, 1, 1)], teams);
    const avg = (x: Map<number, number>) => [...x.values()].reduce((s, v) => s + v, 0) / x.size;
    expect(avg(m.att)).toBeCloseTo(1, 6);
    expect(avg(m.def)).toBeCloseTo(1, 6);
  });
  it("teams unknown to the model fall back to average", () => {
    const p = predictMatch(buildRatings([], teams), 98, 99);
    expect(p.home + p.draw + p.away).toBeCloseTo(1, 6);
  });
});
