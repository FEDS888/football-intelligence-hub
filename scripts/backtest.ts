/* eslint-disable @typescript-eslint/no-explicit-any */
// Walk-forward backtest of the match model and the team-news (lineup) adjustment on past Premier League seasons.
// Every gameweek is predicted from data before it only. Usage:
//   python scripts/backtest-data.py <vaastav/Fantasy-Premier-League/data> /tmp/bt.json
//   bun scripts/backtest.ts /tmp/bt.json <base|hl|rest|lineup|each>
// "lineup" uses each match's real starting XI (from the dataset) as the "official lineup".
import { readFileSync } from "fs";
import { buildRatings, predictMatch, outcomeFromXg, type Prediction } from "../src/lib/predict";
import { buildImpacts, usualXI, simulateLineup } from "../src/lib/whatif";
import type { Fixture, Player } from "../src/lib/types";
const D = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
type Cfg = { hl?: number; rest?: number; lineup?: number };
const res = (f: Fixture) => (f.hs! > f.as! ? 0 : f.hs === f.as ? 1 : 2);
function rps(p: Prediction, r: number) { const o = [r === 0 ? 1 : 0, r === 1 ? 1 : 0]; const c1 = p.home - o[0]!, c2 = p.home + p.draw - (o[0]! + o[1]!); return (c1 * c1 + c2 * c2) / 2; }
const prep: Record<string, any> = {};
for (const s of Object.keys(D)) {
  const S = D[s];
  const src: string = S.priorSrc;
  const ha = src ? Number(/PRIOR_HOME_ADVANTAGE = ([\d.]+)/.exec(src)![1]) : 1.2;
  const prior: Record<string, [number, number]> = {};
  for (const m of src.matchAll(/"([^"]+)": \[([\d.]+), ([\d.]+)\]/g)) prior[m[1]!] = [Number(m[2]), Number(m[3])];
  const fx: Fixture[] = S.fixtures.map((f: any) => ({ ...f, finished: true, started: true, minutes: 90, hDiff: 0, aDiff: 0, xgH: f.xgH ?? undefined, xgA: f.xgA ?? undefined }));
  fx.sort((a, b) => a.kickoff!.localeCompare(b.kickoff!));
  const byFix = new Map<number, any[]>();
  for (const r of S.rows) { (byFix.get(r[1]) ?? byFix.set(r[1], []).get(r[1])!).push(r); }
  prep[s] = { ha, prior, fx, byFix, teams: S.teams };
}
function run(seasons: string[], cfg: Cfg) {
  let R = 0, L = 0, A = 0, N = 0;
  for (const s of seasons) {
    const { ha, prior, fx, byFix, teams } = prep[s];
    const usePrior = Object.keys(prior).length > 0;
    // cumulative player stats
    const ps = new Map<number, Player & { lastTeam: number }>();
    const lastPlayed = new Map<number, number>();
    const events = [...new Set(fx.map((f: Fixture) => f.event))] as number[];
    const done: Fixture[] = [];
    for (const e of events) {
      const these = fx.filter((f: Fixture) => f.event === e);
      const t0 = Date.parse(these[0].kickoff);
      const model = buildRatings(done, usePrior ? teams : undefined, prior, ha, { halfLifeDays: cfg.hl ?? Infinity, asOf: t0 });
      const all = [...ps.values()];
      const impacts = cfg.lineup ? buildImpacts(all) : null;
      for (const f of these) {
        let p = predictMatch(model, f.home, f.away);
        if (cfg.rest) {
          const k = Date.parse(f.kickoff!);
          const rh = lastPlayed.has(f.home) ? Math.min(14, (k - lastPlayed.get(f.home)!) / 864e5) : 7;
          const ra = lastPlayed.has(f.away) ? Math.min(14, (k - lastPlayed.get(f.away)!) / 864e5) : 7;
          const d = Math.max(-4, Math.min(4, rh - ra));
          p = outcomeFromXg(p.xgH * Math.exp(cfg.rest * d), p.xgA * Math.exp(-cfg.rest * d));
        }
        if (cfg.lineup && done.length >= 30) {
          for (const side of ["home", "away"] as const) {
            const team = side === "home" ? f.home : f.away;
            const squad = all.filter((x) => x.lastTeam === team && x.minutes > 0);
            const actual = (byFix.get(f.id) ?? []).filter((r: any) => r[2] === team && r[5] === 1).map((r: any) => ps.get(r[0]) ?? mk(r));
            if (squad.length < 11 || actual.length !== 11) continue;
            const r = simulateLineup({ before: p, side, baseXI: usualXI(squad), newXI: actual, impacts: impacts! });
            p = r.after; // WHATIF.lineupWeight is applied inside simulateLineup
          }
        }
        const o = res(f);
        R += rps(p, o); L += -Math.log([p.home, p.draw, p.away][o]!); A += [p.home, p.draw, p.away].indexOf(Math.max(p.home, p.draw, p.away)) === o ? 1 : 0; N++;
      }
      for (const f of these) {
        done.push(f);
        lastPlayed.set(f.home, Date.parse(f.kickoff!)); lastPlayed.set(f.away, Date.parse(f.kickoff!));
        for (const r of byFix.get(f.id) ?? []) {
          const x = ps.get(r[0]) ?? mk(r); x.lastTeam = r[2]; x.pos = r[3];
          x.minutes += r[4]; x.starts += r[5]; x.xg += r[6]; x.xa += r[7]; x.defcon += r[8]; ps.set(r[0], x);
        }
      }
    }
  }
  return { rps: +(R / N).toFixed(4), ll: +(L / N).toFixed(4), acc: +((100 * A) / N).toFixed(1), n: N };
}
function mk(r: any): any { return { id: r[0], code: 0, name: "", fullName: "", team: r[2], lastTeam: r[2], pos: r[3], cost: 0, totalPoints: 0, form: 0, epNext: 0, ppg: 0, selected: 0, minutes: 0, starts: 0, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0, tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status: "a", news: "", chance: null }; }
const mode = process.argv[3];
const tune = ["2023-24"], held = ["2024-25", "2025-26"];
if (mode === "base") for (const s of [tune, held]) console.log(s, run(s, {}));
if (mode === "hl") for (const hl of [Infinity, 90, 180, 365]) console.log("hl", hl, run(tune, { hl }), run(held, { hl }));
if (mode === "rest") for (const rest of [0, -0.01, 0.01, 0.02]) console.log("rest", rest, run(tune, { rest }), run(held, { rest }));
if (mode === "lineup") for (const lineup of [0, 1]) console.log("lineup", lineup, run(tune, { lineup }), run(held, { lineup }));
if (mode === "each") for (const s of ["2023-24", "2024-25", "2025-26"]) console.log(s, JSON.stringify(run([s], {})), JSON.stringify(run([s], { lineup: 1 })));
