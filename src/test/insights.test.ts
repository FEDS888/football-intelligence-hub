import { describe, expect, it } from "vitest";
import { buildInsights, countAr, lastFinishedGw, xgTable } from "@/lib/insights";
import type { Bootstrap, Fixture, Player } from "@/lib/types";

const team = (id: number, name: string) => ({ id, code: id, name, short: name.slice(0, 3).toUpperCase() });
const teams = [team(1, "Alpha"), team(2, "Bravo"), team(3, "Charlie"), team(4, "Delta")];
const fx = (id: number, event: number, home: number, away: number, hs: number | null, as: number | null, xg?: [number, number]): Fixture => ({
  id, event, kickoff: null, home, away, hs, as, finished: hs != null, started: hs != null, minutes: hs != null ? 90 : 0, hDiff: 3, aDiff: 3,
  ...(xg ? { xgH: xg[0], xgA: xg[1] } : {}),
});
const player = (id: number, name: string, t: number, pos: 1 | 2 | 3 | 4, extra: Partial<Player>): Player => ({
  id, code: id, name, fullName: name, team: t, pos, cost: 60, totalPoints: 0, form: 0, epNext: 0, ppg: 0, selected: 5, minutes: 900,
  starts: 10, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0, tackles: 0, recoveries: 0, defcon: 0,
  yellow: 0, red: 0, status: "a", news: "", chance: null, ...extra,
});

// Alpha keeps winning 1-0 while creating far less than its opponents; Bravo keeps losing on better chances.
const season: Fixture[] = [];
let id = 1;
for (let gw = 1; gw <= 6; gw++) {
  season.push(fx(id++, gw, 1, 2, 1, 0, [0.4, 2.2]));
  season.push(fx(id++, gw, 3, 4, 1, 1, [1.1, 1.0]));
}
season.push(fx(id++, 7, 4, 1, null, null));

const b: Bootstrap = {
  teams, events: [],
  players: [
    player(10, "Sniper", 1, 4, { goals: 9, xg: 4.5 }),
    player(11, "Wasteful", 2, 4, { goals: 1, xg: 5.2 }),
    player(12, "Maestro", 3, 3, { assists: 1, xa: 4.0 }),
    player(13, "Wall", 4, 2, { defcon: 150, minutes: 900 }),
    player(14, "Cameo", 4, 2, { defcon: 30, minutes: 100 }),
  ],
};

describe("insights", () => {
  it("finds the last fully finished gameweek", () => {
    expect(lastFinishedGw(season)).toBe(6);
  });
  it("compares points with points deserved by chances", () => {
    const rows = xgTable(teams, season);
    const alpha = rows.find((r) => r.team.id === 1)!, bravo = rows.find((r) => r.team.id === 2)!;
    expect(alpha.pts).toBe(18);
    expect(alpha.xpts).toBeLessThan(6);
    expect(bravo.diff).toBeLessThan(-6);
  });
  it("builds the lucky/unlucky, finishing, creator and defender insights from the numbers", () => {
    const { gw, insights } = buildInsights(b, season);
    expect(gw).toBe(6);
    const kinds = insights.map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(["luckyTeam", "unluckyTeam", "hotFinisher", "dueGoal", "unluckyCreator", "defender"]));
    expect(insights.find((i) => i.kind === "luckyTeam")!.team!.name).toBe("Alpha");
    expect(insights.find((i) => i.kind === "hotFinisher")!.value).toBe("+4.5");
    expect(insights.find((i) => i.kind === "dueGoal")!.player!.name).toBe("Wasteful");
    expect(insights.find((i) => i.kind === "defender")!.player!.name).toBe("Wall"); // Cameo has too few minutes
    expect(insights.find((i) => i.kind === "xgInjustice")!.team!.name).toBe("Alpha");
    for (const i of insights) expect(i.headline.ar.length * i.headline.en.length * i.detail.ar.length).toBeGreaterThan(0);
  });
  it("uses correct Arabic number agreement", () => {
    expect(countAr(1, "هدف", "هدفين", "أهداف")).toBe("هدف واحد");
    expect(countAr(2, "هدف", "هدفين", "أهداف")).toBe("هدفين");
    expect(countAr(5, "هدف", "هدفين", "أهداف")).toBe("5 أهداف");
    expect(countAr(12, "هدف", "هدفين", "أهداف")).toBe("12 هدف");
  });
});
