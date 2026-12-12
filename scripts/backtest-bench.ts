/* eslint-disable @typescript-eslint/no-explicit-any */
// Compare FEDS forecasts with the betting market's implied probabilities, used only as an accuracy yardstick
// (never shown on the site or used as a model input). Usage:
//   python scripts/backtest-odds.py /tmp/bt.json /tmp/odds.json E0-2324.csv E0-2425.csv E0-2526.csv
//   bun scripts/backtest-bench.ts /tmp/feat.json /tmp/odds.json
// The CSVs are football-data.co.uk's free historical files; keep them out of the repo.
import { readFileSync } from "fs";
import { outcomeFromXg } from "../src/lib/predict";
import { FATIGUE, PRICE } from "../src/lib/match-context";
const F: any[] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const O: any = JSON.parse(readFileSync(process.argv[3]!, "utf8"));
type P = number[];
const m = (rows: any[], f: (r: any) => P) => { let R = 0, L = 0, A = 0; for (const r of rows) { const p = f(r); const c1 = p[0]! - (r.o === 0 ? 1 : 0), c2 = p[0]! + p[1]! - (r.o <= 1 ? 1 : 0); R += (c1 * c1 + c2 * c2) / 2; L -= Math.log(p[r.o]!); A += p.indexOf(Math.max(...p)) === r.o ? 1 : 0; } const n = rows.length; return `${(R / n).toFixed(4)} / ${(L / n).toFixed(4)} / ${((100 * A) / n).toFixed(1)}%`; };
const xg = (h: number, a: number) => { const o = outcomeFromXg(h, a); return [o.home, o.draw, o.away]; };
const pr = (key: string, e: number, l: number) => (r: any) => { const [ph, pa] = r[key]; const b = r.event <= 10 ? e : l; const k = ph > 0 && pa > 0 ? (ph / pa) ** b : 1; return xg(r.adj[0] * k, r.adj[1] / k); };
const models: [string, (r: any) => P][] = [
  ["FEDS before (team ratings)", (r) => xg(r.base[0], r.base[1])],
  ["FEDS now (+ lineups)", (r) => xg(r.adj[0], r.adj[1])],
  ["FEDS + FPL prices (pre-lineup)", pr("priceTop", PRICE.expected.early, PRICE.expected.late)],
  ["FEDS + FPL prices (official XI)", pr("priceXI", PRICE.official.early, PRICE.official.late)],
  ["FEDS + European congestion", (r) => { const [h, a] = (() => { const [ph, pa] = r.priceXI; const b = r.event <= 10 ? PRICE.official.early : PRICE.official.late; const k = ph > 0 && pa > 0 ? (ph / pa) ** b : 1; return [r.adj[0] * k, r.adj[1] / k]; })();
    const f = (x: any) => Math.exp(-(x.euPrev <= FATIGUE.windowDays ? FATIGUE.afterEuropeDrop : 0) - (x.euNext <= FATIGUE.windowDays ? FATIGUE.beforeEuropeDrop : 0));
    return xg(h * f(r.fatigue.home), a * f(r.fatigue.away)); }],
  ["Market: opening odds (avg)", (r) => O[`${r.s}:${r.id}`].avgOpen],
  ["Market: Pinnacle opening", (r) => O[`${r.s}:${r.id}`].open ?? O[`${r.s}:${r.id}`].avgOpen],
  ["Market: Pinnacle closing", (r) => O[`${r.s}:${r.id}`].close ?? O[`${r.s}:${r.id}`].avgOpen],
];
const groups: [string, (r: any) => boolean][] = [["all 1140", () => true], ["2023-24", (r) => r.s === "2023-24"], ["2024-25", (r) => r.s === "2024-25"], ["2025-26", (r) => r.s === "2025-26"], ["GW1-10", (r) => r.event <= 10], ["GW11-38", (r) => r.event > 10]];
for (const [g, f] of groups) { console.log(`\n== ${g} (RPS / log loss / right)`); for (const [n, fn] of models) console.log(n.padEnd(34), m(F.filter(f), fn)); }
