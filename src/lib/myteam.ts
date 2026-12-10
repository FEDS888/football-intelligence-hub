// "My Team": a manager's own FPL squad, edited in FEDS (subs, transfers, captain, chips) and scored with the FEDS
// points forecast. Pure functions only; the FPL fetch lives in fpl.functions.ts and the UI in components/feds/MyTeam.tsx (a tab of the Fantasy page).
import type { Player } from "./types";

export type Chip = "bboost" | "3xc" | "freehit" | "wildcard";
export const CHIPS: Chip[] = ["bboost", "3xc", "freehit", "wildcard"];
export const HIT_COST = 4;
export const MAX_FREE_TRANSFERS = 5;

/** 11 starters, then 4 bench slots: bench[0] is the goalkeeper, bench[1..3] the outfield subs in auto-sub order. */
export type Lineup = { xi: number[]; bench: number[]; captain: number; vice: number };

/** A manager's squad as imported from FPL (the squad from the latest deadline that has passed). */
export type FplTeam = {
  id: number;
  name: string;
  manager: string;
  /** Gameweek the picks were made for. */
  event: number;
  lineup: Lineup;
  /** Money in the bank, in tenths of £m. */
  bank: number;
  chipsUsed: { chip: string; event: number }[];
};

/** Everything the user changed on top of the imported team. Saved per user for one gameweek. */
export type Plan = { gw: number; lineup: Lineup; chip: Chip | null; freeTransfers: number };

type ById = Map<number, Player>;
const all = (l: Lineup) => [...l.xi, ...l.bench];

// ---------- import ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Build the team from the public FPL endpoints: /entry/{id}/, /entry/{id}/event/{gw}/picks/ and /entry/{id}/history/.
 * When Free Hit was played in that gameweek the squad reverts afterwards, so pass the previous gameweek's picks as
 * `revertPicks` and they are used instead.
 */
export function mapFplTeam(entry: any, picks: any, history: any, revertPicks?: any): FplTeam {
  const src = picks?.active_chip === "freehit" && revertPicks?.picks ? revertPicks : picks;
  const list = [...(src?.picks ?? [])].sort((a: any, b: any) => a.position - b.position);
  if (list.length !== 15) throw new Error("FPL team has no complete squad yet");
  const ids = list.map((p: any) => Number(p.element));
  const captain = Number(list.find((p: any) => p.is_captain)?.element ?? ids[0]);
  const vice = Number(list.find((p: any) => p.is_vice_captain)?.element ?? ids[1]);
  return {
    id: Number(entry.id),
    name: String(entry.name ?? ""),
    manager: `${entry.player_first_name ?? ""} ${entry.player_last_name ?? ""}`.trim(),
    event: Number(picks?.entry_history?.event ?? entry.current_event),
    lineup: { xi: ids.slice(0, 11), bench: ids.slice(11), captain, vice },
    bank: Number(picks?.entry_history?.bank ?? entry.last_deadline_bank ?? 0),
    chipsUsed: (history?.chips ?? []).map((c: any) => ({ chip: String(c.name), event: Number(c.event) })),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** FPL team IDs are positive integers; accept a pasted URL like .../entry/1234567/event/12 too. */
export function parseTeamId(input: string): number | null {
  const s = input.trim();
  const fromUrl = s.match(/entry\/(\d+)/);
  const raw = fromUrl ? fromUrl[1]! : s;
  if (!/^\d{1,10}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 && n < 2_000_000_000 ? n : null;
}

// ---------- rules ----------

export function formationOk(xi: number[], byId: ById) {
  const c: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const id of xi) {
    const p = byId.get(id);
    if (!p) return false;
    c[p.pos] += 1;
  }
  return xi.length === 11 && c[1] === 1 && c[2] >= 3 && c[3] >= 2 && c[4] >= 1;
}

/** Chips follow the two-halves rule (one of each chip in GW1-19 and one in GW20-38). */
export function chipAvailable(chip: Chip, used: FplTeam["chipsUsed"], gw: number) {
  const half = (e: number) => (e <= 19 ? 1 : 2);
  return !used.some((u) => u.chip === chip && half(u.event) === half(gw));
}

/** Players in the edited squad that were not in the imported one. */
export function transfersMade(original: Lineup, current: Lineup) {
  const before = new Set(all(original));
  const after = new Set(all(current));
  return {
    in: all(current).filter((id) => !before.has(id)),
    out: all(original).filter((id) => !after.has(id)),
  };
}

export function transferHit(count: number, freeTransfers: number, chip: Chip | null) {
  if (chip === "wildcard" || chip === "freehit") return 0;
  return Math.max(0, count - freeTransfers) * HIT_COST;
}

/** Bank after transfers, valuing players at today's price (FPL does not publish a manager's selling prices). */
export function bankAfter(originalBank: number, original: Lineup, current: Lineup, byId: ById) {
  const t = transfersMade(original, current);
  const cost = (ids: number[]) => ids.reduce((s, id) => s + (byId.get(id)?.cost ?? 0), 0);
  return originalBank + cost(t.out) - cost(t.in);
}

export function clubCounts(l: Lineup, byId: ById) {
  const m = new Map<number, number>();
  for (const id of all(l)) {
    const t = byId.get(id)?.team;
    if (t != null) m.set(t, (m.get(t) ?? 0) + 1);
  }
  return m;
}

// ---------- edits (each returns a new lineup, or null when the move is not allowed) ----------

const passArmband = (l: Lineup, from: number, to: number): Lineup => ({
  ...l,
  captain: l.captain === from ? to : l.captain === to ? from : l.captain,
  vice: l.vice === from ? to : l.vice === to ? from : l.vice,
});

/** Swap a starter with a bench player (or two bench players to reorder the bench). Starters keep a legal formation. */
export function substitute(l: Lineup, a: number, b: number, byId: ById): Lineup | null {
  const pa = byId.get(a), pb = byId.get(b);
  if (!pa || !pb || a === b) return null;
  const aXi = l.xi.indexOf(a), bXi = l.xi.indexOf(b);
  const aB = l.bench.indexOf(a), bB = l.bench.indexOf(b);
  if (aXi >= 0 && bXi >= 0) return null;
  if (aB >= 0 && bB >= 0) {
    if (aB === 0 || bB === 0) return null; // the bench goalkeeper slot only holds a goalkeeper
    const bench = [...l.bench];
    bench[aB] = b;
    bench[bB] = a;
    return { ...l, bench };
  }
  const [starter, sub] = aXi >= 0 ? [a, b] : [b, a];
  if ((byId.get(starter)!.pos === 1) !== (byId.get(sub)!.pos === 1)) return null;
  const xi = l.xi.map((id) => (id === starter ? sub : id));
  if (!formationOk(xi, byId)) return null;
  const bench = l.bench.map((id) => (id === sub ? starter : id));
  // The armband goes with the shirt: a benched captain hands it to the player coming in.
  return passArmband({ ...l, xi, bench }, starter, sub);
}

/** Replace a squad player with a new one of the same position. Budget and club limits are checked separately. */
export function transfer(l: Lineup, outId: number, inId: number, byId: ById): Lineup | null {
  const po = byId.get(outId), pi = byId.get(inId);
  if (!po || !pi || po.pos !== pi.pos || all(l).includes(inId) || !all(l).includes(outId)) return null;
  const swap = (ids: number[]) => ids.map((id) => (id === outId ? inId : id));
  return {
    xi: swap(l.xi),
    bench: swap(l.bench),
    captain: l.captain === outId ? inId : l.captain,
    vice: l.vice === outId ? inId : l.vice,
  };
}

export function setCaptain(l: Lineup, id: number): Lineup | null {
  if (!l.xi.includes(id)) return null;
  return { ...l, captain: id, vice: l.vice === id ? l.captain : l.vice };
}

export function setVice(l: Lineup, id: number): Lineup | null {
  if (!l.xi.includes(id)) return null;
  return { ...l, vice: id, captain: l.captain === id ? l.vice : l.captain };
}

/** Best legal XI, bench order and captaincy for the squad, by forecast points. */
export function bestLineup(l: Lineup, byId: ById, xp: (id: number) => number): Lineup {
  const squad = all(l).filter((id) => byId.has(id));
  const by = (a: number, b: number) => xp(b) - xp(a);
  const of = (pos: number) => squad.filter((id) => byId.get(id)!.pos === pos).sort(by);
  const xi = [of(1)[0], ...of(2).slice(0, 3), ...of(3).slice(0, 2), ...of(4).slice(0, 1)].filter((x): x is number => x != null);
  const rest = squad.filter((id) => byId.get(id)!.pos !== 1 && !xi.includes(id)).sort(by);
  xi.push(...rest.slice(0, 11 - xi.length));
  const bench = [
    ...of(1).filter((id) => !xi.includes(id)),
    ...squad.filter((id) => byId.get(id)!.pos !== 1 && !xi.includes(id)).sort(by),
  ];
  const ranked = [...xi].sort(by);
  const order = (ids: number[]) => [...ids].sort((a, b) => byId.get(a)!.pos - byId.get(b)!.pos);
  return { xi: order(xi), bench, captain: ranked[0]!, vice: ranked[1]! };
}

// ---------- scoring ----------

export type PlayerScore = { id: number; pts: number; mult: number; role: "xi" | "bench" | "subIn" | "subOut" };
export type TeamScore = {
  total: number;
  hit: number;
  net: number;
  captain: number | null;
  subs: { out: number; in: number }[];
  players: Map<number, PlayerScore>;
};

/**
 * Expected points for a gameweek. `xp(id)` is the FEDS forecast; `plays(id)` says whether the player is expected to
 * feature at all (has a fixture and is not ruled out). Non-playing starters are auto-subbed from the bench in order,
 * keeping a legal formation, and a non-playing captain passes the armband to the vice, as FPL does.
 */
export function scoreTeam(
  l: Lineup,
  opts: { xp: (id: number) => number; plays: (id: number) => boolean; byId: ById; chip: Chip | null; hit?: number },
): TeamScore {
  const { xp, plays, byId, chip } = opts;
  const players = new Map<number, PlayerScore>();
  let xi = [...l.xi];
  const subs: { out: number; in: number }[] = [];
  if (chip !== "bboost") {
    const used = new Set<number>();
    for (const out of l.xi) {
      if (plays(out)) continue;
      const isGk = byId.get(out)?.pos === 1;
      const candidates = isGk ? [l.bench[0]] : l.bench.slice(1);
      for (const c of candidates) {
        if (c == null || used.has(c) || !plays(c)) continue;
        const trial = xi.map((id) => (id === out ? c : id));
        if (!formationOk(trial, byId)) continue;
        xi = trial;
        used.add(c);
        subs.push({ out, in: c });
        break;
      }
    }
  }
  const counted = chip === "bboost" ? [...l.xi, ...l.bench] : xi;
  const captain = plays(l.captain) ? l.captain : plays(l.vice) && counted.includes(l.vice) ? l.vice : null;
  const capMult = chip === "3xc" ? 3 : 2;
  let total = 0;
  for (const id of [...l.xi, ...l.bench]) {
    const subbedOut = subs.some((s) => s.out === id);
    const subbedIn = subs.some((s) => s.in === id);
    const inPlay = counted.includes(id);
    const mult = !inPlay ? 0 : id === captain ? capMult : 1;
    const pts = xp(id);
    total += pts * mult;
    players.set(id, { id, pts, mult, role: subbedOut ? "subOut" : subbedIn ? "subIn" : l.xi.includes(id) ? "xi" : "bench" });
  }
  const hit = opts.hit ?? 0;
  return { total, hit, net: total - hit, captain, subs, players };
}

/** Whether a player is expected to feature: has a fixture this gameweek and is not injured, suspended or gone. */
export function expectedToPlay(p: Player | undefined, fixtures: number) {
  if (!p || fixtures === 0 || p.chance === 0) return false;
  // FPL marks doubts as "d" with a chance; "i"/"s"/"u"/"n" without a positive chance means ruled out.
  return !["i", "s", "u", "n"].includes(p.status) || (p.chance != null && p.chance > 0);
}
