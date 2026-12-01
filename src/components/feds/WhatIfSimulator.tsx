import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useI18n, type DictKey } from "@/lib/i18n";
import type { Prediction } from "@/lib/predict";
import type { Fixture, Player, Team } from "@/lib/types";
import { availability, buildImpacts, simulateLineup, usualXI, type WarningCode } from "@/lib/whatif";
import { Badge, Panel, ProbBar } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const WARNING_TEXT: Record<WarningCode, DictKey> = {
  size: "wiSize",
  duplicate: "wiDuplicate",
  gk: "wiGk",
  def: "wiDef",
  mid: "wiMid",
  fwd: "wiFwd",
  shape: "wiShape",
  unavailable: "wiUnavailable",
  doubtful: "wiDoubtful",
};

const signed = (v: number, digits = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

function Outcome({ label, p, homeName, awayName }: { label: string; p: Prediction; homeName: string; awayName: string }) {
  return (
    <div className="rounded-xl border bg-secondary/30 p-4">
      <div className="mb-3 flex items-center justify-between text-xs uppercase tracking-widest text-muted-foreground">
        <span>{label}</span>
        <span className="num text-base font-bold text-foreground" dir="ltr">{p.score[0]} - {p.score[1]}</span>
      </div>
      <ProbBar h={p.home} d={p.draw} a={p.away} />
      <div className="num mt-2 flex justify-between text-xs text-muted-foreground" dir="ltr">
        <span>{homeName} {pct(p.home)}</span><span>{pct(p.draw)}</span><span>{pct(p.away)} {awayName}</span>
      </div>
      <p className="num mt-2 text-xs text-muted-foreground" dir="ltr">xG {p.xgH.toFixed(2)} – {p.xgA.toFixed(2)} · 3+ {pct(p.p3H)} – {pct(p.p3A)}</p>
    </div>
  );
}

/** Coach tool: swap players in the XI and see how the next match's forecast changes. */
export function WhatIfSimulator({
  players,
  teams,
  teamId,
  fixture,
  before,
}: {
  players: Player[];
  teams: Team[];
  teamId: number;
  fixture: Fixture;
  before: Prediction;
}) {
  const { t, pos } = useI18n();
  const side = fixture.home === teamId ? "home" : "away";
  const team = teams.find((x) => x.id === teamId);
  const homeTeam = teams.find((x) => x.id === fixture.home);
  const awayTeam = teams.find((x) => x.id === fixture.away);

  const impacts = useMemo(() => buildImpacts(players), [players]);
  const squad = useMemo(
    () =>
      players
        .filter((p) => p.team === teamId && (p.minutes > 0 || p.starts > 0))
        .sort((a, b) => a.pos - b.pos || b.minutes - a.minutes),
    [players, teamId],
  );
  const baseXI = useMemo(() => usualXI(squad), [squad]);
  const [ids, setIds] = useState<number[]>(() => baseXI.map((p) => p.id));

  const byId = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);
  const inXi = new Set(ids);
  const changed = ids.some((id, i) => id !== baseXI[i]?.id);

  const result = useMemo(() => {
    const newXI = ids.map((id) => byId.get(id)).filter((p): p is Player => !!p);
    return simulateLineup({ before, side, baseXI, newXI, impacts });
  }, [before, side, baseXI, ids, impacts, byId]);

  const setSlot = (slot: number, id: number) => setIds((cur) => cur.map((x, i) => (i === slot ? id : x)));
  const label = (p: Player) => {
    const a = availability(p);
    return `${p.name} · ${pos(p.pos)}${a < 1 ? ` · ${Math.round(a * 100)}%` : ""}`;
  };

  const own = side === "home" ? { before: before.home, after: result.after.home, delta: result.delta.home } : { before: before.away, after: result.after.away, delta: result.delta.away };
  const effect = (factor: number) => `${signed((factor - 1) * 100, 1)}%`;

  return (
    <Panel
      title={t("whatIf")}
      action={
        <Button variant="outline" size="sm" disabled={!changed} onClick={() => setIds(baseXI.map((p) => p.id))}>
          <RotateCcw />{t("resetXi")}
        </Button>
      }
    >
      <p className="mb-5 max-w-2xl text-sm text-muted-foreground">{t("whatIfSub")}</p>
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div>
          <h3 className="mb-1 flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            {team && <Badge code={team.code} className="size-5" />}{t("usualXi")}
          </h3>
          <p className="mb-3 text-xs text-muted-foreground">{t("swapHint")}</p>
          <ul className="space-y-2">
            {ids.map((id, slot) => {
              const current = byId.get(id);
              const options = squad.filter((p) => p.id === id || !inXi.has(p.id));
              return (
                <li key={slot} className="flex items-center gap-3">
                  <span className="num grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-xs font-bold">{current ? pos(current.pos) : "?"}</span>
                  <Select value={String(id)} onValueChange={(v) => setSlot(slot, Number(v))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {options.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>{label(p)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Outcome label={t("wiBefore")} p={before} homeName={homeTeam?.short ?? ""} awayName={awayTeam?.short ?? ""} />
            <Outcome label={t("wiAfter")} p={result.after} homeName={homeTeam?.short ?? ""} awayName={awayTeam?.short ?? ""} />
          </div>

          <div className="rounded-xl border bg-card p-4">
            <div className="text-xs text-muted-foreground">{team?.name} · {t("wiWinChance")}</div>
            <div className="num mt-1 flex items-baseline gap-3 text-2xl font-black" dir="ltr">
              <span>{pct(own.before)} → {pct(own.after)}</span>
              <span className={Math.abs(own.delta) < 0.0005 ? "text-sm text-muted-foreground" : own.delta > 0 ? "text-sm text-success" : "text-sm text-destructive"}>
                {signed(own.delta * 100)} {t("wiPts")}
              </span>
            </div>
            {changed ? (
              <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
                <div className="flex justify-between gap-3"><dt>{t("wiAttackEffect")}</dt><dd className="num" dir="ltr">{effect(result.attackRatio)}</dd></div>
                <div className="flex justify-between gap-3"><dt>{t("wiDefenceEffect")}</dt><dd className="num" dir="ltr">{effect(result.oppXgFactor)}</dd></div>
              </dl>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">{t("wiNoChange")}</p>
            )}
          </div>

          {result.warnings.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs">
              {result.warnings.map((w, i) => (
                <li key={i}>
                  {t(WARNING_TEXT[w.code])} {w.playerId != null ? byId.get(w.playerId)?.name : ""}
                </li>
              ))}
            </ul>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">{t("wiNote")}</p>
        </div>
      </div>
    </Panel>
  );
}
