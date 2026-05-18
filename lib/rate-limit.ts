/**
 * In-memory rate limiter (sliding window counter).
 *
 * Pro MVP: vše je v paměti Node.js procesu.
 * V produkci nahradit Redis-backed limiterem (@upstash/ratelimit nebo ioredis).
 *
 * Thread safety: Next.js je single-threaded (V8), takže Map je bezpečná.
 */

interface WindowEntry {
  count:     number;
  resetAt:   number; // timestamp ms
}

interface RateLimitOptions {
  maxRequests: number;
  windowMs:    number; // délka okna v ms
}

interface RateLimitResult {
  limited:    boolean;
  remaining:  number;
  resetInMs:  number;
}

class RateLimiter {
  private store = new Map<string, WindowEntry>();
  private cleanupIntervalId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Čistíme expirované záznamy každých 5 minut
    if (typeof globalThis.setInterval !== "undefined") {
      this.cleanupIntervalId = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    }
  }

  check(key: string, options: RateLimitOptions): RateLimitResult {
    const now = Date.now();
    const entry = this.store.get(key);

    if (!entry || now > entry.resetAt) {
      // Nové okno
      this.store.set(key, { count: 1, resetAt: now + options.windowMs });
      return {
        limited:   false,
        remaining: options.maxRequests - 1,
        resetInMs: options.windowMs,
      };
    }

    entry.count++;
    this.store.set(key, entry);

    const remaining  = Math.max(0, options.maxRequests - entry.count);
    const resetInMs  = entry.resetAt - now;
    const limited    = entry.count > options.maxRequests;

    return { limited, remaining, resetInMs };
  }

  // Ruční reset (pro testy)
  reset(key: string): void {
    this.store.delete(key);
  }

  // Odstraní expirované záznamy
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.resetAt) this.store.delete(key);
    }
  }

  destroy(): void {
    if (this.cleanupIntervalId) {
      clearInterval(this.cleanupIntervalId);
    }
    this.store.clear();
  }
}

// Singleton (sdílený v rámci Node.js procesu)
const globalForRL = globalThis as unknown as { rateLimiter?: RateLimiter };
export const rateLimiter = globalForRL.rateLimiter ?? new RateLimiter();
if (process.env.NODE_ENV !== "production") {
  globalForRL.rateLimiter = rateLimiter;
}

// ─── Přednastavené limity ─────────────────────────────────────

export const LIMITS = {
  login:    { maxRequests: 5,  windowMs: 15 * 60 * 1000 }, // 5 / 15 min
  upload:   { maxRequests: 20, windowMs: 60 * 60 * 1000 }, // 20 / hod
  api:      { maxRequests: 120, windowMs: 60 * 1000 },     // 120 / min
  comment:  { maxRequests: 30, windowMs: 60 * 1000 },      // 30 / min
} as const;
