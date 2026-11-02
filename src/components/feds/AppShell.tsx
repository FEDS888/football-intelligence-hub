import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useI18n, type DictKey } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

const NAV: { to: "/" | "/table" | "/players" | "/coach" | "/club" | "/fantasy"; key: DictKey }[] = [
  { to: "/", key: "matches" },
  { to: "/table", key: "table" },
  { to: "/players", key: "players" },
  { to: "/coach", key: "coach" },
  { to: "/club", key: "club" },
  { to: "/fantasy", key: "fantasy" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="min-h-screen bg-hero">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-md bg-gradient-primary font-display text-sm font-black text-primary-foreground">F</span>
            <span className="font-display text-lg font-black tracking-tight" dir="ltr">FEDS</span>
          </Link>
          <nav className="hidden flex-1 items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === "/" }}
                className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "bg-secondary text-foreground" }}
              >
                {t(n.key)}
              </Link>
            ))}
          </nav>
          <Button variant="outline" size="sm" className="ms-auto md:ms-0" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            {lang === "ar" ? "English" : "العربية"}
          </Button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/" }}
              className="shrink-0 rounded-md px-3 py-1 text-sm text-muted-foreground"
              activeProps={{ className: "bg-secondary text-foreground" }}>
              {t(n.key)}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 md:py-12">{children}</main>
      <footer className="border-t py-6 text-center text-xs text-muted-foreground" dir="ltr">
        FEDS — Football Elite Data Systems · {t("dataSource")}
      </footer>
    </div>
  );
}
