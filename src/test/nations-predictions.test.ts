import { describe, expect, it } from "vitest";
import { expectancy, goalMultiplier, goalsFor, outcome, predict, runElo, SEED, type EloMatch } from "../lib/nations-elo";
import { eloMatches, normalizeEvents, normalizeLineups, seasonYears, stageFromSlug, type RawEvent } from "../lib/nations";

const m = (id: string, date: string, homeId: string, awayId: string, hg: number | null, ag: number | null, extra: Partial<EloMatch> = {}): EloMatch =>
  ({ id, date, homeId, awayId, hg, ag, neutral: false, tier: "A", ...extra });

describe("Nations League Elo", () => {
  it("gives equal teams half the expectancy and rewards bigger wins more", () => {
    expect(expectancy(0)).toBeCloseTo(0.5);
    expect(expectancy(400)).toBeCloseTo(10 / 11);
    expect([1, 2, 3, 4].map(goalMultiplier)).toEqual([1, 1.5, 1.75, 1.875]);
  });
  it("turns expected goals into probabilities that add up to one", () => {
    const o = outcome(1.5, 1.1);
    expect(o.home + o.draw + o.away).toBeCloseTo(1);
    expect(o.home).toBeGreaterThan(o.away);
    // Headline score follows the favourite (the single likeliest scoreline here would be 1-1).
    expect(o.score).toEqual([1, 0]);
    expect(o.top[0]!.score).toEqual([1, 1]);
    expect(o.top).toHaveLength(3);
    expect(o.over25).toBeGreaterThan(0.3);
    expect(o.btts).toBeGreaterThan(0.3);
  });
  it("splits goals so the Poisson model matches the Elo expectancy", () => {
    const [lh, la] = goalsFor(0.7, 2.6);
    expect(lh + la).toBeCloseTo(2.6);
    const o = outcome(lh, la);
    expect(o.home + o.draw / 2).toBeCloseTo(0.7, 3);
  });
  it("gives the home side an edge only away from neutral venues", () => {
    expect(predict(1600, 1600, false, 2.6).home).toBeGreaterThan(predict(1600, 1600, false, 2.6).away);
    const n = predict(1600, 1600, true, 2.6);
    expect(n.home).toBeCloseTo(n.away, 5);
  });
  it("seeds new teams by league and moves ratings after results", () => {
    const r = runElo([m("1", "2024-09-05", "x", "y", 3, 0, { tier: "C" }), m("2", "2024-10-10", "x", "y", null, null, { tier: "C" })]);
    expect(r.ratings.get("x")! + r.ratings.get("y")!).toBeCloseTo(2 * SEED.C);
    expect(r.ratings.get("x")!).toBeGreaterThan(SEED.C);
    const next = r.predictions.get("2")!;
    expect(next.home).toBeGreaterThan(next.away);
    expect(next.homeRating).toBeGreaterThan(next.awayRating);
  });
  it("predicts each finished match before using its result (walk-forward check)", () => {
    const r = runElo([m("1", "2024-09-05", "x", "y", 2, 0), m("2", "2024-10-10", "y", "x", 0, 1), m("3", "2023-01-01", "x", "y", 1, 1)]);
    expect(r.backtest.n).toBe(2); // the 2023 match is before the check window
    expect(r.predictions.get("3")!.homeRating).toBe(SEED.A);
  });
});

describe("Nations League feed", () => {
  it("reads a season as whole calendar years and knows every playoff slug", () => {
    expect(seasonYears(2026)).toEqual([2026, 2027]);
    expect(["promotionrelegation-playoffs", "third-place-match", "league-b"].map(stageFromSlug)).toEqual(["playoffs", "third", "groups"]);
  });
  it("builds Elo input with tiers, neutral finals and no scores before full time", () => {
    const ev = (id: string, slug: string, state: string, group?: string): RawEvent => ({
      id, date: "2026-09-05T18:45Z", season: { year: 2026, slug },
      competitions: [{ ...(group ? { group: { name: group } } : {}), status: { type: { state, completed: state === "post" } }, competitors: [
        { homeAway: "home", score: "2", team: { id: "1", displayName: "A", abbreviation: "A" } },
        { homeAway: "away", score: "1", team: { id: "2", displayName: "B", abbreviation: "B" } },
      ] }],
    });
    const out = eloMatches([ev("1", "league-phase", "post", "Group B2"), ev("2", "final", "pre"), ev("1", "league-phase", "post"), ev("3", "league-d", "post")]);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ tier: "B", hg: 2, ag: 1, neutral: false });
    expect(out[1]).toMatchObject({ neutral: true, hg: null, ag: null });
    expect(out[2]).toMatchObject({ tier: "D" });
  });
  it("orders lineups by formation place and lists used subs first", () => {
    const [l] = normalizeLineups([{ team: { id: "9" }, formation: "4-3-3", roster: [
      { starter: true, formationPlace: "2", athlete: { id: "b", displayName: "Back" }, position: { abbreviation: "D" } },
      { starter: true, formationPlace: "1", athlete: { id: "g", displayName: "Keeper" }, position: { abbreviation: "G" } },
      { starter: false, athlete: { id: "u", displayName: "Unused" } },
      { starter: false, subbedIn: true, athlete: { id: "s", displayName: "Sub" } },
    ] }]);
    expect(l!.formation).toBe("4-3-3");
    expect(l!.starters.map((p) => p.name)).toEqual(["Keeper", "Back"]);
    expect(l!.subs.map((p) => p.name)).toEqual(["Sub", "Unused"]);
  });
  it("lists goals and cards and credits own goals to the side that benefits", () => {
    const ev = (type: string, team: string, who: string[], minute: string) => ({ type: { type }, team: { id: team }, clock: { displayValue: minute }, participants: who.map((n) => ({ athlete: { displayName: n } })) });
    const raw = [ev("goal---header", "1", ["Scorer", "Helper"], "10'"), ev("yellow-card", "2", ["Hard"], "20'"), ev("substitution", "1", ["In", "Out"], "60'"), ev("own-goal", "2", ["Unlucky"], "70'"), ev("penalty---missed", "2", ["Miss"], "80'")];
    // Final score 2-0 to the home side: ESPN's own-goal label points at the player's team, so it is flipped.
    const out = normalizeEvents(raw, "1", "2", 2, 0);
    expect(out.map((e) => e.kind)).toEqual(["goal", "yellow", "ownGoal"]);
    expect(out[0]).toMatchObject({ player: "Scorer", assist: "Helper", minute: "10'" });
    expect(out[2]!.teamId).toBe("1");
    // If the label already matches the score, it is kept.
    expect(normalizeEvents(raw, "1", "2", 1, 1)[2]!.teamId).toBe("2");
  });
});
