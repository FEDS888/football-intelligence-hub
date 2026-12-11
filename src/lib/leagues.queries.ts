import { queryOptions } from "@tanstack/react-query";
import { getLeague, getLeagueMatch } from "./leagues.functions";
import type { LeagueId } from "./leagues";

export const leagueQuery = (league: LeagueId) => queryOptions({
  queryKey: ["league", league],
  queryFn: () => getLeague({ data: { league } }),
  staleTime: 120_000,
});
export const leagueMatchQuery = (league: LeagueId, id: string) => queryOptions({
  queryKey: ["league-match", league, id],
  queryFn: () => getLeagueMatch({ data: { league, id } }),
  staleTime: 120_000,
});
