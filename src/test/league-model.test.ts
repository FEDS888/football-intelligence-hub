import { describe, expect, it } from "vitest";
import { blendedLeague } from "@/lib/league-model";
import { runElo, type EloMatch } from "@/lib/nations-elo";

// Six clubs, three seasons of double round-robins; club "A" wins most games, "F" loses most.
const clubs = ["A", "B", "C", "D", "E", "F"];
const matches: EloMatch[] = [];
let n = 0;
for (let season = 0; season < 3; season++)
  for (let r = 0; r < 2; r++)
    clubs.forEach((h, i) => clubs.forEach((a, j) => {
      if (i === j) return;
      const day = new Date(Date.UTC(2023 + season, 7, 1 + (n % 250))).toISOString();
      const hg = Math.max(0, 3 - i + (r % 2)), ag = Math.max(0, 2 - j + (n % 2));
      matches.push({ id: `m${n++}`, date: day, homeId: h, awayId: a, hg: season < 2 ? hg : null, ag: season < 2 ? ag : null, neutral: false, tier: null });
    }));

describe("blendedLeague", () => {
  const targets = new Set(matches.filter((m) => m.hg == null).map((m) => m.id));
  const res = blendedLeague(matches, targets);
  it("predicts every target with probabilities that add up to one and a score that matches the favourite", () => {
    for (const id of targets) {
      const p = res.predictions.get(id)!;
      expect(p.home + p.draw + p.away).toBeCloseTo(1, 6);
      const fav = p.home >= p.draw && p.home >= p.away ? 1 : p.away >= p.draw ? -1 : 0;
      expect(Math.sign(p.score[0] - p.score[1])).toBe(fav);
      expect(p.top).toHaveLength(3);
    }
  });
  it("differs from Elo alone and still rates the strong club above the weak one", () => {
    const m = matches.find((x) => targets.has(x.id) && x.homeId === "A" && x.awayId === "F")!;
    const blend = res.predictions.get(m.id)!, elo = runElo(matches, "9999").predictions.get(m.id)!;
    expect(blend.home).toBeGreaterThan(blend.away);
    expect(blend.home).not.toBeCloseTo(elo.home, 6);
  });
});
