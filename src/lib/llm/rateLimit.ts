/**
 * Lightweight per-IP + global daily rate limiter for server-funded frontier AI calls.
 *
 * - Never throttles BYOK requests (user supplied their own API key) or localhost dev.
 * - Uses Upstash Redis REST automatically if UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *   are set in Vercel; otherwise falls back to an in-memory per-instance 24h counter.
 */

export interface RateLimitResult {
  allowed: boolean;
  reason?: "ip-limit" | "global-limit";
  remaining: number;
  limit: number;
  resetAtIso: string;
}

const DEFAULT_IP_DAILY_LIMIT = 5;
const DEFAULT_GLOBAL_DAILY_LIMIT = 150;
const DAY_SECONDS = 86_400;

interface MemoryBucket {
  dayKey: string;
  globalCount: number;
  byIp: Map<string, number>;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __makeableRateLimit?: MemoryBucket;
};

function getUtcDayKey(): { dayKey: string; resetAtIso: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const reset = new Date(Date.UTC(y, now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return {
    dayKey: `${y}-${m}-${d}`,
    resetAtIso: reset.toISOString(),
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

function getMemoryBucket(dayKey: string): MemoryBucket {
  const existing = globalForRateLimit.__makeableRateLimit;
  if (existing && existing.dayKey === dayKey) {
    return existing;
  }
  const fresh: MemoryBucket = {
    dayKey,
    globalCount: 0,
    byIp: new Map<string, number>(),
  };
  globalForRateLimit.__makeableRateLimit = fresh;
  return fresh;
}

async function upstashIncrWithTtl(
  url: string,
  token: string,
  key: string,
  ttlSeconds: number
): Promise<number | null> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, ttlSeconds, "NX"],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(data?.[0]?.result);
    return Number.isFinite(count) ? count : null;
  } catch {
    return null;
  }
}

async function upstashGetCounts(
  url: string,
  token: string,
  keys: [string, string]
): Promise<[number, number] | null> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["GET", keys[0]],
        ["GET", keys[1]],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: unknown }>;
    const first = data?.[0]?.result == null ? 0 : Number(data[0].result);
    const second = data?.[1]?.result == null ? 0 : Number(data[1].result);
    if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
    return [first, second];
  } catch {
    return null;
  }
}

/**
 * Read-only check of remaining daily quota without consuming a request.
 */
export async function peekServerAiRateLimit(
  request: Request,
  options: {
    isServerFunded: boolean;
    isLocalhost?: boolean;
    scope?: string;
  }
): Promise<RateLimitResult> {
  const ipLimit = parsePositiveInt(
    process.env.MAKEABLE_DAILY_IP_LIMIT,
    DEFAULT_IP_DAILY_LIMIT
  );
  const globalLimit = parsePositiveInt(
    process.env.MAKEABLE_DAILY_GLOBAL_LIMIT,
    DEFAULT_GLOBAL_DAILY_LIMIT
  );
  const { dayKey, resetAtIso } = getUtcDayKey();

  if (!options.isServerFunded || options.isLocalhost) {
    return {
      allowed: true,
      remaining: ipLimit,
      limit: ipLimit,
      resetAtIso,
    };
  }

  const ip = extractClientIp(request);
  const scopePrefix = options.scope ?? "ai";

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (redisUrl && redisToken) {
    const counts = await upstashGetCounts(redisUrl, redisToken, [
      `makeable:rl:${scopePrefix}:global:${dayKey}`,
      `makeable:rl:${scopePrefix}:ip:${dayKey}:${ip}`,
    ]);
    if (counts) {
      const [globalCount, ipCount] = counts;
      if (globalCount >= globalLimit) {
        return {
          allowed: false,
          reason: "global-limit",
          remaining: 0,
          limit: ipLimit,
          resetAtIso,
        };
      }
      if (ipCount >= ipLimit) {
        return {
          allowed: false,
          reason: "ip-limit",
          remaining: 0,
          limit: ipLimit,
          resetAtIso,
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, ipLimit - ipCount),
        limit: ipLimit,
        resetAtIso,
      };
    }
  }

  const bucket = getMemoryBucket(dayKey);
  if (bucket.globalCount >= globalLimit) {
    return {
      allowed: false,
      reason: "global-limit",
      remaining: 0,
      limit: ipLimit,
      resetAtIso,
    };
  }
  const currentIp = bucket.byIp.get(ip) ?? 0;
  if (currentIp >= ipLimit) {
    return {
      allowed: false,
      reason: "ip-limit",
      remaining: 0,
      limit: ipLimit,
      resetAtIso,
    };
  }
  return {
    allowed: true,
    remaining: Math.max(0, ipLimit - currentIp),
    limit: ipLimit,
    resetAtIso,
  };
}

export async function checkServerAiRateLimit(
  request: Request,
  options: {
    isServerFunded: boolean;
    isLocalhost?: boolean;
    scope?: string;
  }
): Promise<RateLimitResult> {
  const ipLimit = parsePositiveInt(
    process.env.MAKEABLE_DAILY_IP_LIMIT,
    DEFAULT_IP_DAILY_LIMIT
  );
  const globalLimit = parsePositiveInt(
    process.env.MAKEABLE_DAILY_GLOBAL_LIMIT,
    DEFAULT_GLOBAL_DAILY_LIMIT
  );
  const { dayKey, resetAtIso } = getUtcDayKey();

  // Never throttle user-provided BYOK keys or localhost testing
  if (!options.isServerFunded || options.isLocalhost) {
    return {
      allowed: true,
      remaining: ipLimit,
      limit: ipLimit,
      resetAtIso,
    };
  }

  const ip = extractClientIp(request);
  const scopePrefix = options.scope ?? "ai";

  // Prefer shared Upstash Redis when configured on Vercel
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (redisUrl && redisToken) {
    const [globalCount, ipCount] = await Promise.all([
      upstashIncrWithTtl(
        redisUrl,
        redisToken,
        `makeable:rl:${scopePrefix}:global:${dayKey}`,
        DAY_SECONDS
      ),
      upstashIncrWithTtl(
        redisUrl,
        redisToken,
        `makeable:rl:${scopePrefix}:ip:${dayKey}:${ip}`,
        DAY_SECONDS
      ),
    ]);

    if (globalCount !== null && ipCount !== null) {
      if (globalCount > globalLimit) {
        return {
          allowed: false,
          reason: "global-limit",
          remaining: 0,
          limit: ipLimit,
          resetAtIso,
        };
      }
      if (ipCount > ipLimit) {
        return {
          allowed: false,
          reason: "ip-limit",
          remaining: 0,
          limit: ipLimit,
          resetAtIso,
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, ipLimit - ipCount),
        limit: ipLimit,
        resetAtIso,
      };
    }
  }

  // Fallback: per-instance rolling UTC day memory bucket
  const bucket = getMemoryBucket(dayKey);
  if (bucket.globalCount >= globalLimit) {
    return {
      allowed: false,
      reason: "global-limit",
      remaining: 0,
      limit: ipLimit,
      resetAtIso,
    };
  }

  const currentIp = bucket.byIp.get(ip) ?? 0;
  if (currentIp >= ipLimit) {
    return {
      allowed: false,
      reason: "ip-limit",
      remaining: 0,
      limit: ipLimit,
      resetAtIso,
    };
  }

  bucket.globalCount += 1;
  bucket.byIp.set(ip, currentIp + 1);

  return {
    allowed: true,
    remaining: Math.max(0, ipLimit - (currentIp + 1)),
    limit: ipLimit,
    resetAtIso,
  };
}

export function resetInMemoryRateLimitForTests(): void {
  globalForRateLimit.__makeableRateLimit = undefined;
}
