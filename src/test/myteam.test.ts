import { describe, expect, it } from "vitest";
import {
  bankAfter, bestLineup, chipAvailable, clubCounts, expectedToPlay, formationOk, mapFplTeam, parseTeamId, scoreTeam,
  setCaptain, setVice, substitute, transfer, transferHit, transfersMade, type Lineup,
} from "@/lib/myteam";
import type { Player } from "@/lib/types";

const mk = (id: number, pos: 1 | 2 | 3 | 4, team = id, cost = 50, extra: Partial<Player> = {}): Player => ({
  id, code: id, name: `P${id}`, fullName: `P${id}`, team, pos, cost, totalPoints: 0, form: 0, epNext: 0, ppg: 0,
  selected: 1, minutes: 900, starts: 10, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0,
  tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status: "a", news: "", chance: null, ...extra,
});

// Squad: GK 1,2 · DEF 3-7 · MID 8-12 · FWD 13-15. XI is 3-4-3 style: 1, 3,4,5, 8,9,10,11, 13,14,15 -> 1-3-4-3.
const squad = [
  mk(1, 1), mk(2, 1), mk(3, 2), mk(4, 2), mk(5, 2), mk(6, 2), mk(7, 2),
  mk(8, 3), mk(9, 3), mk(10, 3), mk(11, 3), mk(12, 3), mk(13, 4), mk(14, 4), mk(15, 4),
  mk(20, 3, 99, 60), mk(21, 2, 99, 45), mk(22, 1, 99, 40),
];
const byId = new Map(squad.map((p) => [p.id, p]));
const base: Lineup = { xi: [1, 3, 4, 5, 8, 9, 10, 11, 13, 14, 15], bench: [2, 6, 7, 12], captain: 13, vice: 8 };
const xpTable: Record<number, number> = { 1: 4, 2: 3, 3: 4, 4: 3, 5: 2, 6: 5, 7: 1, 8: 6, 9: 5, 10: 4, 11: 3, 12: 2, 13: 8, 14: 2, 15: 1, 20: 9, 21: 6 };
const xp = (id: number) => xpTable[id] ?? 0;
const always = () => true;

describe("FPL team import", () => {
  const picks = (ids: number[], cap: number, vc: number, chip: string | null = null) => ({
    active_chip: chip,
    entry_history: { event: 15, bank: 12 },
    picks: ids.map((element, i) => ({ element, position: i + 1, is_captain: element === cap, is_vice_captain: element === vc })),
  });
  const entry = { id: 77, name: "Ebram FC", player_first_name: "Ebram", player_last_name: "M", current_event: 15 };
  const history = { chips: [{ name: "wildcard", event: 3 }, { name: "bboost", event: 21 }] };
  const ids = [...base.xi, ...base.bench];

  it("maps picks into XI, bench, armbands, bank and chips", () => {
    const t = mapFplTeam(entry, picks(ids, 13, 8), history);
    expect(t.lineup).toEqual(base);
    expect(t).toMatchObject({ id: 77, name: "Ebram FC", manager: "Ebram M", event: 15, bank: 12 });
    expect(t.chipsUsed).toEqual([{ chip: "wildcard", event: 3 }, { chip: "bboost", event: 21 }]);
  });
  it("uses the pre-Free-Hit squad because it reverts next gameweek", () => {
    const fh = picks([...ids.slice(0, 14), 20], 13, 8, "freehit");
    const t = mapFplTeam(entry, fh, history, picks(ids, 14, 9));
    expect(t.lineup.bench).toContain(12);
    expect(t.lineup.captain).toBe(14);
  });
  it("rejects an incomplete squad", () => expect(() => mapFplTeam(entry, picks(ids.slice(0, 10), 1, 3), history)).toThrow());
  it("parses a team ID or a pasted FPL link", () => {
    expect(parseTeamId(" 1234567 ")).toBe(1234567);
    expect(parseTeamId("https://fantasy.premierleague.com/entry/987654/event/15")).toBe(987654);
    expect(parseTeamId("abc")).toBeNull();
    expect(parseTeamId("0")).toBeNull();
  });
});

describe("lineup edits", () => {
  it("keeps a legal formation", () => {
    expect(formationOk(base.xi, byId)).toBe(true);
    // Benching a defender for a midfielder would leave 2 defenders: refused.
    expect(substitute(base, 3, 12, byId)).toBeNull();
  });
  it("subs a forward for a defender when the formation allows it, passing the armband", () => {
    const l = substitute(base, 14, 6, byId)!;
    expect(l.xi).toContain(6);
    expect(l.bench).toContain(14);
    const c = substitute(base, 13, 7, byId)!;
    expect(c.captain).toBe(7); // the captain was benched: the player coming in takes the armband
  });
  it("only swaps goalkeepers with goalkeepers", () => {
    expect(substitute(base, 1, 6, byId)).toBeNull();
    expect(substitute(base, 1, 2, byId)!.xi[0]).toBe(2);
  });
  it("reorders outfield bench players but never the bench goalkeeper slot", () => {
    expect(substitute(base, 6, 12, byId)!.bench).toEqual([2, 12, 7, 6]);
    expect(substitute(base, 2, 6, byId)).toBeNull();
  });
  it("sets captain and vice on starters only", () => {
    expect(setCaptain(base, 8)).toMatchObject({ captain: 8, vice: 13 });
    expect(setVice(base, 13)).toMatchObject({ captain: 8, vice: 13 });
    expect(setCaptain(base, 12)).toBeNull();
  });
});

describe("transfers", () => {
  it("replaces a player of the same position only", () => {
    expect(transfer(base, 9, 21, byId)).toBeNull();
    const l = transfer(base, 9, 20, byId)!;
    expect(l.xi).toContain(20);
    expect(transfersMade(base, l)).toEqual({ in: [20], out: [9] });
  });
  it("prices transfers at today's cost and counts hits", () => {
    const l = transfer(base, 9, 20, byId)!;
    expect(bankAfter(12, base, l, byId)).toBe(2); // 12 + 50 - 60
    expect(transferHit(1, 1, null)).toBe(0);
    expect(transferHit(3, 1, null)).toBe(8);
    expect(transferHit(5, 1, "wildcard")).toBe(0);
    expect(transferHit(5, 0, "freehit")).toBe(0);
  });
  it("counts players per club", () => expect(clubCounts(base, new Map([...byId, [3, mk(3, 2, 1)]])).get(1)).toBe(2));
});

describe("chips", () => {
  const used = [{ chip: "bboost", event: 5 }, { chip: "3xc", event: 25 }];
  it("allows one of each chip per half season", () => {
    expect(chipAvailable("bboost", used, 15)).toBe(false);
    expect(chipAvailable("bboost", used, 22)).toBe(true);
    expect(chipAvailable("3xc", used, 15)).toBe(true);
    expect(chipAvailable("3xc", used, 30)).toBe(false);
  });
});

describe("expected points", () => {
  const xiSum = base.xi.reduce((s, id) => s + xp(id), 0); // 42
  it("adds the captain once more, three times with Triple Captain", () => {
    expect(scoreTeam(base, { xp, plays: always, byId, chip: null }).total).toBe(xiSum + 8);
    expect(scoreTeam(base, { xp, plays: always, byId, chip: "3xc" }).total).toBe(xiSum + 16);
  });
  it("counts the bench with Bench Boost", () => {
    expect(scoreTeam(base, { xp, plays: always, byId, chip: "bboost" }).total).toBe(xiSum + 8 + 3 + 5 + 1 + 2);
  });
  it("auto-subs a non-playing starter and gives the armband to the vice", () => {
    const plays = (id: number) => id !== 13;
    const s = scoreTeam(base, { xp, plays, byId, chip: null });
    // 13 (8 pts, captain) is out: first bench outfielder 6 (5 pts) comes on; vice 8 (6 pts) is doubled.
    expect(s.subs).toEqual([{ out: 13, in: 6 }]);
    expect(s.captain).toBe(8);
    expect(s.total).toBe(xiSum - 8 + 5 + 6);
  });
  it("subtracts transfer hits", () => {
    const s = scoreTeam(base, { xp, plays: always, byId, chip: null, hit: 4 });
    expect(s.net).toBe(s.total - 4);
  });
  it("knows who is expected to play", () => {
    expect(expectedToPlay(mk(1, 1), 1)).toBe(true);
    expect(expectedToPlay(mk(1, 1), 0)).toBe(false);
    expect(expectedToPlay(mk(1, 1, 1, 50, { status: "i", chance: 0 }), 1)).toBe(false);
    expect(expectedToPlay(mk(1, 1, 1, 50, { status: "d", chance: 75 }), 1)).toBe(true);
  });
  it("picks the best legal XI and captain", () => {
    const l = bestLineup(base, byId, xp);
    expect(formationOk(l.xi, byId)).toBe(true);
    expect(l.xi).toContain(6); // 5 pts defender beats 1-2 pts forwards/defenders
    expect(l.captain).toBe(13);
    expect(l.bench[0]).toBe(2);
    expect(new Set([...l.xi, ...l.bench]).size).toBe(15);
  });
});
