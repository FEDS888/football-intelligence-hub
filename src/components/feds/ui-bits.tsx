import { useState, type ReactNode } from "react";
import { badgeUrl, photoUrl } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Badge({ code, className }: { code?: number | undefined; className?: string }) {
  if (!code) return null;
  return <img src={badgeUrl(code)} alt="" loading="lazy" className={cn("size-6 object-contain", className)} />;
}

export function PlayerPhoto({ code, name, className }: { code: number; name: string; className?: string }) {
  const [err, setErr] = useState(false);
  if (err)
    return (
      <div className={cn("grid place-items-center rounded-md bg-secondary font-display font-bold text-muted-foreground", className)}>
        {name.slice(0, 2).toUpperCase()}
      </div>
    );
  return <img src={photoUrl(code)} alt={name} onError={() => setErr(true)} loading="lazy" className={cn("object-cover object-top", className)} />;
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 backdrop-blur-md", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ eyebrow, title, sub }: { eyebrow: string; title: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-8">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">{eyebrow}</p>
      <h1 className="mt-2 text-3xl font-black md:text-5xl">{title}</h1>
      {sub && <p className="mt-3 max-w-2xl text-muted-foreground">{sub}</p>}
    </header>
  );
}

export function Stat({ label, value, accent }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-lg border bg-secondary/40 px-4 py-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("num mt-1 text-2xl font-bold", accent && "text-primary")}>{value}</div>
    </div>
  );
}

export function ProbBar({ h, d, a }: { h: number; d: number; a: number }) {
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted" dir="ltr">
      <div className="bg-primary" style={{ width: `${h * 100}%` }} />
      <div className="bg-muted-foreground/50" style={{ width: `${d * 100}%` }} />
      <div className="bg-accent" style={{ width: `${a * 100}%` }} />
    </div>
  );
}

export function Fdr({ v }: { v: number }) {
  const cls = v <= 2 ? "bg-success text-primary-foreground" : v === 3 ? "bg-muted-foreground/40 text-foreground" : v === 4 ? "bg-accent text-accent-foreground" : "bg-destructive text-destructive-foreground";
  return <span className={cn("num inline-grid size-6 place-items-center rounded text-xs font-bold", cls)}>{v}</span>;
}

export function BulletList({ items, tone = "primary" }: { items: string[]; tone?: "primary" | "accent" | "destructive" }) {
  const dot = tone === "primary" ? "bg-primary" : tone === "accent" ? "bg-accent" : "bg-destructive";
  return (
    <ul className="space-y-2">
      {items.map((s, i) => (
        <li key={i} className="flex gap-3 text-sm leading-relaxed">
          <span className={cn("mt-2 size-1.5 shrink-0 rounded-full", dot)} />
          <span>{s}</span>
        </li>
      ))}
    </ul>
  );
}
