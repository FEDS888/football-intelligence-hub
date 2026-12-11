// Domestic leagues read from ESPN (free): standings, fixtures, match details, Elo predictions.
// Pure functions only; ESPN reads live in leagues.functions.ts. The Premier League has its own richer pages (FPL data).
import type { EloMatch } from "./nations-elo";
import { normalizeStats, type MatchLike, type Nation, type NationsStat, type RawEvent, type RawStat, type RawTeam } from "./nations";

export type LeagueId = "esp.1" | "ita.1" | "ger.1" | "fra.1" | "ksa.1";
export type LeagueInfo = { id: LeagueId; slug: string; name: { ar: string; en: string }; country: { ar: string; en: string } };

/** ESPN slug → our URL slug and names. The Egyptian league is not on ESPN; see EGYPT_NOTE in the page. */
export const LEAGUES: LeagueInfo[] = [
  { id: "esp.1", slug: "laliga", name: { ar: "الدوري الإسباني", en: "LaLiga" }, country: { ar: "إسبانيا", en: "Spain" } },
  { id: "ita.1", slug: "serie-a", name: { ar: "الدوري الإيطالي", en: "Serie A" }, country: { ar: "إيطاليا", en: "Italy" } },
  { id: "ger.1", slug: "bundesliga", name: { ar: "الدوري الألماني", en: "Bundesliga" }, country: { ar: "ألمانيا", en: "Germany" } },
  { id: "fra.1", slug: "ligue-1", name: { ar: "الدوري الفرنسي", en: "Ligue 1" }, country: { ar: "فرنسا", en: "France" } },
  { id: "ksa.1", slug: "saudi-pro-league", name: { ar: "الدوري السعودي", en: "Saudi Pro League" }, country: { ar: "السعودية", en: "Saudi Arabia" } },
];
export const leagueBySlug = (slug: string) => LEAGUES.find((l) => l.slug === slug);

/**
 * Club Elo settings, chosen by walk-forward backtest over these five leagues on ESPN results since 2021:
 * tuned on 2024/25 (k 4-40, home advantage 0-100, seed 1400-1500), then checked on 2025/26 + 2026/27 so far
 * (2,328 matches not used for tuning): right result 53.2%, RPS 0.1959 (always picking the home side: 44.5%, 0.2317).
 * Clubs new to the data (promoted) start a little below average.
 */
export const CLUB_ELO = { k: 12, homeAdv: 30, seed: 1450 } as const;

export type LeagueRow = { team: Nation; rank: number; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; gd: number; points: number };
export type LeagueMatch = MatchLike & { id: string; date: string; stadium: string | null; stats: { home: NationsStat[]; away: NationsStat[] } };

const nation = (t: RawTeam): Nation => ({ id: t.id, name: t.displayName, short: t.abbreviation });
const stat = (stats: RawStat[], key: string) => stats.find((s) => s.name === key)?.value ?? 0;

export type RawLeagueStanding = { standings?: { entries?: { team: RawTeam; stats: RawStat[] }[] } };

export function normalizeTable(children: RawLeagueStanding[] = []): LeagueRow[] {
  const entries = children[0]?.standings?.entries ?? [];
  return entries.map((e) => ({
    team: nation(e.team), rank: stat(e.stats, "rank"), played: stat(e.stats, "gamesPlayed"), won: stat(e.stats, "wins"),
    drawn: stat(e.stats, "ties"), lost: stat(e.stats, "losses"), gf: stat(e.stats, "pointsFor"), ga: stat(e.stats, "pointsAgainst"),
    gd: stat(e.stats, "pointDifferential"), points: stat(e.stats, "points"),
  })).sort((a, b) => a.rank - b.rank || b.points - a.points);
}

/** The season's matches (ESPN `season.year`, e.g. 2026 = 2026/27), oldest first, without duplicates. */
export function normalizeLeagueMatches(events: RawEvent[], season: number): LeagueMatch[] {
  const seen = new Set<string>();
  return events.flatMap((e) => {
    if (e.season.year !== season || seen.has(e.id)) return [];
    seen.add(e.id);
    const c = e.competitions[0];
    const h = c?.competitors.find((x) => x.homeAway === "home"), a = c?.competitors.find((x) => x.homeAway === "away");
    if (!c || !h || !a) return [];
    const pre = c.status.type.state === "pre";
    return [{
      id: e.id, date: e.date, stadium: c.venue?.fullName ?? null, home: nation(h.team), away: nation(a.team),
      hs: pre ? null : h.score ?? null, as: pre ? null : a.score ?? null,
      state: c.status.type.completed ? "post" : c.status.type.state === "in" ? "in" : "pre",
      stats: { home: normalizeStats(h.statistics), away: normalizeStats(a.statistics) },
    } satisfies LeagueMatch];
  }).sort((x, y) => x.date.localeCompare(y.date));
}

/** Elo input for every league match ESPN has, across seasons (no tiers: every club starts from CLUB_ELO.seed). */
export function leagueEloMatches(events: RawEvent[]): EloMatch[] {
  const seen = new Set<string>();
  return events.flatMap((e) => {
    if (seen.has(e.id)) return [];
    seen.add(e.id);
    const c = e.competitions[0];
    const h = c?.competitors.find((x) => x.homeAway === "home"), a = c?.competitors.find((x) => x.homeAway === "away");
    if (!c || !h || !a) return [];
    const done = !!c.status.type.completed;
    const num = (v?: string) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
    return [{ id: e.id, date: e.date, homeId: h.team.id, awayId: a.team.id, hg: done ? num(h.score) : null, ag: done ? num(a.score) : null, neutral: false, tier: null }];
  });
}

/** Monday 00:00 UTC of the week containing `iso`, as YYYY-MM-DD; matches are browsed week by week. */
export function weekOf(iso: string): string {
  const d = new Date(iso);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

/** The week to open first: the one with the next unplayed match, else the last played one. */
export function defaultWeek(matches: LeagueMatch[], now = new Date().toISOString()): string | null {
  const next = matches.find((m) => m.state !== "post" && m.date >= now.slice(0, 10)) ?? matches.find((m) => m.state !== "post");
  const last = [...matches].reverse().find((m) => m.state === "post");
  const pick = next ?? last;
  return pick ? weekOf(pick.date) : null;
}
