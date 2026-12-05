/**
 * Cost protection for the AI endpoints, which are public.
 *  - RateLimiter: a sliding-window limit per visitor (and one global limit), so one person cannot drain the AI credit.
 *  - TtlCache: repeated identical requests get the saved answer instead of a new paid call.
 * State lives in memory of the running server instance, so on serverless hosting it is best effort (each instance
 * keeps its own counters). It is a cheap first line of defence; add a Cloudflare rate-limiting rule for a hard cap.
 */

export const AI_GUARD = {
  /** AI calls (cache misses) allowed per visitor per window. */
  perVisitor: 10,
  /** AI calls allowed per server instance per window, across all visitors. */
  global: 200,
  windowMs: 60 * 60 * 1000,
  /** How long a saved answer is reused. */
  cacheTtlMs: 60 * 60 * 1000,
  cacheMaxEntries: 200,
} as const;

export type LimitResult = { ok: true } | { ok: false; retryAfterMs: number };

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private maxKeys = 5000) {}

  /** Records a call for `key` if allowed. */
  take(key: string, now = Date.now()): LimitResult {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { ok: false, retryAfterMs: this.windowMs - (now - recent[0]!) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > this.maxKeys) this.sweep(now);
    return { ok: true };
  }

  /** Whether `key` could make a call right now, without recording one. */
  peek(key: string, now = Date.now()): LimitResult {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    return recent.length >= this.limit ? { ok: false, retryAfterMs: this.windowMs - (now - recent[0]!) } : { ok: true };
  }

  private sweep(now: number) {
    for (const [k, v] of this.hits) if (v.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
  }
}

export class TtlCache<T> {
  private map = new Map<string, { value: T; at: number }>();
  constructor(private ttlMs: number, private maxEntries: number) {}

  get(key: string, now = Date.now()): T | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (now - e.at >= this.ttlMs) { this.map.delete(key); return undefined; }
    return e.value;
  }

  set(key: string, value: T, now = Date.now()) {
    this.map.delete(key);
    this.map.set(key, { value, at: now });
    while (this.map.size > this.maxEntries) this.map.delete(this.map.keys().next().value as string);
  }
}

/** Best-effort visitor id from proxy headers (Cloudflare sets cf-connecting-ip). */
export function visitorKey(headers: { get(name: string): string | null }): string {
  const ip = headers.get("cf-connecting-ip") || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip");
  return ip || "unknown";
}

export async function hashKey(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function limitMessage(retryAfterMs: number, lang: "ar" | "en"): string {
  const min = Math.max(1, Math.ceil(retryAfterMs / 60000));
  return lang === "ar"
    ? `وصلت للحد المسموح من طلبات الذكاء الاصطناعي. حاول مرة أخرى بعد ${min} دقيقة.`
    : `You have reached the AI request limit. Please try again in about ${min} minute(s).`;
}
