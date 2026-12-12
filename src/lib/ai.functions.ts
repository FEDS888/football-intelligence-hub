import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getBootstrap, getFixtures, getPlayerDetail } from "./fpl.functions";
import { buildRatings, buildTable, predictMatch } from "./predict";
import { newsContext, predictWithNews } from "./match-context";
import { getEuroSchedule } from "./europe.functions";
import { gameweekShape } from "./fantasy";
import type { Bootstrap, Fixture, Player } from "./types";
import { AI_GUARD, RateLimiter, TtlCache, hashKey, limitMessage, visitorKey } from "./ai-guard";

const LangSchema = z.enum(["ar", "en"]);
const POS = ["", "GK", "DEF", "MID", "FWD"];

// Direct AI call with our own key. Server-side only: keys never reach the browser.
// Provider is picked by which key is set: GEMINI_API_KEY (free tier available) or ANTHROPIC_API_KEY.
// Override the model with AI_MODEL.
function extractJSON(text: string): unknown {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("AI returned no JSON");
  return JSON.parse(text.slice(a, b + 1));
}

// Server env lookup. process.env is not always populated from .env in local dev, so fall back to reading .env.
async function getEnv(name: string): Promise<string | undefined> {
  if (process.env[name]) return process.env[name];
  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    // Try the working directory and a few likely roots (never logs the value itself).
    const roots = [process.cwd(), path.resolve(process.cwd(), ".."), path.dirname(path.resolve(process.argv[1] ?? "."))];
    for (const r of roots) {
      const file = path.join(r, ".env");
      if (!fs.existsSync(file)) continue;
      const m = fs.readFileSync(file, "utf8").match(new RegExp(`^\\s*${name}\\s*=\\s*(.*?)\\s*$`, "m"));
      const v = m?.[1]?.replace(/^["']|["']$/g, "");
      if (v) return v;
    }
  } catch (e) {
    console.error("AI error: could not read .env:", e instanceof Error ? e.message : e);
  }
  return undefined;
}

const visitorLimiter = new RateLimiter(AI_GUARD.perVisitor, AI_GUARD.windowMs);
const globalLimiter = new RateLimiter(AI_GUARD.global, AI_GUARD.windowMs);
const answerCache = new TtlCache<unknown>(AI_GUARD.cacheTtlMs, AI_GUARD.cacheMaxEntries);

/** Public endpoint guard: saved answers are free; new paid calls count against the visitor and the server. */
async function askJSON<T>(system: string, prompt: string, lang: "ar" | "en"): Promise<T> {
  const cacheKey = await hashKey(`${lang}\n${system}\n${prompt}`);
  const saved = answerCache.get(cacheKey);
  if (saved !== undefined) return saved as T;

  const { getRequest } = await import("@tanstack/react-start/server");
  const who = visitorKey(getRequest().headers);
  const v = visitorLimiter.peek(who);
  if (!v.ok) throw new Error(limitMessage(v.retryAfterMs, lang));
  const g = globalLimiter.take("all");
  if (!g.ok) throw new Error(limitMessage(g.retryAfterMs, lang));
  visitorLimiter.take(who);

  const out = await callModel<T>(system, prompt, lang);
  answerCache.set(cacheKey, out);
  return out;
}

async function callModel<T>(system: string, prompt: string, lang: "ar" | "en"): Promise<T> {
  const langLine =
    lang === "ar"
      ? "Write every string value in clear Arabic (Modern Standard with a friendly Egyptian tone). Keep player and club names in English."
      : "Write every string value in English.";
  const sys = `${system}\nYou are FEDS (Football Elite Data Systems), an elite football performance analyst. Ground every claim in the provided data; when you rely on general football knowledge, keep it realistic. ${langLine}`;
  const user = `${prompt}\n\nReturn a single JSON object only, no prose, no code fences.`;
  const anthropic = await getEnv("ANTHROPIC_API_KEY");
  // Anthropic wins when both keys are set; Gemini is used only when there is no Anthropic key.
  const gemini = anthropic ? undefined : await getEnv("GEMINI_API_KEY");
  if (!gemini && !anthropic) {
    console.error("AI error: no GEMINI_API_KEY or ANTHROPIC_API_KEY found on the server");
    throw new Error("AI is not configured (set GEMINI_API_KEY or ANTHROPIC_API_KEY on the server).");
  }

  // Gemini: try the configured model, then stable aliases, when one is overloaded (503/429), missing (404) or slow.
  const geminiModels = gemini
    ? [...new Set([(await getEnv("AI_MODEL")) || "gemini-3.8-flash", "gemini-flash-latest", "gemini-flash-lite-latest"])]
    : [];
  const doFetch = async (model?: string): Promise<Response> => {
    if (gemini) {
      return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "content-type": "application/json", "x-goog-api-key": gemini },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      });
    }
    return fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(60_000),
      headers: { "content-type": "application/json", "x-api-key": anthropic!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: (await getEnv("AI_MODEL")) || "claude-sonnet-5-5",
        max_tokens: 4096,
        system: sys,
        messages: [{ role: "user", content: user }],
      }),
    });
  };
  const send = async (): Promise<Response> => {
    const models: (string | undefined)[] = gemini ? geminiModels : [undefined];
    let r: Response | undefined;
    for (let i = 0; i < models.length; i++) {
      const t0 = Date.now();
      console.log(`AI request: ${models[i] ?? "anthropic"}`);
      try {
        r = await doFetch(models[i]);
      } catch (e) {
        console.error("AI error: request failed or timed out after", Date.now() - t0, "ms:", e instanceof Error ? e.message : e);
        if (i < models.length - 1) continue;
        throw new Error("AI request timed out, please try again.");
      }
      console.log(`AI response: status ${r.status} in ${Date.now() - t0}ms`);
      if (![503, 429, 404].includes(r.status) || i === models.length - 1) return r;
    }
    return r!;
  };
  const res = await send();
  if (!res.ok) {
    console.error("AI error", res.status, (await res.text()).slice(0, 300));
    if (res.status === 429 || res.status === 503) throw new Error("AI is busy right now, please retry in a minute.");
    if (res.status === 401 || res.status === 402 || res.status === 403) throw new Error("AI key or credits problem.");
    throw new Error("AI analysis failed");
  }
  const j = (await res.json()) as {
    content?: { type: string; text?: string }[];
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = gemini
    ? (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("")
    : (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  try {
    return extractJSON(text) as T;
  } catch (e) {
    console.error("AI error: could not parse JSON reply", text.slice(0, 200));
    throw e;
  }
}

const brief = (p: Player, b: Bootstrap) => ({
  name: p.fullName,
  club: b.teams.find((t) => t.id === p.team)?.name,
  pos: POS[p.pos],
  priceM: p.cost / 10,
  minutes: p.minutes,
  starts: p.starts,
  goals: p.goals,
  assists: p.assists,
  xG: p.xg,
  xA: p.xa,
  cleanSheets: p.cleanSheets,
  tackles: p.tackles,
  recoveries: p.recoveries,
  defensiveContrib: p.defcon,
  saves: p.saves,
  ict: p.ict,
  form: p.form,
  cards: `${p.yellow}Y/${p.red}R`,
  news: p.news || undefined,
});

function teamContext(teamId: number, b: Bootstrap, fx: Fixture[]) {
  const name = (id: number) => b.teams.find((t) => t.id === id)?.name ?? "?";
  const table = buildTable(fx, b.teams.map((t) => t.id));
  const pos = table.findIndex((r) => r.team === teamId) + 1;
  const row = table.find((r) => r.team === teamId);
  const recent = fx
    .filter((f) => f.finished && (f.home === teamId || f.away === teamId))
    .slice(-6)
    .map((f) => `GW${f.event}: ${name(f.home)} ${f.hs}-${f.as} ${name(f.away)}`);
  const squad = b.players
    .filter((p) => p.team === teamId && p.minutes > 0)
    .sort((x, y) => y.minutes - x.minutes)
    .slice(0, 20)
    .map((p) => brief(p, b));
  return { club: name(teamId), leaguePosition: pos, record: row, recent, squad };
}

export const analyzePlayer = createServerFn({ method: "POST" })
  .inputValidator((i: { id: number; lang: "ar" | "en" }) =>
    z.object({ id: z.number().int().positive(), lang: LangSchema }).parse(i),
  )
  .handler(async ({ data }) => {
    const [b, fx, detail] = await Promise.all([getBootstrap(), getFixtures(), getPlayerDetail({ data: { id: data.id } })]);
    const p = b.players.find((x) => x.id === data.id);
    if (!p) throw new Error("Player not found");
    const next = detail.upcoming[0];
    const oppId = next?.opponent;
    const counterPos = p.pos === 2 ? [3, 4] : p.pos === 1 ? [4] : [2];
    const opponents = oppId
      ? b.players
          .filter((x) => x.team === oppId && counterPos.includes(x.pos) && x.minutes > 0)
          .sort((x, y) => y.minutes - x.minutes)
          .slice(0, 6)
          .map((x) => brief(x, b))
      : [];
    const model = buildRatings(fx, b.teams);
    const nextFx = oppId && next ? fx.find((f) => !f.finished && (next.isHome ? f.home === p.team && f.away === oppId : f.home === oppId && f.away === p.team)) : undefined;
    const pred = nextFx
      ? predictWithNews(model, nextFx, newsContext(b, undefined, await getEuroSchedule())).pred
      : oppId && next ? next.isHome ? predictMatch(model, p.team, oppId) : predictMatch(model, oppId, p.team) : null;
    return askJSON<{
      summary: string;
      rating: number;
      strengths: string[];
      weaknesses: string[];
      development: { area: string; plan: string }[];
      pastAnalysis: string;
      prediction: { expectedPoints: number; goalChance: number; assistChance: number; outlook: string };
      matchup: { opponentName: string; role: string; strengths: string[]; weaknesses: string[]; exploit: string[] } | null;
    }>(
      "Produce a player scouting & development report.",
      `PLAYER: ${JSON.stringify(brief(p, b))}
LAST GAMEWEEKS: ${JSON.stringify(detail.history.slice(-6))}
NEXT MATCH: ${next ? `${next.isHome ? "home" : "away"} vs ${b.teams.find((t) => t.id === oppId)?.name}, difficulty ${next.difficulty}/5` : "none"}
TEAM MODEL FORECAST: ${pred ? JSON.stringify({ win: pred.home, draw: pred.draw, loss: pred.away, xgFor: next?.isHome ? pred.xgH : pred.xgA }) : "n/a"}
LIKELY DIRECT OPPONENTS (opponent squad in the counterpart zone): ${JSON.stringify(opponents)}

Pick the single most likely direct opponent from that list (e.g. a right winger faces the left back), using your knowledge of their usual side.
JSON shape: {"summary":string,"rating":number 1-10,"strengths":[3-5 strings],"weaknesses":[3-4 strings],"development":[{"area":string,"plan":string with concrete drills}],"pastAnalysis":string,"prediction":{"expectedPoints":number,"goalChance":0-100,"assistChance":0-100,"outlook":string},"matchup":{"opponentName":string,"role":string,"strengths":[strings],"weaknesses":[strings],"exploit":[concrete tactical tips]} or null}`,
      data.lang,
    );
  });

export const analyzeCoach = createServerFn({ method: "POST" })
  .inputValidator((i: { teamId: number; lang: "ar" | "en" }) =>
    z.object({ teamId: z.number().int().positive(), lang: LangSchema }).parse(i),
  )
  .handler(async ({ data }) => {
    const [b, fx] = await Promise.all([getBootstrap(), getFixtures()]);
    const next = fx
      .filter((f) => !f.finished && (f.home === data.teamId || f.away === data.teamId))
      .sort((x, y) => (x.kickoff ?? "").localeCompare(y.kickoff ?? ""))[0];
    const oppId = next ? (next.home === data.teamId ? next.away : next.home) : null;
    const model = buildRatings(fx, b.teams);
    // Forecast already adjusted for injuries/suspensions (FPL flags) of both sides.
    const pred = next ? predictWithNews(model, next, newsContext(b, undefined, await getEuroSchedule())).pred : null;
    return askJSON<{
      own: { style: string; strengths: string[]; weaknesses: string[] };
      opponent: { name: string; style: string; strengths: string[]; weaknesses: string[]; dangerMen: string[] };
      formation: string;
      lineup: { name: string; role: string }[];
      gamePlan: string[];
      keys: string[];
    }>(
      "Produce a head-coach match preparation dossier.",
      `OUR TEAM: ${JSON.stringify(teamContext(data.teamId, b, fx))}
NEXT OPPONENT: ${oppId ? JSON.stringify(teamContext(oppId, b, fx)) : "none"}
VENUE: ${next ? (next.home === data.teamId ? "home" : "away") : "n/a"}
MODEL FORECAST (home/draw/away probabilities & xG): ${JSON.stringify(pred)}

Choose the best formation and an XI of exactly 11 players using ONLY names from OUR TEAM squad (skip injured players per news).
JSON shape: {"own":{"style":string,"strengths":[..],"weaknesses":[..]},"opponent":{"name":string,"style":string,"strengths":[..],"weaknesses":[..],"dangerMen":[..]},"formation":"e.g. 4-3-3","lineup":[{"name":string,"role":"e.g. RW / inverted winger"}],"gamePlan":[4-6 tactical instructions],"keys":[3 match keys]}`,
      data.lang,
    );
  });

const RecruitSchema = z.object({
  teamId: z.number().int().positive(),
  budget: z.number().min(0).max(1000),
  needs: z.string().max(500),
  dna: z.string().max(500),
  lang: LangSchema,
});

export const recruitPlayers = createServerFn({ method: "POST" })
  .inputValidator((i: z.infer<typeof RecruitSchema>) => RecruitSchema.parse(i))
  .handler(async ({ data }) => {
    const [b, fx] = await Promise.all([getBootstrap(), getFixtures()]);
    const pool = b.players
      .filter((p) => p.team !== data.teamId && p.minutes > 300)
      .sort((x, y) => y.ict - x.ict)
      .slice(0, 80)
      .map((p) => brief(p, b));
    return askJSON<{
      dnaSummary: string;
      players: { name: string; club: string; position: string; estFeeM: number; wageNote: string; fit: number; why: string; personality: string; risks: string }[];
    }>(
      "Act as a sporting director's recruitment department.",
      `OUR CLUB: ${JSON.stringify(teamContext(data.teamId, b, fx))}
TRANSFER BUDGET: £${data.budget}m
NEEDS: ${data.needs || "identify the biggest gaps yourself"}
CLUB DNA / COACH STYLE (from management): ${data.dna || "infer from the squad and results"}
CANDIDATE POOL (Premier League, current season stats): ${JSON.stringify(pool)}

Recommend 6 targets. You may include players outside the Premier League if clearly better fits. Respect the budget (realistic market fees). Consider tactical fit with the coach's style, club DNA, personality/mentality, age profile and wages.
JSON shape: {"dnaSummary":string,"players":[{"name","club","position","estFeeM":number,"wageNote":string,"fit":0-100,"why":string,"personality":string,"risks":string}]}`,
      data.lang,
    );
  });

export const recommendCoach = createServerFn({ method: "POST" })
  .inputValidator((i: z.infer<typeof RecruitSchema>) => RecruitSchema.parse(i))
  .handler(async ({ data }) => {
    const [b, fx] = await Promise.all([getBootstrap(), getFixtures()]);
    return askJSON<{
      squadProfile: string;
      coaches: { name: string; currentRole: string; system: string; fit: number; why: string; squadFit: string; costNote: string; risks: string }[];
    }>(
      "Act as a board advisor selecting a head coach.",
      `OUR CLUB: ${JSON.stringify(teamContext(data.teamId, b, fx))}
CLUB DNA / PHILOSOPHY: ${data.dna || "infer from history and squad"}
FINANCIAL ROOM: £${data.budget}m
NOTES: ${data.needs}

Recommend 4 realistic head coaches (employed or available) whose system fits the current players and club DNA.
JSON shape: {"squadProfile":string,"coaches":[{"name","currentRole","system","fit":0-100,"why","squadFit","costNote","risks"}]}`,
      data.lang,
    );
  });

export const chipAdvice = createServerFn({ method: "POST" })
  .inputValidator((i: { lang: "ar" | "en"; chipsLeft: string[] }) =>
    z.object({ lang: LangSchema, chipsLeft: z.array(z.string().max(40)).max(8) }).parse(i),
  )
  .handler(async ({ data }) => {
    const [b, fx] = await Promise.all([getBootstrap(), getFixtures()]);
    const next = b.events.find((e) => e.isNext)?.id ?? 1;
    const name = (id: number) => b.teams.find((t) => t.id === id)?.short;
    const shape = gameweekShape(fx, b.teams.map((t) => t.id), next, 12).map((g) => ({
      gw: g.event, doubles: g.doubles.map(name), blanks: g.blanks.map(name),
    }));
    const easy = b.teams
      .map((t) => ({
        team: t.short,
        next5: fx
          .filter((f) => f.event && f.event >= next && f.event < next + 5 && (f.home === t.id || f.away === t.id))
          .reduce((s, f) => s + (f.home === t.id ? f.hDiff : f.aDiff), 0),
      }))
      .sort((x, y) => x.next5 - y.next5);
    return askJSON<{ overview: string; plan: { chip: string; gameweek: string; reason: string }[]; tips: string[] }>(
      "Act as an elite Fantasy Premier League strategist.",
      `NEXT GW: ${next}
CHIPS AVAILABLE: ${data.chipsLeft.join(", ") || "Wildcard, Free Hit, Bench Boost, Triple Captain"}
GAMEWEEK SHAPE (double/blank): ${JSON.stringify(shape)}
FIXTURE DIFFICULTY SUM NEXT 5 (lower=easier): ${JSON.stringify(easy)}
Give a chip plan with specific gameweeks.
JSON shape: {"overview":string,"plan":[{"chip","gameweek","reason"}],"tips":[4-6 strings]}`,
      data.lang,
    );
  });
