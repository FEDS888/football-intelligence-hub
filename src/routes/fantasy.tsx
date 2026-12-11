import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo } from "react";
import { Crown, Sparkles } from "lucide-react";
import { bootstrapQuery, fixturesQuery, gameweekLiveQuery } from "@/lib/queries";
import { chipAdvice } from "@/lib/ai.functions";
import { BUDGET, gameweekShape, optimizeSquad } from "@/lib/fantasy";
import { buildForecasts, recentMinutes } from "@/lib/forecast";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { money, type Player } from "@/lib/types";
import { BulletList, Fdr, PageHeader, Panel, PlayerPhoto, Stat } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MyTeamSection } from "@/components/feds/MyTeam";
import { ShareImageButton, SquadShareCard } from "@/components/feds/ShareImage";

type FantasyTab = "lab" | "mine";

export const Route = createFileRoute("/fantasy")({
  validateSearch: (search: Record<string, unknown>): { tab?: FantasyTab } => (search["tab"] === "mine" ? { tab: "mine" } : {}),
  head: () => ({
    meta: [
      { title: "Fantasy Lab — Best Squad, Captain & Chips | FEDS" },
      { name: "description", content: "Optimal Fantasy Premier League squad within £100m, captain picks, differentials, fixture difficulty and chip strategy." },
      { property: "og:title", content: "Fantasy Lab — FEDS" },
      { property: "og:description", content: "Optimal FPL squad, captaincy and chip strategy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: FantasyPage,
});

function FantasyPage() {
  const { t, lang, pos } = useI18n();
  const { tab = "lab" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const next = b.events.find((e) => e.isNext)?.id ?? 1;
  // Last three finished gameweeks' minutes show who is actually playing (rotation, injury returns) -- the biggest accuracy gain.
  const history = Array.from({ length: 3 }, (_, i) => next - 1 - i).filter((g) => g >= 1);
  const lives = useSuspenseQueries({ queries: history.map((g) => gameweekLiveQuery(g)) });
  const recent = useMemo(() => (history.length ? recentMinutes(lives.map((l) => l.data)) : undefined), [lives, history.length]);
  const fc = useMemo(() => buildForecasts(b, fx, next, recent), [b, fx, next, recent]);
  const xp = (p: Player) => fc.get(p.id)?.pts ?? 0;
  const best = useMemo(() => optimizeSquad(b.players, BUDGET, (p) => fc.get(p.id)?.pts ?? 0), [b, fc]);
  const captains = useMemo(() => [...b.players].sort((x, y) => xp(y) - xp(x)).slice(0, 5), [b, fc]);
  const alerts = useMemo(() => b.players.filter((p) => (p.status !== "a" || (p.chance != null && p.chance < 100)) && (p.selected >= 3 || p.totalPoints >= 30)).sort((x, y) => y.selected - x.selected).slice(0, 12), [b]);
  const short = (id: number) => b.teams.find((x) => x.id === id)?.short ?? "";
  const run = useServerFn(chipAdvice);
  const chips = useMutation({ mutationFn: () => run({ data: { lang, chipsLeft: [] } }) });
  const shape = useMemo(() => gameweekShape(fx, b.teams.map((x) => x.id), next, 6), [fx, b, next]);
  const differentials = useMemo(() => b.players.filter((p) => p.selected < 5 && p.minutes > 200).sort((x, y) => xp(y) - xp(x)).slice(0, 8), [b, fc]);
  const fdrRows = useMemo(() => b.teams.map((tm) => {
    const list = Array.from({ length: 5 }, (_, i) => fx.filter((f) => f.event === next + i && (f.home === tm.id || f.away === tm.id)).map((f) => ({ opp: f.home === tm.id ? f.away : f.home, home: f.home === tm.id, d: f.home === tm.id ? f.hDiff : f.aDiff })));
    return { tm, list, sum: list.flat().reduce((s, x) => s + x.d, 0) / Math.max(list.flat().length, 1) };
  }).sort((x, y) => x.sum - y.sum), [b, fx, next]);

  const card = (p: Player) => (
    <Link key={p.id} to="/players/$playerId" params={{ playerId: String(p.id) }} className="relative flex w-20 flex-col items-center text-center">
      {best.captain?.id === p.id && <Crown className="absolute -top-2 end-2 size-4 text-warning" />}
      <PlayerPhoto team={b.teams.find((x) => x.id === p.team)} pos={p.pos} name={p.name} className="size-12" />
      <div className="mt-1 w-full truncate rounded bg-background/80 px-1 text-[11px] font-semibold">{p.name}</div>
      <div className="num text-[10px] text-primary">{xp(p).toFixed(1)} · {money(p.cost)}</div>
    </Link>
  );

  return (
    <>
      <PageHeader eyebrow="Fantasy Lab" title={t("fantasy")}
        sub={lang === "ar" ? "أفضل تشكيلة في حدود ١٠٠ مليون، الكابتن، اختيارات مختلفة، وخطة الـ chips." : "Best £100m squad, captaincy, differentials and chip plan."} />
      <Tabs value={tab} onValueChange={(v) => void navigate({ search: v === "mine" ? { tab: "mine" } : {}, replace: true })} dir={lang === "ar" ? "rtl" : "ltr"}>
        <TabsList className="mb-6 h-10 gap-1 border bg-card p-1">
          <TabsTrigger value="lab" className="px-4 data-[state=active]:bg-primary/15 data-[state=active]:text-primary">{t("fedsSquadTab")}</TabsTrigger>
          <TabsTrigger value="mine" className="px-4 data-[state=active]:bg-primary/15 data-[state=active]:text-primary">{t("myTeam")}</TabsTrigger>
        </TabsList>
        <TabsContent value="mine">
          <MyTeamSection b={b} next={next} fc={fc} />
        </TabsContent>
        <TabsContent value="lab">
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("gameweek")} value={next} />
        <Stat label={t("predicted")} value={best.expected.toFixed(1)} accent />
        <Stat label={t("cost")} value={money(best.spent)} />
        <Stat label={t("captain")} value={best.captain?.name ?? "-"} />
      </div>
      <div className="-mt-3 mb-6 flex justify-end">
        <ShareImageButton fileName={`FEDS-best-XI-GW${next}`} card={() => (
          <SquadShareCard
            gw={next}
            total={best.expected}
            xi={best.xi.map((p) => {
              const tm = b.teams.find((x) => x.id === p.team);
              return { name: p.name, pos: p.pos, teamCode: tm?.code, short: tm?.short ?? "", pts: xp(p), captain: best.captain?.id === p.id };
            })}
            labels={{ title: t("bestSquad"), expected: t("predicted"), captain: t("captain"), note: t("shareNote") }}
          />
        )} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title={t("bestSquad")}>
          <div className="relative flex flex-col justify-around gap-6 rounded-xl border-2 border-pitch-line bg-pitch-field p-5" dir="ltr">
            {[1, 2, 3, 4].map((ps) => (
              <div key={ps} className="flex justify-around">{best.xi.filter((p) => p.pos === ps).map(card)}</div>
            ))}
          </div>
          <div className="mt-4 rounded-lg bg-secondary/50 p-3">
            <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">{t("bench")}</div>
            <div className="flex justify-around" dir="ltr">{best.bench.map(card)}</div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{t("captain")}: {best.captain?.fullName} · {t("vice")}: {best.vice?.fullName}</p>
        </Panel>
        <div className="space-y-6">
          <Panel title={<span className="flex items-center gap-2"><Crown className="size-4 text-warning" />{t("captaincy")}</span>}>
            <ul className="space-y-2">
              {captains.map((p, i) => {
                const o = fc.get(p.id)?.opps ?? [];
                return (
                  <li key={p.id} className="flex items-center gap-3">
                    <span className="num w-4 text-muted-foreground">{i + 1}</span>
                    <PlayerPhoto team={b.teams.find((x) => x.id === p.team)} pos={p.pos} name={p.name} className="size-9" />
                    <Link to="/players/$playerId" params={{ playerId: String(p.id) }} className="flex-1 font-semibold hover:text-primary">{p.name}<span className="block text-xs font-normal text-muted-foreground">{o.map((x) => `${short(x.team)} (${x.home ? "H" : "A"})`).join(", ")} · xG {p.xg.toFixed(1)} · xA {p.xa.toFixed(1)}</span></Link>
                    <span className="num text-lg font-bold text-primary">{xp(p).toFixed(1)}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><AlertTriangle className="size-4 text-destructive" />{t("alerts")}</span>}>
            <ul className="space-y-2 text-sm">
              {alerts.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3">
                  <div><Link to="/players/$playerId" params={{ playerId: String(p.id) }} className="font-semibold hover:text-primary">{p.name}</Link> <span className="text-xs text-muted-foreground">{short(p.team)} · {p.selected}%</span><div className="text-xs text-muted-foreground">{p.news || "—"}</div></div>
                  <span className={`num shrink-0 rounded px-2 py-0.5 text-xs font-bold ${p.status === "s" || p.status === "i" || p.chance === 0 ? "bg-destructive text-destructive-foreground" : "bg-warning text-primary-foreground"}`}>{p.status === "s" ? (lang === "ar" ? "موقوف" : "SUSP") : `${p.chance ?? 0}%`}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("chips")} action={<Button size="sm" onClick={() => chips.mutate()} disabled={chips.isPending}><Sparkles />{chips.isPending ? t("analyzing") : t("generate")}</Button>}>
            <div className="mb-3 flex flex-wrap gap-2 text-xs">
              {shape.map((g) => (
                <span key={g.event} className="num rounded border px-2 py-1">GW{g.event}{g.doubles.length ? ` · DGW ${g.doubles.length}` : ""}{g.blanks.length ? ` · BGW ${g.blanks.length}` : ""}</span>
              ))}
            </div>
            {chips.isError && <p className="text-sm text-destructive">{t("error")}</p>}
            {chips.data && (
              <div className="space-y-3">
                <p className="text-sm">{chips.data.overview}</p>
                {chips.data.plan.map((c, i) => (
                  <div key={i} className="rounded-lg border bg-secondary/40 p-3"><div className="font-semibold text-primary">{c.chip} · {c.gameweek}</div><p className="text-sm text-muted-foreground">{c.reason}</p></div>
                ))}
                <BulletList items={chips.data.tips} tone="accent" />
              </div>
            )}
          </Panel>
          <Panel title={t("differentials")}>
            <ul className="space-y-2 text-sm">
              {differentials.map((p) => (
                <li key={p.id} className="flex items-center justify-between">
                  <Link to="/players/$playerId" params={{ playerId: String(p.id) }} className="hover:text-primary">{p.name} <span className="text-xs text-muted-foreground">{short(p.team)} · {pos(p.pos)}</span></Link>
                  <span className="num text-xs text-muted-foreground">{p.selected}% · <span className="text-primary">{xp(p).toFixed(1)}</span></span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      <Panel title={t("fdr")} className="mt-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" dir="ltr">
            <tbody>
              {fdrRows.map(({ tm, list }) => (
                <tr key={tm.id} className="border-b last:border-0">
                  <td className="py-2 pe-4 font-semibold">{tm.short}</td>
                  {list.map((gw, i) => (
                    <td key={i} className="px-1 py-2">
                      <div className="flex gap-1">{gw.length ? gw.map((f, j) => <span key={j} className="flex items-center gap-1 text-xs"><Fdr v={f.d} /><span className="text-muted-foreground">{short(f.opp)}{f.home ? "" : "*"}</span></span>) : <span className="text-xs text-muted-foreground">—</span>}</div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}
