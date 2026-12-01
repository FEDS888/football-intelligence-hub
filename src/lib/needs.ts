import type { Player } from "./types";

export type Pos = 1 | 2 | 3 | 4;
/** Regular starters we expect a squad to field per position (1 GK, 4 DEF, 4 MID, 2 FWD). */
export const SLOTS: Record<Pos, number> = { 1: 1, 2: 4, 3: 4, 4: 2 };
const REGULAR_MINUTES = 270;
const OUT = new Set(["i", "s", "u"]);

export type PositionNeed = {
  pos: Pos;
  /** 0..1, higher = the club needs this position more. */
  score: number;
  /** Players in this position with real minutes this season. */
  regulars: number;
  slots: number;
  /** Likely starters currently injured, suspended or unavailable. */
  unavailable: number;
  /** Points per game of the club's best `slots` players here vs the league average for the same slots. */
  teamPpg: number;
  leaguePpg: number;
};

/** Average points-per-game of a club's best `slots` players in one position (ranked by minutes played). */
function strength(players: Player[], pos: Pos): number {
  const top = players.filter((p) => p.pos === pos).sort((a, b) => b.minutes - a.minutes).slice(0, SLOTS[pos]);
  if (!top.length) return 0;
  return top.reduce((s, p) => s + p.ppg, 0) / SLOTS[pos];
}

/**
 * Rank the positions a club most needs to strengthen. Pure and deterministic, from FPL squad data:
 * weaker-than-league quality (50%), too few regular players (30%), starters unavailable (20%).
 */
export function squadNeeds(all: Player[], teamId: number): PositionNeed[] {
  const byTeam = new Map<number, Player[]>();
  for (const p of all) (byTeam.get(p.team) ?? byTeam.set(p.team, []).get(p.team)!).push(p);
  const squad = byTeam.get(teamId) ?? [];
  const out: PositionNeed[] = [];
  for (const pos of [1, 2, 3, 4] as Pos[]) {
    const slots = SLOTS[pos];
    const league = [...byTeam.values()].map((s) => strength(s, pos)).filter((v) => v > 0);
    const leaguePpg = league.length ? league.reduce((s, v) => s + v, 0) / league.length : 0;
    const teamPpg = strength(squad, pos);
    const here = squad.filter((p) => p.pos === pos);
    const regulars = here.filter((p) => p.minutes >= REGULAR_MINUTES).length;
    const starters = [...here].sort((a, b) => b.minutes - a.minutes).slice(0, slots);
    const unavailable = starters.filter((p) => OUT.has(p.status) || (p.status === "d" && (p.chance ?? 100) <= 50)).length;
    const gap = leaguePpg > 0 ? Math.min(1, Math.max(0, (leaguePpg - teamPpg) / leaguePpg)) : 0;
    const shortage = Math.min(1, Math.max(0, slots - regulars) / slots);
    const score = 0.5 * gap + 0.3 * shortage + 0.2 * Math.min(1, unavailable / slots);
    out.push({ pos, score, regulars, slots, unavailable, teamPpg, leaguePpg });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** What to look for in a player for each position (bilingual). */
export const TRAITS: Record<Pos, { ar: string[]; en: string[] }> = {
  1: {
    ar: ["صدّ التسديدات", "السيطرة على منطقة الجزاء والكرات العرضية", "التمرير بالقدم وبناء اللعب من الخلف", "الخروج وتغطية المساحات خلف الدفاع"],
    en: ["Shot-stopping", "Commanding the box and crosses", "Passing with his feet to build from the back", "Sweeping behind the defence"],
  },
  2: {
    ar: ["الالتحام الدفاعي 1 ضد 1", "الكرات الهوائية", "التمرير وبناء اللعب", "السرعة لاسترجاع المساحات"],
    en: ["1v1 defending", "Aerial duels", "Ball-playing passing", "Recovery pace"],
  },
  3: {
    ar: ["الاحتفاظ بالكرة تحت الضغط", "التمرير للأمام وكسر الخطوط", "الجهد البدني والضغط", "التسديد من بعيد وصناعة الفرص"],
    en: ["Ball retention under pressure", "Progressive passing", "Work rate and pressing", "Shooting and chance creation"],
  },
  4: {
    ar: ["إنهاء الفرص (الفاعلية)", "التحرك بدون كرة", "السرعة والانطلاق", "الربط مع الزملاء"],
    en: ["Clinical finishing", "Movement off the ball", "Pace in behind", "Link-up play"],
  },
};

export const POS_NAME: Record<Pos, { ar: string; en: string }> = {
  1: { ar: "حارس مرمى", en: "Goalkeeper" },
  2: { ar: "مدافع", en: "Defender" },
  3: { ar: "لاعب وسط", en: "Midfielder" },
  4: { ar: "مهاجم", en: "Forward" },
};
