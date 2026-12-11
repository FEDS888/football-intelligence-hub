import type { EloMatch } from "./nations-elo";
export type NationsLeague = "A" | "B" | "C" | "D";
export type NationsStage = "groups" | "quarters" | "semis" | "final" | "third" | "playoffs";
export type NationsZone = "qualification" | "promotion" | "promotionPlayoff" | "relegation" | "relegationPlayoff" | "relegationRisk" | null;
export type Nation = { id: string; name: string; short: string };
export type NationsRow = { team: Nation; rank: number; played: number; won: number; drawn: number; lost: number; gd: number; points: number; zone: NationsZone };
export type NationsGroup = { id: string; name: string; league: NationsLeague; rows: NationsRow[] };
export type NationsStat = { name: string; value: number | null };
/** What the shared match widgets (prediction bar, lineups, goals) need from any competition's match. */
export type MatchLike = { state: "pre" | "in" | "post"; hs: string | null; as: string | null; home: Nation; away: Nation };
export type NationsMatch = { id: string; season: number; date: string; league: NationsLeague | null; group: string | null; stage: NationsStage; stadium: string | null; home: Nation; away: Nation; hs: string | null; as: string | null; state: "pre" | "in" | "post"; stats: { home: NationsStat[]; away: NationsStat[] } };
export type RawTeam = { id: string; displayName: string; abbreviation: string };
export type RawStat = { name: string; displayValue?: string; value?: number };
export type RawStanding = { id: string; name: string; standings: { entries: { team: RawTeam; stats: RawStat[] }[] } };
export type RawCompetition = { venue?: { fullName?: string }; group?: { name: string }; status: { type: { state: string; completed?: boolean } }; competitors: { homeAway: string; score?: string; team: RawTeam; statistics?: RawStat[] }[] };
export type RawEvent = { id: string; date: string; season: { year: number; slug: string }; competitions: RawCompetition[] };

export function groupLeague(name: string): NationsLeague | null {
  // ESPN uses both "Group A1" and "LEAGUE A - GROUP 1".
  const league = (name.match(/\b([ABCD])\d\b/)?.[1] ?? name.match(/\bleague ([abcd])\b/i)?.[1])?.toUpperCase();
  return league === "A" || league === "B" || league === "C" || league === "D" ? league : null;
}

export function stageFromSlug(slug: string): NationsStage | null {
  return ({ "league-phase": "groups", "group-stage": "groups", quarterfinals: "quarters", semifinals: "semis", final: "final", "3rd-place": "third", "3rd-place-match": "third", "third-place-match": "third", "relegation-playoffs": "playoffs", "promotion-relegation-playoffs": "playoffs", "promotionrelegation-playoffs": "playoffs", "league-a": "groups", "league-b": "groups", "league-c": "groups", "league-d": "groups" } as Record<string, NationsStage>)[slug] ?? null;
}

// These are table positions, not confirmed outcomes while the group is in progress.
export function positionZone(league: NationsLeague, rank: number): NationsZone {
  if (league === "A") return rank <= 2 ? "qualification" : rank === 3 ? "relegationPlayoff" : rank === 4 ? "relegation" : null;
  if (rank === 1) return "promotion";
  if (rank === 2) return "promotionPlayoff";
  if (league === "B") return rank === 3 ? "relegationPlayoff" : rank === 4 ? "relegation" : null;
  // League C fourth-place teams depend on the cross-group ranking.
  if (league === "C" && rank === 4) return "relegationRisk";
  return null;
}

const nation = (team: RawTeam): Nation => ({ id: team.id, name: team.displayName, short: team.abbreviation });
const statValue = (stats: RawStat[], key: string) => stats.find((s) => s.name === key)?.value ?? 0;
export function normalizeGroups(groups: RawStanding[]): NationsGroup[] {
  return groups.flatMap((g) => {
    const league = groupLeague(g.name);
    if (!league) return [];
    return [{ id: g.id, name: g.name, league, rows: g.standings.entries.map((e) => {
      const rank = statValue(e.stats, "rank");
      return { team: nation(e.team), rank, played: statValue(e.stats, "gamesPlayed"), won: statValue(e.stats, "wins"), drawn: statValue(e.stats, "ties"), lost: statValue(e.stats, "losses"), gd: statValue(e.stats, "pointDifferential"), points: statValue(e.stats, "points"), zone: rank > 0 ? positionZone(league, rank) : null };
    }).sort((a, b) => a.rank - b.rank) }];
  });
}

export function normalizeStats(stats: RawStat[] = []): NationsStat[] {
  return stats.map((s) => {
    const raw = s.displayValue?.replace(/%/g, "").trim();
    const value = raw ? Number(raw) : s.value;
    return { name: s.name, value: value != null && Number.isFinite(value) ? value : null };
  });
}

export function normalizeMatches(events: RawEvent[], season: number, groups: NationsGroup[]): NationsMatch[] {
  return events.flatMap((e) => {
    if (e.season.year !== season) return [];
    const c = e.competitions[0], stage = stageFromSlug(e.season.slug);
    const h = c?.competitors.find((x) => x.homeAway === "home"), a = c?.competitors.find((x) => x.homeAway === "away");
    if (!c || !h || !a || !stage) return [];
    const group = c.group?.name ?? null;
    const league = group ? groupLeague(group) : groups.find((g) => g.rows.some((r) => r.team.id === h.team.id))?.league ?? null;
    return [{ id: e.id, season, date: e.date, league, group, stage, stadium: c.venue?.fullName ?? null, home: nation(h.team), away: nation(a.team), hs: c.status.type.state !== "pre" ? h.score ?? null : null, as: c.status.type.state !== "pre" ? a.score ?? null : null, state: c.status.type.completed ? "post" : c.status.type.state === "in" ? "in" : "pre", stats: { home: normalizeStats(h.statistics), away: normalizeStats(a.statistics) } } as NationsMatch];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function filterMatches(matches: NationsMatch[], league: NationsLeague, stage: NationsStage, date = "all") {
  return matches.filter((m) => m.league === league && m.stage === stage && (date === "all" || m.date.slice(0, 10) === date));
}
// ---------- calendar years ESPN must be asked for ----------

/** ESPN's scoreboard refuses date ranges; a season (e.g. 2026/27) is read as the calendar years 2026 and 2027. */
export const seasonYears = (season: number) => [season, season + 1];

// ---------- predictions input ----------

export function eloMatches(events: RawEvent[]): EloMatch[] {
  const seen = new Set<string>();
  return events.flatMap((e) => {
    if (seen.has(e.id)) return [];
    seen.add(e.id);
    const c = e.competitions[0], stage = stageFromSlug(e.season.slug);
    const h = c?.competitors.find((x) => x.homeAway === "home"), a = c?.competitors.find((x) => x.homeAway === "away");
    if (!c || !h || !a || !stage) return [];
    const done = !!c.status.type.completed;
    const num = (v?: string) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
    const tier = (c.group?.name ? groupLeague(c.group.name) : null) ?? (e.season.slug.match(/^league-([abcd])$/)?.[1]?.toUpperCase() as NationsLeague | undefined) ?? null;
    return [{
      id: e.id, date: e.date, homeId: h.team.id, awayId: a.team.id,
      hg: done ? num(h.score) : null, ag: done ? num(a.score) : null,
      neutral: stage === "semis" || stage === "final" || stage === "third",
      tier,
    }];
  });
}

// ---------- lineups and match events ----------

export type LineupPlayer = { id: string; name: string; jersey: string | null; pos: string | null; starter: boolean; subbedIn: boolean; subbedOut: boolean };
export type Lineup = { teamId: string; formation: string | null; starters: LineupPlayer[]; subs: LineupPlayer[] };
export type MatchEvent = { kind: "goal" | "penalty" | "ownGoal" | "yellow" | "red"; minute: string; teamId: string; player: string; assist: string | null };

export type RawRoster = {
  homeAway?: string; formation?: string; team?: { id: string };
  roster?: { starter?: boolean; jersey?: string; subbedIn?: boolean; subbedOut?: boolean; formationPlace?: string; position?: { abbreviation?: string }; athlete?: { id?: string; displayName?: string } }[];
};
export type RawKeyEvent = {
  type?: { type?: string }; clock?: { displayValue?: string }; team?: { id?: string }; scoringPlay?: boolean; shootout?: boolean;
  participants?: { athlete?: { displayName?: string } }[];
};

export function normalizeLineups(rosters: RawRoster[] = []): Lineup[] {
  return rosters.flatMap((r) => {
    if (!r.team?.id || !r.roster?.length) return [];
    const players = r.roster.map((p): LineupPlayer & { place: number } => ({
      id: p.athlete?.id ?? "", name: p.athlete?.displayName ?? "", jersey: p.jersey ?? null, pos: p.position?.abbreviation ?? null,
      starter: !!p.starter, subbedIn: !!p.subbedIn, subbedOut: !!p.subbedOut, place: Number(p.formationPlace ?? 99) || 99,
    })).filter((p) => p.name);
    const strip = ({ place: _place, ...p }: LineupPlayer & { place: number }) => p;
    return [{
      teamId: r.team.id,
      formation: r.formation ?? null,
      starters: players.filter((p) => p.starter).sort((a, b) => a.place - b.place).map(strip),
      subs: players.filter((p) => !p.starter).sort((a, b) => Number(b.subbedIn) - Number(a.subbedIn)).map(strip),
    }];
  });
}

/**
 * Goals and cards in time order. ESPN labels an own goal with one team; to be safe the own goals are credited to
 * whichever side makes the goal count match the final score.
 */
export function normalizeEvents(events: RawKeyEvent[] = [], homeId: string, awayId: string, hs: number | null, as: number | null): MatchEvent[] {
  const out: MatchEvent[] = [];
  for (const e of events) {
    const t = e.type?.type ?? "";
    if (e.shootout || !e.team?.id) continue;
    const kind: MatchEvent["kind"] | null =
      t === "own-goal" ? "ownGoal" : t === "penalty---scored" ? "penalty" : t.startsWith("goal") ? "goal" :
      t === "yellow-card" ? "yellow" : t === "red-card" || t === "yellow-red-card" ? "red" : null;
    if (!kind) continue;
    const names = (e.participants ?? []).map((p) => p.athlete?.displayName ?? "").filter(Boolean);
    out.push({ kind, minute: e.clock?.displayValue ?? "", teamId: e.team.id, player: names[0] ?? "", assist: kind === "goal" ? names[1] ?? null : null });
  }
  if (hs != null && as != null) {
    const count = (id: string) => out.filter((e) => e.teamId === id && (e.kind === "goal" || e.kind === "penalty" || e.kind === "ownGoal")).length;
    if (count(homeId) !== hs || count(awayId) !== as) {
      const flipped = out.map((e) => (e.kind === "ownGoal" ? { ...e, teamId: e.teamId === homeId ? awayId : homeId } : e));
      const c2 = (id: string) => flipped.filter((e) => e.teamId === id && (e.kind === "goal" || e.kind === "penalty" || e.kind === "ownGoal")).length;
      if (c2(homeId) === hs && c2(awayId) === as) return flipped;
    }
  }
  return out;
}
