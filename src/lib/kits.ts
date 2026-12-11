// Club colours for drawn shirts and badges. We never show official crests, sponsor logos or player photos
// (those are protected); colours and simple patterns only, keyed by the FPL team `code`, which stays the same
// across seasons (the team `id` does not).

export type KitPattern = "solid" | "stripes" | "halves" | "hoops";
export type Kit = {
  short: string;
  /** main body colour */
  body: string;
  /** second colour: stripes / halves / hoops, or the sleeves when the pattern is solid */
  second: string;
  sleeves: string;
  pattern: KitPattern;
  /** colour of the club code printed on the shirt */
  text: string;
};

const k = (short: string, body: string, second: string, pattern: KitPattern, text: string, sleeves = pattern === "solid" ? second : body): Kit =>
  ({ short, body, second, sleeves, pattern, text });

export const KITS: Record<number, Kit> = {
  3: k("ARS", "#DB0007", "#FFFFFF", "solid", "#FFFFFF"),
  7: k("AVL", "#7A003C", "#95BFE5", "solid", "#FFFFFF"),
  91: k("BOU", "#DA291C", "#111111", "stripes", "#FFFFFF", "#111111"),
  94: k("BRE", "#E30613", "#FFFFFF", "stripes", "#111111", "#E30613"),
  36: k("BHA", "#0057B8", "#FFFFFF", "stripes", "#0B2D63", "#0057B8"),
  8: k("CHE", "#034694", "#034694", "solid", "#FFFFFF"),
  9: k("COV", "#6CABDD", "#6CABDD", "solid", "#0B2D63"),
  31: k("CRY", "#1B458F", "#C4122E", "stripes", "#FFFFFF", "#1B458F"),
  11: k("EVE", "#003399", "#003399", "solid", "#FFFFFF"),
  54: k("FUL", "#FFFFFF", "#111111", "solid", "#111111", "#FFFFFF"),
  88: k("HUL", "#F5A12D", "#111111", "solid", "#111111"),
  40: k("IPS", "#0033A0", "#FFFFFF", "solid", "#FFFFFF", "#0033A0"),
  2: k("LEE", "#FFFFFF", "#1D428A", "solid", "#1D428A", "#FFFFFF"),
  14: k("LIV", "#C8102E", "#C8102E", "solid", "#FFFFFF"),
  43: k("MCI", "#6CABDD", "#6CABDD", "solid", "#0B2D63"),
  1: k("MUN", "#DA291C", "#DA291C", "solid", "#FFFFFF"),
  4: k("NEW", "#FFFFFF", "#111111", "stripes", "#111111", "#111111"),
  17: k("NFO", "#DD0000", "#DD0000", "solid", "#FFFFFF"),
  6: k("TOT", "#FFFFFF", "#132257", "solid", "#132257", "#FFFFFF"),
  56: k("SUN", "#EB172B", "#FFFFFF", "stripes", "#111111", "#EB172B"),
  // Clubs from recent seasons, so older data and promoted sides still get colours.
  21: k("WHU", "#7A263A", "#1BB1E7", "solid", "#FFFFFF"),
  39: k("WOL", "#FDB913", "#FDB913", "solid", "#111111"),
  90: k("BUR", "#6C1D45", "#99D6EA", "solid", "#FFFFFF"),
  13: k("LEI", "#003090", "#003090", "solid", "#FFFFFF"),
  20: k("SOU", "#D71920", "#FFFFFF", "halves", "#111111", "#D71920"),
  49: k("SHU", "#EE2737", "#FFFFFF", "stripes", "#111111", "#EE2737"),
  102: k("LUT", "#F78F1E", "#F78F1E", "solid", "#002D62"),
  45: k("NOR", "#FFF200", "#00A650", "solid", "#00A650"),
  57: k("WAT", "#FBEE23", "#111111", "solid", "#111111"),
};

/** Distinct goalkeeper shirts (keepers wear a different colour from outfield players). */
const GK = ["#E84D9B", "#4CB050", "#F28C28", "#7E57C2", "#26A69A", "#FFD23F"];

const FALLBACK: Kit = k("", "#5E5E5E", "#5E5E5E", "solid", "#FFFFFF");

export function kitFor(teamCode: number | undefined, short?: string, goalkeeper = false): Kit {
  const base = (teamCode != null && KITS[teamCode]) || { ...FALLBACK, short: short ?? "" };
  const kit = short ? { ...base, short } : base;
  if (!goalkeeper) return kit;
  const c = GK[(teamCode ?? 0) % GK.length]!;
  const dark = c === "#FFD23F" || c === "#4CB050";
  return { ...kit, body: c, second: c, sleeves: c, pattern: "solid", text: dark ? "#111111" : "#FFFFFF" };
}
