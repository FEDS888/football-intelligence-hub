import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// football-data.org v4. The API key stays server-side (process.env.API_KEY),
// never in browser code.
const BASE_URL = "https://api.football-data.org/v4";
const LeagueInput = z.object({ leagueCode: z.string().regex(/^[A-Z0-9]{2,5}$/).default("PL") });

type Result<T> = { data: T | null; error: string | null };

async function fetchFromFootballData<T>(endpoint: string): Promise<Result<T>> {
  const key = process.env["API_KEY"];
  if (!key) return { data: null, error: "Football data key is not configured." };
  try {
    const res = await fetch(`${BASE_URL}/${endpoint}`, { headers: { "X-Auth-Token": key } });
    if (!res.ok) {
      const body = await res.text();
      console.error(`football-data ${endpoint} failed [${res.status}]: ${body.slice(0, 300)}`);
      const msg =
        res.status === 429 ? "Rate limit reached, try again in a minute."
        : res.status === 403 ? "This competition isn't included in your football-data.org plan."
        : res.status === 400 || res.status === 401 ? "Football data key was rejected."
        : `Football data service error (${res.status}).`;
      return { data: null, error: msg };
    }
    return { data: (await res.json()) as T, error: null };
  } catch (e) {
    console.error(`football-data ${endpoint} network error`, e);
    return { data: null, error: "Could not reach the football data service." };
  }
}

export type FdTeam = { id: number; name: string; shortName: string; tla: string; crest: string };
export type FdStandingRow = {
  position: number; team: FdTeam; playedGames: number; won: number; draw: number; lost: number;
  points: number; goalsFor: number; goalsAgainst: number; goalDifference: number; form: string | null;
};
export type FdMatch = { id: number; utcDate: string; status: string; matchday: number; homeTeam: FdTeam; awayTeam: FdTeam };

export const getStandings = createServerFn({ method: "GET" })
  .inputValidator((i: { leagueCode?: string }) => LeagueInput.parse(i ?? {}))
  .handler(async ({ data }) => {
    const r = await fetchFromFootballData<{ standings: { type: string; table: FdStandingRow[] }[] }>(
      `competitions/${data.leagueCode}/standings`,
    );
    return { table: r.data?.standings.find((s) => s.type === "TOTAL")?.table ?? [], error: r.error };
  });

export const getUpcomingMatches = createServerFn({ method: "GET" })
  .inputValidator((i: { leagueCode?: string }) => LeagueInput.parse(i ?? {}))
  .handler(async ({ data }) => {
    const r = await fetchFromFootballData<{ matches: FdMatch[] }>(
      `competitions/${data.leagueCode}/matches?status=SCHEDULED`,
    );
    return { matches: r.data?.matches ?? [], error: r.error };
  });
