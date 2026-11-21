import type { Fixture } from "./types";

export type TeamRating = { attackH: number; defH: number; attackA: number; defA: number };
export type Prediction = { home: number; draw: number; away: number; xgH: number; xgA: number; score: [number, number] };

const poisson = (k: number, l: number) => {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return (Math.exp(-l) * Math.pow(l, k)) / f;
};

/** Dixon-Coles-lite strength model from finished fixtures, shrunk toward league average. */
export function buildRatings(fixtures: Fixture[]) {
  const done = fixtures.filter((f) => f.finished && f.hs != null && f.as != null);
  const n = Math.max(done.length, 1);
  const avgH = done.reduce((s, f) => s + (f.hs ?? 0), 0) / n || 1.5;
  const avgA = done.reduce((s, f) => s + (f.as ?? 0), 0) / n || 1.2;
  const acc = new Map<number, { hf: number; ha: number; hn: number; af: number; aa: number; an: number }>();
  const get = (id: number) => {
    if (!acc.has(id)) acc.set(id, { hf: 0, ha: 0, hn: 0, af: 0, aa: 0, an: 0 });
    return acc.get(id)!;
  };
  for (const f of done) {
    const h = get(f.home);
    h.hf += f.hs!; h.ha += f.as!; h.hn++;
    const a = get(f.away);
    a.af += f.as!; a.aa += f.hs!; a.an++;
  }
  const K = 3; // prior games of league-average performance
  const ratings = new Map<number, TeamRating>();
  for (const [id, s] of acc) {
    ratings.set(id, {
      attackH: (s.hf + K * avgH) / (s.hn + K) / avgH,
      defH: (s.ha + K * avgA) / (s.hn + K) / avgA,
      attackA: (s.af + K * avgA) / (s.an + K) / avgA,
      defA: (s.aa + K * avgH) / (s.an + K) / avgH,
    });
  }
  return { ratings, avgH, avgA };
}

/** Match outcome probabilities and likeliest score from the two teams' expected goals (independent Poisson). */
export function outcomeFromXg(xgH: number, xgA: number): Prediction {
  let pH = 0, pD = 0, pA = 0, best = 0;
  let score: [number, number] = [1, 1];
  for (let i = 0; i <= 7; i++)
    for (let j = 0; j <= 7; j++) {
      const p = poisson(i, xgH) * poisson(j, xgA);
      if (i > j) pH += p; else if (i === j) pD += p; else pA += p;
      if (p > best) { best = p; score = [i, j]; }
    }
  const tot = pH + pD + pA;
  return { home: pH / tot, draw: pD / tot, away: pA / tot, xgH, xgA, score };
}

export function predictMatch(
  model: ReturnType<typeof buildRatings>,
  home: number,
  away: number,
): Prediction {
  const neutral: TeamRating = { attackH: 1, defH: 1, attackA: 1, defA: 1 };
  const h = model.ratings.get(home) ?? neutral;
  const a = model.ratings.get(away) ?? neutral;
  const xgH = model.avgH * h.attackH * a.defA;
  const xgA = model.avgA * a.attackA * h.defH;
  return outcomeFromXg(xgH, xgA);
}

export type StandingRow = { team: number; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: ("W" | "D" | "L")[] };

export function buildTable(fixtures: Fixture[], teamIds: number[]): StandingRow[] {
  const rows = new Map<number, StandingRow>(
    teamIds.map((id) => [id, { team: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]),
  );
  const done = fixtures
    .filter((f) => f.finished && f.hs != null && f.as != null)
    .sort((x, y) => (x.kickoff ?? "").localeCompare(y.kickoff ?? ""));
  for (const f of done) {
    const h = rows.get(f.home), a = rows.get(f.away);
    if (!h || !a) continue;
    h.p++; a.p++;
    h.gf += f.hs!; h.ga += f.as!; a.gf += f.as!; a.ga += f.hs!;
    if (f.hs! > f.as!) { h.w++; h.pts += 3; a.l++; h.form.push("W"); a.form.push("L"); }
    else if (f.hs! < f.as!) { a.w++; a.pts += 3; h.l++; h.form.push("L"); a.form.push("W"); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push("D"); a.form.push("D"); }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
    .sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf);
}
