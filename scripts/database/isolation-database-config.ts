export const DISPOSABLE_POSTGRES_MARKER = "github-actions-ephemeral-postgres-v1";

export type IsolationDatabaseConfig = {
  adminDatabaseUrl: string;
  testDatabaseUrl: string;
  testDatabaseName: string;
};

type Environment = Record<string, string | undefined>;

function requiredValue(environment: Environment, key: string): string {
  const value = environment[key]?.trim();
  if (!value) {
    throw new Error(`Isolation database guard requires ${key}.`);
  }
  return value;
}

/**
 * Resolve the unique database target provisioned for one GitHub Actions job.
 * The isolation suite, benchmark, and read-only lifecycle inventory share this
 * contract; local or remote database targets are deliberately unsupported.
 */
export function resolveIsolationDatabaseConfig(
  environment: Environment,
): IsolationDatabaseConfig {
  if (
    environment.CI !== "true" ||
    environment.GITHUB_ACTIONS !== "true" ||
    !environment.GITHUB_REPOSITORY ||
    !/^[^/\s]+\/[^/\s]+$/.test(environment.GITHUB_REPOSITORY)
  ) {
    throw new Error(
      "Isolation suite is restricted to a GitHub Actions job with its own disposable PostgreSQL service.",
    );
  }

  const runId = requiredValue(environment, "GITHUB_RUN_ID");
  const runAttempt = requiredValue(environment, "GITHUB_RUN_ATTEMPT");
  if (!/^\d{1,20}$/.test(runId) || !/^\d{1,4}$/.test(runAttempt)) {
    throw new Error("Isolation database guard rejected malformed GitHub run metadata.");
  }

  const adminDatabaseUrl = requiredValue(
    environment,
    "OXENN_ISOLATION_ADMIN_DATABASE_URL",
  );
  let adminUrl: URL;
  try {
    adminUrl = new URL(adminDatabaseUrl);
  } catch {
    throw new Error("Isolation database guard rejected the admin database URL.");
  }

  if (
    !["postgres:", "postgresql:"].includes(adminUrl.protocol) ||
    adminUrl.hostname !== "localhost" ||
    adminUrl.port !== "5432" ||
    adminUrl.username !== "postgres" ||
    !adminUrl.password ||
    adminUrl.pathname !== "/postgres" ||
    adminUrl.search.length > 0 ||
    adminUrl.hash.length > 0
  ) {
    throw new Error(
      "Isolation database guard requires the local GitHub Actions PostgreSQL service at localhost:5432/postgres using its postgres role.",
    );
  }

  const testDatabaseName = `oxenn_isolation_${runId}_${runAttempt}`;
  const testUrl = new URL(adminUrl.toString());
  testUrl.pathname = `/${testDatabaseName}`;

  return {
    adminDatabaseUrl: adminUrl.toString(),
    testDatabaseUrl: testUrl.toString(),
    testDatabaseName,
  };
}
