/**
 * Lightweight sliding-window rate limiter to protect public booking Server Actions
 * and API routes against spam/abuse. In multi-region production, swap the backing
 * Map for Upstash Redis / Vercel KV using the exact same interface.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  {
    maxRequests = 10,
    windowMs = 60_000,
    nowMs = Date.now(),
  }: { maxRequests?: number; windowMs?: number; nowMs?: number } = {}
): RateLimitResult {
  const windowStart = nowMs - windowMs;
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > windowStart);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const retryAfterMs = Math.max(0, oldest + windowMs - nowMs);
    buckets.set(key, timestamps);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  timestamps.push(nowMs);
  buckets.set(key, timestamps);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  buckets.clear();
}
