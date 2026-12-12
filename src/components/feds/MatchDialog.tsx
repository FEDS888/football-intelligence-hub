import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Info, Lock, Sparkles } from "lucide-react";
import { fixtureStatsQuery, gameweekLiveQuery } from "@/lib/queries";
import { useI18n, type DictKey } from "@/lib/i18n";
import type { Bootstrap, Fixture, LiveStat, Player } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge, ProbBar } from "./ui-bits";
import type { Prediction } from "@/lib/predict";
import type { MatchContext } from "@/lib/match-context";
import { TeamNewsPanel } from "@/components/feds/TeamNews";
import { MatchShareCard, ShareImageButton } from "@/components/feds/ShareImage";
import { cn } from "@/lib/utils";

type K = keyof LiveStat;
type M = { key: K; ar: string; en: string; dec?: number; tip?: { ar: string; en: string } };
const METRICS: M[] = [
  { key: "xg", ar: "الأهداف المتوقعة xG", en: "Expected goals (xG)", dec: 2, tip: { ar: "جودة الفرص: احتمال أن تتحول كل تسديدة لهدف.", en: "Chance quality: probability each shot becomes a goal." } },
  { key: "xa", ar: "الصناعة المتوقعة xA", en: "Expected assists (xA)", dec: 2, tip: { ar: "احتمال أن تتحول التمريرة لصناعة هدف.", en: "Likelihood a pass becomes a goal assist." } },
  { key: "threat", ar: "مؤشر الخطورة", en: "Threat index", dec: 0, tip: { ar: "مؤشر FPL لمدى تهديد اللاعب للمرمى حسب مناطق لمسه.", en: "FPL index of goal threat based on touch locations." } },
  { key: "creativity", ar: "مؤشر الإبداع", en: "Creativity index", dec: 0, tip: { ar: "مؤشر FPL لصناعة الفرص للزملاء.", en: "FPL index of chance creation for teammates." } },
  { key: "tackles", ar: "تدخلات", en: "Tackles" },
  { key: "cbi", ar: "قطع / تشتيت / صد", en: "Clearances, blocks, interceptions" },
  { key: "recoveries", ar: "استرداد الكرة", en: "Recoveries" },
  { key: "saves", ar: "تصديات", en: "Saves" },
  { key: "bps", ar: "نقاط الأداء BPS", en: "Performance (BPS)" },
  { key: "yellow", ar: "كروت صفراء", en: "Yellow cards" },
];
const RADAR: K[] = ["xg", "threat", "creativity", "tackles", "recoveries"];

const EVENT_ROWS: { type: string; key: DictKey }[] = [
  { type: "goals_scored", key: "evGoals" }, { type: "assists", key: "evAssists" }, { type: "own_goals", key: "evOwnGoals" },
  { type: "penalties_saved", key: "evPenSaved" }, { type: "penalties_missed", key: "evPenMissed" },
  { type: "yellow_cards", key: "evYellow" }, { type: "red_cards", key: "evRed" }, { type: "saves", key: "evSaves" }, { type: "bonus", key: "evBonus" },
];

const fmt = (v: number, dec = 0) => (dec ? v.toFixed(dec) : String(Math.round(v)));

function DualBar({ x, y }: { x: number; y: number }) {
  const tot = x + y || 1;
  return (
    <div className="flex h-1.5 gap-1" dir="ltr">
      <div className="flex flex-1 justify-end overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary shadow-glow transition-all duration-700" style={{ width: `${(x / tot) * 100}%` }} /></div>
      <div className="flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${(y / tot) * 100}%` }} /></div>
    </div>
  );
}

function Gauge({ x, y, label }: { x: number; y: number; label: string }) {
  const tot = x + y || 1, r = 42, c = Math.PI * r;
  const hp = x / tot;
  return (
    <svg viewBox="0 0 100 60" className="w-full max-w-56">
      <path d="M8 52 A42 42 0 0 1 92 52" fill="none" className="stroke-accent" strokeWidth="8" strokeLinecap="round" />
      <path d="M8 52 A42 42 0 0 1 92 52" fill="none" className="stroke-primary transition-all duration-700" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${hp * c} ${c}`} />
      <text x="50" y="48" textAnchor="middle" className="fill-foreground font-tech text-[11px] font-bold">{Math.round(hp * 100)}%</text>
      <text x="50" y="58" textAnchor="middle" className="fill-muted-foreground text-[5px]">{label}</text>
    </svg>
  );
}

function Spark({ vals, tone }: { vals: number[]; tone: "primary" | "accent" }) {
  const max = Math.max(...vals, 0.01);
  return (
    <div className="flex h-8 items-end gap-0.5">
      {vals.slice(0, 11).map((v, i) => <div key={i} className={cn("w-1.5 rounded-sm", tone === "primary" ? "bg-primary" : "bg-accent")} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />)}
    </div>
  );
}

function Tip({ text }: { text?: string | undefined }) {
  if (!text) return null;
  return (
    <Tooltip><TooltipTrigger asChild><button type="button" className="text-muted-foreground hover:text-primary"><Info className="size-3.5" /></button></TooltipTrigger>
      <TooltipContent className="max-w-60 text-xs">{text}</TooltipContent></Tooltip>
  );
}

function spots(list: LiveStat[], players: (id: number) => Player | undefined, home: boolean) {
  const byPos: Record<number, LiveStat[]> = { 1: [], 2: [], 3: [], 4: [] };
  list.filter((s) => s.minutes > 0).forEach((s) => { const p = players(s.id); if (p) byPos[p.pos]!.push(s); });
  const xs = { 1: 6, 2: 18, 3: 32, 4: 44 } as Record<number, number>;
  return Object.entries(byPos).flatMap(([pos, arr]) =>
    arr.map((s, i) => ({ s, x: home ? xs[+pos]! : 100 - xs[+pos]!, y: ((i + 1) / (arr.length + 1)) * 64 })));
}

function Pitch({ hs, as, metric, player }: { hs: LiveStat[]; as: LiveStat[]; metric: M; player: (id: number) => Player | undefined }) {
  const all = [...spots(hs, player, true).map((d) => ({ ...d, home: true })), ...spots(as, player, false).map((d) => ({ ...d, home: false }))];
  const max = Math.max(...all.map((d) => Number(d.s[metric.key]) || 0), 0.01);
  return (
    <svg viewBox="0 0 100 64" className="mb-6 w-full rounded-xl bg-pitch-field" style={{ transform: "perspective(900px) rotateX(18deg)" }}>
      <g fill="none" className="stroke-pitch-line" strokeWidth="0.3">
        <rect x="1" y="1" width="98" height="62" /><line x1="50" y1="1" x2="50" y2="63" /><circle cx="50" cy="32" r="8" />
        <rect x="1" y="16" width="14" height="32" /><rect x="85" y="16" width="14" height="32" />
        <rect x="1" y="25" width="5" height="14" /><rect x="94" y="25" width="5" height="14" />
      </g>
      {all.map(({ s, x, y, home }) => {
        const v = Number(s[metric.key]) || 0;
        const r = 0.8 + (v / max) * 4.5;
        const p = player(s.id);
        return (
          <g key={s.id} className="transition-all duration-500">
            <circle cx={x} cy={y} r={r} className={home ? "fill-primary/40 stroke-primary" : "fill-accent/40 stroke-accent"} strokeWidth="0.3" />
            <text x={x} y={y + r + 2.2} textAnchor="middle" className="fill-foreground text-[1.5px]">{p?.name}{v ? ` · ${fmt(v, metric.dec)}` : ""}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Radar({ hv, av, labels }: { hv: number[]; av: number[]; labels: string[] }) {
  const n = hv.length, R = 40;
  const pt = (i: number, f: number) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return `${50 + Math.cos(a) * R * f},${50 + Math.sin(a) * R * f}`; };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, Math.max(0.05, v))).join(" ");
  return (
    <svg viewBox="0 0 100 100" className="w-full max-w-72">
      {[0.33, 0.66, 1].map((f) => <polygon key={f} points={labels.map((_, i) => pt(i, f)).join(" ")} fill="none" className="stroke-border" strokeWidth="0.4" />)}
      <polygon points={poly(hv)} className="fill-primary/25 stroke-primary" strokeWidth="0.7" />
      <polygon points={poly(av)} className="fill-accent/25 stroke-accent" strokeWidth="0.7" />
      {labels.map((l, i) => { const [x, y] = pt(i, 1.17).split(","); return <text key={l} x={x} y={y} textAnchor="middle" className="fill-muted-foreground text-[4px]">{l}</text>; })}
    </svg>
  );
}

export function MatchDialog({ fixture, b, pred, news, onClose }: { fixture: Fixture | null; b: Bootstrap; pred: Prediction | null; news?: MatchContext | null; onClose: () => void }) {
  const { t, lang, pos } = useI18n();
  const [tab, setTab] = useState<"stats" | "pitch" | "players" | "ai">("stats");
  const [metric, setMetric] = useState<M>(METRICS[0]!);
  const gw = fixture?.event ?? 1;
  const live = useQuery({ ...gameweekLiveQuery(gw), enabled: !!fixture?.started });
  const fstats = useQuery({ ...fixtureStatsQuery(fixture?.id ?? 0), enabled: !!fixture?.started });
  if (!fixture) return null;
  const h = b.teams.find((x) => x.id === fixture.home)!;
  const a = b.teams.find((x) => x.id === fixture.away)!;
  const player = (id: number) => b.players.find((p) => p.id === id);
  const stats = (live.data ?? []).filter((s) => s.fixture === fixture.id);
  const side = (team: number) => stats.filter((s) => player(s.id)?.team === team).sort((x, y) => y.bps - x.bps);
  const hs = side(h.id), as = side(a.id);
  const sum = (list: LiveStat[], k: K) => list.reduce((s, x) => s + Number(x[k] ?? 0), 0);
  const goals = fstats.data?.find((x) => x.type === "goals_scored");
  const names = (list: { value: number; element: number }[]) => list.map((e) => `${player(e.element)?.name ?? "?"}${e.value > 1 ? ` ×${e.value}` : ""}`).join("، ");
  const pick = (m: M) => { setMetric(m); setTab("pitch"); };
  const tip = (m: M) => m.tip?.[lang];
  const big = (k: K) => METRICS.find((m) => m.key === k)!;
  const share = (k: K) => { const x = sum(hs, k), y = sum(as, k); return x + y ? x / (x + y) : 0.5; };
  const tabs: { id: typeof tab; key: DictKey }[] = [{ id: "stats", key: "tabStats" }, { id: "pitch", key: "tabPitch" }, { id: "players", key: "tabPlayers" }, { id: "ai", key: "tabAi" }];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto border bg-background/95 backdrop-blur-md">
        <TooltipProvider delayDuration={100}>
        <DialogHeader><DialogTitle className="sr-only">{h.name} vs {a.name}</DialogTitle></DialogHeader>
        <div className="rounded-2xl bg-hero p-4 glass">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4" dir="ltr">
            <div className="flex flex-col items-center gap-2 text-center"><Badge code={h.code} className="size-14" /><span className="font-display font-bold text-primary">{h.name}</span></div>
            <div className="text-center">
              <div className="font-tech text-4xl font-black glow-text md:text-5xl">{fixture.started ? `${fixture.hs ?? 0} - ${fixture.as ?? 0}` : "VS"}</div>
              <div className="mt-1 text-xs text-muted-foreground">{fixture.finished ? t("ft") : fixture.started ? t("live") : fixture.kickoff ? new Date(fixture.kickoff).toLocaleString(lang) : ""} · Premier League · {t("gameweek")} {fixture.event}</div>
            </div>
            <div className="flex flex-col items-center gap-2 text-center"><Badge code={a.code} className="size-14" /><span className="font-display font-bold text-accent">{a.name}</span></div>
          </div>
          {goals && (goals.home.length > 0 || goals.away.length > 0) && (
            <div className="mt-3 grid grid-cols-2 gap-4 text-xs text-muted-foreground" dir="ltr">
              <span className="text-start">⚽ {names(goals.home)}</span><span className="text-end">{names(goals.away)} ⚽</span>
            </div>
          )}
          {pred && (
            <div className="mt-3">
              <div className="mb-1 text-center text-xs text-muted-foreground">{t("prediction")} · {t("likelyScore")} {pred.score[0]}-{pred.score[1]}</div>
              <ProbBar h={pred.home} d={pred.draw} a={pred.away} />
              <div className="num mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground" dir="ltr">
                <span>{t("topScores")}: {pred.top.map((s) => `${s.score[0]}-${s.score[1]} (${Math.round(s.p * 100)}%)`).join(" · ")}</span>
                <span>{t("over25")} {Math.round(pred.over25 * 100)}%</span>
                <span>{t("btts")} {Math.round(pred.btts * 100)}%</span>
              </div>
              {news && <TeamNewsPanel c={news} home={h} away={a} />}
              <div className="mt-3 flex justify-center">
                <ShareImageButton fileName={`FEDS-${h.short}-${a.short}-GW${fixture.event}`} card={() => (
                  <MatchShareCard
                    m={{
                      competition: `Premier League · ${t("gameweek")} ${fixture.event}`,
                      when: fixture.kickoff ? new Date(fixture.kickoff).toLocaleString(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "",
                      home: { name: h.name, code: h.code, short: h.short },
                      away: { name: a.name, code: a.code, short: a.short },
                      score: fixture.finished ? [fixture.hs ?? 0, fixture.as ?? 0] : null,
                      pred,
                    }}
                    labels={{ prediction: t("fedsPrediction"), draw: t("draw"), likely: t("likelyScore"), hit: t("predictionHit"), miss: t("predictionMiss"), note: t("shareNote") }}
                  />
                )} />
              </div>
            </div>
          )}
        </div>

        {!fixture.started ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("notStarted")}</p>
        ) : live.isLoading ? (
          <div className="h-60 animate-pulse rounded-2xl bg-secondary" />
        ) : (
          <>
            {/* Dominance waveform */}
            <section className="rounded-2xl p-4 glass">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("momentum")} <Tip text={t("momentumNote")} /></div>
              <svg viewBox="0 0 100 24" className="h-20 w-full" preserveAspectRatio="none">
                {(() => {
                  const vals = METRICS.map((m) => share(m.key) - 0.5);
                  const step = 100 / (vals.length - 1);
                  const pts = vals.map((v, i) => `${i * step},${12 - v * 22}`).join(" ");
                  return (<>
                    <line x1="0" y1="12" x2="100" y2="12" className="stroke-border" strokeWidth="0.3" />
                    <polygon points={`0,12 ${pts} 100,12`} className="fill-primary/25" style={{ clipPath: "inset(0 0 50% 0)" }} />
                    <polygon points={`0,12 ${pts} 100,12`} className="fill-accent/25" style={{ clipPath: "inset(50% 0 0 0)" }} />
                    <polyline points={pts} fill="none" className="stroke-primary" strokeWidth="0.5" />
                  </>);
                })()}
              </svg>
              <div className="flex justify-between text-[10px] text-muted-foreground">{METRICS.map((m) => <button key={m.key} onClick={() => pick(m)} className="hover:text-primary">{m[lang].split(" ")[0]}</button>)}</div>
            </section>

            <div className="flex gap-1 overflow-x-auto rounded-xl p-1 glass">
              {tabs.map((x) => (
                <button key={x.id} onClick={() => setTab(x.id)} className={cn("flex-1 shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors", tab === x.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {x.id === "ai" && <Sparkles className="me-1 inline size-3.5" />}{t(x.key)}
                </button>
              ))}
            </div>

            {tab === "stats" && (
              <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4 md:grid-rows-2">
                  <button onClick={() => pick(big("xg"))} className="flex flex-col items-center rounded-2xl p-4 text-center glass transition hover:shadow-glow md:col-span-2 md:row-span-2">
                    <div className="flex items-center gap-1 text-xs uppercase tracking-widest text-muted-foreground">{big("xg")[lang]} <Tip text={tip(big("xg"))} /></div>
                    <Gauge x={sum(hs, "xg")} y={sum(as, "xg")} label={t("dominance")} />
                    <div className="num flex w-full justify-between text-2xl font-bold" dir="ltr"><span className="text-primary">{fmt(sum(hs, "xg"), 2)}</span><span className="text-accent">{fmt(sum(as, "xg"), 2)}</span></div>
                  </button>
                  {(["threat", "creativity"] as K[]).map((k) => (
                    <button key={k} onClick={() => pick(big(k))} className="rounded-2xl p-4 text-start glass transition hover:shadow-glow">
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">{big(k)[lang]} <Tip text={tip(big(k))} /></div>
                      <div className="num my-1 flex justify-between text-xl font-bold" dir="ltr"><span className="text-primary">{fmt(sum(hs, k))}</span><span className="text-accent">{fmt(sum(as, k))}</span></div>
                      <div className="flex justify-between" dir="ltr"><Spark vals={hs.map((s) => Number(s[k]))} tone="primary" /><Spark vals={as.map((s) => Number(s[k]))} tone="accent" /></div>
                    </button>
                  ))}
                  {[{ k: "distance" as DictKey }, { k: "xgot" as DictKey }].map(({ k }) => (
                    <div key={k} className="flex flex-col justify-between rounded-2xl border-dashed p-4 glass">
                      <div className="text-xs text-muted-foreground">{t(k)}</div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" />{t("unavailable")}</div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <section className="space-y-3 rounded-2xl p-4 glass">
                    <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("teamStats")}</h3>
                    {METRICS.map((m) => {
                      const x = sum(hs, m.key), y = sum(as, m.key);
                      return (
                        <button key={m.key} onClick={() => pick(m)} className="block w-full rounded-lg p-1 text-start transition hover:bg-secondary">
                          <div className="num mb-1 flex items-center justify-between text-sm" dir="ltr"><span className="font-bold">{fmt(x, m.dec)}</span><span className="flex items-center gap-1 font-sans text-xs text-muted-foreground">{m[lang]} <Tip text={tip(m)} /></span><span className="font-bold">{fmt(y, m.dec)}</span></div>
                          <DualBar x={x} y={y} />
                        </button>
                      );
                    })}
                  </section>
                  <section className="rounded-2xl p-4 glass">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("matchEvents")}</h3>
                    {fstats.isLoading ? <div className="h-32 animate-pulse rounded-lg bg-secondary" /> : !fstats.data?.length ? <p className="text-xs text-muted-foreground">{t("noEvents")}</p> : (
                      <div className="divide-y text-sm">
                        {EVENT_ROWS.map((r) => {
                          const s = fstats.data.find((x) => x.type === r.type);
                          if (!s || (!s.home.length && !s.away.length)) return null;
                          return (
                            <div key={r.type} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2" dir="ltr">
                              <span className="text-start text-primary">{names(s.home)}</span>
                              <span className="text-center text-xs font-semibold text-muted-foreground">{t(r.key)}</span>
                              <span className="text-end text-accent">{names(s.away)}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <p className="mt-4 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">{t("advancedNote")}</p>
                  </section>
                </div>
              </div>
            )}

            {tab === "pitch" && (
              <section className="space-y-3 rounded-2xl p-4 glass">
                <div className="flex flex-wrap gap-1.5">
                  {METRICS.map((m) => (
                    <button key={m.key} onClick={() => setMetric(m)} className={cn("rounded-full border px-3 py-1 text-xs transition", metric.key === m.key ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}>{m[lang]}</button>
                  ))}
                </div>
                <Pitch hs={hs} as={as} metric={metric} player={player} />
                <p className="text-xs text-muted-foreground">{t("pitchHint")}</p>
              </section>
            )}

            {tab === "players" && (
              <section className="grid gap-4 md:grid-cols-2">
                {[{ tm: h, list: hs, c: "text-primary" }, { tm: a, list: as, c: "text-accent" }].map(({ tm, list, c }) => (
                  <div key={tm.id} className="rounded-2xl p-3 glass">
                    <h3 className={cn("mb-2 flex items-center gap-2 font-semibold", c)}><Badge code={tm.code} />{tm.name}</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="text-muted-foreground"><tr className="border-b">
                          <th className="p-2 text-start">{t("players")}</th><th className="p-2">'</th><th className="p-2">G</th><th className="p-2">A</th><th className="p-2">xG</th><th className="p-2">{t("tacklesShort")}</th><th className="p-2">{t("recShort")}</th><th className="p-2">BPS</th><th className="p-2">{t("pts")}</th>
                        </tr></thead>
                        <tbody>
                          {list.map((s) => {
                            const p = player(s.id);
                            return (
                              <tr key={s.id} className="border-b last:border-0 hover:bg-secondary">
                                <td className="p-2"><Link to="/players/$playerId" params={{ playerId: String(s.id) }} className="font-semibold hover:text-primary">{p?.name}</Link> <span className="text-muted-foreground">{p ? pos(p.pos) : ""}</span></td>
                                <td className="num p-2 text-center">{s.minutes}</td><td className="num p-2 text-center">{s.goals}</td><td className="num p-2 text-center">{s.assists}</td>
                                <td className="num p-2 text-center">{s.xg.toFixed(2)}</td><td className="num p-2 text-center">{s.tackles}</td><td className="num p-2 text-center">{s.recoveries}</td>
                                <td className="num p-2 text-center">{s.bps}</td><td className="num p-2 text-center font-bold text-primary">{s.points}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {tab === "ai" && (
              <section className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col items-center rounded-2xl p-4 glass">
                  <h3 className="mb-2 self-start text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("radarTitle")}</h3>
                  {(() => {
                    const mx = RADAR.map((k) => Math.max(sum(hs, k), sum(as, k), 0.01));
                    return <Radar hv={RADAR.map((k, i) => sum(hs, k) / mx[i]!)} av={RADAR.map((k, i) => sum(as, k) / mx[i]!)} labels={RADAR.map((k) => big(k)[lang].split(" ")[0] ?? "")} />;
                  })()}
                </div>
                <div className="space-y-4 rounded-2xl p-4 glass">
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("dominance")}</h3>
                  {[{ tm: h, home: true }, { tm: a, home: false }].map(({ tm, home }) => {
                    const edges = METRICS.filter((m) => m.key !== "yellow" && (home ? share(m.key) >= 0.6 : share(m.key) <= 0.4));
                    return (
                      <div key={tm.id}>
                        <div className={cn("text-sm font-semibold", home ? "text-primary" : "text-accent")}>{tm.name} — {t("edgeNote")}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {edges.length ? edges.map((m) => <span key={m.key} className={cn("rounded-full border px-2 py-0.5 text-xs", home ? "border-primary/50 text-primary" : "border-accent/50 text-accent")}>{m[lang]}</span>)
                            : <span className="rounded-full border border-destructive/50 px-2 py-0.5 text-xs text-destructive">—</span>}
                        </div>
                      </div>
                    );
                  })}
                  <h3 className="pt-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("standout")}</h3>
                  {[...hs.slice(0, 2), ...as.slice(0, 2)].map((s) => {
                    const p = player(s.id);
                    return (
                      <Link key={s.id} to="/players/$playerId" params={{ playerId: String(s.id) }} className="flex items-center justify-between rounded-lg p-2 transition hover:bg-secondary">
                        <span className="text-sm font-semibold">{p?.name} <span className="text-xs text-muted-foreground">{p ? pos(p.pos) : ""}</span></span>
                        <span className={cn("num rounded-md px-2 py-0.5 text-xs font-bold shadow-glow", p?.team === h.id ? "bg-primary/15 text-primary" : "bg-accent/15 text-accent")}>BPS {s.bps}</span>
                      </Link>
                    );
                  })}
                  <Link to="/coach" className="block rounded-lg bg-gradient-primary p-2 text-center text-sm font-bold text-primary-foreground">{t("coach")} →</Link>
                </div>
              </section>
            )}
          </>
        )}
        </TooltipProvider>
      </DialogContent>
    </Dialog>
  );
}
