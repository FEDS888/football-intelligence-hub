import { useQuery } from "@tanstack/react-query";
import { Lock, MapPin, Trophy } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useI18n, type DictKey } from "@/lib/i18n";
import { nationsMatchQuery } from "@/lib/nations.queries";
import type { NationsMatch } from "@/lib/nations";
import type { Prediction } from "@/lib/nations-elo";
import { Lineups, MatchEvents, PredictionPanel } from "@/components/feds/NationsPrediction";
import { MatchShareCard, ShareImageButton } from "@/components/feds/ShareImage";

export const METRICS: { name: string; key: DictKey; percent?: boolean }[] = [
  { name: "possessionPct", key: "possession", percent: true },
  { name: "totalShots", key: "totalShots" },
  { name: "shotsOnTarget", key: "shotsOnTarget" },
  { name: "accuratePasses", key: "accuratePasses" },
  { name: "totalPasses", key: "totalPasses" },
  { name: "foulsCommitted", key: "fouls" },
  { name: "wonCorners", key: "corners" },
  { name: "saves", key: "evSaves" },
  { name: "totalTackles", key: "tackles" },
  { name: "interceptions", key: "interceptions" },
  { name: "yellowCards", key: "evYellow" },
  { name: "redCards", key: "evRed" },
];

function MissingMetric({ metric }: { metric: DictKey }) {
  const { t } = useI18n();
  return <div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-lg border bg-card p-4 text-center">
    <Lock className="size-4 text-muted-foreground" /><h3 className="text-sm font-semibold">{t(metric)}</h3>
    <span className="text-xs text-muted-foreground">{t("unavailable")}</span>
  </div>;
}

export function NationsMatchDialog({ match, prediction, onClose }: { match: NationsMatch; prediction?: Prediction | undefined; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { data, isFetching } = useQuery({ ...nationsMatchQuery(match.id), enabled: match.state !== "pre" });
  const values = (id: string, name: string, side: "home" | "away") => {
    const expanded = data?.teams.find((x) => x.id === id)?.stats.find((s) => s.name === name);
    return expanded?.value ?? match.stats[side].find((s) => s.name === name)?.value ?? null;
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[90vh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto bg-background/95 p-4 backdrop-blur-xl sm:p-6" dir={lang === "ar" ? "rtl" : "ltr"}>
      <DialogTitle className="sr-only">{match.home.name} vs {match.away.name}</DialogTitle>
      <DialogDescription className="sr-only">{t("nationsLeague")} · {t("teamStats")}</DialogDescription>
      <div className="border-b pb-5 pt-2">
        <div className="mb-5 flex items-center justify-center gap-2 text-xs text-muted-foreground"><Trophy aria-hidden className="size-5 text-primary" />{t("nationsLeague")} · {t(match.stage)}{match.group ? ` · ${t("groupLabel")} ${match.group.replace("Group ", "")}` : ""}</div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center" dir="ltr">
          <div><div className="mb-2 font-tech text-xs text-primary">{match.home.short}</div><h2 className="break-words text-lg font-bold text-primary sm:text-2xl">{match.home.name}</h2></div>
          <div><div className="font-tech text-2xl font-black glow-text sm:text-4xl">{match.state === "pre" ? "VS" : `${match.hs ?? "–"} : ${match.as ?? "–"}`}</div><div className="mt-2 text-xs text-muted-foreground">{match.state === "post" ? t("ft") : match.state === "in" ? t("live") : new Date(match.date).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}</div></div>
          <div><div className="mb-2 font-tech text-xs text-accent">{match.away.short}</div><h2 className="break-words text-lg font-bold text-accent sm:text-2xl">{match.away.name}</h2></div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{new Date(match.date).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" })}</span><span className="flex items-center gap-1"><MapPin className="size-3" />{match.stadium ?? t("stadiumUnknown")}</span></div>
        {prediction && (
          <div className="mt-4 flex justify-center">
            <ShareImageButton fileName={`FEDS-${match.home.short}-${match.away.short}`} card={() => (
              <MatchShareCard
                m={{
                  competition: `UEFA Nations League · ${t(match.stage)}`,
                  when: new Date(match.date).toLocaleString(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
                  home: { name: match.home.name, short: match.home.short },
                  away: { name: match.away.name, short: match.away.short },
                  score: match.state === "post" && match.hs != null && match.as != null ? [Number(match.hs), Number(match.as)] : null,
                  pred: prediction,
                }}
                labels={{ prediction: t("fedsPrediction"), draw: t("draw"), likely: t("likelyScore"), hit: t("predictionHit"), miss: t("predictionMiss"), note: t("shareNote") }}
              />
            )} />
          </div>
        )}
      </div>
      <Tabs defaultValue={match.state === "pre" ? "prediction" : "stats"} dir={lang === "ar" ? "rtl" : "ltr"}>
        <TabsList className="mb-4 h-auto w-full flex-wrap justify-start gap-1 bg-transparent">
          <TabsTrigger value="stats">{t("tabStats")}</TabsTrigger>
          <TabsTrigger value="prediction">{t("prediction")}</TabsTrigger>
          <TabsTrigger value="lineups">{t("tabLineups")}</TabsTrigger>
          <TabsTrigger value="heatmaps">{t("heatmaps")}</TabsTrigger>
          <TabsTrigger value="matchups">{t("oneVsOne")}</TabsTrigger>
        </TabsList>
        <TabsContent value="stats">
          {match.state === "pre" ? <p className="py-6 text-center text-sm text-muted-foreground">{t("notStarted")}</p> : <>
            {isFetching && <p role="status" className="mb-3 text-sm text-muted-foreground">{t("statsLoading")}</p>}
            {data?.error && <p role="alert" className="mb-3 text-sm text-warning">{t("feedError")}</p>}
            {data && !data.error && <div className="mb-4 rounded-lg border bg-card p-4"><h3 className="mb-3 text-xs text-muted-foreground">{t("goalsAndCards")}</h3><MatchEvents events={data.events} match={match} /></div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {METRICS.map(({ name, key, percent }) => {
                const h = values(match.home.id, name, "home"), a = values(match.away.id, name, "away");
                const format = (v: number | null) => v === null ? "—" : `${v}${percent ? "%" : ""}`;
                return <div key={name} className="rounded-lg border bg-card p-4">
                  <h3 className="mb-3 text-center text-xs text-muted-foreground">{t(key)}</h3>
                  <div className="flex items-center justify-between font-tech text-xl" dir="ltr"><span className="text-primary">{format(h)}</span><span className="text-accent">{format(a)}</span></div>
                  {h !== null && a !== null ? <div className="mt-3 flex h-1.5 gap-1" dir="ltr"><progress aria-label={`${match.home.name} ${t(key)}`} className="nations-progress flex-1" value={h} max={h + a || 1} /><progress aria-label={`${match.away.name} ${t(key)}`} className="nations-progress nations-progress-away flex-1" value={a} max={h + a || 1} /></div> : <p className="mt-3 text-center text-xs text-muted-foreground">{t("unavailable")}</p>}
                </div>;
              })}
              <MissingMetric metric="xg" /><MissingMetric metric="threatIndex" />
            </div>
          </>}
          <p className="mt-4 text-xs text-muted-foreground">{t("internationalDataNote")}</p>
        </TabsContent>
        <TabsContent value="prediction"><PredictionPanel p={prediction} match={match} /></TabsContent>
        <TabsContent value="lineups">{match.state === "pre" ? <p className="py-6 text-center text-sm text-muted-foreground">{t("noLineups")}</p> : isFetching && !data ? <p role="status" className="text-sm text-muted-foreground">{t("statsLoading")}</p> : <Lineups lineups={data?.lineups ?? []} match={match} />}</TabsContent>
        <TabsContent value="heatmaps"><MissingMetric metric="heatmaps" /><p className="mt-3 text-center text-xs text-muted-foreground">{t("internationalUnavailable")}</p></TabsContent>
        <TabsContent value="matchups"><MissingMetric metric="oneVsOne" /><p className="mt-3 text-center text-xs text-muted-foreground">{t("internationalUnavailable")}</p></TabsContent>
      </Tabs>
      <p className="border-t pt-3 text-xs text-muted-foreground">{t("nationsSource")}</p>
    </DialogContent>
  </Dialog>;
}