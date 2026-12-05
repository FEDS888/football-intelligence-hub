import { describe, expect, it } from "vitest";
import { RateLimiter, TtlCache, hashKey, limitMessage, visitorKey } from "@/lib/ai-guard";

describe("RateLimiter", () => {
  it("allows up to the limit, then blocks with a retry time", () => {
    const r = new RateLimiter(2, 1000);
    expect(r.take("a", 0).ok).toBe(true);
    expect(r.take("a", 100).ok).toBe(true);
    const blocked = r.take("a", 200);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.retryAfterMs).toBe(800);
  });
  it("frees a slot when the window passes and tracks visitors separately", () => {
    const r = new RateLimiter(1, 1000);
    expect(r.take("a", 0).ok).toBe(true);
    expect(r.take("b", 0).ok).toBe(true);
    expect(r.take("a", 500).ok).toBe(false);
    expect(r.take("a", 1001).ok).toBe(true);
  });
  it("peek does not use up a slot", () => {
    const r = new RateLimiter(1, 1000);
    expect(r.peek("a", 0).ok).toBe(true);
    expect(r.peek("a", 1).ok).toBe(true);
    r.take("a", 2);
    expect(r.peek("a", 3).ok).toBe(false);
  });
});

describe("TtlCache", () => {
  it("returns saved values until they expire", () => {
    const c = new TtlCache<string>(1000, 10);
    c.set("k", "v", 0);
    expect(c.get("k", 999)).toBe("v");
    expect(c.get("k", 1000)).toBeUndefined();
  });
  it("drops the oldest entry past the size limit", () => {
    const c = new TtlCache<number>(1000, 2);
    c.set("a", 1, 0); c.set("b", 2, 0); c.set("c", 3, 0);
    expect(c.get("a", 1)).toBeUndefined();
    expect(c.get("c", 1)).toBe(3);
  });
});

describe("helpers", () => {
  it("hashes the same text to the same key and different text differently", async () => {
    expect(await hashKey("x")).toBe(await hashKey("x"));
    expect(await hashKey("x")).not.toBe(await hashKey("y"));
  });
  it("reads the visitor from proxy headers", () => {
    const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
    expect(visitorKey(h({ "cf-connecting-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(visitorKey(h({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
    expect(visitorKey(h({}))).toBe("unknown");
  });
  it("writes the limit message in both languages", () => {
    expect(limitMessage(90_000, "en")).toContain("2 minute");
    expect(limitMessage(1, "ar")).toContain("دقيقة");
  });
});
