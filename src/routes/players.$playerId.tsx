import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Sparkles, Swords, TrendingUp, Target } from "lucide-react";
import { bootstrapQuery, playerDetailQuery } from "@/lib/queries";
import { analyzePlayer } from "@/lib/ai.functions";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/types";
import { Badge, BulletList, Fdr, Panel, PlayerPhoto, Stat } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/players/$playerId")({
  loader: async ({ context, params }) => {
    const id = Number(params.playerId);
    const b = await context.queryClient.ensureQueryData(bootstrapQuery);
    const p = b.players.find((x) => x.id === id);
    if (!p) throw notFound();
    await context.queryClient.ensureQueryData(playerDetailQuery(id));
    return { name: p.fullName };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.name} — Profile & AI Report | FEDS` : "Player — FEDS" },
      { name: "description", content: loaderData ? `${loaderData.name}: season stats, form, strengths, weaknesses and next-match forecast.` : "Player profile" },
      { property: "og:title", content: loaderData ? `${loaderData.name} — FEDS` : "Player — FEDS" },
      { property: "og:description", content: "Season stats, AI scouting report and matchup analysis." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlayerPage,
});

function PlayerPage() {
  const { playerId } = Route.useParams();
  const id = Number(playerId);
  const { t, pos, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: d } = useSuspenseQuery(playerDetailQuery(id));
  const p = b.players.find((x) => x.id === id)!;
  const team = b.teams.find((x) => x.id === p.team)!;
  const tName = (tid: number) => b.teams.find((x) => x.id === tid)?.short ?? "";
  const run = useServerFn(analyzePlayer);
  const ai = useMutation({ mutationFn: () => run({ data: { id, lang } }) });
  const r = ai.data;
  const per90 = (v: number) => (p.minutes ? ((v / p.minutes) * 90).toFixed(2) : "0");

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border bg-card">
        <div className="grid-lines absolute inset-0 opacity-40" />
        <div className="relative flex flex-col gap-6 p-6 md:flex-row md:items-end">
          <PlayerPhoto code={p.code} name={p.name} className="h-40 w-32 rounded-lg bg-secondary" />
          <div className="flex-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Badge code={team.code} /> {team.name} · {pos(p.pos)}
            </div>
            <h1 className="mt-2 text-4xl font-black md:text-6xl" dir="ltr">{p.fullName}</h1>
            {p.news && <p className="mt-2 text-sm text-warning">⚠ {p.news}</p>}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label={t("points")} value={p.totalPoints} accent />
            <Stat label={t("form")} value={p.form.toFixed(1)} />
            <Stat label={t("price")} value={money(p.cost)} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Stat label={t("minutes")} value={p.minutes} />
        <Stat label={t("goals")} value={p.goals} />
        <Stat label={t("assists")} value={p.assists} />
        <Stat label="xG / 90" value={per90(p.xg)} />
        <Stat label="xA / 90" value={per90(p.xa)} />
        <Stat label="ICT" value={p.ict.toFixed(1)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title={t("pointsHistory")} className="lg:col-span-2">
          <div className="h-56" dir="ltr">
            <ResponsiveContainer>
              <BarChart data={d.history.map((h) => ({ gw: h.round, pts: h.points, opp: tName(h.opponent) }))}>
                <XAxis dataKey="gw" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} width={24} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} labelFormatter={(l) => `GW ${l}`} />
                <Bar dataKey="pts" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title={t("fixtures")}>
          <ul className="space-y-2">
            {d.upcoming.map((f, i) => (
              <li key={i} className="flex items-center justify-between text-sm">
                <span className="num text-muted-foreground">GW{f.event}</span>
                <span className="font-semibold">{tName(f.opponent)} ({f.isHome ? "H" : "A"})</span>
                <Fdr v={f.difficulty} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>


      <Panel title={t("matchLog")}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground"><tr className="border-b">
              {["GW", t("opp"), "'", "G", "A", "xG", "xA", t("tacklesShort"), t("recShort"), "CBI", "DefCon", lang === "ar" ? "إبداع" : "Creat.", lang === "ar" ? "خطورة" : "Threat", "BPS", t("rating"), t("pts")].map((h, i) => <th key={i} className="p-2 text-center">{h}</th>)}
            </tr></thead>
            <tbody>
              {[...d.history].reverse().map((h) => {
                const rating = Math.min(10, Math.max(3, 6 + (h.bps - 15) / 10)).toFixed(1);
                return (
                  <tr key={h.round} className="border-b last:border-0 hover:bg-secondary/40">
                    <td className="num p-2 text-center">{h.round}</td>
                    <td className="p-2 text-center font-semibold">{tName(h.opponent)} ({h.wasHome ? "H" : "A"}) <span className="num text-muted-foreground" dir="ltr">{h.score}</span></td>
                    {[h.minutes, h.goals, h.assists, h.xg.toFixed(2), h.xa.toFixed(2), h.tackles, h.recoveries, h.cbi, h.defcon, h.creativity.toFixed(0), h.threat.toFixed(0), h.bps].map((v, i) => <td key={i} className="num p-2 text-center">{v}</td>)}
                    <td className="num p-2 text-center">{h.minutes ? <span className={Number(rating) >= 7.5 ? "font-bold text-primary" : Number(rating) < 6 ? "text-destructive" : ""}>{rating}</span> : "-"}</td>
                    <td className="num p-2 text-center font-bold text-primary">{h.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{t("advancedNote")}</p>
      </Panel>
      <Panel
        title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-primary" />{t("aiProfile")}</span>}
        action={<Button onClick={() => ai.mutate()} disabled={ai.isPending}>{ai.isPending ? t("analyzing") : t("generate")}</Button>}
      >
        {ai.isError && <p className="text-sm text-destructive">{(ai.error as Error).message || t("error")}</p>}
        {!r && !ai.isPending && !ai.isError && (
          <p className="text-sm text-muted-foreground">
            {lang === "ar" ? "تقرير كامل: مميزاتك، عيوبك وإزاي تعالجها، تحليل أداءك اللي فات، توقع الماتش الجاي، وتحليل اللاعب اللي هتواجهه." : "Full report: strengths, weaknesses and how to fix them, past form, next-match forecast and your direct opponent."}
          </p>
        )}
        {ai.isPending && <div className="h-32 animate-pulse rounded-lg bg-secondary" />}
        {r && (
          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="num grid size-16 shrink-0 place-items-center rounded-xl bg-gradient-primary text-2xl font-black text-primary-foreground">{r.rating}</div>
              <p className="leading-relaxed">{r.summary}</p>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div><h3 className="mb-3 font-bold text-primary">{t("strengths")}</h3><BulletList items={r.strengths} /></div>
              <div><h3 className="mb-3 font-bold text-destructive">{t("weaknesses")}</h3><BulletList items={r.weaknesses} tone="destructive" /></div>
            </div>
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-bold"><TrendingUp className="size-4 text-primary" />{t("improvement")}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {r.development.map((x, i) => (
                  <div key={i} className="rounded-lg border bg-secondary/40 p-4"><div className="font-semibold">{x.area}</div><p className="mt-1 text-sm text-muted-foreground">{x.plan}</p></div>
                ))}
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div><h3 className="mb-2 font-bold">{t("pastPerf")}</h3><p className="text-sm leading-relaxed text-muted-foreground">{r.pastAnalysis}</p></div>
              <div>
                <h3 className="mb-2 flex items-center gap-2 font-bold"><Target className="size-4 text-accent" />{t("nextPrediction")}</h3>
                <div className="mb-2 grid grid-cols-3 gap-2">
                  <Stat label={t("expected")} value={r.prediction.expectedPoints} accent />
                  <Stat label={t("goals")} value={`${r.prediction.goalChance}%`} />
                  <Stat label={t("assists")} value={`${r.prediction.assistChance}%`} />
                </div>
                <p className="text-sm text-muted-foreground">{r.prediction.outlook}</p>
              </div>
            </div>
            {r.matchup && (
              <div className="rounded-xl border border-accent/40 bg-accent/5 p-5">
                <h3 className="mb-1 flex items-center gap-2 font-bold"><Swords className="size-4 text-accent" />{t("matchup")}: <span dir="ltr">{r.matchup.opponentName}</span></h3>
                <p className="mb-4 text-xs text-muted-foreground">{r.matchup.role}</p>
                <div className="grid gap-6 md:grid-cols-3">
                  <div><h4 className="mb-2 text-sm font-semibold">{t("strengths")}</h4><BulletList items={r.matchup.strengths} /></div>
                  <div><h4 className="mb-2 text-sm font-semibold">{t("weaknesses")}</h4><BulletList items={r.matchup.weaknesses} tone="destructive" /></div>
                  <div><h4 className="mb-2 text-sm font-semibold text-accent">{t("howToExploit")}</h4><BulletList items={r.matchup.exploit} tone="accent" /></div>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>
      <Link to="/players" className="inline-block text-sm text-muted-foreground hover:text-foreground">← {t("players")}</Link>
    </div>
  );
}
