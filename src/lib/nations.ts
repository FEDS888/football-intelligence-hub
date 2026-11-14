export type NationsLeague = "A" | "B" | "C" | "D";
export type NationsStage = "groups" | "quarters" | "semis" | "final" | "third" | "playoffs";
export type NationsZone = "qualification" | "promotion" | "promotionPlayoff" | "relegation" | "relegationPlayoff" | "relegationRisk" | null;
export type Nation = { id: string; name: string; short: string };
export type NationsRow = { team: Nation; rank: number; played: number; won: number; drawn: number; lost: number; gd: number; points: number; zone: NationsZone };
export type NationsGroup = { id: string; name: string; league: NationsLeague; rows: NationsRow[] };
export type NationsStat = { name: string; value: number | null };
export type NationsMatch = { id: string; season: number; date: string; league: NationsLeague | null; group: string | null; stage: NationsStage; stadium: string | null; home: Nation; away: Nation; hs: string | null; as: string | null; state: "pre" | "in" | "post"; stats: { home: NationsStat[]; away: NationsStat[] } };
export type RawTeam = { id: string; displayName: string; abbreviation: string };
export type RawStat = { name: string; displayValue?: string; value?: number };
export type RawStanding = { id: string; name: string; standings: { entries: { team: RawTeam; stats: RawStat[] }[] } };
export type RawCompetition = { venue?: { fullName?: string }; group?: { name: string }; status: { type: { state: string; completed?: boolean } }; competitors: { homeAway: string; score?: string; team: RawTeam; statistics?: RawStat[] }[] };
export type RawEvent = { id: string; date: string; season: { year: number; slug: string }; competitions: RawCompetition[] };

export function groupLeague(name: string): NationsLeague | null {
  const league = name.match(/\b([ABCD])\d\b/)?.[1];
  return league === "A" || league === "B" || league === "C" || league === "D" ? league : null;
}

export function stageFromSlug(slug: string): NationsStage | null {
  return ({ "league-phase": "groups", "group-stage": "groups", quarterfinals: "quarters", semifinals: "semis", final: "final", "3rd-place": "third", "3rd-place-match": "third", "relegation-playoffs": "playoffs", "promotion-relegation-playoffs": "playoffs" } as Record<string, NationsStage>)[slug] ?? null;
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