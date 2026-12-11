import { describe, expect, it } from "vitest";
import { filterMatches, groupLeague, normalizeGroups, normalizeMatches, normalizeStats, positionZone, stageFromSlug, type RawEvent, type RawStanding } from "../lib/nations";

describe("Nations League", () => {
  it("maps all four leagues from group names", () => {
    expect(["Group A1", "Group B4", "Group C3", "Group D2"].map(groupLeague)).toEqual(["A", "B", "C", "D"]);
    expect(groupLeague("LEAGUE C - GROUP 3")).toBe("C");
    expect(groupLeague("Final")).toBeNull();
  });
  it("marks League A top two as quarter-final qualification, never promotion", () => {
    expect([1, 2, 3, 4].map((r) => positionZone("A", r))).toEqual(["qualification", "qualification", "relegationPlayoff", "relegation"]);
  });
  it("marks League B promotion and relegation positions", () => {
    expect([1, 2, 3, 4].map((r) => positionZone("B", r))).toEqual(["promotion", "promotionPlayoff", "relegationPlayoff", "relegation"]);
  });
  it("does not declare League C fourth place automatically relegated", () => {
    expect(positionZone("C", 4)).toBe("relegationRisk");
  });
  it("never assigns a relegation zone in League D", () => {
    expect([1, 2, 3].map((r) => positionZone("D", r))).toEqual(["promotion", "promotionPlayoff", null]);
  });
  it("does not turn unavailable international metrics into zero", () => {
    expect(normalizeStats([{ name: "xg", displayValue: "--" }, { name: "possessionPct", displayValue: "58.8" }, { name: "saves", displayValue: "0" }])).toEqual([{ name: "xg", value: null }, { name: "possessionPct", value: 58.8 }, { name: "saves", value: 0 }]);
  });
  it("sorts group rows using provider rank and preserves standings values", () => {
    const raw: RawStanding[] = [{ id: "1", name: "Group A1", standings: { entries: [
      { team: { id: "2", displayName: "France", abbreviation: "FRA" }, stats: [{ name: "rank", value: 2 }, { name: "points", value: 9 }] },
      { team: { id: "1", displayName: "Italy", abbreviation: "ITA" }, stats: [{ name: "rank", value: 1 }, { name: "gamesPlayed", value: 5 }, { name: "wins", value: 3 }, { name: "ties", value: 1 }, { name: "losses", value: 1 }, { name: "points", value: 10 }, { name: "pointDifferential", value: 5 }] },
    ] } }];
    const groups = normalizeGroups(raw);
    expect(groups[0]?.rows[0]).toMatchObject({ team: { name: "Italy" }, rank: 1, played: 5, won: 3, drawn: 1, lost: 1, points: 10, gd: 5 });
  });
  it("filters international fixtures by season, league, stage and matchday", () => {
    const event: RawEvent = { id: "10", date: "2026-09-24T16:00Z", season: { year: 2026, slug: "league-phase" }, competitions: [{ group: { name: "Group A1" }, venue: { fullName: "Stadium" }, status: { type: { state: "post", completed: true } }, competitors: [{ homeAway: "home", score: "1", team: { id: "1", displayName: "France", abbreviation: "FRA" } }, { homeAway: "away", score: "2", team: { id: "2", displayName: "Italy", abbreviation: "ITA" } }] }] };
    const matches = normalizeMatches([event, { ...event, id: "11", season: { year: 2024, slug: "final" } }], 2026, []);
    expect(matches).toHaveLength(1);
    expect(filterMatches(matches, "A", "groups", "2026-09-24")[0]).toMatchObject({ id: "10", stadium: "Stadium", hs: "1", as: "2" });
    expect(filterMatches(matches, "B", "groups")).toHaveLength(0);
    expect(filterMatches(matches, "A", "final")).toHaveLength(0);
    expect(filterMatches(matches, "A", "groups", "2026-09-25")).toHaveLength(0);
  });
  it("maps knockout stages without presenting unknown stages as group matches", () => {
    expect(["quarterfinals", "semifinals", "final", "relegation-playoffs"].map(stageFromSlug)).toEqual(["quarters", "semis", "final", "playoffs"]);
    expect(stageFromSlug("unknown")).toBeNull();
  });
});