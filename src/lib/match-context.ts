// Team news on top of the team-level match model: injuries/suspensions (FPL flags) before the lineups are out,
// and the official starting XIs once they are announced (~1 hour before kick-off). Pure functions, see match-context.test.ts.
import { outcomeFromXg, predictMatch, type Prediction, type RatingModel } from "./predict";
import { availability, buildImpacts, simulateLineup, usualXI, type PlayerImpact } from "./whatif";
import type { Bootstrap, Fixture, Player } from "./types";

/** FPL player ids of each side's announced starting XI, keyed by FPL fixture id. */
export type OfficialLineups = Record<number, { home: number[]; away: number[] }>;

export type SideNews = {
  /** "official" = announced XI used; "availability" = injury/suspension flags used; "none" = nothing changed. */
  source: "official" | "availability" | "none";
  /** Usual starters who are out (or not in the announced XI). */
  out: Player[];
  /** Usual starters who are doubtful (FPL chance of playing below 100%). Empty once the XI is official. */
  doubtful: Player[];
};

export type MatchContext = {
  /** Final forecast: team ratings + team news + squad value. */
  pred: Prediction;
  /** Team ratings only. */
  base: Prediction;
  home: SideNews;
  away: SideNews;
  /** Multiplier on home xG (and divisor on away xG) from the FPL price of each side's XI; 1 = no effect. */
  priceFactor: number;
};

/**
 * FPL prices as a second, independent opinion of squad quality (FPL sets them from pre-season expectations and the
 * crowd moves them). Home xG is multiplied, and away xG divided, by (home XI price / away XI price)^exponent.
 * Chosen leave-one-season-out on 2023-26 (1,140 matches), stronger in the first 10 gameweeks when the ratings know least:
 * with the announced XI RPS 0.1995 -> 0.1976, log loss 0.9794 -> 0.9724. See docs/accuracy.md.
 */
export const PRICE = {
  earlyRounds: 10,
  /** Exponent with the announced XI (price of the 11 starters). */
  official: { early: 0.7, late: 0.3 },
  /** Exponent before lineups (price of the 11 most expensive available players: 1 GK + 10 outfield). */
  expected: { early: 0.6, late: 0.1 },
} as const;

const sumCost = (xi: Player[]) => xi.reduce((s, p) => s + p.cost, 0);
/** Price of the 11 most expensive players: best-paid goalkeeper plus the 10 best-paid outfield players. */
export function topXIPrice(squad: Player[]): number {
  const gk = squad.filter((p) => p.pos === 1).sort((a, b) => b.cost - a.cost).slice(0, 1);
  const of = squad.filter((p) => p.pos !== 1).sort((a, b) => b.cost - a.cost).slice(0, 10);
  return gk.length === 1 && of.length === 10 ? sumCost([...gk, ...of]) : 0;
}
export function priceFactor(homePrice: number, awayPrice: number, exponent: number): number {
  return homePrice > 0 && awayPrice > 0 ? Math.pow(homePrice / awayPrice, exponent) : 1;
}
const applyFactor = (p: Prediction, k: number) => (k === 1 ? p : outcomeFromXg(p.xgH * k, p.xgA / k));

const fit = (p: Player): Player => ({ ...p, status: "a", chance: 100 });
const NONE: SideNews = { source: "none", out: [], doubtful: [] };

/** The gameweek whose FPL availability flags apply (FPL's "chance of playing next round"). */
export function newsRound(b: Pick<Bootstrap, "events">): number | null {
  const cur = b.events.find((e) => e.isCurrent);
  if (cur && !cur.finished) return cur.id;
  return b.events.find((e) => e.isNext)?.id ?? null;
}

/** Squad members who have played this season: the pool the usual and expected XIs are picked from. */
const squadOf = (players: Player[], team: number) => players.filter((p) => p.team === team && p.minutes > 0);

/**
 * Adjust a team-level prediction for team news. The ratings assume each side's full-strength usual XI; this moves
 * expected goals toward the XI that will (probably) start, using the What-if lineup model (scaled by WHATIF.lineupWeight).
 */
export function adjustForTeamNews(args: {
  before: Prediction;
  home: Player[];
  away: Player[];
  impacts: Map<number, PlayerImpact>;
  official?: { home?: number[]; away?: number[] } | undefined;
}): MatchContext {
  let pred = args.before;
  const news: Record<"home" | "away", SideNews> = { home: NONE, away: NONE };
  for (const side of ["home", "away"] as const) {
    const squad = args[side];
    if (squad.length < 11) continue;
    // The ratings' implied XI, everyone counted as fully available (otherwise the absence would cancel out).
    const base = usualXI(squad, { ignoreAvailability: true }).map(fit);
    const ids = args.official?.[side];
    const byId = new Map(squad.map((p) => [p.id, p]));
    const officialXI = ids?.length === 11 ? ids.map((id) => byId.get(id)) : undefined;
    let next: Player[];
    let source: SideNews["source"];
    if (officialXI && officialXI.every((p): p is Player => !!p)) {
      // Everyone in the announced XI plays: treat them as fully available.
      next = officialXI.map(fit);
      source = "official";
    } else {
      next = usualXI(squad);
      source = "availability";
    }
    const nextIds = new Set(next.map((p) => p.id));
    const out = base.filter((p) => !nextIds.has(p.id));
    const doubtful = source === "official" ? [] : next.filter((p) => availability(p) < 1);
    if (source === "availability" && !out.length && !doubtful.length) continue;
    pred = simulateLineup({ before: pred, side, baseXI: base, newXI: next, impacts: args.impacts }).after;
    news[side] = { source, out, doubtful };
  }
  return { pred, base: args.before, home: news.home, away: news.away, priceFactor: 1 };
}

/**
 * Prediction for one fixture with team news applied when it is relevant: only for matches that have not started
 * and belong to the round the FPL flags describe (or have an announced XI). Other fixtures get the plain model.
 */
export function predictWithNews(
  model: RatingModel,
  f: Fixture,
  ctx: { players: Player[]; impacts: Map<number, PlayerImpact>; round: number | null; lineups?: OfficialLineups | undefined },
): MatchContext {
  const before = predictMatch(model, f.home, f.away);
  const plain: MatchContext = { pred: before, base: before, home: NONE, away: NONE, priceFactor: 1 };
  if (f.started || f.finished) return plain;
  const official = ctx.lineups?.[f.id];
  const inRound = f.event === ctx.round || !!official;
  const c = inRound ? adjustForTeamNews({ before, home: squadOf(ctx.players, f.home), away: squadOf(ctx.players, f.away), impacts: ctx.impacts, official }) : plain;
  // Squad value: the announced XI when both are known, otherwise the best-paid available XI (availability only matters
  // for the round the FPL flags describe).
  const early = (f.event ?? 99) <= PRICE.earlyRounds;
  const roster = (team: number) => ctx.players.filter((p) => p.team === team && (!inRound || availability(p) > 0));
  const byId = new Map(ctx.players.map((p) => [p.id, p]));
  const xiPrice = (ids?: number[]) => (ids?.length === 11 && ids.every((id) => byId.has(id)) ? sumCost(ids.map((id) => byId.get(id)!)) : 0);
  const oh = xiPrice(official?.home), oa = xiPrice(official?.away);
  const k = oh && oa
    ? priceFactor(oh, oa, early ? PRICE.official.early : PRICE.official.late)
    : priceFactor(topXIPrice(roster(f.home)), topXIPrice(roster(f.away)), early ? PRICE.expected.early : PRICE.expected.late);
  return { ...c, pred: applyFactor(c.pred, k), priceFactor: k };
}

/** Shared setup for pages that predict many fixtures. */
export function newsContext(b: Bootstrap, lineups?: OfficialLineups) {
  return { players: b.players, impacts: buildImpacts(b.players), round: newsRound(b), lineups };
}

// ---------- matching ESPN's announced lineups to FPL ----------

/** Lower-case, no accents, letters/digits/spaces only. */
export const normName = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ß/g, "ss")
    .replace(/[đð]/g, "d").replace(/ł/g, "l").replace(/ı/g, "i").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/**
 * Find the FPL player for an ESPN display name inside one squad. Tries, in order: full name, FPL web name,
 * then surname (+ first initial when several share it). Returns null when not sure.
 */
export function matchPlayer(name: string, squad: Player[]): Player | null {
  const n = normName(name);
  if (!n) return null;
  const one = (list: Player[]) => (list.length === 1 ? list[0]! : null);
  const full = one(squad.filter((p) => normName(p.fullName) === n));
  if (full) return full;
  const web = one(squad.filter((p) => normName(p.name) === n || normName(p.name).replace(/^[a-z] /, "") === n));
  if (web) return web;
  const parts = n.split(" ");
  const last = parts[parts.length - 1]!;
  const bySurname = squad.filter((p) => normName(p.fullName).split(" ").includes(last) || normName(p.name).split(" ").includes(last));
  if (bySurname.length === 1) return bySurname[0]!;
  if (bySurname.length > 1 && parts.length > 1) return one(bySurname.filter((p) => normName(p.fullName).startsWith(parts[0]!.slice(0, 1))));
  // Mononyms and ESPN short forms ("Rodri", "Bruno Guimaraes" vs "Bruno Guimarães Rodriguez Moura").
  return one(squad.filter((p) => { const f = normName(p.fullName); return f.startsWith(n + " ") || f.includes(" " + n + " ") || f.endsWith(" " + n); }));
}

/** Map an announced XI (ESPN names) to FPL ids. Returns null unless all 11 are matched to different players. */
export function matchXI(names: string[], squad: Player[]): number[] | null {
  if (names.length !== 11) return null;
  const ids = names.map((n) => matchPlayer(n, squad)?.id);
  if (ids.some((id) => id == null) || new Set(ids).size !== 11) return null;
  return ids as number[];
}

export type EspnFixture = { kickoff: string; homeAbbr: string; awayAbbr: string; homeName: string; awayName: string };

const ALIASES: Record<string, string> = {
  "man utd": "manchester united", "man city": "manchester city", spurs: "tottenham hotspur", tottenham: "tottenham hotspur",
  "nottm forest": "nottingham forest", "nott m forest": "nottingham forest", wolves: "wolverhampton wanderers",
  newcastle: "newcastle united", "west ham": "west ham united", brighton: "brighton hove albion", leeds: "leeds united",
  "sheffield utd": "sheffield united", leicester: "leicester city", ipswich: "ipswich town", luton: "luton town",
};
const clubKey = (s: string) => { const n = normName(s).replace(/ and /g, " ").replace(/ fc$/, "").replace(/ afc$/, ""); return ALIASES[n] ?? n; };

/** The FPL fixture an ESPN match is (same teams, kick-off within 3 hours), matched on short code or club name. */
export function matchFixture(e: EspnFixture, fixtures: Fixture[], teams: Bootstrap["teams"]): Fixture | null {
  const t = Date.parse(e.kickoff);
  const same = (id: number, abbr: string, name: string) => {
    const team = teams.find((x) => x.id === id);
    return !!team && (team.short.toUpperCase() === abbr.toUpperCase() || clubKey(team.name) === clubKey(name));
  };
  return fixtures.find((f) => f.kickoff && Math.abs(Date.parse(f.kickoff) - t) <= 3 * 3_600_000
    && same(f.home, e.homeAbbr, e.homeName) && same(f.away, e.awayAbbr, e.awayName)) ?? null;
}
