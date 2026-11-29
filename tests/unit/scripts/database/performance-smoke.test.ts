import { describe, expect, it } from "vitest";
import {
  assertEphemeralDatabaseUrl,
  summarizeLatencySamples,
} from "../../../../scripts/database/performance-metrics";

const runEnvironment = {
  CI: "true",
  GITHUB_ACTIONS: "true",
  GITHUB_REPOSITORY: "DiabloNova/oxenn",
  GITHUB_RUN_ID: "123456789",
  GITHUB_RUN_ATTEMPT: "2",
  OXENN_ISOLATION_ADMIN_DATABASE_URL:
    "postgresql://postgres:postgres@localhost:5432/postgres",
};
const localUrl =
  "postgresql://postgres:postgres@localhost:5432/oxenn_isolation_123456789_2";

const refusalMessage = "Refusing to benchmark a non-ephemeral database";

describe("database performance smoke safety", () => {
  it("accepts only the current GitHub Actions run's disposable database", () => {
    expect(assertEphemeralDatabaseUrl(localUrl, runEnvironment).hostname).toBe("localhost");
    expect(() =>
      assertEphemeralDatabaseUrl(
        "postgresql://postgres:secret@ep-green-resonance.example.neon.tech:5432/oxenn_isolation_123456789_2",
        runEnvironment,
      ),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(
        "postgresql://postgres:postgres@localhost:5432/production",
        runEnvironment,
      ),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(
        "postgresql://postgres:postgres@localhost:5432/oxenn_isolation_123456789_1",
        runEnvironment,
      ),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(
        "postgresql://postgres:postgres@localhost:5433/oxenn_isolation_123456789_2",
        runEnvironment,
      ),
    ).toThrow(refusalMessage);
  });

  it("requires trusted GitHub Actions run metadata", () => {
    expect(() => assertEphemeralDatabaseUrl(localUrl)).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, GITHUB_ACTIONS: "false" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, GITHUB_RUN_ID: "../main" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, GITHUB_REPOSITORY: "invalid" }),
    ).toThrow(refusalMessage);
  });

  it("rejects connection-string and environment overrides that could redirect pg", () => {
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl + "?host=remote.example&port=5433", runEnvironment),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, PGHOST: "remote.example" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, PGPORT: "5433" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, PGDATABASE: "production" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(localUrl, { ...runEnvironment, PGSERVICE: "production" }),
    ).toThrow(refusalMessage);
    expect(() =>
      assertEphemeralDatabaseUrl(
        "postgresql://postgres:postgres@localhost/oxenn_isolation_123456789_2",
        runEnvironment,
      ),
    ).toThrow(refusalMessage);
  });

  it("summarizes p50 and p95 without mutating the input samples", () => {
    const samples = [5, 1, 4, 2, 3];
    expect(summarizeLatencySamples(samples)).toEqual({
      count: 5,
      minMs: 1,
      p50Ms: 3,
      p95Ms: 5,
      maxMs: 5,
    });
    expect(samples).toEqual([5, 1, 4, 2, 3]);
  });

  it("rejects empty or invalid latency samples", () => {
    expect(() => summarizeLatencySamples([])).toThrow("at least one finite");
    expect(() => summarizeLatencySamples([1, Number.NaN])).toThrow("at least one finite");
    expect(() => summarizeLatencySamples([-1, 2])).toThrow("at least one finite");
  });
});
