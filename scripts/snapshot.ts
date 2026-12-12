/**
 * Snapshot job: pulls the public FPL data into your Supabase database and logs this gameweek's forecasts.
 *
 * Run:  npx tsx --env-file=.env scripts/snapshot.ts            (add --dry to print counts without writing)
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env (server-side only; never commit them).
 * Safe to run as often as you like: rows are upserted, and forecasts are only written while the match is still ahead.
 */
import { createClient } from "@supabase/supabase-js";
import { buildForecasts, recentMinutes } from "../src/lib/forecast";
import { buildRatings, predictMatch, type Prediction } from "../src/lib/predict";
import { newsContext, predictWithNews } from "../src/lib/match-context";
import { loadEuroSchedule } from "../src/lib/europe";
import { mapBootstrap, mapFixtures, mapLive, teamXgByFixture } from "../src/lib/fpl-map";

// v2: ratings fitted on goals blended with team xG (MODEL.goalsWeight), as on the site.
const MATCH_MODEL = "poisson-xg-v2";
/** Same model + team news (FPL flags) + squad value (FPL prices) + European fixture congestion; logged side by side so live accuracy can be compared. */
const MATCH_MODEL_NEWS = "poisson-xg-v3";
const FANTASY_MODEL = "fantasy-recent-v1";
const BASE = "https://fantasy.premierleague.com/api";
const dry = process.argv.includes("--dry");

async function fpl<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { "user-agent": "FEDS/1.0" } });
  if (!res.ok) throw new Error(`FPL ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!dry && (!url || !key)) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
const db = !dry && url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;

async function upsert(table: string, rows: Record<string, unknown>[], onConflict: string) {
  console.log(`${table}: ${rows.length} rows${db ? "" : " (dry run, not written)"}`);
  if (!db) return;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function main() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rawBoot, rawFx] = await Promise.all([fpl<any>("/bootstrap-static/"), fpl<any[]>("/fixtures/")]);
  const b = mapBootstrap(rawBoot);
  const plain = mapFixtures(rawFx);
  // Same inputs as the site's getFixtures: finished matches carry team xG.
  const gws = [...new Set(plain.filter((f) => f.finished && f.event != null).map((f) => f.event!))];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lives = await Promise.all(gws.map((gw) => fpl<any>(`/event/${gw}/live/`).catch(() => null)));
  const xg = teamXgByFixture(plain, lives, new Map(rawBoot.elements.map((e: { id: number; team: number }) => [e.id, e.team])));
  const fx = plain.map((f) => (xg.has(f.id) ? { ...f, ...xg.get(f.id)! } : f));
  const firstDeadline = new Date(b.events[0]?.deadline ?? Date.now());
  const y = firstDeadline.getUTCFullYear();
  const season = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  console.log(`Season ${season}`);

  await upsert("teams", b.teams.map((t) => ({ season, id: t.id, code: t.code, name: t.name, short: t.short })), "season,id");
  await upsert("players", b.players.map((p) => ({ season, id: p.id, name: p.name, full_name: p.fullName, team: p.team, pos: p.pos })), "season,id");
  await upsert("fixtures", fx.map((f) => ({
    season, id: f.id, event: f.event, kickoff: f.kickoff, home: f.home, away: f.away, home_score: f.hs, away_score: f.as,
    finished: f.finished, updated_at: new Date().toISOString(),
  })), "season,id");

  // Forecasts for the next gameweek, only for matches that have not kicked off.
  const next = b.events.find((e) => e.isNext)?.id;
  if (next) {
    const now = Date.now();
    const model = buildRatings(fx, b.teams);
    const ahead = fx.filter((f) => f.event === next && !f.started && f.kickoff && Date.parse(f.kickoff) > now);
    const euro = await loadEuroSchedule(b.teams, async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch(() => ({}));
    const news = { ...newsContext(b, undefined, euro), round: next };
    const row = (f: (typeof ahead)[number], version: string, p: Prediction) => ({
      season, fixture_id: f.id, model_version: version, made_at: new Date().toISOString(), p_home: p.home, p_draw: p.draw, p_away: p.away,
      xg_home: p.xgH, xg_away: p.xgA, pred_home_goals: p.score[0], pred_away_goals: p.score[1],
    });
    await upsert("match_predictions", ahead.flatMap((f) => [
      row(f, MATCH_MODEL, predictMatch(model, f.home, f.away)),
      row(f, MATCH_MODEL_NEWS, predictWithNews(model, f, news).pred),
    ]), "season,fixture_id,model_version");

    // Only forecast a gameweek if it has not started yet (otherwise the "forecast" would be hindsight).
    const gwStarted = fx.some((f) => f.event === next && f.started);
    if (!gwStarted) {
      const history = [next - 1, next - 2, next - 3].filter((g) => g >= 1);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lives = await Promise.all(history.map(async (g) => mapLive(await fpl<any>(`/event/${g}/live/`))));
      const forecasts = buildForecasts(b, fx, next, history.length ? recentMinutes(lives) : undefined);
      await upsert("player_predictions", b.players.flatMap((p) => {
        const pts = forecasts.get(p.id)?.pts ?? 0;
        return pts > 0 ? [{ season, event: next, player_id: p.id, model_version: FANTASY_MODEL, made_at: new Date().toISOString(), predicted_points: Math.round(pts * 1000) / 1000 }] : [];
      }), "season,event,player_id,model_version");
    } else console.log(`Gameweek ${next} already started: no new player forecasts`);
  }

  // Actual points for the latest finished gameweeks (re-run so late bonus points are picked up).
  const finished = b.events.filter((e) => e.finished).map((e) => e.id).slice(-2);
  for (const g of finished) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const live = mapLive(await fpl<any>(`/event/${g}/live/`));
    await upsert("player_actuals", live.map((s) => ({ season, event: g, player_id: s.id, minutes: s.minutes, points: s.points })), "season,event,player_id");
  }
  console.log("Done.");
}

main().catch((e) => { console.error(e); process.exit(1); });
