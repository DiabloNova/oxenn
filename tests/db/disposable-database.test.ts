import { describe, expect, it } from "vitest";
import {
  DISPOSABLE_POSTGRES_MARKER,
  resolveIsolationDatabaseConfig,
} from "../isolation/disposable-database";

const validEnvironment = {
  CI: "true",
  GITHUB_ACTIONS: "true",
  GITHUB_REPOSITORY: "DiabloNova/oxenn",
  GITHUB_RUN_ID: "123456789",
  GITHUB_RUN_ATTEMPT: "2",
  OXENN_ISOLATION_ADMIN_DATABASE_URL:
    "postgresql://postgres:postgres@localhost:5432/postgres",
};

describe("disposable PostgreSQL isolation target guard", () => {
  it("derives a unique database name from the current GitHub Actions run", () => {
    const config = resolveIsolationDatabaseConfig(validEnvironment);

    expect(config.testDatabaseName).toBe("oxenn_isolation_123456789_2");
    expect(new URL(config.testDatabaseUrl).pathname).toBe(
      "/oxenn_isolation_123456789_2",
    );
    expect(config.adminDatabaseUrl).toContain("/postgres");
  });

  it("requires a GitHub Actions job rather than trusting a local CI flag", () => {
    expect(() =>
      resolveIsolationDatabaseConfig({ ...validEnvironment, GITHUB_ACTIONS: "false" }),
    ).toThrow(/restricted to a GitHub Actions job/);
  });

  it("rejects remote database hosts", () => {
    expect(() =>
      resolveIsolationDatabaseConfig({
        ...validEnvironment,
        OXENN_ISOLATION_ADMIN_DATABASE_URL:
          "postgresql://postgres:secret@db.example.com:5432/postgres",
      }),
    ).toThrow(/localhost:5432\/postgres/);
  });

  it("rejects non-admin database names and non-postgres roles", () => {
    for (const url of [
      "postgresql://postgres:secret@localhost:5432/oxenn_workspace",
      "postgresql://app_owner:secret@localhost:5432/postgres",
    ]) {
      expect(() =>
        resolveIsolationDatabaseConfig({
          ...validEnvironment,
          OXENN_ISOLATION_ADMIN_DATABASE_URL: url,
        }),
      ).toThrow(/localhost:5432\/postgres/);
    }
  });

  it("rejects malformed or missing run metadata and connection configuration", () => {
    expect(() =>
      resolveIsolationDatabaseConfig({ ...validEnvironment, GITHUB_RUN_ID: "../main" }),
    ).toThrow(/malformed GitHub run metadata/);
    expect(() =>
      resolveIsolationDatabaseConfig({
        ...validEnvironment,
        OXENN_ISOLATION_ADMIN_DATABASE_URL: undefined,
      }),
    ).toThrow(/OXENN_ISOLATION_ADMIN_DATABASE_URL/);
    expect(() =>
      resolveIsolationDatabaseConfig({ ...validEnvironment, GITHUB_REPOSITORY: " " }),
    ).toThrow(/restricted to a GitHub Actions job/);
  });

  it("uses a dedicated server-side marker in addition to environment checks", () => {
    expect(DISPOSABLE_POSTGRES_MARKER).toBe(
      "github-actions-ephemeral-postgres-v1",
    );
  });
});
