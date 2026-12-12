import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { bootstrapQuery, fixturesQuery, officialLineupsQuery, euroScheduleQuery } from "@/lib/queries";
import { buildRatings } from "@/lib/predict";
import { newsContext, predictWithNews } from "@/lib/match-context";
import { TeamNewsTag } from "@/components/feds/TeamNews";
import { useI18n } from "@/lib/i18n";
import { Badge, PageHeader, ProbBar } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";
import { MatchDialog } from "@/components/feds/MatchDialog";
import type { Fixture } from "@/lib/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FEDS — Premier League Matches & Predictions" },
      { name: "description", content: "Every Premier League result and fixture with model-based win probabilities and likely scores." },
      { property: "og:title", content: "FEDS — Matches & Predictions" },
      { property: "og:description", content: "Every Premier League result and fixture with model-based win probabilities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: Matches,
});

function Matches() {
  const { t, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const current = b.events.find((e) => e.isCurrent)?.id ?? b.events.find((e) => e.isNext)?.id ?? 1;
  const [gw, setGw] = useState(current);
  const [open, setOpen] = useState<Fixture | null>(null);
  const model = useMemo(() => buildRatings(fx, b.teams), [fx, b.teams]);
  const { data: lineups } = useQuery(officialLineupsQuery);
  const { data: euro } = useQuery(euroScheduleQuery);
  const news = useMemo(() => newsContext(b, lineups, euro), [b, lineups, euro]);
  const predict = (f: Fixture) => predictWithNews(model, f, news);
  const team = (id: number) => b.teams.find((x) => x.id === id)!;
  const list = fx.filter((f) => f.event === gw).sort((a, c) => (a.kickoff ?? "").localeCompare(c.kickoff ?? ""));
  const fmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <PageHeader
        eyebrow="Football Elite Data Systems"
        title={<>{t("matches")} <span className="text-gradient-primary">& {t("prediction")}</span></>}
        sub={lang === "ar" ? "نتايج حية، إحصائيات كاملة، وتوقعات مبنية على نموذج إحصائي لكل ماتش في الدوري الإنجليزي." : "Live results, full stats and model-driven forecasts for every Premier League match."}
      />
      <div className="mb-6 flex items-center gap-3">
        <Button variant="outline" size="icon" disabled={gw <= 1} onClick={() => setGw(gw - 1)} aria-label="prev">
          <ChevronRight className="rtl:block ltr:hidden" /><ChevronLeft className="ltr:block rtl:hidden" />
        </Button>
        <div className="font-display text-xl font-bold">{t("gameweek")} <span className="num text-primary">{gw}</span></div>
        <Button variant="outline" size="icon" disabled={gw >= 38} onClick={() => setGw(gw + 1)} aria-label="next">
          <ChevronLeft className="rtl:block ltr:hidden" /><ChevronRight className="ltr:block rtl:hidden" />
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((f) => {
          const h = team(f.home), a = team(f.away);
          const c = predict(f);
          const p = c.pred;
          const live = f.started && !f.finished;
          return (
            <div key={f.id} role="button" tabIndex={0} aria-label={`${h.name} vs ${a.name}`} onClick={() => setOpen(f)} onKeyDown={(e) => e.key === "Enter" && setOpen(f)} className="cursor-pointer rounded-xl border bg-card p-4 transition-shadow hover:shadow-glow">
              <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{f.kickoff ? fmt.format(new Date(f.kickoff)) : "TBC"}</span>
                {f.finished ? <span>{t("ft")}</span> : live ? <span className="font-bold text-accent">● {t("live")} {f.minutes}'</span> : <TeamNewsTag c={c} />}
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3" dir="ltr">
                <Link to="/coach" search={{ team: h.id }} onClick={(e) => e.stopPropagation()} className="flex items-center gap-2 font-semibold"><Badge code={h.code} className="size-8" />{h.name}</Link>
                <div className="num rounded-md bg-secondary px-3 py-1 text-xl font-bold" dir="ltr">
                  {f.started ? `${f.hs ?? 0} - ${f.as ?? 0}` : "vs"}
                </div>
                <Link to="/coach" search={{ team: a.id }} onClick={(e) => e.stopPropagation()} className="flex items-center justify-end gap-2 text-end font-semibold">{a.name}<Badge code={a.code} className="size-8" /></Link>
              </div>
              <div className="mt-4 space-y-1.5">
                <ProbBar h={p.home} d={p.draw} a={p.away} />
                <div className="num flex justify-between text-xs text-muted-foreground" dir="ltr">
                  <span className="text-primary">{(p.home * 100).toFixed(0)}%</span>
                  <span>{t("draw")} {(p.draw * 100).toFixed(0)}% · {t("likelyScore")} {p.score[0]}-{p.score[1]} · xG {p.xgH.toFixed(1)}–{p.xgA.toFixed(1)}</span>
                  <span className="text-accent">{(p.away * 100).toFixed(0)}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">{t("clickMatch")}</p>
      <MatchDialog fixture={open} b={b} news={open ? predict(open) : null} pred={open ? predict(open).pred : null} onClose={() => setOpen(null)} />
    </>
  );
}
