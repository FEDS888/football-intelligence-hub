import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CLUB_ELO, LEAGUES, leagueEloMatches, normalizeLeagueMatches, normalizeTable, type LeagueId, type LeagueMatch, type LeagueRow, type RawLeagueStanding } from "./leagues";
import { normalizeEvents, normalizeLineups, normalizeStats, type Lineup, type MatchEvent, type NationsStat, type RawEvent, type RawKeyEvent, type RawRoster, type RawStat } from "./nations";
import { pickOf, runElo, type Prediction } from "./nations-elo";
import { blendedLeague } from "./league-model";

// Server-only ESPN reads for domestic leagues (no key needed). Same caching rules as the Nations League feed.
const cache = new Map<string, { at: number; data: unknown }>();
async function espn<T>(url: string, ttl = 120_000): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`League feed status ${response.status}`);
  const data = (await response.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

const BLENDED = new Set<LeagueId>(["esp.1", "ita.1", "ger.1", "fra.1"]);
const LEAGUE_IDS = LEAGUES.map((l) => l.id) as [LeagueId, ...LeagueId[]];
/** European and Saudi seasons start in August: before July we are still in last year's season. */
export const currentSeason = (now = new Date()) => (now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);

/** ESPN refuses date ranges: read whole calendar years. Past years never change, so keep them for a day. */
async function years(league: LeagueId, list: number[]): Promise<RawEvent[]> {
  const thisYear = new Date().getUTCFullYear();
  const lists = await Promise.all(list.map((y) =>
    espn<{ events?: RawEvent[] }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard?dates=${y}&limit=1000`, y < thisYear ? 86_400_000 : 120_000)
      .catch(() => ({ events: [] as RawEvent[] }))));
  const seen = new Set<string>();
  return lists.flatMap((l) => l.events ?? []).filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

export type LeagueData = {
  league: LeagueId;
  season: number;
  table: LeagueRow[];
  matches: LeagueMatch[];
  predictions: Prediction[];
  /** This season's finished matches, each predicted before its result counted. */
  backtest: { n: number; correct: number };
  errors: string[];
  fetchedAt: string;
};

export const getLeague = createServerFn({ method: "GET" })
  .inputValidator((d: { league: LeagueId }) => z.object({ league: z.enum(LEAGUE_IDS) }).parse(d))
  .handler(async ({ data }): Promise<LeagueData> => {
    // The model runs over ~3 seasons of matches; keep each league's result for 2 minutes (same as the feed cache).
    const hit = computed.get(data.league);
    if (hit && Date.now() - hit.at < 120_000) return hit.data;
    const out = await computeLeague(data.league);
    if (!out.errors.length) computed.set(data.league, { at: Date.now(), data: out });
    return out;
  });

const computed = new Map<LeagueId, { at: number; data: LeagueData }>();
async function computeLeague(league: LeagueId): Promise<LeagueData> {
  const data = { league };
  const season = currentSeason();
  const errors: string[] = [];
  // Three earlier seasons give Elo enough history; season + 1 holds the second half of this season.
  const [events, standings] = await Promise.allSettled([
    years(data.league, [season - 2, season - 1, season, season + 1]),
    espn<{ children?: RawLeagueStanding[] }>(`https://site.api.espn.com/apis/v2/sports/soccer/${data.league}/standings?season=${season}`),
  ]);
  const all = events.status === "fulfilled" ? events.value : (errors.push("fixtures"), []);
  const table = standings.status === "fulfilled" ? normalizeTable(standings.value.children) : (errors.push("standings"), []);
  const matches = normalizeLeagueMatches(all, season);
  const ids = new Set(matches.map((m) => m.id));
  // Tested leagues use the Elo + Poisson blend (league-model.ts); the Saudi league has no backtest data, so Elo alone.
  const elo = BLENDED.has(data.league) ? blendedLeague(leagueEloMatches(all), ids) : runElo(leagueEloMatches(all), "9999", CLUB_ELO);
  const backtest = { n: 0, correct: 0 };
  for (const m of matches) {
    const p = elo.predictions.get(m.id);
    if (!p || m.state !== "post" || m.hs == null || m.as == null) continue;
    backtest.n++;
    if (pickOf(p) === Math.sign(Number(m.hs) - Number(m.as))) backtest.correct++;
  }
  if (!matches.length && !errors.length) errors.push("empty");
  return {
    league: data.league, season, table, matches,
    predictions: [...elo.predictions.values()].filter((p) => ids.has(p.id)),
    backtest, errors, fetchedAt: new Date().toISOString(),
  };
}

export const getLeagueMatch = createServerFn({ method: "GET" })
  .inputValidator((d: { league: LeagueId; id: string }) => z.object({ league: z.enum(LEAGUE_IDS), id: z.string().regex(/^\d{1,12}$/) }).parse(d))
  .handler(async ({ data }): Promise<{ teams: { id: string; stats: NationsStat[] }[]; lineups: Lineup[]; events: MatchEvent[]; error: boolean }> => {
    try {
      const s = await espn<{
        header?: { league?: { slug?: string }; competitions?: { competitors?: { id: string; homeAway: string; score?: string }[] }[] };
        boxscore?: { teams?: { team: { id: string }; statistics?: RawStat[] }[] };
        rosters?: RawRoster[];
        keyEvents?: RawKeyEvent[];
      }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/${data.league}/summary?event=${data.id}`);
      if (s.header?.league?.slug !== data.league) return { teams: [], lineups: [], events: [], error: true };
      const comp = s.header.competitions?.[0]?.competitors ?? [];
      const home = comp.find((c) => c.homeAway === "home"), away = comp.find((c) => c.homeAway === "away");
      const goals = (c?: { score?: string }) => (c?.score != null && c.score !== "" ? Number(c.score) : null);
      return {
        teams: (s.boxscore?.teams ?? []).map((t) => ({ id: t.team.id, stats: normalizeStats(t.statistics) })),
        lineups: normalizeLineups(s.rosters),
        events: home && away ? normalizeEvents(s.keyEvents, home.id, away.id, goals(home), goals(away)) : [],
        error: false,
      };
    } catch (e) {
      console.error("League match", e);
      return { teams: [], lineups: [], events: [], error: true };
    }
  });
