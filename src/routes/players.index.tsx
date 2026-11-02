import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { bootstrapQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/types";
import { Badge, PageHeader, PlayerPhoto } from "@/components/feds/ui-bits";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/players/")({
  head: () => ({
    meta: [
      { title: "Player Stats — FEDS" },
      { name: "description", content: "Searchable Premier League player stats: goals, assists, xG, xA, minutes and more." },
      { property: "og:title", content: "Player Stats — FEDS" },
      { property: "og:description", content: "Searchable Premier League player stats with AI scouting reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(bootstrapQuery),
  component: PlayersPage,
});

type SortKey = "totalPoints" | "goals" | "assists" | "xg" | "xa" | "minutes" | "cost";

function PlayersPage() {
  const { t, pos } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const [q, setQ] = useState("");
  const [p, setP] = useState(0);
  const [sort, setSort] = useState<SortKey>("totalPoints");
  const rows = useMemo(
    () =>
      b.players
        .filter((x) => (p ? x.pos === p : true) && (q ? x.fullName.toLowerCase().includes(q.toLowerCase()) || x.name.toLowerCase().includes(q.toLowerCase()) : true))
        .sort((x, y) => y[sort] - x[sort])
        .slice(0, 100),
    [b, q, p, sort],
  );
  const cols: { k: SortKey; label: string }[] = [
    { k: "totalPoints", label: t("points") }, { k: "goals", label: t("goals") }, { k: "assists", label: t("assists") },
    { k: "xg", label: "xG" }, { k: "xa", label: "xA" }, { k: "minutes", label: t("minutes") }, { k: "cost", label: t("price") },
  ];
  return (
    <>
      <PageHeader eyebrow="Layer 1 · Data" title={t("players")} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className="max-w-xs" />
        {[0, 1, 2, 3, 4].map((n) => (
          <button key={n} onClick={() => setP(n)} className={cn("rounded-md border px-3 py-1.5 text-sm", p === n ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground")}>
            {n ? pos(n) : t("all")}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="p-3 text-start">{t("players")}</th>
              {cols.map((c) => (
                <th key={c.k} className="p-3"><button onClick={() => setSort(c.k)} className={cn(sort === c.k && "text-primary")}>{c.label}</button></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const tm = b.teams.find((z) => z.id === x.team);
              return (
                <tr key={x.id} className="border-b last:border-0 hover:bg-secondary/40">
                  <td className="p-2">
                    <Link to="/players/$playerId" params={{ playerId: String(x.id) }} className="flex items-center gap-3">
                      <PlayerPhoto code={x.code} name={x.name} className="size-10 rounded-md bg-secondary" />
                      <div>
                        <div className="font-semibold">{x.name}</div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground"><Badge code={tm?.code} className="size-4" />{tm?.short} · {pos(x.pos)}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="num p-3 text-center font-bold text-primary">{x.totalPoints}</td>
                  <td className="num p-3 text-center">{x.goals}</td>
                  <td className="num p-3 text-center">{x.assists}</td>
                  <td className="num p-3 text-center">{x.xg.toFixed(1)}</td>
                  <td className="num p-3 text-center">{x.xa.toFixed(1)}</td>
                  <td className="num p-3 text-center">{x.minutes}</td>
                  <td className="num p-3 text-center">{money(x.cost)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
