import { describe, expect, it } from "vitest";
import { outcomeFromXg } from "@/lib/predict";
import { WHATIF, buildImpacts, simulateLineup, usualXI, validateLineup } from "@/lib/whatif";
import type { Player } from "@/lib/types";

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
    id, code: id, name: `P${id}`, fullName: `P${id}`, team, pos, cost: 50, totalPoints: 0, form: 3, epNext: 3, ppg: 3,
    selected: 1, minutes: 1800, starts: 20, goals: 0, assists: 0, cleanSheets: 0, ...STATS[pos], ict: 0, bonus: 0, saves: 0,
    tackles: 0, recoveries: 0, yellow: 0, red: 0, status: "a", news: "", chance: null, ...over,
  };
};

// Team 1: usual XI (1 GK, 4 DEF, 4 MID, 2 FWD) + bench; team 2 only exists to give the league some average players.
const star = mk(1, 4, { xg: 16, xa: 4 });
const striker = mk(1, 4);
const gk = mk(1, 1);
const defs = [mk(1, 2), mk(1, 2), mk(1, 2), mk(1, 2)];
const mids = [mk(1, 3), mk(1, 3), mk(1, 3), mk(1, 3)];
const baseXI = [gk, ...defs, ...mids, star, striker];
const weakFwd = mk(1, 4, { xg: 2, xa: 0.5, starts: 2, minutes: 400 });
const strongFwd = mk(1, 4, { xg: 20, xa: 6 });
const weakDef = mk(1, 2, { defcon: 8, starts: 3, minutes: 500, xg: 0.3, xa: 0.4 });
const injuredFwd = mk(1, 4, { status: "i", chance: 0, xg: 12, xa: 3 });
const leaguePlayers = [mk(2, 1), mk(2, 2), mk(2, 2), mk(2, 3), mk(2, 3), mk(2, 4), mk(2, 4)];
const everyone = [baseXI, [weakFwd, strongFwd, weakDef, injuredFwd], leaguePlayers].flat();
const impacts = buildImpacts(everyone);
const before = outcomeFromXg(1.8, 1.1);

const swap = (out: Player, into: Player) => baseXI.map((p) => (p === out ? into : p));
const run = (newXI: Player[], side: "home" | "away" = "home") => simulateLineup({ before, side, baseXI, newXI, impacts });

describe("outcomeFromXg", () => {
  it("predicts a score that agrees with the likeliest result, and lists the top scores", () => {
    const strong = outcomeFromXg(2.7, 0.8);
    expect(strong.score[0]).toBeGreaterThan(strong.score[1]);
    expect(outcomeFromXg(0.4, 3.6).score[1]).toBeGreaterThanOrEqual(3);
    const close = outcomeFromXg(1.2, 1.1);
    expect(Math.sign(close.score[0] - close.score[1])).toBe(close.home >= close.away ? 1 : -1);
    expect(close.top).toHaveLength(3);
    expect(close.top[0]!.p).toBeGreaterThanOrEqual(close.top[1]!.p);
    expect(close.over25).toBeGreaterThan(0);
    expect(close.btts).toBeLessThan(1);
  });
  it("probabilities sum to 1", () => {
    const p = outcomeFromXg(1.4, 0.9);
    expect(p.home + p.draw + p.away).toBeCloseTo(1, 5);
  });
  it("equal expected goals give equal win chances", () => {
    const p = outcomeFromXg(1.3, 1.3);
    expect(p.home).toBeCloseTo(p.away, 8);
  });
});

describe("what-if lineup simulator", () => {
  it("an unchanged lineup changes nothing", () => {
    const r = run(baseXI);
    expect(r.attackRatio).toBeCloseTo(1, 8);
    expect(r.oppXgFactor).toBeCloseTo(1, 8);
    expect(r.delta.home).toBeCloseTo(0, 8);
    expect(r.delta.xgH).toBeCloseTo(0, 8);
    expect(r.delta.xgA).toBeCloseTo(0, 8);
  });

  it("dropping the top striker for a weaker one lowers own xG and win chance", () => {
    const r = run(swap(star, weakFwd));
    expect(r.attackRatio).toBeLessThan(1);
    expect(r.after.xgH).toBeLessThan(before.xgH);
    expect(r.after.home).toBeLessThan(before.home);
    expect(r.after.away).toBeGreaterThan(before.away);
    expect(r.after.xgA).toBeCloseTo(before.xgA, 8);
  });

  it("bringing in a better striker raises own xG and win chance", () => {
    const r = run(swap(striker, strongFwd));
    expect(r.attackRatio).toBeGreaterThan(1);
    expect(r.after.home).toBeGreaterThan(before.home);
  });

  it("a weaker defender raises the opponent's expected goals", () => {
    const r = run(swap(defs[0]!, weakDef));
    expect(r.oppXgFactor).toBeGreaterThan(1);
    expect(r.after.xgA).toBeGreaterThan(before.xgA);
  });

  it("the effect lands on the right side when the team plays away", () => {
    const r = run(swap(star, weakFwd), "away");
    expect(r.after.xgA).toBeLessThan(before.xgA);
    expect(r.after.xgH).toBeCloseTo(before.xgH, 8);
    expect(r.after.away).toBeLessThan(before.away);
  });

  it("flags an unavailable player and counts him as contributing nothing", () => {
    const r = run(swap(star, injuredFwd));
    expect(r.warnings).toContainEqual({ code: "unavailable", playerId: injuredFwd.id });
    expect(r.attackRatio).toBeLessThan(run(swap(star, weakFwd)).attackRatio);
    expect(r.after.xgH).toBeLessThan(before.xgH);
  });

  it("keeps every change inside the clamps", () => {
    const [lo, hi] = WHATIF.attackClamp;
    const wrecked = baseXI.map((p) => (p.pos === 1 ? p : { ...p, xg: 0, xa: 0, minutes: 0 }));
    const r = simulateLineup({ before, side: "home", baseXI, newXI: wrecked, impacts: buildImpacts([...wrecked, ...leaguePlayers]) });
    expect(r.attackRatio).toBeGreaterThanOrEqual(lo);
    expect(r.attackRatio).toBeLessThanOrEqual(hi);
    expect(r.after.home + r.after.draw + r.after.away).toBeCloseTo(1, 5);
  });
});

describe("impacts", () => {
  it("goalkeepers carry no attack rating", () => expect(impacts.get(gk.id)?.attack).toBe(0));
  it("players with no minutes fall back to the position average", () => {
    const rookie = mk(1, 3, { minutes: 0, starts: 0, xg: 0, xa: 0, defcon: 0 });
    const imp = buildImpacts([...everyone, rookie]).get(rookie.id)!;
    expect(imp.defence).toBeCloseTo(1, 5);
    const midAvg = buildImpacts([...everyone, rookie]).get(mids[0]!.id)!.attack;
    expect(imp.attack).toBeGreaterThan(0);
    expect(imp.attack).toBeLessThan(midAvg * 1.5);
  });
});

describe("lineup helpers", () => {
  it("flags an illegal shape", () => {
    const codes = validateLineup([gk, mk(1, 1), ...defs.slice(0, 2), ...mids, striker]).map((w) => w.code);
    expect(codes).toEqual(expect.arrayContaining(["size", "gk", "def"]));
  });
  it("a valid XI has no shape warnings", () => expect(validateLineup(baseXI)).toEqual([]));
  it("usualXI picks 11 fit players in a legal shape", () => {
    const injuredRegular = mk(1, 2, { status: "i", chance: 0, starts: 30 });
    const xi = usualXI([...baseXI, injuredRegular, weakFwd, strongFwd]);
    expect(xi).toHaveLength(11);
    expect(xi.filter((p) => p.pos === 1)).toHaveLength(1);
    expect(xi).not.toContain(injuredRegular);
    expect(validateLineup(xi)).toEqual([]);
  });
});
