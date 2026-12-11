import { describe, expect, it } from "vitest";
import { CLUB_ELO, defaultWeek, leagueBySlug, leagueEloMatches, LEAGUES, normalizeLeagueMatches, normalizeTable, weekOf } from "@/lib/leagues";
import { runElo } from "@/lib/nations-elo";
import { currentSeason } from "@/lib/leagues.functions";
import type { RawEvent } from "@/lib/nations";

const ev = (id: string, date: string, year: number, h: [string, string], a: [string, string], state: "pre" | "in" | "post", hs = "", as = ""): RawEvent => ({
  id, date, season: { year, slug: `${year}-laliga` },
  competitions: [{ status: { type: { state, completed: state === "post" } }, venue: { fullName: "Stadium" }, competitors: [
    { homeAway: "home", score: hs, team: { id: h[0], displayName: h[1], abbreviation: h[1].slice(0, 3).toUpperCase() } },
    { homeAway: "away", score: as, team: { id: a[0], displayName: a[1], abbreviation: a[1].slice(0, 3).toUpperCase() } },
  ] }],
});
const RMA: [string, string] = ["1", "Real Madrid"], BAR: [string, string] = ["2", "Barcelona"], SEV: [string, string] = ["3", "Sevilla"];

describe("leagues", () => {
  it("has a URL slug for every ESPN league", () => {
    expect(LEAGUES.map((l) => l.id)).toEqual(["esp.1", "ita.1", "ger.1", "fra.1", "ksa.1"]);
    expect(leagueBySlug("laliga")?.id).toBe("esp.1");
    expect(leagueBySlug("egypt")).toBeUndefined();
  });
  it("reads the table with goals for and against", () => {
    const s = (name: string, value: number) => ({ name, value });
    const rows = normalizeTable([{ standings: { entries: [
      { team: { id: "2", displayName: "Barcelona", abbreviation: "BAR" }, stats: [s("rank", 2), s("points", 40), s("gamesPlayed", 16), s("pointsFor", 30), s("pointsAgainst", 10), s("pointDifferential", 20)] },
      { team: { id: "1", displayName: "Real Madrid", abbreviation: "RMA" }, stats: [s("rank", 1), s("points", 45), s("gamesPlayed", 16), s("pointsFor", 62), s("pointsAgainst", 18), s("pointDifferential", 44)] },
    ] } }]);
    expect(rows.map((r) => r.team.name)).toEqual(["Real Madrid", "Barcelona"]);
    expect(rows[0]).toMatchObject({ points: 45, gf: 62, ga: 18, gd: 44, played: 16 });
  });
  it("keeps only this season's matches, without scores before kick-off", () => {
    const list = normalizeLeagueMatches([
      ev("9", "2027-01-10T20:00Z", 2026, RMA, BAR, "pre", "0", "0"),
      ev("8", "2026-09-01T20:00Z", 2026, BAR, SEV, "post", "2", "1"),
      ev("7", "2026-03-01T20:00Z", 2025, BAR, SEV, "post", "1", "1"),
      ev("8", "2026-09-01T20:00Z", 2026, BAR, SEV, "post", "2", "1"),
    ], 2026);
    expect(list.map((m) => m.id)).toEqual(["8", "9"]);
    expect(list[1]).toMatchObject({ state: "pre", hs: null, as: null });
    expect(list[0]).toMatchObject({ state: "post", hs: "2", as: "1", stadium: "Stadium" });
  });
  it("browses by Monday-to-Sunday week and opens on the next match", () => {
    expect(weekOf("2026-12-13T20:00Z")).toBe("2026-12-07"); // Sunday belongs to the week starting Monday 7th
    expect(weekOf("2026-12-14T10:00Z")).toBe("2026-12-14");
    const list = normalizeLeagueMatches([ev("1", "2026-12-06T20:00Z", 2026, RMA, BAR, "post", "1", "0"), ev("2", "2026-12-20T20:00Z", 2026, BAR, SEV, "pre")], 2026);
    expect(defaultWeek(list, "2026-12-12T00:00:00Z")).toBe("2026-12-14");
    expect(defaultWeek(list.slice(0, 1), "2026-12-12T00:00:00Z")).toBe("2026-11-30");
  });
  it("rates clubs across seasons and predicts the stronger home side", () => {
    const history = [1, 2, 3, 4].map((i) => ev(`h${i}`, `2025-0${i}-01T20:00Z`, 2025, RMA, SEV, "post", "3", "0"));
    const games = leagueEloMatches([...history, ev("next", "2026-12-20T20:00Z", 2026, RMA, SEV, "pre")]);
    const p = runElo(games, "9999", CLUB_ELO).predictions.get("next")!;
    expect(p.home).toBeGreaterThan(p.away);
    expect(p.homeRating).toBeGreaterThan(CLUB_ELO.seed);
  });
  it("starts a new season in July", () => {
    expect(currentSeason(new Date("2026-12-12"))).toBe(2026);
    expect(currentSeason(new Date("2027-03-01"))).toBe(2026);
    expect(currentSeason(new Date("2027-07-15"))).toBe(2027);
  });
});
