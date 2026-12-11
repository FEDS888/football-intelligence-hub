import { useId } from "react";
import { kitFor, type Kit } from "@/lib/kits";
import { cn } from "@/lib/utils";

// Drawn shirt and badge in club colours. No crests, sponsors or photos: see src/lib/kits.ts.

const SHIRT = "M20 6 L7 13 L3 27 L13 30 L16 23 L16 60 L48 60 L48 23 L51 30 L61 27 L57 13 L44 6 Q32 13 20 6 Z";
const BODY = "M20 6 Q32 13 44 6 L48 23 L48 60 L16 60 L16 23 Z";
const LEFT_SLEEVE = "M20 6 L7 13 L3 27 L13 30 L16 23 Z";
const RIGHT_SLEEVE = "M44 6 L57 13 L61 27 L51 30 L48 23 Z";

function Pattern({ kit, clip }: { kit: Kit; clip: string }) {
  if (kit.pattern === "stripes")
    return <g clipPath={`url(#${clip})`}>{[0, 1, 2, 3].map((i) => <rect key={i} x={18 + i * 8} y={0} width={4} height={64} fill={kit.second} />)}</g>;
  if (kit.pattern === "halves") return <rect x={32} y={0} width={32} height={64} fill={kit.second} clipPath={`url(#${clip})`} />;
  if (kit.pattern === "hoops")
    return <g clipPath={`url(#${clip})`}>{[0, 1, 2].map((i) => <rect key={i} x={0} y={20 + i * 14} width={64} height={7} fill={kit.second} />)}</g>;
  return null;
}

/** Club code; on patterned shirts it sits on a dark plate so stripes don't swallow it. */
function CodeLabel({ kit, y, size }: { kit: Kit; y: number; size: number }) {
  const plate = kit.pattern !== "solid";
  const w = size * 2.7, h = size * 1.3;
  return (
    <>
      {plate && <rect x={32 - w / 2} y={y - size * 0.98} width={w} height={h} rx={3} fill="rgba(0,0,0,0.6)" />}
      <text x={32} y={y} textAnchor="middle" fontSize={size} fontWeight={800} fill={plate ? "#FFFFFF" : kit.text}
        stroke={plate ? "none" : kit.text === "#FFFFFF" ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.5)"} strokeWidth={0.6} paintOrder="stroke"
        fontFamily="system-ui, sans-serif">{kit.short}</text>
    </>
  );
}

/** A player's shirt: club colours, club code on the chest; goalkeepers get a keeper shirt. */
export function PlayerKit({ teamCode, short, goalkeeper = false, className, title }: {
  teamCode: number | undefined; short?: string | undefined; goalkeeper?: boolean; className?: string | undefined; title?: string | undefined;
}) {
  const kit = kitFor(teamCode, short, goalkeeper);
  const clip = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} role="img" aria-label={title ?? kit.short}>
      <defs><clipPath id={clip}><path d={BODY} /></clipPath></defs>
      <path d={SHIRT} fill={kit.body} />
      <Pattern kit={kit} clip={clip} />
      <path d={LEFT_SLEEVE} fill={kit.sleeves} />
      <path d={RIGHT_SLEEVE} fill={kit.sleeves} />
      <path d={SHIRT} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={1.2} strokeLinejoin="round" />
      {kit.short && <CodeLabel kit={kit} y={41} size={11} />}
    </svg>
  );
}

/** A club badge: plain shield in club colours with the club code. Not the club's crest. */
export function ClubBadge({ teamCode, short, className }: { teamCode: number | undefined; short?: string | undefined; className?: string | undefined }) {
  const kit = kitFor(teamCode, short);
  const clip = useId().replace(/:/g, "");
  const shield = "M6 4 H58 V30 Q58 52 32 61 Q6 52 6 30 Z";
  const accent = kit.second !== kit.body ? kit.second : kit.sleeves !== kit.body ? kit.sleeves : "rgba(0,0,0,0.25)";
  return (
    <svg viewBox="0 0 64 64" className={cn("size-6 shrink-0", className)} role="img" aria-label={kit.short}>
      <defs><clipPath id={clip}><path d={shield} /></clipPath></defs>
      <path d={shield} fill={kit.body} />
      <g clipPath={`url(#${clip})`}>
        {kit.pattern === "stripes" ? [0, 1, 2].map((i) => <rect key={i} x={16 + i * 12} y={0} width={6} height={64} fill={accent} />)
          : kit.pattern === "halves" ? <rect x={32} y={0} width={32} height={64} fill={accent} />
          : <rect x={0} y={4} width={64} height={11} fill={accent} />}
      </g>
      <path d={shield} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={1.5} />
      {kit.short && <CodeLabel kit={kit} y={42} size={15} />}
    </svg>
  );
}
