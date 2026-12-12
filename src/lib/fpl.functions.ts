import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { gameweeksToFetch, mapBootstrap, mapFixtures, mapLive, storedTeamXg, teamXgByFixture } from "./fpl-map";
import { STORED_TEAM_XG } from "./team-xg-data";
import { mapFplTeam, type FplTeam } from "./myteam";
import type { Bootstrap, Fixture, FixtureStat, LiveStat, PlayerDetail } from "./types";

const BASE = "https://fantasy.premierleague.com/api";
const cache = new Map<string, { at: number; data: unknown }>();

async function fplGet<T>(path: string, ttlMs = 120_000): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;
  const res = await fetch(`${BASE}${path}`, { headers: { "user-agent": "FEDS/1.0" } });
  if (!res.ok) throw new Error(`Data source error ${res.status}`);
  const data = (await res.json()) as T;
  cache.set(path, { at: Date.now(), data });
  return data;
}

const n = (v: unknown) => (v == null ? 0 : Number(v) || 0);

export const getBootstrap = createServerFn({ method: "GET" }).handler(async (): Promise<Bootstrap> =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mapBootstrap(await fplGet<any>("/bootstrap-static/", 300_000)),
);

export const getFixtures = createServerFn({ method: "GET" }).handler(async (): Promise<Fixture[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fixtures = mapFixtures(await fplGet<any[]>("/fixtures/", 60_000));
  // Team xG for finished matches feeds the match model (see MODEL.goalsWeight). Most of it comes from the stored table;
  // only the newest gameweek missing from it is read live, to stay inside the Worker's CPU limit. On failure: goals.
  const xg = storedTeamXg(fixtures, STORED_TEAM_XG);
  const gws = gameweeksToFetch(fixtures, xg, 1);
  if (gws.length) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const boot = await fplGet<any>("/bootstrap-static/", 300_000);
      const teamOf = new Map<number, number>(boot.elements.map((e: { id: number; team: number }) => [e.id, e.team]));
      const live = await Promise.all(gws.map((gw) => {
        const allDone = fixtures.filter((f) => f.event === gw).every((f) => f.finished);
        return fplGet(`/event/${gw}/live/`, allDone ? 21_600_000 : 120_000).catch(() => null);
      }));
      for (const [id, v] of teamXgByFixture(fixtures, live, teamOf)) if (!xg.has(id)) xg.set(id, v);
    } catch (error) {
      console.error("[fpl] team xG unavailable", error);
    }
  }
  return fixtures.map((f) => (xg.has(f.id) ? { ...f, ...xg.get(f.id)! } : f));
});

export const getFixtureStats = createServerFn({ method: "GET" })
  .inputValidator((i: { fixtureId: number }) => z.object({ fixtureId: z.number().int().positive() }).parse(i))
  .handler(async ({ data }): Promise<FixtureStat[]> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = await fplGet<any[]>(`/fixtures/`, 60_000);
    const f = d.find((x) => x.id === data.fixtureId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (f?.stats ?? []).map((s: any) => ({
      type: s.identifier,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      home: (s.h ?? []).map((e: any) => ({ value: e.value, element: e.element })),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      away: (s.a ?? []).map((e: any) => ({ value: e.value, element: e.element })),
    }));
  });

export const getPlayerDetail = createServerFn({ method: "GET" })
  .inputValidator((i: { id: number }) => z.object({ id: z.number().int().positive() }).parse(i))
  .handler(async ({ data }): Promise<PlayerDetail> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = await fplGet<any>(`/element-summary/${data.id}/`, 300_000);
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      history: d.history.map((h: any) => ({
        round: h.round, opponent: h.opponent_team, wasHome: h.was_home, points: h.total_points, minutes: h.minutes,
        goals: h.goals_scored, assists: h.assists, xg: n(h.expected_goals), xa: n(h.expected_assists),
        score: `${h.team_h_score ?? "-"}-${h.team_a_score ?? "-"}`,
        tackles: n(h.tackles), recoveries: n(h.recoveries), cbi: n(h.clearances_blocks_interceptions),
        defcon: n(h.defensive_contribution), saves: n(h.saves), bps: n(h.bps), influence: n(h.influence),
        creativity: n(h.creativity), threat: n(h.threat), starts: n(h.starts),
      })),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      upcoming: d.fixtures.slice(0, 6).map((f: any) => ({
        event: f.event, opponent: f.is_home ? f.team_a : f.team_h, isHome: f.is_home, difficulty: f.difficulty, kickoff: f.kickoff_time,
      })),
    };
  });

/**
 * A manager's own squad by FPL team ID (public data, no login). Uses the latest gameweek whose deadline has passed;
 * transfers made since that deadline are private to FPL until the next deadline.
 */
export const getFplTeam = createServerFn({ method: "GET" })
  .inputValidator((i: { teamId: number }) => z.object({ teamId: z.number().int().positive().max(2_000_000_000) }).parse(i))
  .handler(async ({ data }): Promise<FplTeam> => {
    const id = data.teamId;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const entry = await fplGet<any>(`/entry/${id}/`, 60_000).catch((e: unknown) => {
      throw new Error(e instanceof Error && e.message.includes("404") ? "TEAM_NOT_FOUND" : "SOURCE_DOWN");
    });
    const gw = Number(entry.current_event);
    if (!gw) throw new Error("NO_PICKS_YET");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [picks, history] = await Promise.all([fplGet<any>(`/entry/${id}/event/${gw}/picks/`, 60_000), fplGet<any>(`/entry/${id}/history/`, 60_000)]);
    const revert = picks?.active_chip === "freehit" && gw > 1
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? await fplGet<any>(`/entry/${id}/event/${gw - 1}/picks/`, 300_000).catch(() => undefined)
      : undefined;
    return mapFplTeam(entry, picks, history, revert);
  });

export const getGameweekLive = createServerFn({ method: "GET" })
  .inputValidator((i: { gw: number }) => z.object({ gw: z.number().int().min(1).max(38) }).parse(i))
  .handler(async ({ data }): Promise<LiveStat[]> =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mapLive(await fplGet<any>(`/event/${data.gw}/live/`, 60_000)),
  );
