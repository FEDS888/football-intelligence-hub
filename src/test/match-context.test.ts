import { describe, expect, it } from "vitest";
import { buildRatings, outcomeFromXg, predictMatch } from "@/lib/predict";
import { adjustForTeamNews, matchFixture, matchPlayer, matchXI, newsRound, normName, predictWithNews } from "@/lib/match-context";
import { buildImpacts } from "@/lib/whatif";
import type { Fixture, Player } from "@/lib/types";

const STATS: Record<1 | 2 | 3 | 4, Pick<Player, "xg" | "xa" | "defcon">> = {
  1: { xg: 0, xa: 0, defcon: 0 },
  2: { xg: 1, xa: 1.5, defcon: 60 },
  3: { xg: 3, xa: 4, defcon: 50 },
  4: { xg: 10, xa: 3, defcon: 10 },
};
let nextId = 1;
const mk = (team: number, pos: 1 | 2 | 3 | 4, over: Partial<Player> = {}): Player => {
  const id = nextId++;
  return {
    id, code: id, name: `P${id}`, fullName: `Player ${id}`, team, pos, cost: 50, totalPoints: 0, form: 3, epNext: 3, ppg: 3,
    selected: 1, minutes: 1800, starts: 20, goals: 0, assists: 0, cleanSheets: 0, ...STATS[pos], ict: 0, bonus: 0, saves: 0,
    tackles: 0, recoveries: 0, yellow: 0, red: 0, status: "a", news: "", chance: null, ...over,
  };
};
const squad = (team: number) => [
  mk(team, 1), mk(team, 1, { starts: 1, minutes: 90 }),
  mk(team, 2), mk(team, 2), mk(team, 2), mk(team, 2), mk(team, 2, { starts: 4, minutes: 400 }),
  mk(team, 3), mk(team, 3), mk(team, 3), mk(team, 3), mk(team, 3, { starts: 4, minutes: 400, xg: 0.5, xa: 0.5 }),
  mk(team, 4, { xg: 16, xa: 4 }), mk(team, 4), mk(team, 4, { starts: 3, minutes: 350, xg: 1, xa: 0.3 }),
];
const home = squad(1), away = squad(2);
const impacts = buildImpacts([...home, ...away]);
const before = outcomeFromXg(1.6, 1.2);
const star = home[12]!;

describe("adjustForTeamNews", () => {
  it("changes nothing when everyone is fit", () => {
    const c = adjustForTeamNews({ before, home, away, impacts });
    expect(c.pred).toEqual(before);
    expect(c.home.source).toBe("none");
    expect(c.away.source).toBe("none");
  });

  it("lowers a side's expected goals when its best forward is out, and lists him", () => {
    const hurt = home.map((p) => (p === star ? { ...p, status: "i", chance: 0, news: "Hamstring" } : p));
    const c = adjustForTeamNews({ before, home: hurt, away, impacts });
    expect(c.pred.xgH).toBeLessThan(before.xgH);
    expect(c.pred.home).toBeLessThan(before.home);
    expect(c.home.source).toBe("availability");
    expect(c.home.out.map((p) => p.id)).toEqual([star.id]);
    expect(c.pred.home + c.pred.draw + c.pred.away).toBeCloseTo(1, 5);
  });

  it("lists doubtful starters and applies a smaller effect than a confirmed absence", () => {
    const doubt = home.map((p) => (p === star ? { ...p, status: "d", chance: 50 } : p));
    const out = home.map((p) => (p === star ? { ...p, status: "i", chance: 0 } : p));
    const d = adjustForTeamNews({ before, home: doubt, away, impacts });
    const o = adjustForTeamNews({ before, home: out, away, impacts });
    expect(d.home.doubtful.map((p) => p.id)).toEqual([star.id]);
    expect(d.pred.xgH).toBeLessThan(before.xgH);
    expect(d.pred.xgH).toBeGreaterThan(o.pred.xgH);
  });

  it("uses the announced XI when all 11 are known, even if FPL still flags a starter", () => {
    const flagged = home.map((p) => (p === star ? { ...p, status: "d", chance: 25 } : p));
    const xi = [home[0]!, ...home.slice(2, 6), ...home.slice(7, 11), star, home[13]!].map((p) => p.id);
    const c = adjustForTeamNews({ before, home: flagged, away, impacts, official: { home: xi } });
    expect(c.home.source).toBe("official");
    expect(c.home.doubtful).toEqual([]);
    expect(c.pred.xgH).toBeCloseTo(before.xgH, 8);
  });

  it("falls back to injury news when the announced XI is incomplete", () => {
    const c = adjustForTeamNews({ before, home, away, impacts, official: { home: [home[0]!.id] } });
    expect(c.home.source).toBe("none");
  });

  it("benching the star in the official XI lowers the forecast", () => {
    const xi = [home[0]!, ...home.slice(2, 6), ...home.slice(7, 11), home[13]!, home[14]!].map((p) => p.id);
    const c = adjustForTeamNews({ before, home, away, impacts, official: { home: xi } });
    expect(c.home.out.map((p) => p.id)).toEqual([star.id]);
    expect(c.pred.home).toBeLessThan(before.home);
  });
});

describe("predictWithNews", () => {
  const fx = (over: Partial<Fixture>): Fixture => ({ id: 1, event: 10, kickoff: "2026-12-13T15:00:00Z", home: 1, away: 2, hs: null, as: null, finished: false, started: false, minutes: 0, hDiff: 3, aDiff: 3, ...over });
  const model = buildRatings([], [{ id: 1, name: "A" }, { id: 2, name: "B" }], {}, 1.2);
  const hurt = [...home.map((p) => (p === star ? { ...p, status: "i", chance: 0 } : p)), ...away];
  const ctx = { players: hurt, impacts, round: 10 };
  it("only adjusts unplayed fixtures of the round the flags describe", () => {
    const plain = predictMatch(model, 1, 2);
    expect(predictWithNews(model, fx({}), ctx).pred.xgH).toBeLessThan(plain.xgH);
    expect(predictWithNews(model, fx({ event: 11 }), ctx).pred).toEqual(plain);
    expect(predictWithNews(model, fx({ started: true }), ctx).pred).toEqual(plain);
  });
});

describe("newsRound", () => {
  const ev = (id: number, o: { isCurrent?: boolean; isNext?: boolean; finished?: boolean }) => ({ id, name: "", deadline: "", isCurrent: false, isNext: false, finished: false, ...o });
  it("is the current round while it is being played, otherwise the next one", () => {
    expect(newsRound({ events: [ev(9, { isCurrent: true }), ev(10, { isNext: true })] })).toBe(9);
    expect(newsRound({ events: [ev(9, { isCurrent: true, finished: true }), ev(10, { isNext: true })] })).toBe(10);
  });
});

describe("matching ESPN lineups to FPL", () => {
  const p = (name: string, fullName: string) => mk(5, 3, { name, fullName });
  const sq = [p("M.Salah", "Mohamed Salah"), p("Bruno G.", "Bruno Guimarães Rodriguez Moura"), p("Rodri", "Rodrigo Hernández Cascante"),
    p("Ødegaard", "Martin Ødegaard"), p("B.Fernandes", "Bruno Borges Fernandes"), p("J.Timber", "Jurriën Timber"), p("Q.Timber", "Quinten Timber")];
  it("normalises accents and punctuation", () => expect(normName("Martin Ødegaard")).toBe("martin odegaard"));
  it("matches full names, web names, surnames and mononyms", () => {
    expect(matchPlayer("Mohamed Salah", sq)?.name).toBe("M.Salah");
    expect(matchPlayer("Martin Odegaard", sq)?.name).toBe("Ødegaard");
    expect(matchPlayer("Rodri", sq)?.name).toBe("Rodri");
    expect(matchPlayer("Bruno Fernandes", sq)?.name).toBe("B.Fernandes");
    expect(matchPlayer("Bruno Guimarães", sq)?.name).toBe("Bruno G.");
    expect(matchPlayer("Jurrien Timber", sq)?.name).toBe("J.Timber");
  });
  it("refuses to guess", () => {
    expect(matchPlayer("Timber", sq)).toBeNull();
    expect(matchPlayer("Unknown Person", sq)).toBeNull();
  });
  it("needs all 11 starters matched", () => {
    expect(matchXI(["Mohamed Salah"], sq)).toBeNull();
    const eleven = Array.from({ length: 11 }, (_, i) => mk(6, 3, { name: `N${i}`, fullName: `First${i} Last${i}` }));
    expect(matchXI(eleven.map((x) => x.fullName), eleven)).toEqual(eleven.map((x) => x.id));
  });
  it("finds the FPL fixture by short code or club name and kick-off time", () => {
    const teams = [{ id: 13, code: 1, name: "Man Utd", short: "MUN" }, { id: 18, code: 2, name: "Spurs", short: "TOT" }];
    const f: Fixture = { id: 77, event: 16, kickoff: "2026-12-13T16:30:00Z", home: 13, away: 18, hs: null, as: null, finished: false, started: false, minutes: 0, hDiff: 3, aDiff: 3 };
    expect(matchFixture({ kickoff: "2026-12-13T16:30Z", homeAbbr: "MUN", awayAbbr: "TOT", homeName: "Manchester United", awayName: "Tottenham Hotspur" }, [f], teams)?.id).toBe(77);
    expect(matchFixture({ kickoff: "2026-12-13T16:30Z", homeAbbr: "MU", awayAbbr: "SPU", homeName: "Manchester United", awayName: "Tottenham Hotspur" }, [f], teams)?.id).toBe(77);
    expect(matchFixture({ kickoff: "2026-12-20T16:30Z", homeAbbr: "MUN", awayAbbr: "TOT", homeName: "", awayName: "" }, [f], teams)).toBeNull();
  });
});
