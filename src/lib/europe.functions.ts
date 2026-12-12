import { createServerFn } from "@tanstack/react-start";
import { mapBootstrap } from "./fpl-map";
import { loadEuroSchedule, type EuroSchedule } from "./europe";

// Server-only: ESPN European fixtures for Premier League clubs (no key). Fixtures change rarely, so cache for 6 hours.
const cache = new Map<string, { at: number; data: unknown }>();
async function getJson<T>(url: string, ttl: number, init?: RequestInit): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Feed status ${res.status}`);
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

export const getEuroSchedule = createServerFn({ method: "GET" }).handler(async (): Promise<EuroSchedule> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const boot = mapBootstrap(await getJson<any>("https://fantasy.premierleague.com/api/bootstrap-static/", 300_000, { headers: { "user-agent": "FEDS/1.0" } }));
    return await loadEuroSchedule(boot.teams, (url) => getJson(url, 6 * 3_600_000));
  } catch (error) {
    console.error("[europe] unavailable", error);
    return {};
  }
});
