import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TeamEditor } from "@/components/feds/MyTeam";
import { I18nProvider } from "@/lib/i18n";
import type { FplTeam } from "@/lib/myteam";
import type { Player } from "@/lib/types";

const mk = (id: number, pos: 1 | 2 | 3 | 4, cost = 50): Player => ({
  id, code: id, name: `P${id}`, fullName: `Player ${id}`, team: id, pos, cost, totalPoints: 0, form: 0, epNext: 0,
  ppg: 0, selected: 1, minutes: 900, starts: 10, goals: 0, assists: 0, cleanSheets: 0, xg: 0, xa: 0, ict: 0, bonus: 0,
  saves: 0, tackles: 0, recoveries: 0, defcon: 0, yellow: 0, red: 0, status: "a", news: "", chance: null,
});
const players = [
  mk(1, 1), mk(2, 1), mk(3, 2), mk(4, 2), mk(5, 2), mk(6, 2), mk(7, 2), mk(8, 3), mk(9, 3), mk(10, 3), mk(11, 3),
  mk(12, 3), mk(13, 4), mk(14, 4), mk(15, 4), mk(30, 4, 55),
];
const byId = new Map(players.map((p) => [p.id, p]));
const team: FplTeam = {
  id: 1, name: "Test XI", manager: "Tester", event: 15, bank: 10, chipsUsed: [{ chip: "wildcard", event: 3 }],
  lineup: { xi: [1, 3, 4, 5, 8, 9, 10, 11, 13, 14, 15], bench: [2, 6, 7, 12], captain: 13, vice: 8 },
};
const xp = (id: number) => (id === 13 ? 8 : id === 30 ? 10 : 2);

function setup() {
  window.localStorage.setItem("feds-lang", "en");
  return render(
    <I18nProvider>
      <TeamEditor team={team} next={16} byId={byId} xp={xp} fixturesOf={() => 1} short={() => "TST"} teamOf={() => ({ code: 3, short: "TST" })} oppsOf={() => [{ team: 2, home: true }]} players={players}
        savedPlan={null} onSave={null} saving={false} saveFailed={false} lang="en" />
    </I18nProvider>,
  );
}

// XI: 10 x 2 pts + captain 8 x 2 = 36.
describe("My Team editor", () => {
  it("shows the expected points with the captain doubled", () => {
    setup();
    expect(screen.getAllByText("36.0").length).toBeGreaterThan(0);
  });
  it("adds the bench with Bench Boost and marks used chips", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Bench Boost/ }));
    expect(screen.getAllByText("44.0").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Wildcard/ })).toBeDisabled();
  });
  it("makes a transfer and charges a hit beyond the free transfers", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /P14/ }));
    fireEvent.click(screen.getByRole("button", { name: /Transfer out/ }));
    fireEvent.click(screen.getByRole("button", { name: /P30/ }));
    // 36 - 2 + 10 = 44 with one free transfer: no hit.
    expect(screen.getAllByText("44.0").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "0" }));
    expect(screen.getByText("-4")).toBeInTheDocument();
    expect(screen.getAllByText("40.0").length).toBeGreaterThan(0);
  });
});
