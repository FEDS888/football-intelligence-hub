import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { accuracyQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";
import { PageHeader, Panel, Stat } from "@/components/feds/ui-bits";
import type { MatchAccuracyRow, PlayerAccuracyRow } from "@/lib/accuracy.functions";

export const Route = createFileRoute("/accuracy")({
  head: () => ({
    meta: [
      { title: "FEDS Accuracy — Logged Forecast Results" },
      { name: "description", content: "How accurate FEDS forecasts really are: every forecast logged before kickoff and compared with the actual result." },
      { property: "og:title", content: "FEDS Accuracy" },
      { property: "og:description", content: "Forecasts logged before kickoff, scored against real results." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(accuracyQuery),
  component: AccuracyPage,
});

// From the walk-forward backtest (docs/accuracy.md); reference only, NOT live results.
const BACKTEST = { hitRate: 0.521, fantasyMae: 1.5 };

const wavg = <T extends { [k in K]: number }, K extends string>(rows: (T & { weight: number })[], key: K) => {
  const total = rows.reduce((s, r) => s + r.weight, 0);
  return total ? rows.reduce((s, r) => s + r[key] * r.weight, 0) / total : 0;
};

function AccuracyPage() {
  const { t } = useI18n();
  const { data } = useSuspenseQuery(accuracyQuery);
  // Use the newest version of each model only, so a model change never mixes into old numbers.
  const latest = <T extends { model_version: string; season: string; event: number }>(rows: T[]) => {
    const version = [...rows].sort((a, b) => a.season.localeCompare(b.season) || a.event - b.event || a.model_version.localeCompare(b.model_version)).at(-1)?.model_version;
    return rows.filter((r) => r.model_version === version);
  };
  const m = latest<MatchAccuracyRow>(data.matches);
  const p = latest<PlayerAccuracyRow>(data.players);
  const mw = m.map((r) => ({ ...r, weight: r.matches }));
  const pw = p.map((r) => ({ ...r, weight: r.players }));
  const matchesTotal = m.reduce((s, r) => s + r.matches, 0);
  const playersTotal = p.reduce((s, r) => s + r.players, 0);
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

  return (
    <>
      <PageHeader eyebrow="Transparency" title={t("accuracy")} sub={t("accuracySub")} />
      {!data.ok && <p className="mb-6 text-sm text-destructive">{t("accNotReady")}</p>}
      <div className="space-y-6">
        <Panel title={t("accLive")}>
          {matchesTotal === 0 && playersTotal === 0 ? (
            <p className="text-sm text-muted-foreground">{t("accNone")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Stat label={t("accMatchesTracked")} value={matchesTotal} accent />
              <Stat label={t("accHitRate")} value={pct(wavg(mw, "accuracy"))} />
              <Stat label={t("accRps")} value={wavg(mw, "rps").toFixed(3)} />
              <Stat label={t("accLogLoss")} value={wavg(mw, "log_loss").toFixed(3)} />
              <Stat label={t("accPlayersTracked")} value={playersTotal.toLocaleString()} />
              <Stat label={t("accMae")} value={wavg(pw, "mae").toFixed(2)} />
            </div>
          )}
        </Panel>

        {m.length > 0 && (
          <Panel title={t("accByGw")}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b"><th className="p-2 text-start">{t("gameweek")}</th><th className="p-2">{t("accMatchesTracked")}</th><th className="p-2">{t("accHitRate")}</th><th className="p-2">RPS</th><th className="p-2">{t("accMae")}</th></tr>
                </thead>
                <tbody className="num text-center">
                  {m.map((r) => {
                    const pr = p.find((x) => x.season === r.season && x.event === r.event);
                    return (
                      <tr key={`${r.season}-${r.event}`} className="border-b last:border-0">
                        <td className="p-2 text-start">{r.event}</td><td className="p-2">{r.matches}</td><td className="p-2">{pct(r.accuracy)}</td>
                        <td className="p-2">{r.rps.toFixed(3)}</td><td className="p-2">{pr ? pr.mae.toFixed(2) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}

        <Panel title={t("accBacktest")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat label={t("accBtMatches")} value={pct(BACKTEST.hitRate)} />
            <Stat label={t("accBtPoints")} value={BACKTEST.fantasyMae.toFixed(2)} />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t("accBacktestNote")}</p>
        </Panel>
      </div>
    </>
  );
}
