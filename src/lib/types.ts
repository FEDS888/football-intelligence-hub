export type Team = { id: number; code: number; name: string; short: string };

export type Player = {
  id: number;
  code: number;
  name: string;
  fullName: string;
  team: number;
  pos: 1 | 2 | 3 | 4;
  cost: number; // tenths of £m
  totalPoints: number;
  form: number;
  epNext: number;
  ppg: number;
  selected: number;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  xg: number;
  xa: number;
  ict: number;
  bonus: number;
  saves: number;
  tackles: number;
  recoveries: number;
  defcon: number;
  yellow: number;
  red: number;
  status: string;
  news: string;
  chance: number | null;
};

export type Fixture = {
  id: number;
  event: number | null;
  kickoff: string | null;
  home: number;
  away: number;
  hs: number | null;
  as: number | null;
  finished: boolean;
  started: boolean;
  minutes: number;
  hDiff: number;
  aDiff: number;
};

export type Gameweek = { id: number; name: string; deadline: string; isCurrent: boolean; isNext: boolean; finished: boolean };

export type Bootstrap = { teams: Team[]; players: Player[]; events: Gameweek[] };

export type PlayerHistory = {
  round: number;
  opponent: number;
  wasHome: boolean;
  points: number;
  minutes: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  score: string;
  tackles: number;
  recoveries: number;
  cbi: number;
  defcon: number;
  saves: number;
  bps: number;
  influence: number;
  creativity: number;
  threat: number;
  starts: number;
};

export type PlayerDetail = {
  history: PlayerHistory[];
  upcoming: { event: number | null; opponent: number; isHome: boolean; difficulty: number; kickoff: string | null }[];
};

export const badgeUrl = (teamCode: number) =>
  `https://resources.premierleague.com/premierleague/badges/70/t${teamCode}.png`;
export const photoUrl = (code: number) =>
  `https://resources.premierleague.com/premierleague/photos/players/110x140/p${code}.png`;
export const money = (tenths: number) => `£${(tenths / 10).toFixed(1)}m`;

export type FixtureStatEntry = { value: number; element: number };
export type FixtureStat = { type: string; home: FixtureStatEntry[]; away: FixtureStatEntry[] };

export type LiveStat = {
  id: number;
  fixture: number | null;
  minutes: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  tackles: number;
  recoveries: number;
  cbi: number;
  defcon: number;
  saves: number;
  yellow: number;
  red: number;
  bps: number;
  bonus: number;
  points: number;
  creativity: number;
  threat: number;
};
