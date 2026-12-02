import crypto from 'node:crypto';

/**
 * Derives a deterministic, Firestore-safe order document ID from restaurantId and
 * client-supplied requestId. Because Firestore rules forbid overwriting an existing
 * order on create, replays with the same requestId (even across server restarts)
 * cannot create duplicate order documents.
 */
export function deriveDeterministicOrderId(restaurantId: string, requestId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${restaurantId.trim()}:${requestId.trim()}`)
    .digest('hex')
    .slice(0, 24);
  return `ord_${hash}`;
}

/**
 * Validates that a URL is empty, a safe http(s) URL, or a clean root-relative path.
 * Blocks javascript:, data:, vbscript:, and control-character injections.
 */
export function isSafeHttpOrRelativeUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 1000) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return true;
  return false;
}

/**
 * Strips sensitive tokens, API keys, and email addresses before emitting server logs.
 */
export function sanitizeErrorForLogs(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 400);
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight, memory-bounded fixed-window rate limiter for Express API endpoints.
 */
export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();
  private readonly maxEntries: number;

  constructor(maxEntries: number = 5000) {
    this.maxEntries = maxEntries;
  }

  private prune(now: number): void {
    if (this.buckets.size < this.maxEntries) return;
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
    if (this.buckets.size >= this.maxEntries) {
      const overflow = this.buckets.size - Math.floor(this.maxEntries * 0.8);
      let removed = 0;
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  check(key: string, maxRequests: number, windowMs: number, now: number = Date.now()): RateLimitResult {
    this.prune(now);
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        retryAfterSeconds: Math.ceil(windowMs / 1000),
      };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
}
