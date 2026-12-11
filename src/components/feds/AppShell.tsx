import { Link, useLocation } from "@tanstack/react-router";
import { useIsTeamMember } from "@/lib/team";
import type { ReactNode } from "react";
import { BarChart3, FlaskConical, Briefcase } from "lucide-react";
import { useI18n, type DictKey } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type To = "/" | "/table" | "/players" | "/coach" | "/club" | "/fantasy" | "/nations-league" | "/leagues" | "/accuracy";
const MODES: { key: DictKey; icon: typeof BarChart3; links: { to: To; key: DictKey }[] }[] = [
  { key: "modePublic", icon: BarChart3, links: [{ to: "/", key: "matches" }, { to: "/nations-league", key: "nationsLeague" }, { to: "/leagues", key: "leagues" }, { to: "/table", key: "table" }, { to: "/players", key: "players" }, { to: "/fantasy", key: "fantasy" }, { to: "/accuracy", key: "accuracy" }] },
  { key: "modeLab", icon: FlaskConical, links: [{ to: "/coach", key: "coach" }, { to: "/players", key: "players" }] },
  { key: "modeExec", icon: Briefcase, links: [{ to: "/club", key: "club" }] },
];

function modeFor(path: string) {
  if (path.startsWith("/club")) return 2;
  if (path.startsWith("/coach")) return 1;
  return 0;
}

// Account area of the header. Login is optional; signed-out visitors just see a "Sign in" link.
function UserMenu() {
  const { t } = useI18n();
  const { user, loading, signOut } = useAuth();
  const { isMember } = useIsTeamMember();
  if (loading) return null;
  if (!user) {
    return (
      <Button asChild variant="ghost" size="sm">
        <Link to="/login">{t("signIn")}</Link>
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {isMember && <Button asChild variant="ghost" size="sm"><Link to="/studio">{t("studio")}</Link></Button>}
      <Link to="/account" className="hidden max-w-[10rem] truncate text-xs text-muted-foreground hover:text-foreground md:inline" dir="ltr" title={`${t("signedInAs")} ${user.email ?? ""}`}>
        {user.email}
      </Link>
      <Button variant="ghost" size="sm" onClick={() => void signOut()}>{t("signOut")}</Button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const path = useLocation({ select: (l) => l.pathname });
  const mode = modeFor(path);
  return (
    <div className="min-h-screen bg-hero pb-28">
      <header className="sticky top-0 z-40 border-b bg-background/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-md bg-gradient-primary font-tech text-sm font-black text-primary-foreground shadow-glow">F</span>
            <span className="font-tech text-lg font-black tracking-widest" dir="ltr">FEDS</span>
          </Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {MODES[mode]?.links.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/" }}
                className="shrink-0 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "bg-secondary text-primary" }}>
                {t(n.key)}
              </Link>
            ))}
          </nav>
          <UserMenu />
          <Button variant="outline" size="sm" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            {lang === "ar" ? "English" : "العربية"}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 md:py-12">{children}</main>
      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        <div dir="ltr">FEDS — Football Elite Data Systems · {t(path.startsWith("/nations-league") ? "nationsSource" : "dataSource")}</div>
        <p className="mx-auto mt-2 max-w-3xl px-4 leading-relaxed">{t("legalNotice")}</p>
        <Link to="/privacy" className="mt-2 inline-block underline-offset-2 hover:text-foreground hover:underline">{t("privacyPolicy")}</Link>
      </footer>
      <nav className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-fit gap-1 rounded-2xl p-1.5 shadow-glow glass bg-background/60">
        {MODES.map((m, i) => (
          <Link key={m.key} to={m.links[0]?.to ?? "/"}
            className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-all md:px-4 md:text-sm",
              i === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
            <m.icon className="size-4" />
            <span className="hidden sm:inline">{t(m.key)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
