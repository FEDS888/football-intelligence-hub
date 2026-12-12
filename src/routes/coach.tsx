import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { bootstrapQuery, fixturesQuery, officialLineupsQuery, euroScheduleQuery } from "@/lib/queries";
import { newsContext, predictWithNews } from "@/lib/match-context";
import { TeamNewsTag } from "@/components/feds/TeamNews";
import { analyzeCoach } from "@/lib/ai.functions";
import { buildRatings, buildTable } from "@/lib/predict";
import { useI18n } from "@/lib/i18n";
import { Badge, BulletList, PageHeader, Panel, ProbBar, Stat } from "@/components/feds/ui-bits";
import { TeamSelect } from "@/components/feds/TeamSelect";
import { WhatIfSimulator } from "@/components/feds/WhatIfSimulator";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/coach")({
  validateSearch: z.object({ team: z.number().int().positive().optional() }),
  head: () => ({
    meta: [
      { title: "Coach Hub — Match Prep & Lineups | FEDS" },
      { name: "description", content: "Deep analysis of your team and the next opponent, with the best formation and XI for every match." },
      { property: "og:title", content: "Coach Hub — FEDS" },
      { property: "og:description", content: "Opponent analysis, game plan and recommended XI for every match." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: CoachPage,
});

function CoachPage() {
  const { t, lang, pos } = useI18n();
  const { team: teamId } = Route.useSearch();
  const nav = useNavigate({ from: "/coach" });
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const run = useServerFn(analyzeCoach);
  const ai = useMutation({ mutationFn: (id: number) => run({ data: { teamId: id, lang } }) });
  const model = useMemo(() => buildRatings(fx, b.teams), [fx, b.teams]);
  const table = useMemo(() => buildTable(fx, b.teams.map((x) => x.id)), [fx, b]);
  const team = b.teams.find((x) => x.id === teamId);
  const tm = (id: number) => b.teams.find((x) => x.id === id)!;
  const next = teamId
    ? fx.filter((f) => !f.finished && (f.home === teamId || f.away === teamId)).sort((x, y) => (x.kickoff ?? "").localeCompare(y.kickoff ?? ""))[0]
    : undefined;
  const { data: lineups } = useQuery(officialLineupsQuery);
  const { data: euro } = useQuery(euroScheduleQuery);
  const news = useMemo(() => newsContext(b, lineups, euro), [b, lineups, euro]);
  const ctx = next ? predictWithNews(model, next, news) : null;
  const pred = ctx?.pred ?? null;
  // The What-if simulator starts from the injury-adjusted forecast, whose implied XI is the fit usual XI it also starts from.
  const simBefore = next ? predictWithNews(model, next, { ...news, lineups: undefined }).pred : null;
  const row = table.find((r) => r.team === teamId);
  const recent = teamId ? fx.filter((f) => f.finished && (f.home === teamId || f.away === teamId)).slice(-5).reverse() : [];
  const squad = teamId ? b.players.filter((p) => p.team === teamId && p.minutes > 0).sort((x, y) => y.totalPoints - x.totalPoints).slice(0, 8) : [];
  const r = ai.data && ai.variables === teamId ? ai.data : undefined;

  return (
    <>
      <PageHeader eyebrow="Layer 2 · Coach" title={t("coach")}
        sub={lang === "ar" ? "تحليل دقيق لفريقك وللمنافس، مع أنسب طريقة لعب وتشكيلة بالأسماء لكل ماتش." : "Precise analysis of your team and the opponent, with the best system and named XI for each match."} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <TeamSelect teams={b.teams} value={teamId} onChange={(id) => nav({ search: { team: id } })} placeholder={t("pickTeam")} />
        {team && <Button onClick={() => ai.mutate(team.id)} disabled={ai.isPending}><Sparkles />{ai.isPending ? t("analyzing") : t("generate")}</Button>}
      </div>
      {!team ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {b.teams.map((x) => (
            <button key={x.id} onClick={() => nav({ search: { team: x.id } })} className="flex items-center gap-3 rounded-xl border bg-card p-4 text-start hover:shadow-glow">
              <Badge code={x.code} className="size-8" /><span className="font-semibold">{x.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title={t("ownTeam")}>
              <div className="mb-4 flex items-center gap-3"><Badge code={team.code} className="size-12" /><div className="font-display text-2xl font-black">{team.name}</div></div>
              {row && <div className="grid grid-cols-3 gap-2"><Stat label={t("pts")} value={row.pts} accent /><Stat label={t("gd")} value={row.gf - row.ga} /><Stat label="#" value={table.indexOf(row) + 1} /></div>}
              <h3 className="mb-2 mt-4 text-xs uppercase tracking-widest text-muted-foreground">{t("results")}</h3>
              <ul className="space-y-1 text-sm">
                {recent.map((f) => <li key={f.id} className="num flex justify-between" dir="ltr"><span>{tm(f.home).short} {f.hs}-{f.as} {tm(f.away).short}</span><span className="text-muted-foreground">GW{f.event}</span></li>)}
              </ul>
            </Panel>
            <Panel title={t("nextOpponent")}>
              {next && pred ? (
                <>
                  <div className="mb-4 flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-2"><Badge code={tm(next.home).code} className="size-8" />{tm(next.home).short}</span>
                    <span className="num text-xl" dir="ltr">{pred.score[0]} - {pred.score[1]}</span>
                    <span className="flex items-center gap-2">{tm(next.away).short}<Badge code={tm(next.away).code} className="size-8" /></span>
                  </div>
                  <ProbBar h={pred.home} d={pred.draw} a={pred.away} />
                  <div className="num mt-2 flex justify-between text-xs text-muted-foreground" dir="ltr">
                    <span>{(pred.home * 100).toFixed(0)}%</span><span>{(pred.draw * 100).toFixed(0)}%</span><span>{(pred.away * 100).toFixed(0)}%</span>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">{t("gameweek")} {next.event} · xG {pred.xgH.toFixed(2)} – {pred.xgA.toFixed(2)} {ctx && <TeamNewsTag c={ctx} />}</p>
                </>
              ) : <p className="text-sm text-muted-foreground">—</p>}
            </Panel>
            <Panel title={t("squad")}>
              <ul className="space-y-2 text-sm">
                {squad.map((p) => (
                  <li key={p.id} className="flex justify-between"><Link to="/players/$playerId" params={{ playerId: String(p.id) }} className="hover:text-primary">{p.name} <span className="text-xs text-muted-foreground">{pos(p.pos)}</span></Link><span className="num">{p.totalPoints}</span></li>
                ))}
              </ul>
            </Panel>
          </div>

          {next && simBefore && (
            <WhatIfSimulator key={`${team.id}-${next.id}`} players={b.players} teams={b.teams} teamId={team.id} fixture={next} before={simBefore} />
          )}

          {ai.isError && <p className="text-sm text-destructive">{(ai.error as Error).message || t("error")}</p>}
          {ai.isPending && <div className="h-64 animate-pulse rounded-xl bg-card" />}
          {r && (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title={t("ownTeam")}>
                  <p className="mb-4 text-sm leading-relaxed">{r.own.style}</p>
                  <h3 className="mb-2 font-bold text-primary">{t("strengths")}</h3><BulletList items={r.own.strengths} />
                  <h3 className="mb-2 mt-4 font-bold text-destructive">{t("weaknesses")}</h3><BulletList items={r.own.weaknesses} tone="destructive" />
                </Panel>
                <Panel title={`${t("opponent")} · ${r.opponent.name}`}>
                  <p className="mb-4 text-sm leading-relaxed">{r.opponent.style}</p>
                  <h3 className="mb-2 font-bold text-primary">{t("strengths")}</h3><BulletList items={r.opponent.strengths} />
                  <h3 className="mb-2 mt-4 font-bold text-destructive">{t("weaknesses")}</h3><BulletList items={r.opponent.weaknesses} tone="destructive" />
                  <p className="mt-4 text-sm"><span className="font-semibold text-accent">⚡ </span>{r.opponent.dangerMen.join(" · ")}</p>
                </Panel>
              </div>
              <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
                <Panel title={`${t("formation")} · ${r.formation}`}>
                  <Pitch formation={r.formation} lineup={r.lineup} />
                </Panel>
                <Panel title={t("keys")}>
                  <BulletList items={r.keys} tone="accent" />
                  <div className="my-4 border-t" />
                  <BulletList items={r.gamePlan} />
                </Panel>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

function Pitch({ formation, lineup }: { formation: string; lineup: { name: string; role: string }[] }) {
  const lines = [1, ...formation.split("-").map(Number).filter((n) => n > 0)];
  let idx = 0;
  const rows = lines.map((n) => lineup.slice(idx, (idx += n)));
  return (
    <div className="relative flex aspect-[3/4] max-h-[560px] w-full flex-col-reverse justify-around rounded-xl border-2 border-pitch-line bg-pitch-field p-4" dir="ltr">
      <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t-2 border-pitch-line" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-pitch-line" />
      {rows.map((row, i) => (
        <div key={i} className="relative flex justify-around">
          {row.map((p, j) => (
            <div key={j} className="flex w-20 flex-col items-center text-center">
              <div className="grid size-9 place-items-center rounded-full bg-primary text-xs font-black text-primary-foreground shadow-glow">{p.name.split(" ").pop()?.slice(0, 3).toUpperCase()}</div>
              <div className="mt-1 text-[11px] font-semibold leading-tight">{p.name}</div>
              <div className="text-[10px] text-muted-foreground">{p.role}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
