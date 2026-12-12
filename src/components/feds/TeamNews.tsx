import { useI18n } from "@/lib/i18n";
import type { MatchContext, SideNews } from "@/lib/match-context";
import type { Team } from "@/lib/types";

/** One-line tag for match cards: official XI used, or how many usual starters are missing. */
export function TeamNewsTag({ c }: { c: MatchContext }) {
  const { t } = useI18n();
  const official = c.home.source === "official" || c.away.source === "official";
  const out = c.home.out.length + c.away.out.length;
  const doubt = c.home.doubtful.length + c.away.doubtful.length;
  if (official) return <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">✓ {t("newsOfficial")}</span>;
  if (!out && !doubt) return null;
  return (
    <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
      {t("newsAdjusted")}{out ? ` · ${out} ${t("newsOut")}` : ""}{doubt ? ` · ${doubt} ${t("newsDoubtful")}` : ""}
    </span>
  );
}

function Side({ team, n }: { team: Team; n: SideNews }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="mb-1 font-semibold">{team.name}{n.source === "official" ? <span className="ms-2 text-primary">✓ {t("newsOfficial")}</span> : null}</div>
      {!n.out.length && !n.doubtful.length ? <p className="text-muted-foreground">{t("newsNone")}</p> : (
        <ul className="space-y-0.5">
          {n.out.map((p) => <li key={p.id}>❌ {p.name}{n.source !== "official" && p.news ? <span className="text-muted-foreground"> — {p.news}</span> : null}</li>)}
          {n.doubtful.map((p) => <li key={p.id}>⚠️ {p.name} <span className="text-muted-foreground">({p.chance ?? 50}%{p.news ? ` — ${p.news}` : ""})</span></li>)}
        </ul>
      )}
    </div>
  );
}

/** Team-news panel for the match window: who is missing and how much the forecast moved because of it. */
export function TeamNewsPanel({ c, home, away }: { c: MatchContext; home: Team; away: Team }) {
  const { t } = useI18n();
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const changed = c.home.source !== "none" || c.away.source !== "none" || Math.abs(c.priceFactor - 1) > 0.01 || !!c.fatigue.home || !!c.fatigue.away;
  if (!changed) return null;
  return (
    <div className="mt-3 rounded-xl border bg-card/60 p-3 text-xs">
      <div className="mb-2 font-display text-sm font-bold">{t("newsTitle")}</div>
      <div className="grid gap-3 md:grid-cols-2"><Side team={home} n={c.home} /><Side team={away} n={c.away} /></div>
      <p className="num mt-2 text-muted-foreground" dir="ltr">
        {t("newsBefore")}: {pct(c.base.home)} / {pct(c.base.draw)} / {pct(c.base.away)} → {t("newsAfter")}: {pct(c.pred.home)} / {pct(c.pred.draw)} / {pct(c.pred.away)}
      </p>
      {Math.abs(c.priceFactor - 1) > 0.01 && (
        <p className="num mt-1 text-muted-foreground">
          {t("newsPrice")}: {c.priceFactor > 1 ? home.short : away.short} ×{Math.max(c.priceFactor, 1 / c.priceFactor).toFixed(2)} xG
        </p>
      )}
      {([[home, c.fatigue.home], [away, c.fatigue.away]] as const).map(([tm, n]) => n && (
        <p key={tm.id} className="mt-1 text-muted-foreground">
          🗓️ {tm.name}: {t(n.kind === "after" ? "euroAfter" : "euroBefore")} {t(n.match.comp === "ucl" ? "euroUcl" : n.match.comp === "uel" ? "euroUel" : "euroUecl")} ({n.days} {t("euroDays")})
        </p>
      ))}
      <p className="mt-1 text-muted-foreground">{t("newsExplain")}</p>
    </div>
  );
}
