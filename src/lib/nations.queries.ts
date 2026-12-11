import { queryOptions } from "@tanstack/react-query";
import { getNationsTournament, getNationsMatchStats, getNationsPredictions } from "./nations.functions";

export const nationsQuery = (season: number) => queryOptions({
  queryKey: ["nations", season],
  queryFn: () => getNationsTournament({ data: { season } }),
  staleTime: 120_000,
});
export const nationsMatchQuery = (id: string) => queryOptions({
  queryKey: ["nations-match", id],
  queryFn: () => getNationsMatchStats({ data: { id } }),
  staleTime: 120_000,
});export const nationsPredictionsQuery = (season: number) => queryOptions({
  queryKey: ["nations-predictions", season],
  queryFn: () => getNationsPredictions({ data: { season } }),
  staleTime: 600_000,
});
