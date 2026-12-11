import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock } from "lucide-react";
import { LEAGUES } from "@/lib/leagues";
import { useI18n } from "@/lib/i18n";
import { PageHeader } from "@/components/feds/ui-bits";

export const Route = createFileRoute("/leagues/")({
  head: () => ({ meta: [{ title: "Leagues | FEDS" }, { name: "description", content: "LaLiga, Serie A, Bundesliga, Ligue 1 and Saudi Pro League: tables, fixtures and FEDS predictions." }] }),
  component: LeaguesIndex,
});

function LeaguesIndex() {
  const { t, lang } = useI18n();
  return (
    <>
      <PageHeader eyebrow="FEDS" title={t("leagues")} sub={t("leaguesSub")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LEAGUES.map((l) => (
          <Link key={l.id} to="/leagues/$league" params={{ league: l.slug }} className="group rounded-xl border bg-card p-5 transition-colors hover:bg-secondary">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">{l.country[lang]}</div>
                <div className="mt-1 font-display text-xl font-bold">{l.name[lang]}</div>
              </div>
              <ArrowUpRight className="size-5 text-primary" />
            </div>
          </Link>
        ))}
        <div className="rounded-xl border border-dashed bg-card/50 p-5" aria-disabled>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-muted-foreground">{t("egyptCountry")}</div>
              <div className="mt-1 font-display text-xl font-bold">{t("egyptLeague")}</div>
            </div>
            <Clock className="size-5 text-muted-foreground" />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{t("egyptSoon")}</p>
        </div>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">{t("leaguesSource")}</p>
    </>
  );
}
