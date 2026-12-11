import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { eloMatches, normalizeEvents, normalizeGroups, normalizeLineups, normalizeMatches, normalizeStats, seasonYears, type Lineup, type MatchEvent, type NationsGroup, type NationsMatch, type NationsStat, type RawEvent, type RawKeyEvent, type RawRoster, type RawStanding, type RawStat } from "./nations";
import { pickOf, runElo, type Prediction } from "./nations-elo";

const cache = new Map<string, { at: number; data: unknown }>();
async function espn<T>(url: string, ttl = 120_000): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Nations feed status ${response.status}`);
  const data = await response.json() as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

const SCOREBOARD = "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.nations/scoreboard";
// ESPN rejects date ranges, so read whole calendar years. Past years never change: cache them for a day.
async function scoreboardYears(years: number[]): Promise<RawEvent[]> {
  const thisYear = new Date().getUTCFullYear();
  const lists = await Promise.all(years.map((y) => espn<{ events?: RawEvent[] }>(`${SCOREBOARD}?dates=${y}&limit=1000`, y < thisYear ? 86_400_000 : 120_000)));
  const seen = new Set<string>();
  return lists.flatMap((l) => l.events ?? []).filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

export const getNationsTournament = createServerFn({ method: "GET" })
  .inputValidator((data: { season: number }) => z.object({ season: z.number().int().min(2024).max(2026).refine((n) => n % 2 === 0) }).parse(data))
  .handler(async ({ data }): Promise<{ groups: NationsGroup[]; matches: NationsMatch[]; errors: string[]; fetchedAt: string }> => {
    const errors: string[] = [];
    const [standings, fixtures] = await Promise.allSettled([
      // site.web.api.espn.com refuses requests from the Cloudflare Worker; site.api.espn.com serves the same table.
      espn<{ children?: RawStanding[] }>(`https://site.api.espn.com/apis/v2/sports/soccer/uefa.nations/standings?season=${data.season}`)
        .catch(() => espn<{ children?: RawStanding[] }>(`https://site.web.api.espn.com/apis/v2/sports/soccer/uefa.nations/standings?season=${data.season}`)),
      scoreboardYears(seasonYears(data.season)),
    ]);
    const groups = standings.status === "fulfilled" ? normalizeGroups(standings.value.children ?? []) : [];
    if (standings.status === "rejected") { console.error("Nations standings", standings.reason); errors.push("standings"); }
    if (fixtures.status === "rejected") { console.error("Nations fixtures", fixtures.reason); errors.push("fixtures"); }
    return { groups, matches: fixtures.status === "fulfilled" ? normalizeMatches(fixtures.value, data.season, groups) : [], errors, fetchedAt: new Date().toISOString() };
  });

export const getNationsMatchStats = createServerFn({ method: "GET" })
  .inputValidator((data: { id: string }) => z.object({ id: z.string().regex(/^\d{1,12}$/) }).parse(data))
  .handler(async ({ data }): Promise<{ teams: { id: string; stats: NationsStat[] }[]; lineups: Lineup[]; events: MatchEvent[]; error: boolean }> => {
    try {
      const summary = await espn<{
        header?: { league?: { slug?: string }; competitions?: { competitors?: { id: string; homeAway: string; score?: string }[] }[] };
        boxscore?: { teams?: { team: { id: string }; statistics?: RawStat[] }[] };
        rosters?: RawRoster[];
        keyEvents?: RawKeyEvent[];
      }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.nations/summary?event=${data.id}`);
      if (summary.header?.league?.slug !== "uefa.nations") return { teams: [], lineups: [], events: [], error: true };
      const comp = summary.header.competitions?.[0]?.competitors ?? [];
      const home = comp.find((c) => c.homeAway === "home"), away = comp.find((c) => c.homeAway === "away");
      const goals = (c?: { score?: string }) => (c?.score != null && c.score !== "" ? Number(c.score) : null);
      return {
        teams: (summary.boxscore?.teams ?? []).map((t) => ({ id: t.team.id, stats: normalizeStats(t.statistics) })),
        lineups: normalizeLineups(summary.rosters),
        events: home && away ? normalizeEvents(summary.keyEvents, home.id, away.id, goals(home), goals(away)) : [],
        error: false,
      };
    } catch (error) { console.error("Nations match", error); return { teams: [], lineups: [], events: [], error: true }; }
  });

/** Model estimates (Elo from every Nations League result since 2018) for the season's matches. */
export const getNationsPredictions = createServerFn({ method: "GET" })
  .inputValidator((data: { season: number }) => z.object({ season: z.number().int().min(2024).max(2026).refine((n) => n % 2 === 0) }).parse(data))
  .handler(async ({ data }): Promise<{ predictions: Prediction[]; backtest: { n: number; correct: number }; error: boolean }> => {
    try {
      const years = Array.from({ length: data.season + 2 - 2018 }, (_, i) => 2018 + i);
      const events = await scoreboardYears(years);
      const matches = eloMatches(events);
      const elo = runElo(matches);
      const ids = new Set(events.filter((e) => e.season.year === data.season).map((e) => e.id));
      // Honesty check for this season only: each finished match was predicted before its result was counted.
      const backtest = { n: 0, correct: 0 };
      for (const m of matches) {
        const p = elo.predictions.get(m.id);
        if (!ids.has(m.id) || !p || m.hg == null || m.ag == null) continue;
        backtest.n++;
        if (pickOf(p) === Math.sign(m.hg - m.ag)) backtest.correct++;
      }
      return { predictions: [...elo.predictions.values()].filter((p) => ids.has(p.id)), backtest, error: false };
    } catch (error) { console.error("Nations predictions", error); return { predictions: [], backtest: { n: 0, correct: 0 }, error: true }; }
  });
