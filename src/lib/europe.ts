// European club matches (Champions League, Europa League, Conference League) of Premier League teams, from ESPN's
// public scoreboard. Pure mapping here; the fetch is passed in so the server function and scripts/snapshot.ts share it.
import { clubKey } from "./match-context";
import type { Team } from "./types";

export type EuroMatch = { date: string; comp: "ucl" | "uel" | "uecl"; home: boolean };
/** FPL team id -> that team's European matches this season, in date order. */
export type EuroSchedule = Record<number, EuroMatch[]>;

export const EURO_COMPS = [
  { comp: "ucl", slug: "uefa.champions" },
  { comp: "uel", slug: "uefa.europa" },
  { comp: "uecl", slug: "uefa.europa.conf" },
] as const;

type RawEuroBoard = { events?: { id: string; date: string; competitions?: { competitors?: { homeAway: string; team?: { displayName?: string; shortDisplayName?: string } }[] }[] }[] };

/** Map ESPN events of one competition to FPL teams by club name. Unknown (non-English) clubs are skipped. */
export function mapEuroEvents(events: RawEuroBoard["events"], comp: EuroMatch["comp"], teams: Team[]): EuroSchedule {
  const byKey = new Map(teams.map((t) => [clubKey(t.name), t.id]));
  const out: EuroSchedule = {};
  const seen = new Set<string>();
  for (const e of events ?? []) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    for (const c of e.competitions?.[0]?.competitors ?? []) {
      const id = byKey.get(clubKey(c.team?.displayName ?? "")) ?? byKey.get(clubKey(c.team?.shortDisplayName ?? ""));
      if (id != null) (out[id] ??= []).push({ date: e.date, comp, home: c.homeAway === "home" });
    }
  }
  return out;
}

export function mergeSchedules(list: EuroSchedule[]): EuroSchedule {
  const out: EuroSchedule = {};
  for (const s of list) for (const [id, ms] of Object.entries(s)) (out[Number(id)] ??= []).push(...ms);
  for (const ms of Object.values(out)) ms.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/** The season's European matches: ESPN refuses date ranges, so read the two calendar years the season spans. */
export async function loadEuroSchedule(teams: Team[], getJson: (url: string) => Promise<RawEuroBoard>, now = new Date()): Promise<EuroSchedule> {
  const start = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const parts = await Promise.all(EURO_COMPS.flatMap(({ comp, slug }) => [start, start + 1].map((y) =>
    getJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${y}&limit=1000`)
      .then((b) => mapEuroEvents(b.events, comp, teams)).catch(() => ({}) as EuroSchedule))));
  return mergeSchedules(parts);
}
