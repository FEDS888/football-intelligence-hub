import { createServerFn } from "@tanstack/react-start";

export type MatchAccuracyRow = { season: string; event: number; model_version: string; matches: number; rps: number; log_loss: number; accuracy: number };
export type PlayerAccuracyRow = { season: string; event: number; model_version: string; players: number; mae: number; rmse: number; avg_predicted: number; avg_actual: number };
export type AccuracyData = { ok: boolean; matches: MatchAccuracyRow[]; players: PlayerAccuracyRow[] };

/** Reads the public accuracy summaries from the team's own Supabase (read-only, publishable key). */
async function read<T>(view: string): Promise<T[]> {
  const url = process.env["SUPABASE_URL"]?.replace(/\/+$/, "");
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Supabase is not configured");
  const res = await fetch(`${url}/rest/v1/${view}?select=*&order=season.asc,event.asc`, { headers: { apikey: key } });
  if (!res.ok) throw new Error(`${view}: ${res.status}`);
  return (await res.json()) as T[];
}

export const getAccuracy = createServerFn({ method: "GET" }).handler(async (): Promise<AccuracyData> => {
  try {
    const [matches, players] = await Promise.all([read<MatchAccuracyRow>("match_accuracy_by_event"), read<PlayerAccuracyRow>("player_accuracy_by_event")]);
    return { ok: true, matches, players };
  } catch (e) {
    console.error("Accuracy feed:", e);
    return { ok: false, matches: [], players: [] };
  }
});
