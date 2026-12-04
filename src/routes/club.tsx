import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Briefcase, UserSearch } from "lucide-react";
import { bootstrapQuery } from "@/lib/queries";
import { recommendCoach, recruitPlayers } from "@/lib/ai.functions";
import { useI18n } from "@/lib/i18n";
import { POS_NAME, squadNeeds, TRAITS } from "@/lib/needs";
import { PageHeader, Panel } from "@/components/feds/ui-bits";
import { TeamSelect } from "@/components/feds/TeamSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/club")({
  head: () => ({
    meta: [
      { title: "Club Office — Recruitment & Coach Search | FEDS" },
      { name: "description", content: "Transfer targets and head-coach recommendations matched to club DNA, coach style, personality and budget." },
      { property: "og:title", content: "Club Office — FEDS" },
      { property: "og:description", content: "AI recruitment matched to club DNA and budget." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(bootstrapQuery),
  component: ClubPage,
});

function FitBar({ v }: { v: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" dir="ltr"><div className="h-full bg-gradient-primary" style={{ width: `${v}%` }} /></div>
      <span className="num text-sm font-bold text-primary">{v}</span>
    </div>
  );
}

function ClubPage() {
  const { t, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const [teamId, setTeamId] = useState<number>();
  const [budget, setBudget] = useState(60);
  const [needs, setNeeds] = useState("");
  const [dna, setDna] = useState("");
  const rp = useServerFn(recruitPlayers);
  const rc = useServerFn(recommendCoach);
  const needsList = useMemo(() => (teamId ? squadNeeds(b.players, teamId).slice(0, 2) : []), [b.players, teamId]);
  const input = () => ({ teamId: teamId!, budget, needs, dna, lang });
  const players = useMutation({ mutationFn: () => rp({ data: input() }) });
  const coaches = useMutation({ mutationFn: () => rc({ data: input() }) });

  return (
    <>
      <PageHeader eyebrow="Layer 3 · Board" title={t("club")}
        sub={lang === "ar" ? "نقترح على الإدارة اللاعبين والمدربين المناسبين حسب طريقة لعب المدرب، DNA النادي، شخصية اللاعب والميزانية." : "Players and coaches matched to the coach's system, club DNA, personality and finances."} />
      <Panel className="mb-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2"><Label>{t("team")}</Label><TeamSelect teams={b.teams} value={teamId} onChange={setTeamId} placeholder={t("pickTeam")} /></div>
          <div className="space-y-2"><Label>{t("budget")}</Label><Input type="number" min={0} max={1000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-40" /></div>
          <div className="space-y-2"><Label>{t("clubDna")}</Label><Textarea value={dna} onChange={(e) => setDna(e.target.value)} maxLength={500} placeholder={lang === "ar" ? "مثال: ضغط عالي، استحواذ، الاعتماد على الشباب…" : "e.g. high press, possession, youth development…"} /></div>
          <div className="space-y-2"><Label>{t("needs")}</Label><Textarea value={needs} onChange={(e) => setNeeds(e.target.value)} maxLength={500} placeholder={lang === "ar" ? "مثال: ظهير أيسر سريع، مهاجم صريح" : "e.g. fast left back, a #9"} /></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button disabled={!teamId || players.isPending} onClick={() => players.mutate()}><UserSearch />{players.isPending ? t("analyzing") : t("suggestPlayers")}</Button>
          <Button variant="outline" disabled={!teamId || coaches.isPending} onClick={() => coaches.mutate()}><Briefcase />{coaches.isPending ? t("analyzing") : t("suggestCoach")}</Button>
        </div>
      </Panel>


      {needsList.length > 0 && (
        <Panel title={lang === "ar" ? "المراكز اللي محتاجها الفريق" : "Positions this club needs"} className="mb-6">
          <p className="mb-4 text-xs text-muted-foreground">
            {lang === "ar" ? "محسوبة من بيانات الفريق: جودة المركز مقارنة بباقي الدوري، عدد اللاعبين الأساسيين، والمصابين." : "Computed from squad data: position quality vs the league, number of regular players, and injuries."}
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {needsList.map((n) => (
              <div key={n.pos} className="rounded-xl border bg-secondary/30 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-lg font-bold">{POS_NAME[n.pos][lang]}</div>
                  <span className="num text-xs text-muted-foreground" dir="ltr">{n.regulars}/{n.slots} {lang === "ar" ? "أساسيين" : "regulars"}{n.unavailable > 0 ? ` · ${n.unavailable} ${lang === "ar" ? "غايبين" : "out"}` : ""}</span>
                </div>
                <div className="my-3"><FitBar v={Math.round(n.score * 100)} /></div>
                <p className="text-xs text-muted-foreground">
                  {lang === "ar" ? "الخصائص المطلوبة:" : "What to look for:"}
                </p>
                <ul className="mt-1 list-disc space-y-0.5 ps-5 text-sm">
                  {TRAITS[n.pos][lang].map((tr) => <li key={tr}>{tr}</li>)}
                </ul>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setNeeds(`${POS_NAME[n.pos][lang]}: ${TRAITS[n.pos][lang].slice(0, 2).join(", ")}`)}>
                  {lang === "ar" ? "استخدمه في البحث" : "Use in search"}
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {(players.isError || coaches.isError) && <p className="mb-4 text-sm text-destructive">{t("error")}</p>}
      {players.data && (
        <Panel title={t("suggestPlayers")} className="mb-6">
          <p className="mb-4 text-sm text-muted-foreground">{players.data.dnaSummary}</p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {players.data.players.map((p, i) => (
              <div key={i} className="rounded-xl border bg-secondary/30 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><div className="font-display text-lg font-bold" dir="ltr">{p.name}</div><div className="text-xs text-muted-foreground">{p.club} · {p.position}</div></div>
                  <span className="num rounded bg-accent/15 px-2 py-0.5 text-sm font-bold text-accent">£{p.estFeeM}m</span>
                </div>
                <div className="my-3"><FitBar v={p.fit} /></div>
                <p className="text-sm">{p.why}</p>
                <p className="mt-2 text-xs text-muted-foreground">🧠 {p.personality}</p>
                <p className="mt-1 text-xs text-muted-foreground">💷 {p.wageNote}</p>
                <p className="mt-1 text-xs text-destructive">⚠ {p.risks}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {coaches.data && (
        <Panel title={t("suggestCoach")}>
          <p className="mb-4 text-sm text-muted-foreground">{coaches.data.squadProfile}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {coaches.data.coaches.map((c, i) => (
              <div key={i} className="rounded-xl border bg-secondary/30 p-4">
                <div className="font-display text-lg font-bold" dir="ltr">{c.name}</div>
                <div className="text-xs text-muted-foreground">{c.currentRole} · {c.system}</div>
                <div className="my-3"><FitBar v={c.fit} /></div>
                <p className="text-sm">{c.why}</p>
                <p className="mt-2 text-xs text-muted-foreground">👥 {c.squadFit}</p>
                <p className="mt-1 text-xs text-muted-foreground">💷 {c.costNote}</p>
                <p className="mt-1 text-xs text-destructive">⚠ {c.risks}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
