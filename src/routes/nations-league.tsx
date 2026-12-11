import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUpRight, MapPin, RefreshCw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NationsMatchDialog } from "@/components/feds/NationsMatchDialog";
import { nationsPredictionsQuery, nationsQuery } from "@/lib/nations.queries";
import { PredictionBar } from "@/components/feds/NationsPrediction";
import { filterMatches, type NationsLeague, type NationsStage, type NationsMatch, type NationsZone } from "@/lib/nations";
import { useI18n, type DictKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import tournamentLogo from "@/assets/nations-league.png.asset.json";

export const Route = createFileRoute("/nations-league")({
  head: () => ({ meta: [
    { title: "UEFA Nations League — FEDS Tournament Centre" },
    { name: "description", content: "UEFA Nations League group standings, international fixtures, results and available match statistics across Leagues A, B, C and D." },
    { property: "og:title", content: "UEFA Nations League — FEDS" },
    { property: "og:description", content: "Follow Nations League standings, matches and international team statistics in FEDS." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  validateSearch: (search: Record<string, unknown>): { season: number } => ({ season: Number(search["season"]) === 2024 ? 2024 : 2026 }),
  loaderDeps: ({ search }) => ({ season: search.season }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(nationsQuery(deps.season)),
  component: NationsTournament,
});

const LEAGUES: NationsLeague[] = ["A", "B", "C", "D"];
const STAGES: NationsStage[] = ["groups", "quarters", "playoffs", "semis", "third", "final"];
const ZONES: Exclude<NationsZone, null>[] = ["qualification", "promotion", "promotionPlayoff", "relegationPlayoff", "relegation", "relegationRisk"];
const zoneColor = (zone: NationsZone) => zone === "promotion" ? "bg-success shadow-glow" : zone === "qualification" ? "bg-accent shadow-qualification" : zone === "promotionPlayoff" ? "bg-success/50" : zone === "relegation" ? "bg-destructive shadow-relegation" : zone === "relegationPlayoff" || zone === "relegationRisk" ? "bg-warning" : "bg-transparent";

function NationsTournament() {
  const { t, lang } = useI18n();
  const { season } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, refetch, isFetching } = useSuspenseQuery(nationsQuery(season));
  const [league, setLeague] = useState<NationsLeague>("A");
  const [stage, setStage] = useState<NationsStage>("groups");
  const [date, setDate] = useState("all");
  const [match, setMatch] = useState<NationsMatch | null>(null);
  const { data: model } = useQuery(nationsPredictionsQuery(season));
  const predictions = new Map((model?.predictions ?? []).map((p) => [p.id, p]));
  const groups = data.groups.filter((g) => g.league === league);
  const stageMatches = filterMatches(data.matches, league, stage);
  const dates = [...new Set(stageMatches.map((m) => m.date.slice(0, 10)))];
  const matches = filterMatches(data.matches, league, stage, date);
  const zones = ZONES.filter((zone) => groups.some((g) => g.rows.some((r) => r.zone === zone)));
  const fmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return <>
    <header className="mb-7 border-b pb-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <img src={tournamentLogo.url} alt={t("nationsLeague")} className="size-16 shrink-0 object-contain sm:size-24" />
          <div className="min-w-0"><p className="mb-2 font-tech text-xs text-accent">UEFA · {season}/{String(season + 1).slice(2)}</p><h1 className="text-2xl font-extrabold sm:text-4xl">{t("nationsLeague")}</h1><p className="mt-2 text-xs text-muted-foreground">{t("nationsSource")}</p></div>
        </div>
        <Button variant="outline" size="icon" aria-label={t("refreshData")} title={t("refreshData")} disabled={isFetching} onClick={() => refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""} /></Button>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1"><p className="mb-2 text-xs text-muted-foreground">{t("leagueLabel")}</p><Tabs value={league} onValueChange={(value) => { const next = LEAGUES.find((l) => l === value); if (next) setLeague(next); setDate("all"); }} dir={lang === "ar" ? "rtl" : "ltr"}><TabsList className="h-10 w-full max-w-md justify-start gap-1 border bg-card p-1">{LEAGUES.map((l) => <TabsTrigger key={l} value={l} className="flex-1 data-[state=active]:bg-primary/15 data-[state=active]:text-primary">{t("leagueLabel")} {l}</TabsTrigger>)}</TabsList></Tabs></div>
        <div className="w-32"><label className="mb-2 block text-xs text-muted-foreground" htmlFor="nations-season">{t("seasonLabel")}</label><Select value={String(season)} onValueChange={(value) => { setDate("all"); setMatch(null); navigate({ search: { season: Number(value) } }); }}><SelectTrigger id="nations-season"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="2026">2026/27</SelectItem><SelectItem value="2024">2024/25</SelectItem></SelectContent></Select></div>
        <div className="w-48"><label className="mb-2 block text-xs text-muted-foreground" htmlFor="nations-stage">{t("stageLabel")}</label><Select value={stage} onValueChange={(value) => { const next = STAGES.find((s) => s === value); if (next) setStage(next); setDate("all"); }}><SelectTrigger id="nations-stage"><SelectValue /></SelectTrigger><SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s}>{t(s)}</SelectItem>)}</SelectContent></Select></div>
      </div>
    </header>
    {model && model.backtest.n > 0 && <p className="mb-5 text-xs text-muted-foreground">{t("nationsAccuracy").replace("{pct}", String(Math.round((model.backtest.correct / model.backtest.n) * 100))).replace("{correct}", String(model.backtest.correct)).replace("{n}", String(model.backtest.n))}</p>}
    {data.errors.length > 0 && <p role="alert" className="mb-5 border-s-2 border-warning bg-warning/10 p-3 text-sm text-warning">{t("feedError")}</p>}
    {stage === "groups" && <section className="mb-10" aria-label={t("groupStandings")}>
      <div className="mb-4 flex items-center gap-2"><Trophy className="size-4 text-primary" /><h2 className="text-xl font-bold">{t("groupStandings")}</h2></div>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => <div key={g.id} className="overflow-hidden rounded-lg glass">
          <div className="flex items-center justify-between border-b px-4 py-3"><h3 className="font-bold">{t("groupLabel")} <span className="font-tech text-primary">{g.name.replace("Group ", "")}</span></h3><span className="text-xs text-muted-foreground">{t("leagueLabel")} {g.league}</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-start text-sm"><thead className="text-xs text-muted-foreground"><tr>{["team", "played", "won", "drawn", "lost", "gd", "pts"].map((key, i) => <th key={key} className={cn("px-2 py-3 font-medium", i === 0 ? "w-full min-w-36 px-4 text-start" : "text-center")}>{t(key as DictKey)}</th>)}</tr></thead><tbody>{g.rows.map((r) => <tr key={r.team.id} className="border-t border-border/60"><td className="px-4 py-3"><div className="flex items-center gap-2"><span title={r.zone ? t(r.zone) : undefined} className={cn("h-6 w-1 shrink-0 rounded-sm", zoneColor(r.zone))} /><span className="num w-3 text-xs text-muted-foreground">{r.rank}</span><span className="whitespace-nowrap font-semibold">{r.team.name}</span></div></td>{[r.played, r.won, r.drawn, r.lost, r.gd].map((v, i) => <td key={i} className="num px-2 py-3 text-center text-muted-foreground">{i === 4 && v > 0 ? `+${v}` : v}</td>)}<td className="num px-3 py-3 text-center font-bold text-foreground">{r.points}</td></tr>)}</tbody></table></div>
        </div>)}
      </div>
      {groups.length === 0 && <p className="py-6 text-sm text-muted-foreground">{t("noStandings")}</p>}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">{zones.map((zone) => <span key={zone} className="flex items-center gap-2"><span className={cn("size-2 rounded-sm", zoneColor(zone))} />{t(zone)}</span>)}</div>
      {groups.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{t("zoneNote")}</p>}
    </section>}
    <section aria-label={t("tournamentMatches")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("tournamentMatches")} <span className="num ms-2 text-sm text-muted-foreground">{matches.length}</span></h2><Select value={date} onValueChange={setDate}><SelectTrigger aria-label={t("matchdayLabel")} className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("all")}</SelectItem>{dates.map((d) => <SelectItem key={d} value={d}>{new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" })}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid gap-3 md:grid-cols-2">{matches.map((m) => <Button key={m.id} variant="ghost" onClick={() => setMatch(m)} aria-label={`${m.home.name} vs ${m.away.name}`} className="block h-auto w-full whitespace-normal rounded-lg border bg-card p-4 text-start hover:bg-secondary">
        <div className="mb-4 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="flex items-center gap-2"><img src={tournamentLogo.url} alt="" className="size-6 object-contain" />{t(m.stage)}{m.group ? ` · ${m.group.replace("Group ", "")}` : ""}</span><span className={m.state === "in" ? "text-primary" : ""}>{m.state === "post" ? t("ft") : m.state === "in" ? `● ${t("live")}` : fmt.format(new Date(m.date))}</span></div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3" dir="ltr"><span className="min-w-0 font-bold"><span className="mb-1 block font-tech text-[10px] text-primary">{m.home.short}</span>{m.home.name}</span><span className="num rounded-md bg-secondary px-3 py-2 text-2xl font-bold">{m.state === "pre" ? "VS" : `${m.hs ?? "–"} – ${m.as ?? "–"}`}</span><span className="min-w-0 text-end font-bold"><span className="mb-1 block font-tech text-[10px] text-accent">{m.away.short}</span>{m.away.name}</span></div>
        {predictions.get(m.id) && <PredictionBar p={predictions.get(m.id)!} match={m} compact />}
        <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground"><span className="flex items-center gap-1"><MapPin className="size-3 shrink-0" />{m.stadium ?? t("stadiumUnknown")}</span><ArrowUpRight className="size-4 shrink-0 text-primary" /></div>
      </Button>)}</div>
      {matches.length === 0 && <p className="border-y py-12 text-center text-sm text-muted-foreground">{t("noTournamentMatches")}</p>}
    </section>
    <p className="mt-5 text-xs text-muted-foreground">{t("updatedAt")} · {new Date(data.fetchedAt).toLocaleString(lang)}</p>
    {match && <NationsMatchDialog key={match.id} match={match} prediction={predictions.get(match.id)} onClose={() => setMatch(null)} />}
  </>;
}