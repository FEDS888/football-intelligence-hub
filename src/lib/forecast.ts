import { buildRatings, predictMatch } from "./predict";
import { predictPoints, type RecentMinutes } from "./fantasy";
import type { Bootstrap, Fixture, LiveStat } from "./types";

export type Forecast = { pts: number; opps: { team: number; home: boolean }[] };

/** Recent playing time per player from the last few gameweeks' live data, newest first. Players absent from a gameweek played 0 minutes. */
export function recentMinutes(lives: LiveStat[][]): Map<number, RecentMinutes> {
  const out = new Map<number, RecentMinutes>();
  if (lives.length === 0) return out;
  const total = new Map<number, number>();
  for (const l of lives) for (const s of l) total.set(s.id, (total.get(s.id) ?? 0) + s.minutes);
  const last = new Set(lives[0]!.map((s) => s.id));
  for (const [id, m] of total) out.set(id, { share: Math.min(1, m / (lives.length * 90)), playedLast: last.has(id) });
  return out;
}

/** Points forecast for every player for a given gameweek. Pass `recent` (see recentMinutes) for the calibrated model. */
export function buildForecasts(b: Bootstrap, fx: Fixture[], gw: number, recent?: Map<number, RecentMinutes>) {
  const model = buildRatings(fx, b.teams);
  const games = new Map<number, number>();
  for (const f of fx) if (f.finished) {
    games.set(f.home, (games.get(f.home) ?? 0) + 1);
    games.set(f.away, (games.get(f.away) ?? 0) + 1);
  }
  const perTeam = new Map<number, { xg: number; oppXg: number; opps: { team: number; home: boolean }[] }>();
  for (const f of fx.filter((x) => x.event === gw)) {
    const p = predictMatch(model, f.home, f.away);
    const add = (t: number, xg: number, oppXg: number, opp: number, home: boolean) => {
      const cur = perTeam.get(t) ?? { xg: 0, oppXg: 0, opps: [] };
      cur.xg += xg; cur.oppXg += oppXg; cur.opps.push({ team: opp, home });
      perTeam.set(t, cur);
    };
    add(f.home, p.xgH, p.xgA, f.away, true);
    add(f.away, p.xgA, p.xgH, f.home, false);
  }
  const leagueAvgXg = (model.avgH + model.avgA) / 2;
  const out = new Map<number, Forecast>();
  for (const pl of b.players) {
    const t = perTeam.get(pl.team);
    const n = t?.opps.length ?? 0;
    out.set(pl.id, {
      pts: n
        ? predictPoints(pl, {
            gamesPlayed: games.get(pl.team) ?? 1, teamXg: t!.xg / n, oppXg: t!.oppXg / n, leagueAvgXg, fixtures: n,
            ...(recent ? { recent: recent.get(pl.id) ?? { share: 0, playedLast: false } } : {}),
          })
        : 0,
      opps: t?.opps ?? [],
    });
  }
  return out;
}
