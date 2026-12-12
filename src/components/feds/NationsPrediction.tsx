import { Check, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { pickOf, type Prediction } from "@/lib/nations-elo";
import type { Lineup, MatchEvent, MatchLike } from "@/lib/nations";
import { cn } from "@/lib/utils";

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Compact home / draw / away bar for match cards. */
export function PredictionBar({ p, match, compact = false }: { p: Prediction; match: MatchLike; compact?: boolean }) {
  const { t } = useI18n();
  const done = match.state === "post" && match.hs != null && match.as != null;
  const actual = done ? Math.sign(Number(match.hs) - Number(match.as)) : null;
  const hit = actual != null ? pickOf(p) === actual : null;
  return (
    <div className={cn("text-xs", compact ? "mt-3" : "")}>
      <div className="mb-1 flex items-center justify-between gap-2 text-muted-foreground">
        <span>{t("fedsPrediction")}{!done && <> · {t("likelyScore")} <span className="num text-foreground">{p.score[0]}–{p.score[1]}</span></>}</span>
        {hit != null && (
          <span className={cn("flex items-center gap-1", hit ? "text-primary" : "text-muted-foreground")}>
            {hit ? <Check className="size-3" /> : <X className="size-3" />}{hit ? t("predictionHit") : t("predictionMiss")}
          </span>
        )}
      </div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-secondary" dir="ltr" aria-hidden>
        <span className="bg-primary" style={{ width: pct(p.home) }} />
        <span className="bg-muted-foreground/40" style={{ width: pct(p.draw) }} />
        <span className="bg-accent" style={{ width: pct(p.away) }} />
      </div>
      <div className="num mt-1 flex justify-between" dir="ltr">
        <span className="text-primary">{pct(p.home)}</span>
        <span className="text-muted-foreground">{t("draw")} {pct(p.draw)}</span>
        <span className="text-accent">{pct(p.away)}</span>
      </div>
    </div>
  );
}

/** Prediction tab of the match dialog. */
export function PredictionPanel({ p, match, note }: { p: Prediction | undefined; match: MatchLike; note?: string }) {
  const { t } = useI18n();
  if (!p) return <p className="py-6 text-center text-sm text-muted-foreground">{t("unavailable")}</p>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3 text-center" dir="ltr">
        {[
          { label: match.home.name, v: p.home, cls: "text-primary" },
          { label: t("draw"), v: p.draw, cls: "text-muted-foreground" },
          { label: match.away.name, v: p.away, cls: "text-accent" },
        ].map((x) => (
          <div key={x.label} className="rounded-lg border bg-card p-4">
            <div className={cn("font-tech text-3xl font-black", x.cls)}>{pct(x.v)}</div>
            <div className="mt-1 truncate text-xs text-muted-foreground">{x.label}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-card p-4 text-center">
          <div className="text-xs text-muted-foreground">{t("likelyScore")}</div>
          <div className="num mt-1 text-2xl font-bold" dir="ltr">{p.score[0]} – {p.score[1]}</div>
        </div>
        <div className="rounded-lg border bg-card p-4 text-center">
          <div className="text-xs text-muted-foreground">{t("strengthRating")}</div>
          <div className="num mt-1 text-2xl font-bold" dir="ltr"><span className="text-primary">{p.homeRating}</span> · <span className="text-accent">{p.awayRating}</span></div>
        </div>
      </div>
      {p.top && (
        <div className="num flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground" dir="ltr">
          <span>{t("topScores")}: {p.top.map((s) => `${s.score[0]}-${s.score[1]} (${pct(s.p)})`).join(" · ")}</span>
          {p.over25 != null && <span>{t("over25")} {pct(p.over25)}</span>}
          {p.btts != null && <span>{t("btts")} {pct(p.btts)}</span>}
        </div>
      )}
      {match.state === "post" && <PredictionBar p={p} match={match} />}
      <p className="text-xs text-muted-foreground">{note ?? t("nationsModelNote")}</p>
    </div>
  );
}

export function MatchEvents({ events, match }: { events: MatchEvent[]; match: MatchLike }) {
  const { t } = useI18n();
  if (!events.length) return <p className="text-sm text-muted-foreground">{t("noMatchEvents")}</p>;
  const icon = (k: MatchEvent["kind"]) => (k === "yellow" ? <span className="inline-block h-3 w-2 rounded-[1px] bg-warning" /> : k === "red" ? <span className="inline-block h-3 w-2 rounded-[1px] bg-destructive" /> : "⚽");
  return (
    <ul className="space-y-2 text-sm">
      {events.map((e, i) => {
        const home = e.teamId === match.home.id;
        const tag = e.kind === "ownGoal" ? t("ownGoalTag") : e.kind === "penalty" ? t("penaltyTag") : e.assist ? `${t("assistTag")}: ${e.assist}` : null;
        return (
          <li key={i} className={cn("flex items-center gap-2", home ? "" : "flex-row-reverse text-end")} dir="ltr">
            <span className="num w-10 shrink-0 text-xs text-muted-foreground">{e.minute}</span>
            <span className="shrink-0">{icon(e.kind)}</span>
            <span className={cn("font-semibold", home ? "text-primary" : "text-accent")}>{e.player}</span>
            {tag && <span className="truncate text-xs text-muted-foreground">({tag})</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function Lineups({ lineups, match }: { lineups: Lineup[]; match: MatchLike }) {
  const { t } = useI18n();
  const sides = [match.home, match.away].map((team) => ({ team, l: lineups.find((x) => x.teamId === team.id) }));
  if (!sides.some((s) => s.l)) return <p className="py-6 text-center text-sm text-muted-foreground">{t("noLineups")}</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {sides.map(({ team, l }, i) => (
        <div key={team.id} className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className={cn("font-bold", i === 0 ? "text-primary" : "text-accent")}>{team.name}</h3>
            {l?.formation && <span className="num text-xs text-muted-foreground">{l.formation}</span>}
          </div>
          {!l ? <p className="text-sm text-muted-foreground">{t("noLineups")}</p> : (
            <>
              <div className="mb-1 text-xs uppercase tracking-widest text-muted-foreground">{t("startingXI")}</div>
              <ul className="mb-3 space-y-1 text-sm">
                {l.starters.map((p) => (
                  <li key={p.id || p.name} className="flex items-center gap-2" dir="ltr">
                    <span className="num w-6 text-xs text-muted-foreground">{p.jersey}</span>
                    <span className="flex-1 truncate">{p.name}</span>
                    {p.subbedOut && <span className="text-xs text-destructive">↓</span>}
                    <span className="w-10 text-end text-[10px] text-muted-foreground">{p.pos}</span>
                  </li>
                ))}
              </ul>
              {l.subs.length > 0 && (
                <>
                  <div className="mb-1 text-xs uppercase tracking-widest text-muted-foreground">{t("substitutes")}</div>
                  <ul className="space-y-1 text-sm text-muted-foreground">
                    {l.subs.map((p) => (
                      <li key={p.id || p.name} className="flex items-center gap-2" dir="ltr">
                        <span className="num w-6 text-xs">{p.jersey}</span>
                        <span className={cn("flex-1 truncate", p.subbedIn && "text-foreground")}>{p.name}</span>
                        {p.subbedIn && <span className="text-xs text-primary">↑</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
