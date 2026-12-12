import { queryOptions } from "@tanstack/react-query";
import { getAccuracy } from "./accuracy.functions";
import { getOfficialLineups } from "./lineups.functions";
import { getEuroSchedule } from "./europe.functions";
import { getBootstrap, getFixtureStats, getFixtures, getFplTeam, getGameweekLive, getPlayerDetail } from "./fpl.functions";

export const bootstrapQuery = queryOptions({
  queryKey: ["bootstrap"],
  queryFn: () => getBootstrap(),
  staleTime: 5 * 60_000,
});

export const fixturesQuery = queryOptions({
  queryKey: ["fixtures"],
  queryFn: () => getFixtures(),
  staleTime: 60_000,
});

export const playerDetailQuery = (id: number) =>
  queryOptions({
    queryKey: ["player", id],
    queryFn: () => getPlayerDetail({ data: { id } }),
    staleTime: 5 * 60_000,
  });

export const fixtureStatsQuery = (fixtureId: number) =>
  queryOptions({
    queryKey: ["fixtureStats", fixtureId],
    queryFn: () => getFixtureStats({ data: { fixtureId } }),
    staleTime: 60_000,
  });

export const gameweekLiveQuery = (gw: number) =>
  queryOptions({
    queryKey: ["live", gw],
    queryFn: () => getGameweekLive({ data: { gw } }),
    staleTime: 60_000,
  });

export const accuracyQuery = queryOptions({
  queryKey: ["accuracy"],
  queryFn: () => getAccuracy(),
  staleTime: 5 * 60_000,
});

export const fplTeamQuery = (teamId: number) =>
  queryOptions({
    queryKey: ["fplTeam", teamId],
    queryFn: () => getFplTeam({ data: { teamId } }),
    staleTime: 60_000,
    retry: false,
  });

/** Announced starting XIs for Premier League matches starting within ~2 hours (empty most of the time). */
export const officialLineupsQuery = queryOptions({
  queryKey: ["officialLineups"],
  queryFn: () => getOfficialLineups(),
  staleTime: 2 * 60_000,
  refetchInterval: 5 * 60_000,
});

/** European fixtures of Premier League clubs this season (fixture congestion in the match model). */
export const euroScheduleQuery = queryOptions({
  queryKey: ["euroSchedule"],
  queryFn: () => getEuroSchedule(),
  staleTime: 60 * 60_000,
});
