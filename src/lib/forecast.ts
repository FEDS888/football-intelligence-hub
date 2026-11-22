import { buildRatings, predictMatch } from "./predict";
import { predictPoints } from "./fantasy";
import type { Bootstrap, Fixture } from "./types";

export type Forecast = { pts: number; opps: { team: number; home: boolean }[] };

/** Points forecast for every player for a given gameweek. */
export function buildForecasts(b: Bootstrap, fx: Fixture[], gw: number) {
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
      pts: n ? predictPoints(pl, { gamesPlayed: games.get(pl.team) ?? 1, teamXg: t!.xg / n, oppXg: t!.oppXg / n, leagueAvgXg, fixtures: n }) : 0,
      opps: t?.opps ?? [],
    });
  }
  return out;
}
