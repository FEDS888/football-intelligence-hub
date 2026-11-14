import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeGroups, normalizeMatches, normalizeStats, type NationsGroup, type NationsMatch, type NationsStat, type RawEvent, type RawStanding, type RawStat } from "./nations";

const cache = new Map<string, { at: number; data: unknown }>();
async function espn<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 120_000) return hit.data as T;
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Nations feed status ${response.status}`);
  const data = await response.json() as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

export const getNationsTournament = createServerFn({ method: "GET" })
  .inputValidator((data: { season: number }) => z.object({ season: z.number().int().min(2024).max(2026).refine((n) => n % 2 === 0) }).parse(data))
  .handler(async ({ data }): Promise<{ groups: NationsGroup[]; matches: NationsMatch[]; errors: string[]; fetchedAt: string }> => {
    const errors: string[] = [];
    const [standings, fixtures] = await Promise.allSettled([
      espn<{ children?: RawStanding[] }>(`https://site.web.api.espn.com/apis/v2/sports/soccer/uefa.nations/standings?season=${data.season}`),
      espn<{ events?: RawEvent[] }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.nations/scoreboard?dates=${data.season}0601-${data.season + 2}0401&limit=1000`),
    ]);
    const groups = standings.status === "fulfilled" ? normalizeGroups(standings.value.children ?? []) : [];
    if (standings.status === "rejected") { console.error("Nations standings", standings.reason); errors.push("standings"); }
    if (fixtures.status === "rejected") { console.error("Nations fixtures", fixtures.reason); errors.push("fixtures"); }
    return { groups, matches: fixtures.status === "fulfilled" ? normalizeMatches(fixtures.value.events ?? [], data.season, groups) : [], errors, fetchedAt: new Date().toISOString() };
  });

export const getNationsMatchStats = createServerFn({ method: "GET" })
  .inputValidator((data: { id: string }) => z.object({ id: z.string().regex(/^\d{1,12}$/) }).parse(data))
  .handler(async ({ data }): Promise<{ teams: { id: string; stats: NationsStat[] }[]; error: boolean }> => {
    try {
      const summary = await espn<{ header?: { league?: { slug?: string } }; boxscore?: { teams?: { team: { id: string }; statistics?: RawStat[] }[] } }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.nations/summary?event=${data.id}`);
      if (summary.header?.league?.slug !== "uefa.nations") return { teams: [], error: true };
      return { teams: (summary.boxscore?.teams ?? []).map((t) => ({ id: t.team.id, stats: normalizeStats(t.statistics) })), error: false };
    } catch (error) { console.error("Nations match", error); return { teams: [], error: true }; }
  });