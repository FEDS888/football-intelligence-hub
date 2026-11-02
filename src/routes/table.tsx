import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { bootstrapQuery, fixturesQuery } from "@/lib/queries";
import { buildTable } from "@/lib/predict";
import { useI18n } from "@/lib/i18n";
import { Badge, PageHeader } from "@/components/feds/ui-bits";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/table")({
  head: () => ({
    meta: [
      { title: "Premier League Table — FEDS" },
      { name: "description", content: "Live Premier League standings with form and goal difference." },
      { property: "og:title", content: "Premier League Table — FEDS" },
      { property: "og:description", content: "Live Premier League standings with form and goal difference." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(bootstrapQuery), context.queryClient.ensureQueryData(fixturesQuery)]),
  component: TablePage,
});

function TablePage() {
  const { t } = useI18n();
  const { data: b } = useSuspenseQuery(bootstrapQuery);
  const { data: fx } = useSuspenseQuery(fixturesQuery);
  const rows = buildTable(fx, b.teams.map((x) => x.id));
  return (
    <>
      <PageHeader eyebrow="Premier League" title={t("table")} />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="p-3 text-start">#</th>
              <th className="p-3 text-start">{t("team")}</th>
              {(["played", "won", "drawn", "lost", "gd", "pts"] as const).map((k) => <th key={k} className="p-3">{t(k)}</th>)}
              <th className="p-3">{t("form")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const tm = b.teams.find((x) => x.id === r.team)!;
              return (
                <tr key={r.team} className="border-b last:border-0 hover:bg-secondary/40">
                  <td className={cn("num p-3 font-bold", i < 4 ? "text-primary" : i >= 17 ? "text-destructive" : "")}>{i + 1}</td>
                  <td className="p-3"><Link to="/coach" search={{ team: tm.id }} className="flex items-center gap-2 font-semibold"><Badge code={tm.code} />{tm.name}</Link></td>
                  <td className="num p-3 text-center">{r.p}</td>
                  <td className="num p-3 text-center">{r.w}</td>
                  <td className="num p-3 text-center">{r.d}</td>
                  <td className="num p-3 text-center">{r.l}</td>
                  <td className="num p-3 text-center" dir="ltr">{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td>
                  <td className="num p-3 text-center font-bold">{r.pts}</td>
                  <td className="p-3"><div className="flex justify-center gap-1" dir="ltr">{r.form.map((f, j) => (
                    <span key={j} className={cn("num grid size-5 place-items-center rounded text-[10px] font-bold", f === "W" ? "bg-success text-primary-foreground" : f === "D" ? "bg-muted-foreground/40" : "bg-destructive text-destructive-foreground")}>{f}</span>
                  ))}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
