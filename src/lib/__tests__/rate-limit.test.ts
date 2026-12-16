import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimitStore } from "@/lib/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows requests within the limit and blocks excess requests", () => {
    const baseTime = 1_000_000;

    expect(
      checkRateLimit("ip:1", { maxRequests: 2, windowMs: 60_000, nowMs: baseTime })
        .allowed
    ).toBe(true);
    expect(
      checkRateLimit("ip:1", {
        maxRequests: 2,
        windowMs: 60_000,
        nowMs: baseTime + 1000,
      }).allowed
    ).toBe(true);

    const blocked = checkRateLimit("ip:1", {
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: baseTime + 2000,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(58);
  });

  it("resets after the sliding window expires", () => {
    const baseTime = 2_000_000;

    checkRateLimit("ip:2", { maxRequests: 1, windowMs: 10_000, nowMs: baseTime });
    expect(
      checkRateLimit("ip:2", {
        maxRequests: 1,
        windowMs: 10_000,
        nowMs: baseTime + 5_000,
      }).allowed
    ).toBe(false);

    expect(
      checkRateLimit("ip:2", {
        maxRequests: 1,
        windowMs: 10_000,
        nowMs: baseTime + 10_001,
      }).allowed
    ).toBe(true);
  });
});
