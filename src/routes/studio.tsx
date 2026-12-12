import { createFileRoute } from "@tanstack/react-router";
import { useIsTeamMember } from "@/lib/team";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { bootstrapQuery, fixturesQuery } from "@/lib/queries";
import { buildInsights, type InsightKind } from "@/lib/insights";
import { useI18n, type DictKey } from "@/lib/i18n";
import { PageHeader, Panel } from "@/components/feds/ui-bits";
import { ClubBadge, PlayerKit } from "@/components/feds/Kit";
import { cardToPng, InsightShareCard, shareOrDownload, ShareImageButton } from "@/components/feds/ShareImage";
import type { Insight } from "@/lib/insights";

// Private page for the FEDS team: this gameweek's insights, to pick what goes on social media. Not in the public menu.
export const Route = createFileRoute("/studio")({
  head: () => ({ meta: [{ title: "Studio | FEDS" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: StudioGate,
});

function StudioGate() {
  const { t } = useI18n();
  const { isMember, loading } = useIsTeamMember();
  if (loading) return null;
  if (!isMember) return <><PageHeader eyebrow="FEDS" title={t("studio")} /><p className="text-sm text-muted-foreground">{t("studioTeamOnly")}</p></>;
  return <InsightsPage />;
}

const TAG: Record<InsightKind, DictKey> = {
  luckyTeam: "insLuckyTeam", unluckyTeam: "insUnluckyTeam", hotFinisher: "insHotFinisher", dueGoal: "insDueGoal",
  unluckyCreator: "insUnluckyCreator", defender: "insDefender", upset: "insUpset", xgInjustice: "insXgInjustice",
};

function InsightsPage() {
  const { t, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const { gw, insights } = useMemo(() => buildInsights(b, fx), [b, fx]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const card = (ins: Insight) => (
    <InsightShareCard tag={t(TAG[ins.kind])} value={ins.value} headline={ins.headline[lang]} detail={ins.detail[lang]}
      teamCode={ins.team?.code} short={ins.team?.short} player={ins.player} note={t("shareNote")} />
  );
  const toggle = (i: number) => setPicked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const downloadPicked = async () => {
    setBusy(true);
    try {
      const files: File[] = [];
      for (const i of [...picked].sort((a, b) => a - b)) {
        const ins = insights[i]!;
        files.push(new File([await cardToPng(card(ins))], `FEDS-${i + 1}-${ins.kind}${gw ? `-GW${gw}` : ""}.png`, { type: "image/png" }));
      }
      await shareOrDownload(files);
    } catch (e) {
      console.error("[studio] download failed", e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow={gw ? `${t("studio")} · ${t("gameweek")} ${gw}` : t("studio")} title={t("insights")} sub={t("insightsSub")} />
      <p className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">{t("studioNote")}</p>
      {insights.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPicked(picked.size === insights.length ? new Set() : new Set(insights.map((_, i) => i)))}>
            {picked.size === insights.length ? t("studioClear") : t("studioSelectAll")}
          </Button>
          <Button size="sm" disabled={picked.size === 0 || busy} onClick={() => void downloadPicked()}>
            <Download />{busy ? t("shareMaking") : `${t("studioDownload")} (${picked.size})`}
          </Button>
        </div>
      )}
      {insights.length === 0 && <p className="text-sm text-muted-foreground">{t("insightsEmpty")}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {insights.map((ins, i) => (
          <Panel key={`${ins.kind}-${i}`} className={picked.has(i) ? "ring-2 ring-primary" : ""}>
            <div className="flex items-start gap-4">
              <Checkbox checked={picked.has(i)} onCheckedChange={() => toggle(i)} aria-label={t("studioPick")} className="mt-1" />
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
              <ShareImageButton fileName={`FEDS-insight-${ins.kind}${gw ? `-GW${gw}` : ""}`} card={() => card(ins)} />
            </div>
          </Panel>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">{t("insightsMethod")}</p>
    </>
  );
}
