import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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

export const getBootstrap = createServerFn({ method: "GET" }).handler(async (): Promise<Bootstrap> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = await fplGet<any>("/bootstrap-static/", 300_000);
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    teams: d.teams.map((t: any) => ({ id: t.id, code: t.code, name: t.name, short: t.short_name })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events: d.events.map((e: any) => ({
      id: e.id, name: e.name, deadline: e.deadline_time, isCurrent: e.is_current, isNext: e.is_next, finished: e.finished,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    players: d.elements.map((e: any) => ({
      id: e.id, code: e.code, name: e.web_name, fullName: `${e.first_name} ${e.second_name}`, team: e.team,
      pos: e.element_type, cost: e.now_cost, totalPoints: e.total_points, form: n(e.form), epNext: n(e.ep_next),
      ppg: n(e.points_per_game), selected: n(e.selected_by_percent), minutes: e.minutes, starts: e.starts,
      goals: e.goals_scored, assists: e.assists, cleanSheets: e.clean_sheets, xg: n(e.expected_goals),
      xa: n(e.expected_assists), ict: n(e.ict_index), bonus: e.bonus, saves: e.saves, tackles: n(e.tackles),
      recoveries: n(e.recoveries), defcon: n(e.defensive_contribution), yellow: e.yellow_cards, red: e.red_cards,
      status: e.status, news: e.news ?? "", chance: e.chance_of_playing_next_round,
    })),
  };
});

export const getFixtures = createServerFn({ method: "GET" }).handler(async (): Promise<Fixture[]> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = await fplGet<any[]>("/fixtures/", 60_000);
  return d.map((f) => ({
    id: f.id, event: f.event, kickoff: f.kickoff_time, home: f.team_h, away: f.team_a, hs: f.team_h_score,
    as: f.team_a_score, finished: !!(f.finished || f.finished_provisional), started: !!f.started, minutes: f.minutes,
    hDiff: f.team_h_difficulty, aDiff: f.team_a_difficulty,
  }));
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

export const getGameweekLive = createServerFn({ method: "GET" })
  .inputValidator((i: { gw: number }) => z.object({ gw: z.number().int().min(1).max(38) }).parse(i))
  .handler(async ({ data }): Promise<LiveStat[]> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const d = await fplGet<any>(`/event/${data.gw}/live/`, 60_000);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return d.elements.filter((e: any) => e.stats.minutes > 0).map((e: any) => {
      const s = e.stats;
      return {
        id: e.id, fixture: e.explain?.[0]?.fixture ?? null, minutes: s.minutes, goals: s.goals_scored, assists: s.assists,
        xg: n(s.expected_goals), xa: n(s.expected_assists), tackles: n(s.tackles), recoveries: n(s.recoveries),
        cbi: n(s.clearances_blocks_interceptions), defcon: n(s.defensive_contribution), saves: n(s.saves),
        yellow: s.yellow_cards, red: s.red_cards, bps: n(s.bps), bonus: n(s.bonus), points: n(s.total_points),
        creativity: n(s.creativity), threat: n(s.threat),
      };
    });
  });
