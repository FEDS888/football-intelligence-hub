// "Insights of the gameweek": surprising facts computed from real FPL data. Pure functions; every number comes from
// the data passed in (no invented figures). Texts are produced in both languages so the page and share images agree.
import { buildRatings, outcomeFromXg, predictMatch } from "./predict";
import type { Bootstrap, Fixture, Player, Team } from "./types";

type Bi = { ar: string; en: string };
export type InsightKind = "luckyTeam" | "unluckyTeam" | "hotFinisher" | "dueGoal" | "unluckyCreator" | "defender" | "upset" | "xgInjustice";
export type Insight = {
  kind: InsightKind;
  /** the big number on the card */
  value: string;
  headline: Bi;
  detail: Bi;
  team?: Team | undefined;
  player?: Player | undefined;
};

const f1 = (n: number) => n.toFixed(1);
const pct = (p: number) => `${Math.round(p * 100)}%`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${f1(n)}`;
/** Arabic counted nouns: 1 هدف, 2 هدفين, 3-10 أهداف, 11+ هدف. */
export const countAr = (n: number, one: string, two: string, few: string) => (n === 1 ? `${one} واحد` : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${one}`);

/** Actual points against expected points (from each match's team xG) for every team. */
export function xgTable(teams: Team[], fixtures: Fixture[]) {
  const rows = new Map(teams.map((t) => [t.id, { team: t, pts: 0, xpts: 0, played: 0 }]));
  for (const f of fixtures) {
    if (!f.finished || f.hs == null || f.as == null || f.xgH == null || f.xgA == null) continue;
    const h = rows.get(f.home), a = rows.get(f.away);
    if (!h || !a) continue;
    const p = outcomeFromXg(f.xgH, f.xgA);
    h.xpts += 3 * p.home + p.draw;
    a.xpts += 3 * p.away + p.draw;
    h.pts += f.hs > f.as ? 3 : f.hs === f.as ? 1 : 0;
    a.pts += f.as > f.hs ? 3 : f.hs === f.as ? 1 : 0;
    h.played++; a.played++;
  }
  const list = [...rows.values()].filter((r) => r.played > 0);
  const byPts = [...list].sort((x, y) => y.pts - x.pts), byX = [...list].sort((x, y) => y.xpts - x.xpts);
  return list.map((r) => ({ ...r, diff: r.pts - r.xpts, rank: byPts.indexOf(r) + 1, xrank: byX.indexOf(r) + 1 }));
}

/** The last gameweek whose matches are all finished. */
export function lastFinishedGw(fixtures: Fixture[]): number | null {
  const gws = [...new Set(fixtures.filter((f) => f.event != null).map((f) => f.event!))].sort((a, b) => b - a);
  return gws.find((gw) => fixtures.filter((f) => f.event === gw).every((f) => f.finished)) ?? null;
}

export function buildInsights(b: Bootstrap, fixtures: Fixture[]): { gw: number | null; insights: Insight[] } {
  const out: Insight[] = [];
  const team = (id: number) => b.teams.find((t) => t.id === id);
  const gw = lastFinishedGw(fixtures);

  // 1-2. Table luck: points won against points "deserved" by chances created and conceded.
  const table = xgTable(b.teams, fixtures).filter((r) => r.played >= 5);
  const lucky = [...table].sort((x, y) => y.diff - x.diff)[0];
  const unlucky = [...table].sort((x, y) => x.diff - y.diff)[0];
  if (lucky && lucky.diff >= 3) out.push({
    kind: "luckyTeam", team: lucky.team, value: signed(lucky.diff),
    headline: { ar: `${lucky.team.name} واخد نقط أكتر من أداءه`, en: `${lucky.team.name} have more points than their play deserves` },
    detail: {
      ar: `جمع ${lucky.pts} نقطة، لكن على حسب جودة الفرص (xG) كان المفروض حوالي ${f1(lucky.xpts)}. ترتيبه الحالي ${lucky.rank}، وعلى حسب الفرص ${lucky.xrank}.`,
      en: `${lucky.pts} points, but their chances (xG) are worth about ${f1(lucky.xpts)}. Ranked ${lucky.rank}, ${lucky.xrank} on chances.`,
    },
  });
  if (unlucky && unlucky.diff <= -3) out.push({
    kind: "unluckyTeam", team: unlucky.team, value: signed(unlucky.diff),
    headline: { ar: `${unlucky.team.name} مظلوم في الجدول`, en: `${unlucky.team.name} deserve more` },
    detail: {
      ar: `جمع ${unlucky.pts} نقطة بس، وعلى حسب الفرص اللي عملها واللي اتعملت عليه كان يستاهل حوالي ${f1(unlucky.xpts)}. ترتيبه ${unlucky.rank}، وعلى حسب الفرص ${unlucky.xrank}.`,
      en: `Only ${unlucky.pts} points; the chances they made and allowed are worth about ${f1(unlucky.xpts)}. Ranked ${unlucky.rank}, ${unlucky.xrank} on chances.`,
    },
  });

  // 3-4. Finishing: goals against expected goals this season.
  const shooters = b.players.filter((p) => p.xg >= 3);
  const hot = [...shooters].sort((x, y) => (y.goals - y.xg) - (x.goals - x.xg))[0];
  const cold = [...shooters].sort((x, y) => (x.goals - x.xg) - (y.goals - y.xg))[0];
  if (hot && hot.goals - hot.xg >= 2) out.push({
    kind: "hotFinisher", player: hot, team: team(hot.team), value: signed(hot.goals - hot.xg),
    headline: { ar: `${hot.name} بيسجّل أكتر من فرصه`, en: `${hot.name} is outscoring his chances` },
    detail: {
      ar: `سجّل ${countAr(hot.goals, "هدف", "هدفين", "أهداف")} من فرص قيمتها ${f1(hot.xg)} بس. لمسة نهائية استثنائية، أو حظ صعب يستمر.`,
      en: `${hot.goals} goals from chances worth just ${f1(hot.xg)} xG. Elite finishing, or a run that rarely lasts.`,
    },
  });
  if (cold && cold.goals - cold.xg <= -1.5) out.push({
    kind: "dueGoal", player: cold, team: team(cold.team), value: signed(cold.goals - cold.xg),
    headline: { ar: `${cold.name} الأهداف جاية`, en: `${cold.name} is due a goal` },
    detail: {
      ar: `عنده فرص قيمتها ${f1(cold.xg)} هدف، وسجّل ${countAr(cold.goals, "هدف", "هدفين", "أهداف")} بس. بيوصل للأماكن الصح، والأهداف غالبًا هتيجي.`,
      en: `Chances worth ${f1(cold.xg)} goals, only ${cold.goals} scored. He keeps getting there; the goals usually follow.`,
    },
  });

  // 5. Creator let down by team-mates.
  const creators = b.players.filter((p) => p.xa >= 2);
  const creator = [...creators].sort((x, y) => (y.xa - y.assists) - (x.xa - x.assists))[0];
  if (creator && creator.xa - creator.assists >= 1.5) out.push({
    kind: "unluckyCreator", player: creator, team: team(creator.team), value: signed(creator.xa - creator.assists),
    headline: { ar: `${creator.name} بيصنع وزمايله بيضيّعوا`, en: `${creator.name} creates, team-mates miss` },
    detail: {
      ar: `صنع فرص قيمتها ${f1(creator.xa)} أسيست متوقع، وعنده ${countAr(creator.assists, "أسيست", "أسيستين", "أسيستات")} بس.`,
      en: `He has set up chances worth ${f1(creator.xa)} expected assists, but has only ${creator.assists} assists.`,
    },
  });

  // 6. Defensive workhorse: FPL defensive contributions per 90.
  const workers = b.players.filter((p) => p.minutes >= 600 && (p.pos === 2 || p.pos === 3) && p.defcon > 0);
  const worker = [...workers].sort((x, y) => y.defcon / y.minutes - x.defcon / x.minutes)[0];
  if (worker) out.push({
    kind: "defender", player: worker, team: team(worker.team), value: f1((worker.defcon / worker.minutes) * 90),
    headline: { ar: `${worker.name} مبيقفش`, en: `${worker.name} never stops` },
    detail: {
      ar: `أعلى معدل مساهمات دفاعية (قطع، استخلاص، تشتيت، استرجاع) في الدوري: ${f1((worker.defcon / worker.minutes) * 90)} كل 90 دقيقة.`,
      en: `The league's highest rate of defensive actions (tackles, interceptions, clearances, recoveries): ${f1((worker.defcon / worker.minutes) * 90)} per 90.`,
    },
  });

  if (gw != null) {
    // 7. Upset of the gameweek, from a model that only knew results before this gameweek (no hindsight).
    const before = fixtures.filter((f) => f.event != null && f.event < gw);
    const model = buildRatings(before, b.teams);
    const games = fixtures.filter((f) => f.event === gw && f.finished && f.hs != null && f.as != null);
    const scored = games.map((f) => {
      const p = predictMatch(model, f.home, f.away);
      const chance = f.hs! > f.as! ? p.home : f.hs! < f.as! ? p.away : p.draw;
      return { f, p, chance };
    }).sort((x, y) => x.chance - y.chance);
    const up = scored[0];
    if (up && up.chance < 0.3) {
      const h = team(up.f.home)!, a = team(up.f.away)!;
      const winner = up.f.hs! > up.f.as! ? h : up.f.hs! < up.f.as! ? a : null;
      out.push({
        kind: "upset", team: winner ?? h, value: pct(up.chance),
        headline: winner
          ? { ar: `مفاجأة الجولة ${gw}: ${winner.name}`, en: `Upset of gameweek ${gw}: ${winner.name}` }
          : { ar: `مفاجأة الجولة ${gw}: تعادل ${h.name} و${a.name}`, en: `Upset of gameweek ${gw}: ${h.name} v ${a.name} draw` },
        detail: {
          ar: `${h.name} ${up.f.hs}-${up.f.as} ${a.name}. نموذج FEDS قبل الماتش كان مدّي النتيجة دي ${pct(up.chance)} بس.`,
          en: `${h.name} ${up.f.hs}-${up.f.as} ${a.name}. Before kick-off the FEDS model gave this result only ${pct(up.chance)}.`,
        },
      });
    }

    // 8. xG injustice: a winner that created less than the loser.
    const unfair = games.filter((f) => f.xgH != null && f.xgA != null && f.hs !== f.as).map((f) => {
      const homeWon = f.hs! > f.as!;
      return { f, gap: homeWon ? f.xgA! - f.xgH! : f.xgH! - f.xgA!, homeWon };
    }).sort((x, y) => y.gap - x.gap)[0];
    if (unfair && unfair.gap >= 0.8) {
      const h = team(unfair.f.home)!, a = team(unfair.f.away)!;
      const w = unfair.homeWon ? h : a, l = unfair.homeWon ? a : h;
      const wx = unfair.homeWon ? unfair.f.xgH! : unfair.f.xgA!, lx = unfair.homeWon ? unfair.f.xgA! : unfair.f.xgH!;
      out.push({
        kind: "xgInjustice", team: w, value: `${f1(wx)} v ${f1(lx)}`,
        headline: { ar: `${w.name} كسب من غير ما يكون الأحسن`, en: `${w.name} won without being better` },
        detail: {
          ar: `${h.name} ${unfair.f.hs}-${unfair.f.as} ${a.name}، بس ${l.name} عمل فرص أكتر: xG ${f1(lx)} مقابل ${f1(wx)}.`,
          en: `${h.name} ${unfair.f.hs}-${unfair.f.as} ${a.name}, yet ${l.name} made the better chances: xG ${f1(lx)} to ${f1(wx)}.`,
        },
      });
    }
  }
  return { gw, insights: out };
}
