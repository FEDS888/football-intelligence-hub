import { queryOptions } from "@tanstack/react-query";
import { getNationsTournament, getNationsMatchStats } from "./nations.functions";

export const nationsQuery = (season: number) => queryOptions({
  queryKey: ["nations", season],
  queryFn: () => getNationsTournament({ data: { season } }),
  staleTime: 120_000,
});
export const nationsMatchQuery = (id: string) => queryOptions({
  queryKey: ["nations-match", id],
  queryFn: () => getNationsMatchStats({ data: { id } }),
  staleTime: 120_000,
});