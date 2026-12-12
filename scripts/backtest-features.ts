/* eslint-disable @typescript-eslint/no-explicit-any */
// Walk-forward features for every match of 2023-24 .. 2025-26: team-rating xG, lineup-adjusted xG (real XI), multi-season
// fits, Elo, FPL prices of the real XI and of the 11 best-paid registered players, and European fixture congestion. Usage:
//   bun scripts/backtest-features.ts /tmp/bt.json /tmp/feat.json /tmp/euro.json
// (bt.json from scripts/backtest-data.py, euro.json from scripts/backtest-europe.py)
import { readFileSync, writeFileSync } from "fs";
import { buildRatings, predictMatch } from "../src/lib/predict";
import { buildImpacts, usualXI, simulateLineup } from "../src/lib/whatif";
import { expectancy, goalMultiplier, predict as eloPredict } from "../src/lib/nations-elo";
import type { Fixture, Player } from "../src/lib/types";
const D = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const SEASONS = ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26"];
const HLS = [120, 180, 270, 365, 540, 100000];
const parsePrior = (src: string) => { const prior: Record<string, [number, number]> = {}; for (const m of src.matchAll(/"([^"]+)": \[([\d.]+), ([\d.]+)\]/g)) prior[m[1]!] = [Number(m[2]), Number(m[3])]; return { prior, ha: src ? Number(/PRIOR_HOME_ADVANTAGE = ([\d.]+)/.exec(src)![1]) : 1.2 }; };
const toFx = (S: any): Fixture[] => S.fixtures.map((f: any) => ({ ...f, finished: true, started: true, minutes: 90, hDiff: 0, aDiff: 0, xgH: f.xgH ?? undefined, xgA: f.xgA ?? undefined })).sort((a: any, b: any) => a.kickoff.localeCompare(b.kickoff));
const nameOf = (S: any) => new Map<number, string>(S.teams.map((t: any) => [t.id, t.name]));
function mk(r: any): any { return { id: r[0], code: 0, name: "", fullName: "", team: r[2], lastTeam: r[2], pos: r[3], cost: r[10] ?? 50, totalPoints: 0, form: 0, epNext: 0, ppg: 0, selected: 0, minutes: 0, starts: 0, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0, saves: 0, tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status: "a", news: "", chance: null }; }

// Elo across all seasons, keyed by team name; snapshot of pre-match ratings per (season, fixture id).
const ELO_KS = [10, 15, 20, 30];
const eloPre = new Map<string, Record<number, [number, number]>>();
{
  for (const k of ELO_KS) {
    const R = new Map<string, number>();
    let prevNames: string[] = [];
    for (const s of SEASONS) {
      const S = D[s]; const names = nameOf(S); const cur = [...names.values()];
      const relegated = prevNames.filter((n) => !cur.includes(n));
      const seedPromoted = relegated.length ? relegated.reduce((a, n) => a + (R.get(n) ?? 1450), 0) / relegated.length : 1450;
      for (const n of cur) if (!R.has(n) || !prevNames.includes(n)) R.set(n, prevNames.length ? seedPromoted : 1500);
      for (const f of toFx(S)) {
        const h = names.get(f.home)!, a = names.get(f.away)!;
        const key = `${s}:${f.id}`; const rec = eloPre.get(key) ?? {}; rec[k] = [R.get(h)!, R.get(a)!]; eloPre.set(key, rec);
        const e = expectancy(R.get(h)! - R.get(a)! + 60);
        const w = f.hs! > f.as! ? 1 : f.hs === f.as ? 0.5 : 0;
        const d = k * goalMultiplier(f.hs! - f.as!) * (w - e);
        R.set(h, R.get(h)! + d); R.set(a, R.get(a)! - d);
      }
      prevNames = cur;
    }
  }
}

const EURO: Record<string, Record<string, [string, string, string][]>> = JSON.parse(readFileSync(process.argv[4]!, "utf8"));
const out: any[] = [];
for (const s of SEASONS.slice(2)) {
  const S = D[s]; const prevS = D[SEASONS[SEASONS.indexOf(s) - 1]!];
  const { prior, ha } = parsePrior(S.priorSrc);
  const fx = toFx(S); const names = nameOf(S); const curIds = new Map([...names].map(([id, n]) => [n, id]));
  const prevNames = nameOf(prevS);
  const prevFx: Fixture[] = toFx(prevS).map((f) => ({ ...f, id: -f.id, event: 0, home: curIds.get(prevNames.get(f.home)!) ?? 1000 + f.home, away: curIds.get(prevNames.get(f.away)!) ?? 1000 + f.away }));
  const msTeams = [...S.teams, ...[...prevNames].filter(([, n]) => !curIds.has(n)).map(([id, n]) => ({ id: 1000 + id, name: n }))];
  const msPrior: Record<string, [number, number]> = {}; for (const n of prevNames.values()) msPrior[n] = [1, 1];
  const byFix = new Map<number, any[]>(); for (const r of S.rows) (byFix.get(r[1]) ?? byFix.set(r[1], []).get(r[1])!).push(r);
  const ps = new Map<number, any>(); const done: Fixture[] = [];
  for (const e of [...new Set(fx.map((f) => f.event))]) {
    const these = fx.filter((f) => f.event === e); const t0 = Date.parse(these[0]!.kickoff!);
    const model = buildRatings(done, S.teams, prior, ha);
    const ms = HLS.map((hl) => buildRatings([...prevFx, ...done], msTeams, msPrior, ha, { halfLifeDays: hl, asOf: t0 }));
    const all = [...ps.values()]; const impacts = buildImpacts(all);
    for (const f of these) {
      const base = predictMatch(model, f.home, f.away);
      let adj = base; const price: Record<string, [number, number]> = {};
      const sides: Record<string, any> = {};
      for (const side of ["home", "away"] as const) {
        const team = side === "home" ? f.home : f.away;
        const squad = all.filter((x) => x.lastTeam === team && x.minutes > 0);
        const actual = (byFix.get(f.id) ?? []).filter((r: any) => r[2] === team && r[5] === 1).map((r: any) => ({ ...(ps.get(r[0]) ?? mk(r)), cost: r[10] }));
        const usual = squad.length >= 11 ? usualXI(squad) : [];
        const sum = (xi: any[]) => xi.reduce((a, p) => a + p.cost, 0);
        const reg = (byFix.get(f.id) ?? []).filter((r: any) => r[2] === team);
        const gkTop = reg.filter((r: any) => r[3] === 1).map((r: any) => r[10]).sort((a: number, b: number) => b - a).slice(0, 1);
        const ofTop = reg.filter((r: any) => r[3] !== 1).map((r: any) => r[10]).sort((a: number, b: number) => b - a).slice(0, 10);
        const top = gkTop.length === 1 && ofTop.length === 10 ? [...gkTop, ...ofTop].reduce((a: number, b: number) => a + b, 0) : 0;
        price[side] = [usual.length === 11 ? sum(usual) : 0, actual.length === 11 ? sum(actual) : 0, top];
        if (done.length >= 30 && squad.length >= 11 && actual.length === 11) { const r = simulateLineup({ before: adj, side, baseXI: usualXI(squad), newXI: actual, impacts }); adj = r.after; sides[side] = 1; }
      }
      const DAY = 864e5, kt = Date.parse(f.kickoff!);
      const fat = (team: number) => {
        const nm = names.get(team)!;
        const pl = fx.filter((g) => (g.home === team || g.away === team) && Date.parse(g.kickoff!) < kt).map((g) => Date.parse(g.kickoff!));
        const eu = (EURO[s]?.[nm] ?? []).map(([d, , ha]) => ({ t: Date.parse(d + "T20:00:00Z"), away: ha === "away" }));
        const prevEu = eu.filter((e) => e.t < kt - 6 * 3600e3).sort((a, b) => b.t - a.t)[0];
        const nextEu = eu.filter((e) => e.t > kt + 6 * 3600e3).sort((a, b) => a.t - b.t)[0];
        const lastAny = Math.max(pl.length ? Math.max(...pl) : 0, prevEu?.t ?? 0);
        return { rest: lastAny ? Math.min(10, (kt - lastAny) / DAY) : 10, restPL: pl.length ? Math.min(10, (kt - Math.max(...pl)) / DAY) : 10,
          euPrev: prevEu ? (kt - prevEu.t) / DAY : 99, euPrevAway: prevEu?.away ? 1 : 0, euNext: nextEu ? (nextEu.t - kt) / DAY : 99 };
      };
      const fatigue = { home: fat(f.home), away: fat(f.away) };
      out.push({ s, id: f.id, event: f.event, o: f.hs! > f.as! ? 0 : f.hs === f.as ? 1 : 2,
        base: [base.xgH, base.xgA], adj: [adj.xgH, adj.xgA], ms: ms.map((m) => { const p = predictMatch(m, f.home, f.away); return [p.xgH, p.xgA]; }),
        elo: eloPre.get(`${s}:${f.id}`), priceUsual: [price.home![0], price.away![0]], priceXI: [price.home![1], price.away![1]], priceTop: [price.home![2], price.away![2]], fatigue });
    }
    for (const f of these) { done.push(f); for (const r of byFix.get(f.id) ?? []) { const x = ps.get(r[0]) ?? mk(r); x.lastTeam = r[2]; x.pos = r[3]; x.cost = r[10]; x.minutes += r[4]; x.starts += r[5]; x.xg += r[6]; x.xa += r[7]; x.defcon += r[8]; ps.set(r[0], x); } }
  }
}
writeFileSync(process.argv[3]!, JSON.stringify(out));
console.log(`${out.length} matches written`);
