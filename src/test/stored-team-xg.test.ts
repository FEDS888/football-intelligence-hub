import { gameweeksToFetch, storedTeamXg } from "@/lib/fpl-map";
import { STORED_TEAM_XG } from "@/lib/team-xg-data";

const fx = (id: number, home: number, away: number, event: number, finished = true) => ({
  id,
  home,
  away,
  event,
  finished,
});

describe("stored team xG", () => {
  it("uses an entry only when the fixture is finished and its teams match", () => {
    const stored: Record<number, [number, number, number, number]> = {
      1: [1, 7, 1.88, 0.21],
      2: [4, 19, 3.91, 0.57],
      3: [9, 8, 1, 1],
    };
    const got = storedTeamXg([fx(1, 1, 7, 1), fx(2, 5, 6, 1), fx(3, 9, 8, 1, false)], stored);
    expect(got.get(1)).toEqual({ xgH: 1.88, xgA: 0.21 });
    expect(got.has(2)).toBe(false); // new season reused the id
    expect(got.has(3)).toBe(false); // not finished
  });

  it("reads at most the newest missing gameweek", () => {
    const fixtures = [fx(1, 1, 2, 13), fx(2, 3, 4, 14), fx(3, 5, 6, 15), fx(4, 7, 8, 15, false)];
    const have = new Map([[1, {}]]);
    expect(gameweeksToFetch(fixtures, have, 1)).toEqual([15]);
    expect(gameweeksToFetch(fixtures, have, 5)).toEqual([15, 14]);
    expect(
      gameweeksToFetch(
        fixtures,
        new Map([
          [1, {}],
          [2, {}],
          [3, {}],
        ]),
        1,
      ),
    ).toEqual([]);
  });

  it("ships a table of finished fixtures with plausible numbers", () => {
    const rows = Object.values(STORED_TEAM_XG);
    expect(rows.length).toBeGreaterThan(100);
    for (const [h, a, xh, xa] of rows) {
      expect(h).not.toBe(a);
      expect(xh).toBeGreaterThanOrEqual(0);
      expect(xa).toBeLessThan(10);
    }
  });
});
