/* eslint-disable @typescript-eslint/no-explicit-any */
// Walk-forward backtest of the domestic-league models on openfootball/football.json (CC0). Prepare the input with:
//   python -c "..."  -> /tmp/leagues.json: {league: {season: [[date, home, away, hg, ag], ...]}} for es.1, it.1, de.1, fr.1
// Then: bun scripts/backtest-leagues.ts /tmp/leagues.json /tmp/lgfeat.json   (writes per-match predictions of each model)
import { readFileSync, writeFileSync } from "fs";
import { buildRatings, predictMatch, outcomeFromXg } from "../src/lib/predict";
import { runElo, type EloMatch } from "../src/lib/nations-elo";
import type { Fixture } from "../src/lib/types";
const L: Record<string, Record<string, [string, string, string, number, number][]>> = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const SEASONS = ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"];
const EVAL = SEASONS.slice(3);
type Rec = { lg: string; s: string; date: string; h: string; a: string; o: number; hg: number; ag: number; elo: Record<string, number[]>; pois: Record<string, number[]> };
const out: Rec[] = [];
const idOf = new Map<string, number>(); const id = (n: string) => { if (!idOf.has(n)) idOf.set(n, idOf.size + 1); return idOf.get(n)!; };
for (const lg of Object.keys(L)) {
  for (const s of EVAL) {
    const i = SEASONS.indexOf(s); const hist = SEASONS.slice(i - 2, i);
    const cur = L[lg]![s]!;
    const recs: Rec[] = cur.map(([date, h, a, hg, ag]) => ({ lg, s, date, h, a, hg, ag, o: hg > ag ? 0 : hg === ag ? 1 : 2, elo: {}, pois: {} }));
    // Elo variants: production runElo over history + current (walk-forward inside runElo)
    const toElo = (rows: [string, string, string, number, number][], hide: boolean, tag: string): EloMatch[] => rows.map(([d, h, a, hg, ag], k) => ({ id: `${tag}${k}`, date: d, homeId: h, awayId: a, hg: hide ? null : hg, ag: hide ? null : ag, neutral: false, tier: null }));
    const histRows = hist.flatMap((x) => L[lg]![x]!);
    for (const [k, ha] of [[12, 30], [20, 30], [20, 50], [20, 70], [30, 50], [30, 70], [40, 70]] as const) {
      const r = runElo([...toElo(histRows, false, "h"), ...toElo(cur, false, "c")], "9999", { k, homeAdv: ha, seed: 1450 });
      cur.forEach((_, j) => { const p = r.predictions.get(`c${j}`)!; recs[j]!.elo[`${k}/${ha}`] = [p.home, p.draw, p.away]; });
    }
    // Poisson ratings: prior from last season, then walk-forward by date within the season
    const fx = (rows: [string, string, string, number, number][]): Fixture[] => rows.map(([d, h, a, hg, ag], k) => ({ id: k, event: null, kickoff: d + "T15:00:00Z", home: id(h), away: id(a), hs: hg, as: ag, finished: true, started: true, minutes: 90, hDiff: 0, aDiff: 0 }));
    const prevRows = L[lg]![SEASONS[i - 1]!]!; const prevFx = fx(prevRows);
    const prevNames = [...new Set(prevRows.flatMap((r) => [r[1], r[2]]))];
    const pm = buildRatings(prevFx, prevNames.map((n) => ({ id: id(n), name: n })), {}, 1.2);
    const prior: Record<string, [number, number]> = {}; for (const n of prevNames) prior[n] = [pm.att.get(id(n))!, pm.def.get(id(n))!];
    const ha0 = pm.homeAdv;
    const curNames = [...new Set(cur.flatMap((r) => [r[1], r[2]]))]; const teams = curNames.map((n) => ({ id: id(n), name: n }));
    const curFx = fx(cur);
    const dates = [...new Set(cur.map((r) => r[0]))].sort();
    const allFx = [...fx(histRows).map((f, k) => ({ ...f, id: 100000 + k })), ...curFx];
    for (const d of dates) {
      const before = curFx.filter((f) => f.kickoff!.slice(0, 10) < d);
      const m1 = buildRatings(before, teams, prior, ha0);
      const asOf = Date.parse(d + "T00:00:00Z");
      const ms = [180, 365].map((hl) => buildRatings(allFx.filter((f) => f.kickoff!.slice(0, 10) < d), teams, {}, 1.2, { halfLifeDays: hl, asOf }));
      cur.forEach((r, j) => {
        if (r[0] !== d) return;
        const p = predictMatch(m1, id(r[1]), id(r[2])); recs[j]!.pois.prior = [p.home, p.draw, p.away, p.xgH, p.xgA];
        ms.forEach((m, q) => { const pp = predictMatch(m, id(r[1]), id(r[2])); recs[j]!.pois[`ms${[180, 365][q]}`] = [pp.home, pp.draw, pp.away, pp.xgH, pp.xgA]; });
      });
    }
    out.push(...recs);
  }
}
writeFileSync(process.argv[3]!, JSON.stringify(out)); console.log(out.length);
