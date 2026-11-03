import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { gameweekLiveQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";
import type { Bootstrap, Fixture, LiveStat } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge, ProbBar } from "./ui-bits";
import type { Prediction } from "@/lib/predict";

type Row = { key: keyof LiveStat; ar: string; en: string; dec?: boolean };
const ROWS: Row[] = [
  { key: "goals", ar: "أهداف", en: "Goals" },
  { key: "xg", ar: "الأهداف المتوقعة xG", en: "Expected goals (xG)", dec: true },
  { key: "xa", ar: "الصناعة المتوقعة xA", en: "Expected assists (xA)", dec: true },
  { key: "threat", ar: "مؤشر الخطورة", en: "Threat index", dec: true },
  { key: "creativity", ar: "مؤشر الإبداع", en: "Creativity index", dec: true },
  { key: "tackles", ar: "تدخلات", en: "Tackles" },
  { key: "cbi", ar: "قطع / تشتيت / صد", en: "Clearances, blocks, interceptions" },
  { key: "recoveries", ar: "استرداد الكرة", en: "Recoveries" },
  { key: "saves", ar: "تصديات", en: "Saves" },
  { key: "yellow", ar: "كروت صفراء", en: "Yellow cards" },
  { key: "red", ar: "كروت حمراء", en: "Red cards" },
];

export function MatchDialog({ fixture, b, pred, onClose }: { fixture: Fixture | null; b: Bootstrap; pred: Prediction | null; onClose: () => void }) {
  const { t, lang, pos } = useI18n();
  const gw = fixture?.event ?? 1;
  const live = useQuery({ ...gameweekLiveQuery(gw), enabled: !!fixture?.started });
  if (!fixture) return null;
  const h = b.teams.find((x) => x.id === fixture.home)!;
  const a = b.teams.find((x) => x.id === fixture.away)!;
  const player = (id: number) => b.players.find((p) => p.id === id);
  const stats = (live.data ?? []).filter((s) => s.fixture === fixture.id);
  const side = (team: number) => stats.filter((s) => player(s.id)?.team === team).sort((x, y) => y.bps - x.bps);
  const hs = side(h.id), as = side(a.id);
  const sum = (list: LiveStat[], k: keyof LiveStat) => list.reduce((s, x) => s + Number(x[k] ?? 0), 0);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle className="sr-only">{h.name} vs {a.name}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4" dir="ltr">
          <div className="flex flex-col items-center gap-2 text-center"><Badge code={h.code} className="size-14" /><span className="font-display font-bold">{h.name}</span></div>
          <div className="num text-4xl font-black">{fixture.started ? `${fixture.hs ?? 0} - ${fixture.as ?? 0}` : "vs"}</div>
          <div className="flex flex-col items-center gap-2 text-center"><Badge code={a.code} className="size-14" /><span className="font-display font-bold">{a.name}</span></div>
        </div>
        {pred && (
          <div className="mt-2">
            <div className="mb-1 text-center text-xs text-muted-foreground">{t("prediction")} · {t("likelyScore")} {pred.score[0]}-{pred.score[1]}</div>
            <ProbBar h={pred.home} d={pred.draw} a={pred.away} />
          </div>
        )}

        {!fixture.started ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("notStarted")}</p>
        ) : live.isLoading ? (
          <div className="h-60 animate-pulse rounded-lg bg-secondary" />
        ) : (
          <>
            <section className="mt-4 space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">{t("teamStats")}</h3>
              {ROWS.map((r) => {
                const x = sum(hs, r.key), y = sum(as, r.key);
                const tot = x + y || 1;
                const f = (v: number) => (r.dec ? v.toFixed(r.key === "xg" || r.key === "xa" ? 2 : 0) : v);
                return (
                  <div key={r.key}>
                    <div className="num mb-1 flex justify-between text-sm" dir="ltr"><span className="font-bold">{f(x)}</span><span className="font-sans text-xs text-muted-foreground">{r[lang]}</span><span className="font-bold">{f(y)}</span></div>
                    <div className="flex h-1.5 gap-1" dir="ltr">
                      <div className="flex flex-1 justify-end overflow-hidden rounded-full bg-muted"><div className="bg-primary" style={{ width: `${(x / tot) * 100}%` }} /></div>
                      <div className="flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-accent" style={{ width: `${(y / tot) * 100}%` }} /></div>
                    </div>
                  </div>
                );
              })}
            </section>
            <section className="mt-6 grid gap-6 md:grid-cols-2">
              {[{ tm: h, list: hs }, { tm: a, list: as }].map(({ tm, list }) => (
                <div key={tm.id}>
                  <h3 className="mb-2 flex items-center gap-2 font-semibold"><Badge code={tm.code} />{tm.name}</h3>
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="text-muted-foreground"><tr className="border-b">
                        <th className="p-2 text-start">{t("players")}</th><th className="p-2">'</th><th className="p-2">G</th><th className="p-2">A</th><th className="p-2">xG</th><th className="p-2">{t("tacklesShort")}</th><th className="p-2">{t("recShort")}</th><th className="p-2">BPS</th><th className="p-2">{t("pts")}</th>
                      </tr></thead>
                      <tbody>
                        {list.map((s) => {
                          const p = player(s.id);
                          return (
                            <tr key={s.id} className="border-b last:border-0">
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
            <p className="mt-4 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">{t("advancedNote")}</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
