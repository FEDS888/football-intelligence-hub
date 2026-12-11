import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin, RefreshCw } from "lucide-react";
import { defaultWeek, leagueBySlug, weekOf, type LeagueMatch } from "@/lib/leagues";
import { leagueQuery } from "@/lib/leagues.queries";
import { useI18n, type DictKey } from "@/lib/i18n";
import { PageHeader, Panel } from "@/components/feds/ui-bits";
import { PredictionBar } from "@/components/feds/NationsPrediction";
import { LeagueMatchDialog } from "@/components/feds/LeagueMatchDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/leagues/$league")({
  loader: ({ context, params }) => {
    const info = leagueBySlug(params.league);
    if (!info) throw notFound();
    return context.queryClient.ensureQueryData(leagueQuery(info.id));
  },
  head: ({ params }) => {
    const info = leagueBySlug(params.league);
    return { meta: [{ title: `${info?.name.en ?? "League"} | FEDS` }, { name: "description", content: `${info?.name.en ?? ""} table, fixtures, results and FEDS predictions.` }] };
  },
  component: LeaguePage,
});

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function LeaguePage() {
  const { t, lang } = useI18n();
  const { league: slug } = Route.useParams();
  const info = leagueBySlug(slug)!;
  const { data, refetch, isFetching } = useSuspenseQuery(leagueQuery(info.id));
  const predictions = useMemo(() => new Map(data.predictions.map((p) => [p.id, p])), [data.predictions]);
  const weeks = useMemo(() => [...new Set(data.matches.map((m) => weekOf(m.date)))].sort(), [data.matches]);
  const [week, setWeek] = useState<string | null>(() => defaultWeek(data.matches));
  const [match, setMatch] = useState<LeagueMatch | null>(null);
  const shown = data.matches.filter((m) => weekOf(m.date) === week);
  const at = week ? weeks.indexOf(week) : -1;
  const fmt = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const name = info.name[lang];

  return (
    <>
      <PageHeader eyebrow={info.country[lang]} title={name} sub={`${data.season}/${String((data.season + 1) % 100).padStart(2, "0")} · ${t("leaguesSource")}`} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/leagues" className="text-sm text-primary hover:underline">{t("allLeagues")}</Link>
        <Button variant="outline" size="icon" aria-label={t("refreshData")} disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""} /></Button>
      </div>
      {data.backtest.n > 0 && <p className="mb-4 text-xs text-muted-foreground">{t("nationsAccuracy").replace("{pct}", String(Math.round((data.backtest.correct / data.backtest.n) * 100))).replace("{correct}", String(data.backtest.correct)).replace("{n}", String(data.backtest.n))}</p>}
      {data.errors.length > 0 && <p role="alert" className="mb-5 border-s-2 border-warning bg-warning/10 p-3 text-sm text-warning">{t("feedError")}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <Panel title={t("table")}>
          {data.table.length === 0 ? <p className="text-sm text-muted-foreground">{t("noStandings")}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-xs text-muted-foreground"><tr>
                  {(["team", "played", "won", "drawn", "lost", "gd", "pts"] as DictKey[]).map((key, i) => <th key={key} className={cn("px-2 py-2 font-medium", i === 0 ? "w-full text-start" : "text-center")}>{t(key)}</th>)}
                </tr></thead>
                <tbody>{data.table.map((r) => (
                  <tr key={r.team.id} className="border-t border-border/60">
                    <td className="px-2 py-2"><div className="flex items-center gap-2"><span className="num w-5 text-xs text-muted-foreground">{r.rank}</span><span className="whitespace-nowrap font-semibold">{r.team.name}</span></div></td>
                    {[r.played, r.won, r.drawn, r.lost, r.gd].map((v, i) => <td key={i} className="num px-2 py-2 text-center text-muted-foreground">{i === 4 && v > 0 ? `+${v}` : v}</td>)}
                    <td className="num px-2 py-2 text-center font-bold">{r.points}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>

        <section aria-label={t("matches")}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button variant="outline" size="icon" aria-label={t("prevWeek")} disabled={at <= 0} onClick={() => setWeek(weeks[at - 1] ?? week)}>{lang === "ar" ? <ChevronRight /> : <ChevronLeft />}</Button>
            <div className="text-center text-sm font-semibold">{week ? `${new Date(`${week}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short" })} – ${new Date(`${addDays(week, 6)}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short" })}` : "—"}</div>
            <Button variant="outline" size="icon" aria-label={t("nextWeek")} disabled={at < 0 || at >= weeks.length - 1} onClick={() => setWeek(weeks[at + 1] ?? week)}>{lang === "ar" ? <ChevronLeft /> : <ChevronRight />}</Button>
          </div>
          <div className="space-y-3">
            {shown.map((m) => (
              <Button key={m.id} variant="ghost" onClick={() => setMatch(m)} aria-label={`${m.home.name} vs ${m.away.name}`} className="block h-auto w-full whitespace-normal rounded-lg border bg-card p-4 text-start hover:bg-secondary">
                <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span>{fmt.format(new Date(m.date))}</span><span className={m.state === "in" ? "text-primary" : ""}>{m.state === "post" ? t("ft") : m.state === "in" ? `● ${t("live")}` : ""}</span></div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3" dir="ltr">
                  <span className="min-w-0 font-bold">{m.home.name}</span>
                  <span className="num rounded-md bg-secondary px-3 py-2 text-xl font-bold">{m.state === "pre" ? "VS" : `${m.hs ?? "–"} – ${m.as ?? "–"}`}</span>
                  <span className="min-w-0 text-end font-bold">{m.away.name}</span>
                </div>
                {predictions.get(m.id) && <PredictionBar p={predictions.get(m.id)!} match={m} compact />}
                <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground"><span className="flex items-center gap-1"><MapPin className="size-3 shrink-0" />{m.stadium ?? t("stadiumUnknown")}</span><ArrowUpRight className="size-4 text-primary" /></div>
              </Button>
            ))}
            {shown.length === 0 && <p className="border-y py-10 text-center text-sm text-muted-foreground">{t("noTournamentMatches")}</p>}
          </div>
        </section>
      </div>
      <p className="mt-5 text-xs text-muted-foreground">{t("updatedAt")} · {new Date(data.fetchedAt).toLocaleString(lang)}</p>
      {match && <LeagueMatchDialog key={match.id} league={info.id} leagueName={name} match={match} prediction={predictions.get(match.id)} onClose={() => setMatch(null)} />}
    </>
  );
}
