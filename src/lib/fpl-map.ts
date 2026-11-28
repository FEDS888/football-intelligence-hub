// Pure converters from the public FPL API shapes to FEDS types. Shared by the server functions and scripts/snapshot.ts.
import type { Bootstrap, Fixture, LiveStat } from "./types";

const n = (v: unknown) => (v == null ? 0 : Number(v) || 0);

/* eslint-disable @typescript-eslint/no-explicit-any */
export const mapBootstrap = (d: any): Bootstrap => ({
  teams: d.teams.map((t: any) => ({ id: t.id, code: t.code, name: t.name, short: t.short_name })),
  events: d.events.map((e: any) => ({
    id: e.id, name: e.name, deadline: e.deadline_time, isCurrent: e.is_current, isNext: e.is_next, finished: e.finished,
  })),
  players: d.elements.map((e: any) => ({
    id: e.id, code: e.code, name: e.web_name, fullName: `${e.first_name} ${e.second_name}`, team: e.team,
    pos: e.element_type, cost: e.now_cost, totalPoints: e.total_points, form: n(e.form), epNext: n(e.ep_next),
    ppg: n(e.points_per_game), selected: n(e.selected_by_percent), minutes: e.minutes, starts: e.starts,
    goals: e.goals_scored, assists: e.assists, cleanSheets: e.clean_sheets, xg: n(e.expected_goals),
    xa: n(e.expected_assists), ict: n(e.ict_index), bonus: e.bonus, saves: e.saves, tackles: n(e.tackles),
    recoveries: n(e.recoveries), defcon: n(e.defensive_contribution), yellow: e.yellow_cards, red: e.red_cards,
    status: e.status, news: e.news ?? "", chance: e.chance_of_playing_next_round,
  })),
});

export const mapFixtures = (d: any[]): Fixture[] =>
  d.map((f) => ({
    id: f.id, event: f.event, kickoff: f.kickoff_time, home: f.team_h, away: f.team_a, hs: f.team_h_score,
    as: f.team_a_score, finished: !!(f.finished || f.finished_provisional), started: !!f.started, minutes: f.minutes,
    hDiff: f.team_h_difficulty, aDiff: f.team_a_difficulty,
  }));

export const mapLive = (d: any): LiveStat[] =>
  d.elements.filter((e: any) => e.stats.minutes > 0).map((e: any) => {
    const s = e.stats;
    return {
      id: e.id, fixture: e.explain?.[0]?.fixture ?? null, minutes: s.minutes, goals: s.goals_scored, assists: s.assists,
      xg: n(s.expected_goals), xa: n(s.expected_assists), tackles: n(s.tackles), recoveries: n(s.recoveries),
      cbi: n(s.clearances_blocks_interceptions), defcon: n(s.defensive_contribution), saves: n(s.saves),
      yellow: s.yellow_cards, red: s.red_cards, bps: n(s.bps), bonus: n(s.bonus), points: n(s.total_points),
      creativity: n(s.creativity), threat: n(s.threat),
    };
  });
/* eslint-enable @typescript-eslint/no-explicit-any */
