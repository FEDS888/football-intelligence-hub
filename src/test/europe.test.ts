import { describe, expect, it } from "vitest";
import { mapEuroEvents, mergeSchedules } from "@/lib/europe";
import { FATIGUE, fatigueFor } from "@/lib/match-context";

const teams = [
  { id: 1, code: 3, name: "Arsenal", short: "ARS" },
  { id: 18, code: 6, name: "Spurs", short: "TOT" },
  { id: 16, code: 17, name: "Nott'm Forest", short: "NFO" },
];
const ev = (id: string, date: string, home: string, away: string) => ({
  id, date, competitions: [{ competitors: [{ homeAway: "home", team: { displayName: home } }, { homeAway: "away", team: { displayName: away } }] }],
});

describe("European schedule", () => {
  it("maps ESPN club names to FPL teams and skips foreign clubs and duplicates", () => {
    const s = mapEuroEvents([
      ev("1", "2026-10-21T19:00Z", "Arsenal", "Real Madrid"),
      ev("1", "2026-10-21T19:00Z", "Arsenal", "Real Madrid"),
      ev("2", "2026-10-23T19:00Z", "FC Porto", "Tottenham Hotspur"),
      ev("3", "2026-10-23T16:45Z", "Nottingham Forest", "Lyon"),
    ], "uel", teams);
    expect(s[1]).toEqual([{ date: "2026-10-21T19:00Z", comp: "uel", home: true }]);
    expect(s[18]).toEqual([{ date: "2026-10-23T19:00Z", comp: "uel", home: false }]);
    expect(s[16]?.length).toBe(1);
    const merged = mergeSchedules([s, { 1: [{ date: "2026-09-01T19:00Z", comp: "ucl", home: false }] }]);
    expect(merged[1]!.map((m) => m.date)).toEqual(["2026-09-01T19:00Z", "2026-10-21T19:00Z"]);
  });

  it("lowers a side's xG after a European match within the window, a little before one", () => {
    const euro = [{ date: "2026-10-23T19:00Z", comp: "uel" as const, home: false }];
    const after = fatigueFor("2026-10-26T14:00:00Z", euro);
    expect(after.factor).toBeCloseTo(Math.exp(-FATIGUE.afterEuropeDrop), 8);
    expect(after.note).toMatchObject({ kind: "after", days: 3 });
    const before = fatigueFor("2026-10-20T14:00:00Z", euro);
    expect(before.factor).toBeCloseTo(Math.exp(-FATIGUE.beforeEuropeDrop), 8);
    expect(before.note?.kind).toBe("before");
    expect(fatigueFor("2026-11-02T14:00:00Z", euro)).toEqual({ factor: 1, note: null });
    expect(fatigueFor("2026-10-26T14:00:00Z", undefined)).toEqual({ factor: 1, note: null });
  });
});
