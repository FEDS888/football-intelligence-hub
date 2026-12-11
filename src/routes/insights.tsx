import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { bootstrapQuery, fixturesQuery } from "@/lib/queries";
import { buildInsights, type InsightKind } from "@/lib/insights";
import { useI18n, type DictKey } from "@/lib/i18n";
import { PageHeader, Panel } from "@/components/feds/ui-bits";
import { ClubBadge, PlayerKit } from "@/components/feds/Kit";
import { InsightShareCard, ShareImageButton } from "@/components/feds/ShareImage";

export const Route = createFileRoute("/insights")({
  head: () => ({ meta: [{ title: "Insights of the gameweek | FEDS" }, { name: "description", content: "Surprising Premier League facts from the data: lucky and unlucky teams, finishers, creators and upsets." }] }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: InsightsPage,
});

const TAG: Record<InsightKind, DictKey> = {
  luckyTeam: "insLuckyTeam", unluckyTeam: "insUnluckyTeam", hotFinisher: "insHotFinisher", dueGoal: "insDueGoal",
  unluckyCreator: "insUnluckyCreator", defender: "insDefender", upset: "insUpset", xgInjustice: "insXgInjustice",
};

function InsightsPage() {
  const { t, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const { gw, insights } = useMemo(() => buildInsights(b, fx), [b, fx]);

  return (
    <>
      <PageHeader eyebrow={gw ? `${t("gameweek")} ${gw}` : "FEDS"} title={t("insights")} sub={t("insightsSub")} />
      {insights.length === 0 && <p className="text-sm text-muted-foreground">{t("insightsEmpty")}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {insights.map((ins, i) => (
          <Panel key={`${ins.kind}-${i}`}>
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                {ins.player ? <PlayerKit teamCode={ins.team?.code} short={ins.team?.short} goalkeeper={ins.player.pos === 1} className="size-16" /> : <ClubBadge teamCode={ins.team?.code} short={ins.team?.short} className="size-16" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-widest text-primary">{t(TAG[ins.kind])}</div>
                <div className="mt-1 font-display text-lg font-bold">{ins.headline[lang]}</div>
                <p className="mt-2 text-sm text-muted-foreground">{ins.detail[lang]}</p>
              </div>
              <div className="num shrink-0 text-2xl font-black text-primary" dir="ltr">{ins.value}</div>
            </div>
            <div className="mt-4 flex justify-end">
              <ShareImageButton fileName={`FEDS-insight-${ins.kind}${gw ? `-GW${gw}` : ""}`} card={() => (
                <InsightShareCard tag={t(TAG[ins.kind])} value={ins.value} headline={ins.headline[lang]} detail={ins.detail[lang]}
                  teamCode={ins.team?.code} short={ins.team?.short} player={ins.player} note={t("shareNote")} />
              )} />
            </div>
          </Panel>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">{t("insightsMethod")}</p>
    </>
  );
}
