import { createHash, randomUUID } from "node:crypto";

export interface CompetitorSearchRateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

type Fetcher = typeof fetch;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const REQUEST_TIMEOUT_MS = 3_000;

const SLIDING_WINDOW_SCRIPT = [
  "local key = KEYS[1]",
  "local now = tonumber(ARGV[1])",
  "local window = tonumber(ARGV[2])",
  "local limit = tonumber(ARGV[3])",
  "redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)",
  "local count = redis.call('ZCARD', key)",
  "if count >= limit then",
  "  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')",
  "  local retryAt = now + window",
  "  if oldest[2] then retryAt = tonumber(oldest[2]) + window end",
  "  return {0, 0, retryAt}",
  "end",
  "redis.call('ZADD', key, now, ARGV[4])",
  "redis.call('PEXPIRE', key, window)",
  "return {1, limit - count - 1, now + window}",
].join("\n");

function asFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Distributed, user-scoped sliding-window limit for pre-Workspace discovery.
 * Uses the existing Upstash REST credentials and fails closed when Redis is
 * unavailable, so serverless instance churn cannot reset the user's quota.
 */
export class CompetitorSearchRateLimiter {
  private readonly fetcher: Fetcher;
  private readonly now: () => number;

  public constructor(fetcher: Fetcher = fetch, now: () => number = Date.now) {
    this.fetcher = fetcher;
    this.now = now;
  }

  public async consume(userId: string): Promise<CompetitorSearchRateLimitDecision> {
    const endpoint = process.env.UPSTASH_REDIS_REST_URL?.trim();
    const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
    if (!endpoint || !token) {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_NOT_CONFIGURED");
    }

    let redisUrl: URL;
    try {
      redisUrl = new URL(endpoint);
    } catch {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_MISCONFIGURED");
    }
    if (
      redisUrl.protocol !== "https:" ||
      !redisUrl.hostname ||
      redisUrl.username ||
      redisUrl.password ||
      redisUrl.search ||
      redisUrl.hash
    ) {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_MISCONFIGURED");
    }

    const now = this.now();
    const userKey = createHash("sha256").update(userId).digest("hex");
    const redisKey = `oxenn:competitor-discovery:v1:${userKey}`;
    const command = [
      "EVAL",
      SLIDING_WINDOW_SCRIPT,
      "1",
      redisKey,
      String(now),
      String(WINDOW_MS),
      String(MAX_REQUESTS),
      randomUUID(),
    ];

    let response: Response;
    try {
      response = await this.fetcher(redisUrl.toString(), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(command),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
    }

    if (!response.ok) {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
    }
    if (typeof payload !== "object" || payload === null || !Array.isArray((payload as { result?: unknown }).result)) {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
    }

    const result = (payload as { result: unknown[] }).result;
    const allowed = asFiniteNumber(result[0]);
    const remaining = asFiniteNumber(result[1]);
    const resetAt = asFiniteNumber(result[2]);
    if (
      allowed === null || (allowed !== 0 && allowed !== 1) ||
      remaining === null || !Number.isInteger(remaining) || remaining < 0 || remaining >= MAX_REQUESTS ||
      resetAt === null || resetAt < 0
    ) {
      throw new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
    }

    return {
      allowed: allowed === 1,
      remaining: Math.max(0, Math.floor(remaining)),
      retryAfterSeconds: allowed === 1 ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  }
}
