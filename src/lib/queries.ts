import { queryOptions } from "@tanstack/react-query";
import { getBootstrap, getFixtures, getPlayerDetail } from "./fpl.functions";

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
