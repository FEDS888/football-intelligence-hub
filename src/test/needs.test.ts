import { describe, expect, it } from "vitest";
import { squadNeeds } from "@/lib/needs";
import type { Player } from "@/lib/types";

let id = 0;
const pl = (team: number, pos: 1 | 2 | 3 | 4, ppg: number, minutes = 900, status = "a"): Player => ({
  id: ++id, code: id, name: `P${id}`, fullName: `P${id}`, team, pos, cost: 50, totalPoints: 0, form: 0, epNext: 0, ppg, selected: 0, minutes, starts: 10,
  goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0, tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status, news: "", chance: null,
});
const squad = (team: number, ppg: { 1: number; 2: number; 3: number; 4: number }, fwdMinutes = 900): Player[] => [
  pl(team, 1, ppg[1]),
  ...[1, 2, 3, 4].map(() => pl(team, 2, ppg[2])),
  ...[1, 2, 3, 4].map(() => pl(team, 3, ppg[3])),
  ...[1, 2].map(() => pl(team, 4, ppg[4], fwdMinutes)),
];

describe("squadNeeds", () => {
  it("ranks the position with the weakest, thinnest group first", () => {
    const all = [...squad(1, { 1: 4, 2: 4, 3: 4, 4: 2 }, 0), ...squad(2, { 1: 4, 2: 4, 3: 4, 4: 5 }), ...squad(3, { 1: 4, 2: 4, 3: 4, 4: 5 })];
    const needs = squadNeeds(all, 1);
    expect(needs[0].pos).toBe(4);
    expect(needs[0].regulars).toBe(0);
    expect(needs[0].score).toBeGreaterThan(needs[1].score);
  });
  it("counts injured starters", () => {
    const all = [...squad(1, { 1: 4, 2: 4, 3: 4, 4: 4 }), pl(1, 1, 9, 2000, "i"), ...squad(2, { 1: 4, 2: 4, 3: 4, 4: 4 })];
    const gk = squadNeeds(all, 1).find((n) => n.pos === 1)!;
    expect(gk.unavailable).toBe(1);
  });
  it("scores stay within 0..1", () => {
    const all = [...squad(1, { 1: 0, 2: 0, 3: 0, 4: 0 }, 0), ...squad(2, { 1: 6, 2: 6, 3: 6, 4: 6 })];
    for (const n of squadNeeds(all, 1)) { expect(n.score).toBeGreaterThanOrEqual(0); expect(n.score).toBeLessThanOrEqual(1); }
  });
});
