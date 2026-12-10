import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeftRight, Crown, RotateCcw, Save, Sparkles, X } from "lucide-react";
import { bootstrapQuery, fixturesQuery, fplTeamQuery, gameweekLiveQuery } from "@/lib/queries";
import { buildForecasts, recentMinutes } from "@/lib/forecast";
import {
  bankAfter, bestLineup, CHIPS, chipAvailable, clubCounts, expectedToPlay, MAX_FREE_TRANSFERS, parseTeamId, scoreTeam,
  setCaptain, setVice, substitute, transfer, transferHit, transfersMade, type Chip, type FplTeam, type Lineup, type Plan,
} from "@/lib/myteam";
import { useSavedTeam } from "@/lib/my-team-store";
import { useI18n, type DictKey } from "@/lib/i18n";
import { money, type Player } from "@/lib/types";
import { PageHeader, Panel, PlayerPhoto, Stat } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/my-team")({
  head: () => ({
    meta: [
      { title: "My Team — FPL Points Predictor | FEDS" },
      { name: "description", content: "Import your Fantasy Premier League team, swap players, try chips and see your expected points for the next gameweek." },
      { property: "og:title", content: "My Team — FEDS" },
      { property: "og:description", content: "Your FPL team's expected points, with transfers and chips." },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: MyTeamPage,
});

const CHIP_NAME: Record<Chip, string> = { bboost: "Bench Boost", "3xc": "Triple Captain", freehit: "Free Hit", wildcard: "Wildcard" };
const ERRORS: Record<string, DictKey> = { TEAM_NOT_FOUND: "teamNotFound", NO_PICKS_YET: "noPicksYet", SOURCE_DOWN: "sourceDown" };

function MyTeamPage() {
  const { t, lang } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const next = b.events.find((e) => e.isNext)?.id ?? 1;
  const history = Array.from({ length: 3 }, (_, i) => next - 1 - i).filter((g) => g >= 1);
  const lives = useSuspenseQueries({ queries: history.map((g) => gameweekLiveQuery(g)) });
  const recent = useMemo(() => (history.length ? recentMinutes(lives.map((l) => l.data)) : undefined), [lives, history.length]);
  const fc = useMemo(() => buildForecasts(b, fx, next, recent), [b, fx, next, recent]);
  const byId = useMemo(() => new Map(b.players.map((p) => [p.id, p])), [b]);

  const store = useSavedTeam();
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState(false);
  const [teamId, setTeamId] = useState<number | null>(null);
  const team = useQuery({ ...fplTeamQuery(teamId ?? 0), enabled: teamId != null });

  // A signed-in user with a saved team gets it loaded straight away.
  useEffect(() => {
    if (teamId == null && store.saved) {
      setTeamId(store.saved.fplTeamId);
      setInput(String(store.saved.fplTeamId));
    }
  }, [store.saved, teamId]);

  const onImport = (e: FormEvent) => {
    e.preventDefault();
    const id = parseTeamId(input);
    setInputError(id == null);
    if (id != null) setTeamId(id);
  };

  const errKey = team.error instanceof Error ? (ERRORS[team.error.message] ?? "error") : null;

  return (
    <>
      <PageHeader eyebrow="Fantasy Lab" title={t("myTeam")} sub={t("myTeamSub")} />
      <Panel className="mb-6">
        <form onSubmit={onImport} className="flex flex-col gap-3 md:flex-row md:items-end">
          <label className="flex-1 text-sm font-semibold">
            {t("fplIdLabel")}
            <Input value={input} onChange={(e) => setInput(e.target.value)} inputMode="numeric" dir="ltr" placeholder="1234567" className="mt-2" />
          </label>
          <Button type="submit" disabled={team.isFetching}>{team.isFetching ? t("importing") : t("importTeam")}</Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">{t("fplIdHelp")}</p>
        {inputError && <p role="alert" className="mt-2 text-sm text-destructive">{t("invalidTeamId")}</p>}
        {errKey && !team.isFetching && <p role="alert" className="mt-2 text-sm text-destructive">{t(errKey)}</p>}
        {!store.canSave && (
          <p className="mt-2 text-xs text-muted-foreground">
            <Link to="/login" className="text-primary hover:underline">{t("signIn")}</Link> · {t("signInToSave")}
          </p>
        )}
      </Panel>
      {/* Wait for the saved plan so it is not overwritten by a fresh import while it loads. */}
      {team.data && !store.loading && (
        <TeamEditor
          key={`${team.data.id}-${team.data.event}`}
          team={team.data}
          next={next}
          byId={byId}
          xp={(id) => fc.get(id)?.pts ?? 0}
          fixturesOf={(id) => fc.get(id)?.opps.length ?? 0}
          short={(teamNo) => b.teams.find((x) => x.id === teamNo)?.short ?? ""}
          players={b.players}
          savedPlan={store.saved?.fplTeamId === team.data.id && store.saved.plan?.gw === next ? store.saved.plan : null}
          onSave={store.canSave ? (plan) => store.save({ fplTeamId: team.data!.id, plan }) : null}
          saving={store.saving}
          saveFailed={store.saveFailed}
          lang={lang}
        />
      )}
    </>
  );
}

function validPlan(plan: Plan | null, byId: Map<number, Player>) {
  if (!plan) return null;
  const ids = [...plan.lineup.xi, ...plan.lineup.bench];
  return ids.every((id) => byId.has(id)) && new Set(ids).size === 15 ? plan : null;
}

export function TeamEditor(props: {
  team: FplTeam;
  next: number;
  byId: Map<number, Player>;
  xp: (id: number) => number;
  fixturesOf: (id: number) => number;
  short: (team: number) => string;
  players: Player[];
  savedPlan: Plan | null;
  onSave: ((plan: Plan) => Promise<void>) | null;
  saving: boolean;
  saveFailed: boolean;
  lang: "ar" | "en";
}) {
  const { team, next, byId, xp, fixturesOf, short, players } = props;
  const { t, pos } = useI18n();
  const initial = validPlan(props.savedPlan, byId);
  const [lineup, setLineup] = useState<Lineup>(initial?.lineup ?? team.lineup);
  const [chip, setChip] = useState<Chip | null>(initial?.chip ?? null);
  const [freeTransfers, setFreeTransfers] = useState(initial?.freeTransfers ?? 1);
  const [selected, setSelected] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  // The user may have saved this team before: push the ID once so it is remembered even without edits.
  const { onSave, savedPlan } = props;
  useEffect(() => {
    if (onSave && !savedPlan) void onSave({ gw: next, lineup: team.lineup, chip: null, freeTransfers: 1 }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team.id]);

  const plays = (id: number) => expectedToPlay(byId.get(id), fixturesOf(id));
  const moves = transfersMade(team.lineup, lineup);
  const hit = transferHit(moves.in.length, freeTransfers, chip);
  const bank = bankAfter(team.bank, team.lineup, lineup, byId);
  const score = scoreTeam(lineup, { xp, plays, byId, chip, hit });
  const chipScores = CHIPS.map((c) => ({
    c,
    ok: chipAvailable(c, team.chipsUsed, next),
    net: scoreTeam(lineup, { xp, plays, byId, chip: c, hit: transferHit(moves.in.length, freeTransfers, c) }).net,
  }));
  const noChipNet = scoreTeam(lineup, { xp, plays, byId, chip: null, hit: transferHit(moves.in.length, freeTransfers, null) }).net;

  const apply = (l: Lineup | null) => {
    if (l) {
      setLineup(l);
      setSavedAt(null);
    }
    setSelected(null);
    setPicking(false);
  };

  const sel = selected != null ? byId.get(selected) : undefined;
  const subOptions = sel ? [...lineup.xi, ...lineup.bench].filter((id) => id !== sel.id && substitute(lineup, sel.id, id, byId)) : [];
  const counts = clubCounts(lineup, byId);
  const options = useMemo(() => {
    if (!sel || !picking) return [];
    const q = search.trim().toLowerCase();
    const squad = new Set([...lineup.xi, ...lineup.bench]);
    return players
      .filter((p) => p.pos === sel.pos && !squad.has(p.id) && (!q || p.name.toLowerCase().includes(q) || p.fullName.toLowerCase().includes(q)))
      .sort((a, c) => xp(c.id) - xp(a.id))
      .slice(0, 40);
  }, [sel, picking, search, players, lineup, xp]);

  const save = async () => {
    if (!props.onSave) return;
    await props.onSave({ gw: next, lineup, chip, freeTransfers });
    setSavedAt(new Date().toLocaleTimeString());
  };

  const card = (id: number) => {
    const p = byId.get(id);
    if (!p) return null;
    const s = score.players.get(id);
    const out = !plays(id);
    const isCap = lineup.captain === id, isVice = lineup.vice === id;
    return (
      <button key={id} type="button" onClick={() => { setSelected(selected === id ? null : id); setPicking(false); setSearch(""); }}
        className={cn("relative flex w-[4.75rem] flex-col items-center rounded-lg p-1 text-center transition-colors hover:bg-background/30",
          selected === id && "bg-primary/20 ring-2 ring-primary", out && "opacity-50")}>
        {(isCap || isVice) && (
          <span className={cn("absolute -top-1 end-1 grid size-5 place-items-center rounded-full text-[10px] font-black",
            isCap ? "bg-warning text-primary-foreground" : "bg-secondary text-foreground")}>{isCap ? (chip === "3xc" ? "3C" : "C") : "V"}</span>
        )}
        <PlayerPhoto code={p.code} name={p.name} className="size-11 rounded-full bg-secondary" />
        <span className="mt-1 w-full truncate rounded bg-background/80 px-1 text-[11px] font-semibold">{p.name}</span>
        <span className="num text-[10px] text-primary">{s ? (s.pts * Math.max(s.mult, 1)).toFixed(1) : "0.0"}{s && s.mult > 1 ? ` ×${s.mult}` : ""}</span>
        <span className="text-[9px] text-muted-foreground">{short(p.team)}{s?.role === "subOut" ? " ↓" : s?.role === "subIn" ? " ↑" : ""}</span>
      </button>
    );
  };

  const name = (id: number) => byId.get(id)?.name ?? `#${id}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div><span className="font-bold">{team.name}</span> <span className="text-muted-foreground">· {team.manager}</span></div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => apply(bestLineup(lineup, byId, xp))}><Sparkles />{t("bestXi")}</Button>
          <Button size="sm" variant="outline" onClick={() => { apply(team.lineup); setChip(null); }}><RotateCcw />{t("resetTeam")}</Button>
          {props.onSave && (
            <Button size="sm" onClick={() => void save().catch(() => {})} disabled={props.saving}><Save />{savedAt ? t("savedOk") : t("saveTeam")}</Button>
          )}
        </div>
      </div>
      {props.saveFailed && <p role="alert" className="mb-3 text-sm text-destructive">{t("saveTeamFailed")}</p>}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`${t("predictedNet")} · GW${next}`} value={score.net.toFixed(1)} accent />
        <Stat label={t("transferHitLabel")} value={hit ? `-${hit}` : "0"} />
        <Stat label={t("bankLabel")} value={<span className={cn(bank < 0 && "text-destructive")}>{money(bank)}</span>} />
        <Stat label={t("captain")} value={score.captain != null ? name(score.captain) : "-"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title={t("squad")}>
          <div className="flex flex-col justify-around gap-4 rounded-xl border-2 border-pitch-line bg-pitch-field p-4" dir="ltr">
            {[1, 2, 3, 4].map((ps) => (
              <div key={ps} className="flex flex-wrap justify-around">{lineup.xi.filter((id) => byId.get(id)?.pos === ps).map(card)}</div>
            ))}
          </div>
          <div className={cn("mt-4 rounded-lg p-3", chip === "bboost" ? "bg-primary/15" : "bg-secondary/50")}>
            <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">{t("bench")}</div>
            <div className="flex justify-around" dir="ltr">{lineup.bench.map(card)}</div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{t("tapPlayerHint")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("squadAsOf").replace("{gw}", String(team.event))} {t("priceNote")}</p>
        </Panel>

        <div className="space-y-6">
          {sel && (
            <Panel title={`${sel.fullName} · ${pos(sel.pos)}`} action={<Button size="icon" variant="ghost" onClick={() => apply(null)} aria-label={t("close")}><X /></Button>}>
              <p className="mb-3 text-sm text-muted-foreground">
                {short(sel.team)} · {money(sel.cost)} · <span className="text-primary">{xp(sel.id).toFixed(1)} {t("pts")}</span>
                {!plays(sel.id) && <span className="ms-2 text-destructive">{t("notPlaying")}</span>}
                {sel.news && <span className="block text-xs">{sel.news}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {lineup.xi.includes(sel.id) && lineup.captain !== sel.id && (
                  <Button size="sm" variant="outline" onClick={() => apply(setCaptain(lineup, sel.id))}><Crown />{t("makeCaptain")}</Button>
                )}
                {lineup.xi.includes(sel.id) && lineup.vice !== sel.id && lineup.captain !== sel.id && (
                  <Button size="sm" variant="outline" onClick={() => apply(setVice(lineup, sel.id))}>{t("makeVice")}</Button>
                )}
                <Button size="sm" variant={picking ? "default" : "outline"} onClick={() => setPicking(!picking)}><ArrowLeftRight />{t("transferOut")}</Button>
              </div>
              {subOptions.length > 0 && !picking && (
                <div className="mt-4">
                  <div className="mb-2 text-xs text-muted-foreground">{t("subWith")}</div>
                  <div className="flex flex-wrap gap-2">
                    {subOptions.map((id) => (
                      <Button key={id} size="sm" variant="secondary" onClick={() => apply(substitute(lineup, sel.id, id, byId))}>
                        {name(id)} <span className="num text-xs text-muted-foreground">{xp(id).toFixed(1)}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              {picking && (
                <div className="mt-4">
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchPlayer")} className="mb-2" />
                  <ul className="max-h-80 space-y-1 overflow-y-auto pe-1">
                    {options.map((p) => {
                      const afford = bank + sel.cost - p.cost >= 0;
                      const full = p.team !== sel.team && (counts.get(p.team) ?? 0) >= 3;
                      const blocked = !afford || full;
                      return (
                        <li key={p.id}>
                          <button type="button" disabled={blocked} onClick={() => apply(transfer(lineup, sel.id, p.id, byId))}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40">
                            <PlayerPhoto code={p.code} name={p.name} className="size-7 rounded-full bg-secondary" />
                            <span className="flex-1 truncate font-semibold">{p.name} <span className="text-xs font-normal text-muted-foreground">{short(p.team)}</span></span>
                            <span className="num text-xs text-muted-foreground">{money(p.cost)}</span>
                            <span className="num w-10 text-end text-sm font-bold text-primary">{xp(p.id).toFixed(1)}</span>
                            {blocked && <span className="text-[10px] text-destructive">{!afford ? t("overBudget") : t("clubLimit")}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Panel>
          )}

          <Panel title={t("chips")}>
            <div className="grid grid-cols-2 gap-2">
              <ChipButton active={chip == null} onClick={() => setChip(null)} label={t("chipNone")} value={noChipNet} />
              {chipScores.map(({ c, ok, net }) => (
                <ChipButton key={c} active={chip === c} disabled={!ok} onClick={() => setChip(chip === c ? null : c)}
                  label={CHIP_NAME[c]} value={net} delta={net - noChipNet} note={ok ? undefined : t("chipUsed")} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{t("chipCompare")}</p>
          </Panel>

          <Panel title={t("transfersLabel")}>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t("freeTransfersLabel")}</span>
              {Array.from({ length: MAX_FREE_TRANSFERS + 1 }, (_, n) => (
                <Button key={n} size="sm" variant={freeTransfers === n ? "default" : "outline"} className="num w-8 px-0" onClick={() => setFreeTransfers(n)}>{n}</Button>
              ))}
            </div>
            {moves.in.length === 0 ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {moves.out.map((o, i) => (
                  <li key={o} className="flex items-center gap-2">
                    <span className="text-destructive">{name(o)}</span>
                    <ArrowLeftRight className="size-3 text-muted-foreground" />
                    <span className="text-primary">{moves.in[i] != null ? name(moves.in[i]!) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {score.subs.length > 0 && (
            <Panel title={t("autoSubs")}>
              <ul className="space-y-1 text-sm">
                {score.subs.map((s) => (
                  <li key={s.out}><span className="text-destructive">{name(s.out)}</span> ↓ · <span className="text-primary">{name(s.in)}</span> ↑</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function ChipButton(p: { active: boolean; disabled?: boolean; onClick: () => void; label: string; value: number; delta?: number; note?: string | undefined }) {
  return (
    <button type="button" disabled={p.disabled} onClick={p.onClick}
      className={cn("rounded-lg border p-3 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        p.active ? "border-primary bg-primary/15" : "hover:bg-secondary")}>
      <div className="text-sm font-semibold">{p.label}</div>
      <div className="num text-lg font-bold text-primary">{p.value.toFixed(1)}
        {p.delta != null && <span className={cn("ms-2 text-xs", p.delta > 0 ? "text-primary" : "text-muted-foreground")}>{p.delta >= 0 ? "+" : ""}{p.delta.toFixed(1)}</span>}
      </div>
      {p.note && <div className="text-[10px] text-muted-foreground">{p.note}</div>}
    </button>
  );
}
