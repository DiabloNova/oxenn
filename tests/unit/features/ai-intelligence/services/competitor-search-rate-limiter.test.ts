import { afterEach, describe, expect, it, vi } from "vitest";
import { CompetitorSearchRateLimiter } from "@/features/ai-intelligence/services/competitor-search-rate-limiter";

const NOW = 1_800_000_000_000;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CompetitorSearchRateLimiter", () => {
  it("uses an atomic Upstash sliding window keyed by a hash of the authenticated user", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-test-token");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: [1, 4, NOW + 600_000] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    const limiter = new CompetitorSearchRateLimiter(fetcher as unknown as typeof fetch, () => NOW);

    await expect(limiter.consume("user-private-id")).resolves.toEqual({
      allowed: true,
      remaining: 4,
      retryAfterSeconds: 0,
    });

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://redis.example.upstash.io/");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer redis-test-token");
    const command = JSON.parse(String(init?.body)) as string[];
    expect(command.slice(0, 3)).toEqual(["EVAL", expect.any(String), "1"]);
    expect(command[3]).toMatch(/^oxenn:competitor-discovery:v1:[a-f0-9]{64}$/);
    expect(command[3]).not.toContain("user-private-id");
    expect(command.slice(4, 7)).toEqual([String(NOW), "600000", "5"]);
    expect(init?.redirect).toBe("error");
  });

  it("returns the remaining wait when the user has reached the sliding-window limit", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-test-token");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: [0, 0, NOW + 12_500] }), {
      status: 200,
    }));
    const limiter = new CompetitorSearchRateLimiter(fetcher as unknown as typeof fetch, () => NOW);

    await expect(limiter.consume("user-1")).resolves.toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 13,
    });
  });

  it("fails closed when the shared Redis rate-limit service is not configured", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    const fetcher = vi.fn();
    const limiter = new CompetitorSearchRateLimiter(fetcher as unknown as typeof fetch, () => NOW);

    await expect(limiter.consume("user-1")).rejects.toThrow("COMPETITOR_SEARCH_RATE_LIMIT_NOT_CONFIGURED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects insecure or credential-bearing Redis endpoints", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-test-token");
    const fetcher = vi.fn();
    const limiter = new CompetitorSearchRateLimiter(fetcher as unknown as typeof fetch, () => NOW);

    await expect(limiter.consume("user-1")).rejects.toThrow("COMPETITOR_SEARCH_RATE_LIMIT_MISCONFIGURED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails closed when Upstash is unavailable or returns an invalid response", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-test-token");
    const unavailable = new CompetitorSearchRateLimiter(
      vi.fn().mockResolvedValue(new Response("", { status: 503 })) as unknown as typeof fetch,
      () => NOW,
    );
    await expect(unavailable.consume("user-1")).rejects.toThrow("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");

    const malformed = new CompetitorSearchRateLimiter(
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: ["invalid"] }), { status: 200 })) as unknown as typeof fetch,
      () => NOW,
    );
    await expect(malformed.consume("user-1")).rejects.toThrow("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE");
  });
});
