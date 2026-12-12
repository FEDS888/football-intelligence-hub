import { createServerFn } from "@tanstack/react-start";
import { mapBootstrap, mapFixtures } from "./fpl-map";
import { matchFixture, matchXI, type OfficialLineups } from "./match-context";
import type { RawRoster } from "./nations";

// Announced Premier League starting XIs from ESPN (server-only, no key), mapped to FPL fixture and player ids so the
// match model can use them. Lineups are usually published about an hour before kick-off.
const cache = new Map<string, { at: number; data: unknown }>();
async function getJson<T>(url: string, ttl: number, init?: RequestInit): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Lineup feed status ${res.status}`);
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

type RawScoreboard = {
  events?: {
    id: string; date: string; status?: { type?: { state?: string } };
    competitions?: { competitors?: { homeAway: string; team?: { abbreviation?: string; displayName?: string } }[] }[];
  }[];
};

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1";
const FPL = "https://fantasy.premierleague.com/api";
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** Look for lineups from this long before kick-off (they normally appear ~75 minutes before). */
const WINDOW_MS = 2 * 3_600_000;

export const getOfficialLineups = createServerFn({ method: "GET" }).handler(async (): Promise<OfficialLineups> => {
  const out: OfficialLineups = {};
  try {
    const now = Date.now();
    const days = [...new Set([ymd(new Date(now)), ymd(new Date(now + WINDOW_MS))])];
    const boards = await Promise.all(days.map((d) => getJson<RawScoreboard>(`${ESPN}/scoreboard?dates=${d}`, 120_000)));
    const soon = boards.flatMap((b) => b.events ?? []).filter((e) => {
      const t = Date.parse(e.date);
      return (e.status?.type?.state ?? "pre") === "pre" && t > now && t - now <= WINDOW_MS;
    });
    if (!soon.length) return out;
    const headers = { "user-agent": "FEDS/1.0" };
    const [boot, fx] = await Promise.all([
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      getJson<any>(`${FPL}/bootstrap-static/`, 300_000, { headers }).then(mapBootstrap),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      getJson<any[]>(`${FPL}/fixtures/`, 60_000, { headers }).then(mapFixtures),
    ]);
    await Promise.all(soon.map(async (e) => {
      const comp = e.competitions?.[0]?.competitors ?? [];
      const h = comp.find((c) => c.homeAway === "home")?.team, a = comp.find((c) => c.homeAway === "away")?.team;
      if (!h || !a) return;
      const f = matchFixture({ kickoff: e.date, homeAbbr: h.abbreviation ?? "", awayAbbr: a.abbreviation ?? "", homeName: h.displayName ?? "", awayName: a.displayName ?? "" }, fx, boot.teams);
      if (!f) return;
      const s = await getJson<{ rosters?: RawRoster[] }>(`${ESPN}/summary?event=${e.id}`, 120_000).catch(() => null);
      const xi = (homeAway: string, team: number) => {
        const r = s?.rosters?.find((x) => x.homeAway === homeAway);
        const names = (r?.roster ?? []).filter((p) => p.starter).map((p) => p.athlete?.displayName ?? "");
        return matchXI(names, boot.players.filter((p) => p.team === team)) ?? [];
      };
      const home = xi("home", f.home), away = xi("away", f.away);
      if (home.length || away.length) out[f.id] = { home, away };
    }));
  } catch (error) {
    console.error("[lineups] unavailable", error);
  }
  return out;
});
