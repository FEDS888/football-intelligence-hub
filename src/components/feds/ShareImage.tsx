import { useState, type ReactElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Share2 } from "lucide-react";
import { ClubBadge, PlayerKit } from "@/components/feds/Kit";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

// Ready-to-post images for social media, drawn as SVG and turned into a PNG in the browser.
// Only our own drawings and data: no crests, no photos (see src/lib/kits.ts and the footer notice).

const W = 1080, H = 1350;
const FONT = "system-ui, -apple-system, 'Segoe UI', Tahoma, Arial, sans-serif";
const BG = "#0B0F14", CARD = "#141A22", TEXT = "#F2F5F7", MUTED = "#8A96A3", GREEN = "#00E58F", BLUE = "#3BA8FF", GREY = "#4A5562";
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** Direction from the first strong character, so "Premier League · الجولة 16" stays left-to-right. */
const isRtl = (s: string) => /^[^A-Za-z؀-ۿ]*[؀-ۿ]/.test(s);
/** Keeps numbers and Latin runs in one piece inside Arabic text (Unicode isolate). */
const iso = (s: string | number) => `⁦${s}⁩`;

/** Arabic sentences stay right-to-left even when they start with an English name; Latin/number runs are isolated. */
const forRtl = (s: string) => s.replace(/[A-Za-z0-9][A-Za-z0-9 .'’%:+\-–]*[A-Za-z0-9%]|[A-Za-z0-9]/g, (m) => iso(m));
const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

function T({ x, y, size, color = TEXT, weight = 700, anchor = "middle", rtl, children }: { x: number; y: number; size: number; color?: string; weight?: number; anchor?: "start" | "middle" | "end"; rtl?: boolean; children: string }) {
  const r = rtl ?? isRtl(children);
  return <text x={x} y={y} fontSize={size} fill={color} fontWeight={weight} textAnchor={anchor} fontFamily={FONT} direction={r ? "rtl" : "ltr"}>{r ? forRtl(children) : children}</text>;
}

function Frame({ children, footer }: { children: ReactNode; footer: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill={BG} />
      <rect x={0} y={0} width={W} height={10} fill={GREEN} />
      <rect x={60} y={60} width={84} height={84} rx={20} fill={GREEN} />
      <T x={102} y={120} size={50} color={BG} weight={900}>F</T>
      <T x={166} y={118} size={50} weight={900} anchor="start">FEDS</T>
      <T x={1020} y={116} size={26} color={MUTED} weight={500} anchor="end">Football Elite Data Systems</T>
      {children}
      <T x={540} y={1300} size={22} color={MUTED} weight={400}>{footer}</T>
    </svg>
  );
}

export type ShareTeam = { name: string; code?: number | undefined; short: string };
export type ShareMatch = {
  competition: string;
  when: string;
  home: ShareTeam;
  away: ShareTeam;
  /** final score, or null before kick-off */
  score: [number, number] | null;
  pred: { home: number; draw: number; away: number; score: [number, number] };
};

/** Match card: prediction before the game, prediction vs result after it. */
export function MatchShareCard({ m, labels }: { m: ShareMatch; labels: { prediction: string; draw: string; likely: string; hit: string; miss: string; note: string } }) {
  const done = m.score != null;
  const pick = m.pred.home >= m.pred.draw && m.pred.home >= m.pred.away ? 1 : m.pred.away >= m.pred.draw ? -1 : 0;
  const hit = done ? pick === Math.sign(m.score![0] - m.score![1]) : null;
  const bar = 900, x0 = 90;
  const wH = bar * m.pred.home, wD = bar * m.pred.draw;
  return (
    <Frame footer={labels.note}>
      <T x={540} y={250} size={34} color={MUTED} weight={500}>{m.competition}</T>
      <T x={540} y={300} size={30} color={MUTED} weight={400}>{m.when}</T>
      <rect x={60} y={360} width={960} height={520} rx={36} fill={CARD} />
      <svg x={150} y={410} width={240} height={240}><ClubBadge teamCode={m.home.code} short={m.home.short} className="" /></svg>
      <svg x={690} y={410} width={240} height={240}><ClubBadge teamCode={m.away.code} short={m.away.short} className="" /></svg>
      <T x={270} y={720} size={44} color={GREEN}>{m.home.name}</T>
      <T x={810} y={720} size={44} color={BLUE}>{m.away.name}</T>
      <T x={540} y={560} size={done ? 110 : 80} weight={900}>{done ? `${m.score![0]} - ${m.score![1]}` : "VS"}</T>
      {done && <T x={540} y={640} size={30} color={MUTED} weight={500}>FT</T>}
      <T x={540} y={830} size={30} color={MUTED} weight={500}>{`${labels.likely}: ${iso(`${m.pred.score[0]} - ${m.pred.score[1]}`)}`}</T>

      <T x={540} y={960} size={36}>{labels.prediction}</T>
      <rect x={x0} y={995} width={bar} height={34} rx={17} fill={GREY} />
      <rect x={x0} y={995} width={wH} height={34} rx={17} fill={GREEN} />
      <rect x={x0 + wH + wD} y={995} width={bar - wH - wD} height={34} rx={17} fill={BLUE} />
      <T x={x0} y={1090} size={52} color={GREEN} anchor="start" weight={900}>{pct(m.pred.home)}</T>
      <T x={540} y={1090} size={34} color={MUTED} weight={500}>{`${labels.draw} ${iso(pct(m.pred.draw))}`}</T>
      <T x={x0 + bar} y={1090} size={52} color={BLUE} anchor="end" weight={900}>{pct(m.pred.away)}</T>
      {hit != null ? (
        <g>
          <rect x={290} y={1140} width={500} height={84} rx={42} fill={hit ? GREEN : GREY} />
          <T x={540} y={1196} size={38} color={hit ? BG : TEXT} weight={900}>{hit ? `✓ ${labels.hit}` : labels.miss}</T>
        </g>
      ) : <g />}
    </Frame>
  );
}

export type ShareSquadPlayer = { name: string; pos: number; teamCode?: number | undefined; short: string; pts: number; captain?: boolean };

/** Weekly fantasy card: best XI on a pitch with the captain and expected points. */
export function SquadShareCard({ gw, xi, total, labels }: { gw: number; xi: ShareSquadPlayer[]; total: number; labels: { title: string; expected: string; captain: string; note: string } }) {
  const rows = [1, 2, 3, 4].map((p) => xi.filter((x) => x.pos === p));
  const cap = xi.find((x) => x.captain);
  return (
    <Frame footer={labels.note}>
      <T x={540} y={240} size={46}>{`${labels.title} · ${iso(`GW${gw}`)}`}</T>
      <T x={540} y={295} size={32} color={MUTED} weight={500}>{`${labels.expected}: ${iso(total.toFixed(1))}${cap ? ` · ${labels.captain}: ${iso(cap.name)}` : ""}`}</T>
      <rect x={60} y={340} width={960} height={900} rx={36} fill="#0F3B26" />
      <rect x={90} y={370} width={900} height={840} rx={20} fill="none" stroke="#2E7D55" strokeWidth={3} />
      <line x1={90} y1={790} x2={990} y2={790} stroke="#2E7D55" strokeWidth={3} />
      <circle cx={540} cy={790} r={90} fill="none" stroke="#2E7D55" strokeWidth={3} />
      {rows.map((row, ri) => row.map((p, i) => {
        const cx = 90 + ((i + 1) * 900) / (row.length + 1);
        const cy = 400 + ri * 205;
        // Name plates must fit the space each player gets in a crowded row.
        const plate = Math.min(190, 900 / (row.length + 1) - 12);
        const max = Math.max(8, Math.floor(plate / 13));
        return (
          <g key={`${ri}-${i}`}>
            <svg x={cx - 60} y={cy} width={120} height={120}><PlayerKit teamCode={p.teamCode} short={p.short} goalkeeper={p.pos === 1} className="" /></svg>
            {p.captain ? <g><circle cx={cx + 52} cy={cy + 14} r={20} fill="#FFC53D" /><T x={cx + 52} y={cy + 23} size={24} color={BG} weight={900}>C</T></g> : <g />}
            <rect x={cx - plate / 2} y={cy + 122} width={plate} height={40} rx={8} fill="rgba(0,0,0,0.65)" />
            <T x={cx} y={cy + 151} size={22}>{p.name.length > max ? `${p.name.slice(0, max - 1)}…` : p.name}</T>
            <T x={cx} y={cy + 190} size={24} color={GREEN}>{(p.pts * (p.captain ? 2 : 1)).toFixed(1)}</T>
          </g>
        );
      }))}
    </Frame>
  );
}

/** Draws a card off-screen and returns it as a PNG. */
export async function cardToPng(card: ReactElement): Promise<Blob> {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;height:${H}px;pointer-events:none`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(card));
    const svg = host.querySelector("svg");
    if (!svg) throw new Error("card not rendered");
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.getContext("2d")!.drawImage(img, 0, 0, W, H);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("png failed");
    return blob;
  } finally {
    root.unmount();
    host.remove();
  }
}

/** Shares the files (phones) or downloads them one by one (computers). */
export async function shareOrDownload(files: File[]) {
  if (navigator.canShare?.({ files })) {
    await navigator.share({ files }).catch(() => {});
    return;
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    await new Promise((r) => setTimeout(r, 300));
  }
}

/** Turns the given SVG card into a PNG and shares it (phones) or downloads it (computers). */
export function ShareImageButton({ card, fileName, size = "sm" }: { card: () => ReactElement; fileName: string; size?: "sm" | "default" }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const make = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const blob = await cardToPng(card());
      await shareOrDownload([new File([blob], `${fileName}.png`, { type: "image/png" })]);
    } catch (e) {
      console.error("[share] image failed", e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button type="button" variant="outline" size={size} onClick={() => void make()} disabled={busy}>
        <Share2 />{busy ? t("shareMaking") : t("shareImage")}
      </Button>
      {failed && <span role="alert" className="text-xs text-destructive">{t("shareFailed")}</span>}
    </>
  );
}

/** Splits text into lines of about `max` characters on word boundaries (SVG has no automatic wrapping). */
export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if (cur && (cur + " " + w).length > max) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Insight card: one surprising number, a headline and two or three lines of context. */
export function InsightShareCard({ tag, value, headline, detail, teamCode, short, player, note }: {
  tag: string; value: string; headline: string; detail: string; teamCode?: number | undefined; short?: string | undefined;
  player?: { pos: number } | undefined; note: string;
}) {
  const head = wrap(headline, 26).slice(0, 3);
  const body = wrap(detail, 40).slice(0, 5);
  const rtl = hasArabic(headline);
  const pill = Math.min(880, 80 + tag.length * 22);
  return (
    <Frame footer={note}>
      <rect x={60} y={200} width={960} height={1030} rx={36} fill={CARD} />
      <rect x={540 - pill / 2} y={240} width={pill} height={60} rx={30} fill={GREEN} />
      <T x={540} y={282} size={30} color={BG} weight={900}>{tag}</T>
      <svg x={390} y={340} width={300} height={300}>
        {player ? <PlayerKit teamCode={teamCode} short={short} goalkeeper={player.pos === 1} className="" /> : <ClubBadge teamCode={teamCode} short={short} className="" />}
      </svg>
      <T x={540} y={760} size={110} color={GREEN} weight={900}>{value}</T>
      {head.map((l, i) => <T key={`h${i}`} x={540} y={850 + i * 60} size={50} rtl={rtl}>{l}</T>)}
      {body.map((l, i) => <T key={`b${i}`} x={540} y={850 + head.length * 60 + 30 + i * 44} size={32} color={MUTED} weight={500} rtl={rtl}>{l}</T>)}
    </Frame>
  );
}
