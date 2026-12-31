import { Pool, PoolClient } from "pg";
import { PostgresClient } from "../../src/features/admin/infrastructure/persistence/postgres";
import { runMigrations } from "../../src/core/database/migrator";
import { TENANT_SCOPED_TABLES } from "../../src/core/database/tenant-tables.generated";
import { canChangeWorkspaceMember } from "../../src/services/auth/workspace-admin-invariant";
import { lockActiveWorkspace } from "../../src/services/auth/workspace-locks";
import { consumeSeoDomainVerificationChallenge } from "../../src/features/seo/domain/consume-domain-verification-challenge";
import * as crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  DISPOSABLE_POSTGRES_MARKER,
  resolveIsolationDatabaseConfig,
} from "./disposable-database";
import { verifyWorkspaceWebsiteIntegrity } from "./workspace-website-integrity";
import { verifyCitationOccurrenceIntegrity } from "./citation-occurrence-integrity";
import { verifyPromptExecutionSavepointIntegrity } from "./prompt-execution-savepoint-integrity";
import { verifyAeoPersistenceIntegrity } from "./aeo-persistence-integrity";

const GLOBAL_TABLES = [
  "users",
  "roles",
  "permissions",
  "admin_users",
  "ai_engines",
  "ai_provider_configs",
  "audit_records",
  "feature_flags",
  "system_configurations"
];

const TENANT_JUNCTION_TABLES = [
  { table: "pages_keywords", leftColumn: "page_id", leftTable: "pages", rightColumn: "keyword_id", rightTable: "keywords" },
  { table: "pages_topics", leftColumn: "page_id", leftTable: "pages", rightColumn: "topic_id", rightTable: "topics" },
  { table: "pages_entities", leftColumn: "page_id", leftTable: "pages", rightColumn: "entity_id", rightTable: "entities" },
  { table: "keywords_topics", leftColumn: "keyword_id", leftTable: "keywords", rightColumn: "topic_id", rightTable: "topics" },
  { table: "topics_entities", leftColumn: "topic_id", leftTable: "topics", rightColumn: "entity_id", rightTable: "entities" },
] as const;
const TENANT_JUNCTION_TABLE_NAMES = new Set<string>(TENANT_JUNCTION_TABLES.map(({ table }) => table));
const REGULAR_TENANT_TABLES = TENANT_SCOPED_TABLES.filter((tableName) => !TENANT_JUNCTION_TABLE_NAMES.has(tableName));

function randomUUID() {
  return crypto.randomUUID();
}

type ColumnMetadata = { column_name: string; data_type: string; is_nullable: string; column_default: unknown; };
const MOCK_VECTOR = '[' + Array.from({length: 768}, () => (Math.random() * 0.1).toFixed(4)).join(',') + ']';

async function runCrossTenantUpdateProbe(
  client: PoolClient,
  tableName: string,
  predicate: string,
  values: readonly unknown[],
  mutableColumn: string,
): Promise<{ denied: boolean; unchanged: boolean; rowCount: number | null; errorCode: string | null }> {
  await client.query("RESET ROLE");
  const before = await client.query<{ value: string | null }>(
    "SELECT " + mutableColumn + "::text AS value FROM " + tableName + " WHERE " + predicate,
    [...values],
  );
  if (before.rowCount !== 1) {
    await client.query("SET ROLE app_runtime");
    throw new Error("Expected exactly one privileged baseline row for " + tableName + ".");
  }

  await client.query("SET ROLE app_runtime");
  let rowCount: number | null = null;
  let errorCode: string | null = null;

  await client.query("BEGIN");
  try {
    await client.query("SAVEPOINT cross_tenant_update");
    try {
      const result = await client.query(
        "UPDATE " + tableName + " SET " + mutableColumn +
          " = COALESCE(" + mutableColumn + ", NOW()) + INTERVAL '1 second' WHERE " + predicate,
        [...values],
      );
      rowCount = result.rowCount;
    } catch (error: unknown) {
      errorCode = (error as { code?: string }).code ?? "UNKNOWN";
    }
    await client.query("ROLLBACK TO SAVEPOINT cross_tenant_update");
    await client.query("RELEASE SAVEPOINT cross_tenant_update");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }

  await client.query("RESET ROLE");
  const after = await client.query<{ value: string | null }>(
    "SELECT " + mutableColumn + "::text AS value FROM " + tableName + " WHERE " + predicate,
    [...values],
  );
  await client.query("SET ROLE app_runtime");

  return {
    denied: errorCode === "42501" || rowCount === 0,
    unchanged: after.rowCount === 1 && before.rows[0]?.value === after.rows[0]?.value,
    rowCount,
    errorCode,
  };
}

async function setupTestDb(): Promise<string> {
  const {
    adminDatabaseUrl,
    testDatabaseUrl,
    testDatabaseName,
  } = resolveIsolationDatabaseConfig(process.env);
  const pool = new Pool({ connectionString: adminDatabaseUrl });
  const client = await pool.connect();

  try {
    const identity = await client.query<{
      database_name: string;
      role_name: string;
      is_superuser: boolean;
    }>(`
      SELECT
        current_database() AS database_name,
        current_user AS role_name,
        r.rolsuper AS is_superuser
      FROM pg_catalog.pg_roles AS r
      WHERE r.rolname = current_user
    `);

    if (
      identity.rowCount !== 1 ||
      identity.rows[0]?.database_name !== "postgres" ||
      identity.rows[0]?.role_name !== "postgres" ||
      identity.rows[0]?.is_superuser !== true
    ) {
      throw new Error(
        "Isolation database guard rejected the PostgreSQL server identity; expected the job-local postgres superuser database.",
      );
    }

    const marker = await client.query<{ marker: string }>(
      "SELECT marker FROM public.oxenn_isolation_disposable_marker WHERE marker = $1",
      [DISPOSABLE_POSTGRES_MARKER],
    );
    if (marker.rowCount !== 1) {
      throw new Error(
        "Isolation database guard rejected the target: the GitHub Actions disposable PostgreSQL marker is missing.",
      );
    }

    const existingDatabase = await client.query<{ datname: string }>(
      "SELECT datname FROM pg_catalog.pg_database WHERE datname = $1",
      [testDatabaseName],
    );
    if (existingDatabase.rowCount !== 0) {
      throw new Error(
        `Refusing to reuse or delete pre-existing isolation database "${testDatabaseName}". Each GitHub Actions run must receive a fresh database name.`,
      );
    }

    // The target name is generated from validated numeric GitHub run metadata.
    // We create a fresh database and never drop or overwrite an existing one.
    await client.query(`CREATE DATABASE "${testDatabaseName}"`);
  } finally {
    client.release();
    await pool.end();
  }

  const testPool = new Pool({ connectionString: testDatabaseUrl });
  const testClient = await testPool.connect();

  try {
    const bootstrapSql = fs.readFileSync(path.resolve(__dirname, "../../database/bootstrap.sql"), "utf-8");
    await testClient.query(bootstrapSql);
    await testClient.query(`
      GRANT ALL PRIVILEGES ON DATABASE "${testDatabaseName}" TO app_owner;
      GRANT ALL PRIVILEGES ON SCHEMA public TO app_owner;
      GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app_owner;
    `);
  } finally {
    testClient.release();
    await testPool.end();
  }

  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.MIGRATION_DATABASE_URL = testDatabaseUrl;
  await runMigrations(testDatabaseUrl);

  return testDatabaseUrl;
}

/**
 * Verifies that the parent-organization FOR UPDATE lock serializes competing
 * last-admin removals under real PostgreSQL READ COMMITTED transactions.
 *
 * This runs only against the disposable database created by this isolation
 * suite. It does not use application credentials or any production database.
 */
async function verifyConcurrentWorkspaceAdminSerialization(pool: Pool): Promise<void> {
  const setupClient = await pool.connect();
  const firstClient = await pool.connect();
  const secondClient = await pool.connect();
  const organizationId = randomUUID();
  const firstAdminId = `isolation-admin-${randomUUID()}`;
  const secondAdminId = `isolation-admin-${randomUUID()}`;
  const firstEmail = `${firstAdminId}@example.invalid`;
  const secondEmail = `${secondAdminId}@example.invalid`;

  let firstTransactionOpen = false;
  let secondTransactionOpen = false;
  let secondLockPromise: Promise<boolean> | null = null;

  try {
    await setupClient.query(
      "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)",
      [organizationId, "Admin serialization fixture", `admin-lock-${organizationId}`],
    );
    await setupClient.query(
      "INSERT INTO users (id, name, email) VALUES ($1, $2, $3), ($4, $5, $6)",
      [firstAdminId, "First Admin", firstEmail, secondAdminId, "Second Admin", secondEmail],
    );
    await setupClient.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, 'workspace_admin'), ($1, $3, 'workspace_admin')`,
      [organizationId, firstAdminId, secondAdminId],
    );

    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const firstLock = await lockActiveWorkspace(firstClient, organizationId);
    if (!firstLock) {
      throw new Error("First concurrent transaction failed to acquire the workspace lock.");
    }

    const firstCount = await firstClient.query<{ admin_count: number }>(
      `SELECT COUNT(*)::int AS admin_count
       FROM organization_members m
       INNER JOIN users u ON u.id = m.user_id AND u.deleted_at IS NULL
       WHERE m.organization_id = $1 AND m.role = 'workspace_admin'`,
      [organizationId],
    );
    if (Number(firstCount.rows[0]?.admin_count ?? 0) !== 2) {
      throw new Error("Concurrency fixture did not start with exactly two active workspace administrators.");
    }

    const backend = await secondClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    const secondPid = backend.rows[0]?.pid;
    if (!secondPid) throw new Error("Could not inspect the second PostgreSQL backend.");

    await secondClient.query("BEGIN");
    secondTransactionOpen = true;
    secondLockPromise = lockActiveWorkspace(secondClient, organizationId);

    // Confirm PostgreSQL has actually queued the second transaction on the
    // organization row before allowing the first transaction to commit.
    let secondTransactionIsBlocked = false;
    for (let attempt = 0; attempt < 500; attempt++) {
      const activity = await setupClient.query<{ wait_event_type: string | null }>(
        "SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1",
        [secondPid],
      );
      if (activity.rows[0]?.wait_event_type === "Lock") {
        secondTransactionIsBlocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    if (!secondTransactionIsBlocked) {
      throw new Error("Second transaction did not block on the shared workspace row lock.");
    }

    // Exercise the production membership guard for the first permitted
    // removal while both administrators are still active.
    const firstRemovalAllowed = await canChangeWorkspaceMember(
      firstClient,
      organizationId,
      firstAdminId,
      { kind: "remove" },
    );
    if (firstRemovalAllowed !== "allowed") {
      throw new Error("Production membership guard incorrectly rejected removal while another active administrator remained.");
    }

    // Remove one administrator while holding the serialization lock, then
    // commit before the competing transaction re-checks the final admin.
    await firstClient.query(
      "DELETE FROM organization_members WHERE organization_id = $1 AND user_id = $2",
      [organizationId, firstAdminId],
    );
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;

    const secondLockAcquired = await secondLockPromise;
    if (!secondLockAcquired) {
      throw new Error("Second transaction did not acquire the workspace lock after the first commit.");
    }

    // Exercise the same target-membership lock and final-admin decision used
    // by removeMemberAction. The first transaction has already removed one of
    // the two admins, so this production guard must reject removing the last.
    const competingRemovalAllowed = await canChangeWorkspaceMember(
      secondClient,
      organizationId,
      secondAdminId,
      { kind: "remove" },
    );
    if (competingRemovalAllowed !== "last_admin") {
      throw new Error("Production membership guard allowed removal of the final active workspace administrator.");
    }

    await secondClient.query("ROLLBACK");
    secondTransactionOpen = false;

    const finalCount = await setupClient.query<{ admin_count: number }>(
      `SELECT COUNT(*)::int AS admin_count
       FROM organization_members m
       INNER JOIN users u ON u.id = m.user_id AND u.deleted_at IS NULL
       WHERE m.organization_id = $1 AND m.role = 'workspace_admin'`,
      [organizationId],
    );
    if (Number(finalCount.rows[0]?.admin_count ?? 0) !== 1) {
      throw new Error("Concurrent workspace operations violated the final-administrator invariant.");
    }

    console.log("✅ Concurrent workspace-admin serialization passed: the second transaction waited and observed the committed single-admin state.");
  } catch (error) {
    if (firstTransactionOpen) {
      await firstClient.query("ROLLBACK").catch(() => undefined);
      firstTransactionOpen = false;
    }
    if (secondTransactionOpen) {
      await secondClient.query("ROLLBACK").catch(() => undefined);
      secondTransactionOpen = false;
    }
    if (secondLockPromise) await secondLockPromise.catch(() => undefined);
    throw error;
  } finally {
    await setupClient.query("DELETE FROM organizations WHERE id = $1", [organizationId]).catch(() => undefined);
    await setupClient.query("DELETE FROM users WHERE id = ANY($1::text[])", [[firstAdminId, secondAdminId]]).catch(() => undefined);
    firstClient.release();
    secondClient.release();
    setupClient.release();
  }
}

/**
 * Verifies that the locks used by domain verification serialize concurrent
 * workspace-role changes and session revocation against the final consume step.
 *
 * This exercises real PostgreSQL row locks on the disposable isolation database.
 */
async function verifyDomainVerificationAuthorizationSerialization(pool: Pool): Promise<void> {
  const setupClient = await pool.connect();
  const firstClient = await pool.connect();
  const secondClient = await pool.connect();
  const organizationId = randomUUID();
  const userId = `domain-verification-lock-${randomUUID()}`;
  const email = `${userId}@example.invalid`;
  const websiteId = randomUUID();
  const challengeId = randomUUID();
  const sessionTokenHash = crypto.randomBytes(32).toString("hex");
  const nonceHash = crypto.randomBytes(32).toString("hex");
  const domain = `${randomUUID()}.example.invalid`;
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  let firstTransactionOpen = false;
  let secondTransactionOpen = false;
  let pendingOperation: Promise<unknown> | null = null;

  const input = (overrides: Partial<{
    websiteId: string;
    organizationId: string;
    domain: string;
    challengeId: string;
    userId: string;
    sessionTokenHash: string;
    nonceHash: string;
    expiresAt: Date;
  }> = {}) => ({
    websiteId,
    organizationId,
    domain,
    challengeId,
    userId,
    sessionTokenHash,
    nonceHash,
    expiresAt,
    ...overrides,
  });

  const waitForLock = async (backendPid: number, label: string) => {
    let blocked = false;
    for (let attempt = 0; attempt < 500; attempt++) {
      const activity = await setupClient.query<{ wait_event_type: string | null }>(
        "SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1",
        [backendPid],
      );
      if (activity.rows[0]?.wait_event_type === "Lock") {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    if (!blocked) throw new Error(`${label} did not wait on the production challenge-consumption row lock.`);
  };

  const assertChallengeUnconsumed = async (label: string) => {
    const { rows } = await setupClient.query<{ consumed_at: Date | null }>(
      "SELECT consumed_at FROM domain_verification_challenges WHERE id = $1",
      [challengeId],
    );
    if (rows[0]?.consumed_at) {
      throw new Error(`${label}: a rejected challenge was consumed.`);
    }
  };

  const expectRejected = async (
    label: string,
    overrides: Parameters<typeof input>[0],
  ) => {
    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const result = await consumeSeoDomainVerificationChallenge(firstClient, input(overrides));
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;
    if (result !== null) throw new Error(`${label}: production challenge consumption unexpectedly succeeded.`);
    await assertChallengeUnconsumed(label);
  };

  try {
    await setupClient.query(
      "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)",
      [organizationId, "Domain verification lock fixture", `domain-verification-lock-${organizationId}`],
    );
    await setupClient.query(
      "INSERT INTO users (id, name, email) VALUES ($1, $2, $3)",
      [userId, "Domain Verification Lock User", email],
    );
    await setupClient.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, 'workspace_admin')`,
      [organizationId, userId],
    );
    await setupClient.query(
      `INSERT INTO websites (id, organization_id, domain, normalized_url, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $5)`,
      [websiteId, organizationId, domain, `https://${domain}`, userId],
    );
    await setupClient.query(
      `INSERT INTO sessions (user_id, token_hash, workspace_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, sessionTokenHash, organizationId, expiresAt],
    );
    await setupClient.query(
      `INSERT INTO domain_verification_challenges
        (id, user_id, session_token_hash, domain, nonce_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [challengeId, userId, sessionTokenHash, domain, nonceHash, expiresAt],
    );

    // The isolation suite calls the same production operation as the server action.
    // Rejected parameters must leave the real challenge row untouched.
    await expectRejected("unknown challenge", { challengeId: randomUUID() });
    await expectRejected("wrong nonce", { nonceHash: crypto.randomBytes(32).toString("hex") });
    await expectRejected("wrong session", { sessionTokenHash: crypto.randomBytes(32).toString("hex") });
    await expectRejected("wrong domain", { domain: `wrong-${domain}` });

    const expiredAt = new Date(Date.now() - 60_000);
    await setupClient.query(
      "UPDATE domain_verification_challenges SET expires_at = $2 WHERE id = $1",
      [challengeId, expiredAt],
    );
    await expectRejected("expired challenge", { expiresAt: expiredAt });
    await setupClient.query(
      "UPDATE domain_verification_challenges SET expires_at = $2 WHERE id = $1",
      [challengeId, expiresAt],
    );

    await setupClient.query(
      "UPDATE organization_members SET role = 'viewer' WHERE organization_id = $1 AND user_id = $2",
      [organizationId, userId],
    );
    await expectRejected("unauthorized membership", {});
    await setupClient.query(
      "UPDATE organization_members SET role = 'workspace_admin' WHERE organization_id = $1 AND user_id = $2",
      [organizationId, userId],
    );

    // A role change takes the production Workspace FOR UPDATE lock first.
    // Consumption must wait, then observe the committed non-admin role.
    await secondClient.query("BEGIN");
    secondTransactionOpen = true;
    if (!(await lockActiveWorkspace(secondClient, organizationId))) {
      throw new Error("Role-change fixture could not acquire the production Workspace lock.");
    }
    await secondClient.query(
      "UPDATE organization_members SET role = 'viewer' WHERE organization_id = $1 AND user_id = $2",
      [organizationId, userId],
    );
    const firstBackend = await firstClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    const firstPid = firstBackend.rows[0]?.pid;
    if (!firstPid) throw new Error("Could not inspect the challenge-consumption PostgreSQL backend.");
    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const roleChangeConsumption = consumeSeoDomainVerificationChallenge(firstClient, input());
    pendingOperation = roleChangeConsumption;
    await waitForLock(firstPid, "Concurrent Workspace role change");
    await secondClient.query("COMMIT");
    secondTransactionOpen = false;
    const roleChangeResult = await roleChangeConsumption;
    pendingOperation = null;
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;
    if (roleChangeResult !== null) throw new Error("Challenge consumption used stale administrator authorization after a role change.");
    await assertChallengeUnconsumed("concurrent role change");
    await setupClient.query(
      "UPDATE organization_members SET role = 'workspace_admin' WHERE organization_id = $1 AND user_id = $2",
      [organizationId, userId],
    );

    // Membership deletion follows the same Workspace-before-membership order.
    await secondClient.query("BEGIN");
    secondTransactionOpen = true;
    if (!(await lockActiveWorkspace(secondClient, organizationId))) {
      throw new Error("Membership-deletion fixture could not acquire the production Workspace lock.");
    }
    await secondClient.query(
      "DELETE FROM organization_members WHERE organization_id = $1 AND user_id = $2",
      [organizationId, userId],
    );
    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const deletionConsumption = consumeSeoDomainVerificationChallenge(firstClient, input());
    pendingOperation = deletionConsumption;
    await waitForLock(firstPid, "Concurrent membership deletion");
    await secondClient.query("COMMIT");
    secondTransactionOpen = false;
    const deletionResult = await deletionConsumption;
    pendingOperation = null;
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;
    if (deletionResult !== null) throw new Error("Challenge consumption used stale membership after membership deletion.");
    await assertChallengeUnconsumed("concurrent membership deletion");
    await setupClient.query(
      `INSERT INTO organization_members (organization_id, user_id, role)
       VALUES ($1, $2, 'workspace_admin')`,
      [organizationId, userId],
    );

    // Session revocation locks the session row. The production operation must
    // wait for it and then reject the now-revoked session.
    await secondClient.query("BEGIN");
    secondTransactionOpen = true;
    await secondClient.query(
      "UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND token_hash = $2",
      [userId, sessionTokenHash],
    );
    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const revocationConsumption = consumeSeoDomainVerificationChallenge(firstClient, input());
    pendingOperation = revocationConsumption;
    await waitForLock(firstPid, "Concurrent session revocation");
    await secondClient.query("COMMIT");
    secondTransactionOpen = false;
    const revocationResult = await revocationConsumption;
    pendingOperation = null;
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;
    if (revocationResult !== null) throw new Error("Challenge consumption used a session after concurrent revocation.");
    await assertChallengeUnconsumed("concurrent session revocation");

    // Restore the fixture session only to exercise successful single-use consumption.
    await setupClient.query(
      "UPDATE sessions SET revoked_at = NULL WHERE user_id = $1 AND token_hash = $2",
      [userId, sessionTokenHash],
    );
    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const firstConsumption = await consumeSeoDomainVerificationChallenge(firstClient, input());
    if (!firstConsumption || firstConsumption.domain !== domain || firstConsumption.status !== "verified") {
      throw new Error("The production challenge-consumption operation did not consume a valid challenge.");
    }
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;

    await firstClient.query("BEGIN");
    firstTransactionOpen = true;
    const replay = await consumeSeoDomainVerificationChallenge(firstClient, input());
    await firstClient.query("COMMIT");
    firstTransactionOpen = false;
    if (replay !== null) throw new Error("The production challenge-consumption operation allowed a challenge replay.");

    const consumed = await setupClient.query<{ consumed_at: Date | null }>(
      "SELECT consumed_at FROM domain_verification_challenges WHERE id = $1",
      [challengeId],
    );
    if (!consumed.rows[0]?.consumed_at) {
      throw new Error("Successful production challenge consumption did not persist consumed_at.");
    }

    console.log("✅ Domain-verification isolation passed: production challenge consumption serialized role changes, membership deletion, and session revocation; invalid challenges were preserved and single-use consumption held.");
  } catch (error) {
    if (secondTransactionOpen) {
      await secondClient.query("ROLLBACK").catch(() => undefined);
      secondTransactionOpen = false;
    }
    if (pendingOperation) await pendingOperation.catch(() => undefined);
    if (firstTransactionOpen) {
      await firstClient.query("ROLLBACK").catch(() => undefined);
      firstTransactionOpen = false;
    }
    throw error;
  } finally {
    if (secondTransactionOpen) await secondClient.query("ROLLBACK").catch(() => undefined);
    if (pendingOperation) await pendingOperation.catch(() => undefined);
    if (firstTransactionOpen) await firstClient.query("ROLLBACK").catch(() => undefined);
    await setupClient.query("DELETE FROM domain_verification_challenges WHERE id = $1", [challengeId]).catch(() => undefined);
    await setupClient.query("DELETE FROM sessions WHERE user_id = $1", [userId]).catch(() => undefined);
    await setupClient.query("DELETE FROM organizations WHERE id = $1", [organizationId]).catch(() => undefined);
    await setupClient.query("DELETE FROM users WHERE id = $1", [userId]).catch(() => undefined);
    firstClient.release();
    secondClient.release();
    setupClient.release();
  }
}

async function runTest() {
  const testDbUrl = await setupTestDb();
  console.log("Database initialized and migrations applied in the job-scoped disposable database.");

  const pool = new Pool({ connectionString: testDbUrl });
  const client = await pool.connect();

  try {
    const tablesRes = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    for (const row of tablesRes.rows) {
      await client.query(`ALTER TABLE "${row.tablename}" OWNER TO app_owner;`);
    }

    await client.query("GRANT USAGE ON SCHEMA public TO app_runtime;");
    await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;");
    await client.query("GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO app_runtime;");

    const roleCheck = await client.query(`SELECT tableowner FROM pg_tables WHERE tablename = 'organizations';`);
    if (roleCheck.rows[0].tableowner === 'app_runtime') {
      throw new Error("app_runtime is the owner of the tables, which bypasses RLS. Fix ownership.");
    }
    console.log("Role verification passed: app_runtime is not the table owner.");

    // Verify the effective PostgreSQL catalog state after applying migrations.
    // This complements static migration checks: a migration can exist while the
    // resulting database is missing RLS flags or has incomplete policy coverage.
    const rlsState = await client.query(
      `
        SELECT c.relname AS table_name, c.relrowsecurity, c.relforcerowsecurity
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relname = ANY($1::text[])
      `,
      [TENANT_SCOPED_TABLES],
    );
    const rlsByTable = new Map<
      string,
      { table_name: string; relrowsecurity: boolean; relforcerowsecurity: boolean }
    >(
      rlsState.rows.map((row: { table_name: string; relrowsecurity: boolean; relforcerowsecurity: boolean }) => [
        row.table_name,
        row,
      ] as const),
    );
    const missingRlsState = TENANT_SCOPED_TABLES.filter((tableName) => {
      const state = rlsByTable.get(tableName);
      return !state || !state.relrowsecurity || !state.relforcerowsecurity;
    });
    if (missingRlsState.length > 0) {
      throw new Error(
        `RLS catalog verification failed: ENABLE and FORCE must both be active for every tenant table. Invalid tables: ${missingRlsState.join(", ")}`,
      );
    }
    console.log(`RLS catalog verification passed: ENABLE and FORCE active on all ${TENANT_SCOPED_TABLES.length} tenant tables.`);

    const policyState = await client.query(
      `
        SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
        FROM pg_catalog.pg_policies
        WHERE schemaname = 'public'
          AND tablename = ANY($1::text[])
      `,
      [TENANT_SCOPED_TABLES],
    );
    const policiesByTable = new Map<string, typeof policyState.rows>();
    for (const policy of policyState.rows) {
      const tablePolicies = policiesByTable.get(policy.tablename) ?? [];
      tablePolicies.push(policy);
      policiesByTable.set(policy.tablename, tablePolicies);
    }

    const requiredPolicyExpressions: Record<string, "qual" | "with_check" | "both"> = {
      SELECT: "qual",
      INSERT: "with_check",
      UPDATE: "both",
      DELETE: "qual",
    };
    const policyFailures: string[] = [];
    for (const tableName of TENANT_SCOPED_TABLES) {
      const policies = policiesByTable.get(tableName) ?? [];
      for (const [operation, expressionRequirement] of Object.entries(requiredPolicyExpressions)) {
        const appliesToRuntime = (policy: (typeof policies)[number]) => {
          const roles = (policy.roles as string[] | null) ?? [];
          return roles.includes("public") || roles.includes("app_runtime");
        };
        const commandApplies = (policy: (typeof policies)[number]) => {
          const command = String(policy.cmd).toUpperCase();
          return command === operation || command === "ALL";
        };
        const applicablePermissivePolicies = policies.filter((policy) =>
          String(policy.permissive).toUpperCase() === "PERMISSIVE" &&
          appliesToRuntime(policy) &&
          commandApplies(policy)
        );

        const usesTenantContext = (expression: unknown) =>
          typeof expression === "string" &&
          /current_setting\s*\(\s*'app\.current_tenant_id'(?:\s*::\s*text)?\s*,\s*true\s*\)/i.test(expression);
        const effectiveWithCheck = (policy: (typeof policies)[number]) => {
          if (typeof policy.with_check === "string") return policy.with_check;

          // PostgreSQL reuses USING as WITH CHECK for ALL and UPDATE policies
          // when WITH CHECK is omitted. Do not apply this fallback to INSERT-only
          // policies, where WITH CHECK is the required new-row expression.
          const command = String(policy.cmd).toUpperCase();
          return command === "ALL" || command === "UPDATE" ? policy.qual : null;
        };
        const policyHasTenantContext = (policy: (typeof policies)[number]) => {
          if (expressionRequirement === "qual") return usesTenantContext(policy.qual);
          if (expressionRequirement === "with_check") return usesTenantContext(effectiveWithCheck(policy));
          return usesTenantContext(policy.qual) && usesTenantContext(effectiveWithCheck(policy));
        };

        // PostgreSQL ORs PERMISSIVE policies together. Every applicable
        // permissive policy must be tenant-scoped, not merely one of them.
        if (applicablePermissivePolicies.length === 0) {
          policyFailures.push(`${tableName}:${operation}:no-applicable-permissive-policy`);
        } else {
          const unscopedPolicies = applicablePermissivePolicies.filter(
            (policy) => !policyHasTenantContext(policy),
          );
          if (unscopedPolicies.length > 0) {
            policyFailures.push(
              `${tableName}:${operation}:unscoped-permissive-policy(${unscopedPolicies.map((policy) => policy.policyname).join(", ")})`,
            );
          }
        }
      }
    }

    if (policyFailures.length > 0) {
      const samplePolicies = policiesByTable.get("aeo_analyses") ?? [];
      throw new Error(
        `RLS policy catalog verification failed: tenant-context policies are missing or incomplete for ${policyFailures.join(", ")}. Sample catalog policies: ${JSON.stringify(samplePolicies.slice(0, 4))}`,
      );
    }
    console.log(`RLS policy catalog verification passed: SELECT/INSERT/UPDATE/DELETE tenant-context policies verified on all ${TENANT_SCOPED_TABLES.length} tenant tables.`);

    const res = await client.query(`
      SELECT
        c.table_name,
        c.column_name,
        c.data_type,
        c.is_nullable,
        c.column_default
      FROM information_schema.columns c
      JOIN information_schema.tables t ON c.table_name = t.table_name
      WHERE t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
    `);

    const tablesMetadata: Record<string, ColumnMetadata[]> = {};
    for (const row of res.rows) {
      if (!tablesMetadata[row.table_name]) {
        tablesMetadata[row.table_name] = [];
      }
      tablesMetadata[row.table_name].push(row);
    }

    await client.query("SET ROLE postgres");
    await client.query("SET session_replication_role = 'replica'");

    const orgAId = randomUUID();
    const orgBId = randomUUID();

    const fkMap: Record<string, { A: string; B: string }> = {
      organization_id: { A: orgAId, B: orgBId },
      tenant_id: { A: orgAId, B: orgBId },
    };

    function getDefaultValue(col: ColumnMetadata, isForA: boolean, tableName: string) {
      if (col.column_name === 'tenant_id' || col.column_name === 'organization_id') {
        return isForA ? orgAId : orgBId;
      }
      if (fkMap[col.column_name]) {
        return isForA ? fkMap[col.column_name].A : fkMap[col.column_name].B;
      }
      if (col.column_name === 'max_attempts' && tableName === 'crawl_jobs') return 1;
      if (col.column_name === 'version' && tableName === 'crawl_jobs') return 1;
      if (col.column_name === 'finding_type') return 'technical_gap';
      if (col.column_name === 'status' && tableName === 'crawl_jobs') return 'PENDING';
      if (col.column_name === 'cache_scope' && tableName === 'crawl_cache') return 'tenant';
      if (col.column_name === 'cache_outcome' && tableName === 'crawl_jobs') return 'MISS';

      switch (col.data_type) {
        case "text":
        case "character varying":
          return `test_${col.column_name}_${isForA ? "A" : "B"}`;
        case "boolean":
          return false;
        case "integer":
        case "bigint":
        case "numeric":
        case "double precision":
          return 0;
        case "jsonb":
        case "json":
          return '{}';
        case "USER-DEFINED":
          if (tableName === 'document_embeddings' && col.column_name === 'embedding') {
            return MOCK_VECTOR;
          }
          return '1.0';
        case "uuid":
          return randomUUID();
        case "ARRAY":
          return '{}';
        case "timestamp with time zone":
        case "timestamp without time zone":
          return new Date('2026-01-01T00:00:00Z');
        default:
          return '1';
      }
    }

    const rowsMapA: Record<string, string> = {};
    const rowsMapB: Record<string, string> = {};

    console.log(`Verifying ${TENANT_SCOPED_TABLES.length} tenant tables...`);
    for (const tableName of REGULAR_TENANT_TABLES) {
      const columns = tablesMetadata[tableName];
      if (!columns) throw new Error(`Table ${tableName} not found in metadata`);

      const requiredCols = columns.filter(c => c.is_nullable === 'NO' && c.column_default === null && c.column_name !== 'id');
      const colNames = ['id', ...requiredCols.map(c => c.column_name)];
      const idA = tableName === 'organizations' ? orgAId : randomUUID();
      const idB = tableName === 'organizations' ? orgBId : randomUUID();
      const valA = [idA, ...requiredCols.map(c => getDefaultValue(c, true, tableName))];
      const valB = [idB, ...requiredCols.map(c => getDefaultValue(c, false, tableName))];

      rowsMapA[tableName] = idA;
      rowsMapB[tableName] = idB;

      const placeholders = colNames.map((colName, i) => {
        if (tableName === 'document_embeddings' && colName === 'embedding') return `$${i + 1}::vector(768)`;
        if (colName === 'policy' || colName === 'result' || colName === 'normalized_result' || colName === 'crawl_policy' || colName === 'snapshot_metadata' || colName === 'event_metadata' || colName === 'properties' || colName === 'capabilities' || colName === 'metadata') return `$${i + 1}::jsonb`;
        return `$${i + 1}`;
      }).join(', ');

      if (tableName === 'organization_members') {
        await client.query(`INSERT INTO organization_members (id, organization_id, user_id, role) VALUES ($1, $2, $3, 'owner')`, [idA, orgAId, randomUUID()]);
        await client.query(`INSERT INTO organization_members (id, organization_id, user_id, role) VALUES ($1, $2, $3, 'owner')`, [idB, orgBId, randomUUID()]);
        continue;
      }

      try {
        await client.query(`INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`, valA);
        await client.query(`INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`, valB);
      } catch (error: unknown) {
        const err = error as Error & { code?: string };
        console.error(`Failed to insert fixture into ${tableName}: ${err.message}`);
        throw err;
      }
    }

    for (const junction of TENANT_JUNCTION_TABLES) {
      const insertSql = `INSERT INTO ${junction.table} (${junction.leftColumn}, ${junction.rightColumn}, organization_id) VALUES ($1, $2, $3)`;
      await client.query(insertSql, [rowsMapA[junction.leftTable], rowsMapA[junction.rightTable], orgAId]);
      await client.query(insertSql, [rowsMapB[junction.leftTable], rowsMapB[junction.rightTable], orgBId]);
    }

    await client.query("SET session_replication_role = 'origin'");
    console.log("Fixtures inserted successfully.");

    const websiteIntegrityAssertions = await verifyWorkspaceWebsiteIntegrity(client);
    console.log(`Workspace website integrity checks passed (${websiteIntegrityAssertions} assertions).`);
    const citationIntegrityAssertions = await verifyCitationOccurrenceIntegrity(client);
    console.log(`Citation occurrence integrity checks passed (${citationIntegrityAssertions} assertions).`);
    const promptSavepointAssertions = await verifyPromptExecutionSavepointIntegrity(client);
    console.log(`Prompt execution savepoint checks passed (${promptSavepointAssertions} assertions).`);
    const aeoPersistenceAssertions = await verifyAeoPersistenceIntegrity(client);
    console.log(`AEO persistence integrity checks passed (${aeoPersistenceAssertions} assertions).`);

    let success = true;
    let assertionsCount = websiteIntegrityAssertions + citationIntegrityAssertions + promptSavepointAssertions + aeoPersistenceAssertions;

    for (const tableName of REGULAR_TENANT_TABLES) {
      await client.query("SET ROLE app_runtime");

      const idA = rowsMapA[tableName];
      const idB = rowsMapB[tableName];
      const tenantCol = tableName === 'organizations' ? 'id' : (tablesMetadata[tableName].some(c => c.column_name === 'tenant_id') ? 'tenant_id' : 'organization_id');

      await client.query("RESET app.current_tenant_id");

      try {
        const resNoTenant = await client.query(`SELECT count(*) FROM ${tableName}`);
        assertionsCount++;
        if (parseInt(resNoTenant.rows[0].count, 10) !== 0) {
          console.error(`❌ Table ${tableName}: returned ${resNoTenant.rows[0].count} rows with NO tenant context (expected 0)`);
          success = false;
        }
      } catch(error: unknown) {
        const err = error as Error & { code?: string };
        if (err.code === '42501') {
          assertionsCount++;
        } else {
          console.error(`❌ Table ${tableName}: App_runtime cannot select: ${err.message}`);
          success = false;
        }
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT unset_insert");
      let unsetInsertAllowed = false;
      let unsetErrCode = null;
      try {
        const columns = tablesMetadata[tableName];
        const requiredCols = columns.filter(c => c.is_nullable === 'NO' && c.column_default === null && c.column_name !== 'id');
        const colNames = ['id', ...requiredCols.map(c => c.column_name)];
        const placeholders = colNames.map((colName, i) => {
          if (tableName === 'document_embeddings' && colName === 'embedding') return `$${i + 1}::vector(768)`;
          if (colName === 'policy' || colName === 'result' || colName === 'normalized_result' || colName === 'crawl_policy' || colName === 'snapshot_metadata' || colName === 'event_metadata' || colName === 'properties' || colName === 'capabilities' || colName === 'metadata') return `$${i + 1}::jsonb`;
          return `$${i + 1}`;
        }).join(', ');
        const idANew = randomUUID();
        const valA = [idANew, ...requiredCols.map(c => getDefaultValue(c, true, tableName))];

        if (tableName !== 'organization_members' && tableName !== 'organizations') {
          await client.query(`INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`, valA);
          unsetInsertAllowed = true;
        }
      } catch (error: unknown) {
        const err = error as Error & { code?: string }; unsetErrCode = err.code; }
      finally { await client.query("ROLLBACK TO SAVEPOINT unset_insert"); await client.query("COMMIT"); }

      if (unsetInsertAllowed) {
        console.error(`❌ Table ${tableName}: Allowed INSERT with NO tenant context!`);
        success = false;
      } else if (unsetErrCode !== '42501' && tableName !== 'organization_members' && tableName !== 'organizations') {
        console.error(`❌ Table ${tableName}: Expected RLS policy violation (42501) but got ${unsetErrCode}`);
        success = false;
      } else if (unsetErrCode === '42501') {
        console.log(`✅ Table ${tableName}: Caught expected RLS violation 42501 for unset insert.`);
      }
      assertionsCount++;

      await client.query(`SET app.current_tenant_id = '${orgAId}'`);

      try {
        const resTenantA = await client.query(`SELECT count(*) FROM ${tableName} WHERE id = '${idA}'`);
        assertionsCount++;
        if (parseInt(resTenantA.rows[0].count, 10) === 0) {
          console.error(`❌ Table ${tableName}: returned 0 rows for Tenant A (expected 1)`);
          success = false;
        }
      } catch (error: unknown) {
        const err = error as Error & { code?: string };
         console.error(`❌ Table ${tableName}: App_runtime cannot select A: ${err.message}`);
         success = false;
      }

      const resTenantB = await client.query(`SELECT count(*) FROM ${tableName} WHERE id = '${idB}'`);
      assertionsCount++;
      if (parseInt(resTenantB.rows[0].count, 10) !== 0) {
        console.error(`❌ Table ${tableName}: Tenant A context saw Tenant B rows!`);
        success = false;
      }

      const mutableColumn = ["updated_at", "created_at", "captured_at"].find(column =>
        tablesMetadata[tableName].some(c => c.column_name === column),
      );
      if (!mutableColumn) {
        console.error("❌ Table " + tableName + ": no supported mutable timestamp column for cross-tenant UPDATE test.");
        success = false;
      } else {
        const crossTenantUpdate = await runCrossTenantUpdateProbe(
          client,
          tableName,
          "id = $1",
          [idB],
          mutableColumn,
        );
        assertionsCount += 3;
        if (!crossTenantUpdate.denied) {
          console.error("❌ Table " + tableName + ": cross-tenant UPDATE was not denied (rowCount=" +
            crossTenantUpdate.rowCount + ", error=" + crossTenantUpdate.errorCode + ").");
          success = false;
        }
        if (!crossTenantUpdate.unchanged) {
          console.error("❌ Table " + tableName + ": Tenant B row changed after Tenant A's UPDATE attempt.");
          success = false;
        }
      }

      const delB = await client.query(`DELETE FROM ${tableName} WHERE ${tenantCol} = '${orgBId}'`);
      assertionsCount++;
      if (delB.rowCount !== 0) {
        console.error(`❌ Table ${tableName}: Tenant A context deleted Tenant B rows!`);
        success = false;
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT neg_insert");
      let negInsertAllowed = false;
      let negErrCode = null;
      try {
        const columns = tablesMetadata[tableName];
        const requiredCols = columns.filter(c => c.is_nullable === 'NO' && c.column_default === null && c.column_name !== 'id');
        const colNames = ['id', ...requiredCols.map(c => c.column_name)];
        const placeholders = colNames.map((colName, i) => {
          if (tableName === 'document_embeddings' && colName === 'embedding') return `$${i + 1}::vector(768)`;
          if (colName === 'policy' || colName === 'result' || colName === 'normalized_result' || colName === 'crawl_policy' || colName === 'snapshot_metadata' || colName === 'event_metadata' || colName === 'properties' || colName === 'capabilities' || colName === 'metadata') return `$${i + 1}::jsonb`;
          return `$${i + 1}`;
        }).join(', ');
        const idBNew = randomUUID();
        const valB = [idBNew, ...requiredCols.map(c => getDefaultValue(c, false, tableName))];

        if (tableName !== 'organization_members' && tableName !== 'organizations') {
          await client.query(`INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`, valB);
          negInsertAllowed = true;
        }
      } catch (error: unknown) {
        const err = error as Error & { code?: string }; negErrCode = err.code; }
      finally { await client.query("ROLLBACK TO SAVEPOINT neg_insert"); await client.query("COMMIT"); }

      if (negInsertAllowed) {
        console.error(`❌ Table ${tableName}: Tenant A context inserted Tenant B row!`);
        success = false;
      } else if (negErrCode !== '42501' && tableName !== 'organization_members' && tableName !== 'organizations') {
        console.error(`❌ Table ${tableName}: Expected RLS policy violation (42501) but got ${negErrCode}`);
        success = false;
      } else if (negErrCode === '42501') {
        console.log(`✅ Table ${tableName}: Caught expected RLS violation 42501 for cross-tenant insert.`);
      }
      assertionsCount++;

      if (tablesMetadata[tableName].some(c => c.column_name === 'updated_at')) {
        const updateA = await client.query(`UPDATE ${tableName} SET updated_at = NOW() WHERE id = '${idA}'`);
        assertionsCount++;
        if (updateA.rowCount === 0) {
          console.error(`❌ Table ${tableName}: Tenant A context failed to update Tenant A row!`);
          success = false;
        }
      }

      if (tableName !== 'organizations' && tableName !== 'organization_members') {
        const delA = await client.query(`DELETE FROM ${tableName} WHERE id = '${idA}'`);
        assertionsCount++;
        if (delA.rowCount === 0) {
          console.error(`❌ Table ${tableName}: Tenant A context failed to delete Tenant A row!`);
          success = false;
        }
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT pos_insert");
      let posInsertAllowed = true;
      try {
        const columns = tablesMetadata[tableName];
        const requiredCols = columns.filter(c => c.is_nullable === 'NO' && c.column_default === null && c.column_name !== 'id');
        const colNames = ['id', ...requiredCols.map(c => c.column_name)];
        const placeholders = colNames.map((colName, i) => {
          if (tableName === 'document_embeddings' && colName === 'embedding') return `$${i + 1}::vector(768)`;
          if (colName === 'policy' || colName === 'result' || colName === 'normalized_result' || colName === 'crawl_policy' || colName === 'snapshot_metadata' || colName === 'event_metadata' || colName === 'properties' || colName === 'capabilities' || colName === 'metadata') return `$${i + 1}::jsonb`;
          return `$${i + 1}`;
        }).join(', ');
        const idANew = randomUUID();
        const valA = [idANew, ...requiredCols.map(c => getDefaultValue(c, true, tableName))];

        if (tableName !== 'organization_members' && tableName !== 'organizations') {
          await client.query(`INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`, valA);
        }
      } catch (error: unknown) {
        const err = error as Error & { code?: string };
        if (err.code !== '23503' && err.code !== '23514' && err.code !== '23505') {
          console.error(`❌ Table ${tableName} positive insert failed: ${err.message} (Code: ${err.code})`);
          posInsertAllowed = false;
        }
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT pos_insert");
        await client.query("COMMIT");
      }

      if (!posInsertAllowed) {
        console.error(`❌ Table ${tableName}: Tenant A context failed to insert Tenant A row!`);
        success = false;
      }
      assertionsCount++;

      await client.query("RESET ROLE");
    }

    // The regular-table checks above delete Tenant A's fixture parents.
    // Tenant B's parent rows remain: the preceding tenant-A DELETE assertions
    // verify they are not removable. Restore only A so cross-tenant references
    // can target existing B parent records without duplicating their IDs.
    await client.query("SET session_replication_role = 'replica'");
    const junctionParentTables = new Set(
      TENANT_JUNCTION_TABLES.flatMap(({ leftTable, rightTable }) => [leftTable, rightTable]),
    );
    for (const tableName of junctionParentTables) {
      const columns = tablesMetadata[tableName];
      const requiredCols = columns.filter(
        (column) => column.is_nullable === "NO" && column.column_default === null && column.column_name !== "id",
      );
      const colNames = ["id", ...requiredCols.map((column) => column.column_name)];
      const placeholders = colNames.map((colName, index) => {
        if (
          colName === "policy" || colName === "result" || colName === "normalized_result" ||
          colName === "crawl_policy" || colName === "snapshot_metadata" || colName === "event_metadata" ||
          colName === "properties" || colName === "capabilities" || colName === "metadata"
        ) return "$" + (index + 1) + "::jsonb";
        return "$" + (index + 1);
      }).join(", ");
      const valuesA = [rowsMapA[tableName], ...requiredCols.map((column) => getDefaultValue(column, true, tableName))];
      await client.query(
        "INSERT INTO " + tableName + " (" + colNames.join(", ") + ") VALUES (" + placeholders + ")",
        valuesA,
      );
    }
    // Deleting each parent fixture cascades to its junction rows. Recreate
    // tenant A's links after restoring the parent IDs for the focused checks.
    for (const junction of TENANT_JUNCTION_TABLES) {
      await client.query(
        "INSERT INTO " + junction.table + " (" + junction.leftColumn + ", " + junction.rightColumn + ", organization_id) VALUES ($1, $2, $3)",
        [rowsMapA[junction.leftTable], rowsMapA[junction.rightTable], orgAId],
      );
    }
    await client.query("SET session_replication_role = 'origin'");

    for (const junction of TENANT_JUNCTION_TABLES) {
      const tableName = junction.table;
      const insertSql = `INSERT INTO ${tableName} (${junction.leftColumn}, ${junction.rightColumn}, organization_id) VALUES ($1, $2, $3)`;
      const valuesA = [rowsMapA[junction.leftTable], rowsMapA[junction.rightTable], orgAId];
      const valuesB = [rowsMapB[junction.leftTable], rowsMapB[junction.rightTable], orgBId];
      const keyPredicate = `${junction.leftColumn} = $1 AND ${junction.rightColumn} = $2 AND organization_id = $3`;

      await client.query("SET ROLE app_runtime");
      await client.query("RESET app.current_tenant_id");

      const noTenantRead = await client.query(`SELECT count(*) FROM ${tableName}`);
      assertionsCount++;
      if (Number(noTenantRead.rows[0].count) !== 0) {
        console.error(`❌ ${tableName}: rows were visible without tenant context.`);
        success = false;
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT junction_unset_insert");
      let unsetInsertError: string | null = null;
      try {
        await client.query(insertSql, valuesB);
      } catch (error: unknown) {
        unsetInsertError = (error as { code?: string }).code ?? null;
      }
      await client.query("ROLLBACK TO SAVEPOINT junction_unset_insert");
      await client.query("COMMIT");
      assertionsCount++;
      if (unsetInsertError !== "42501") {
        console.error(`❌ ${tableName}: expected RLS denial for INSERT without tenant context, got ${unsetInsertError ?? "success"}.`);
        success = false;
      }

      await client.query("SELECT set_config('app.current_tenant_id', $1, false)", [orgAId]);
      const readA = await client.query(`SELECT count(*) FROM ${tableName} WHERE organization_id = $1`, [orgAId]);
      const readB = await client.query(`SELECT count(*) FROM ${tableName} WHERE organization_id = $1`, [orgBId]);
      assertionsCount += 2;
      if (Number(readA.rows[0].count) !== 1 || Number(readB.rows[0].count) !== 0) {
        console.error(`❌ ${tableName}: tenant A did not see exactly its own relationship row.`);
        success = false;
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT junction_cross_insert");
      let crossInsertError: string | null = null;
      try {
        await client.query(insertSql, valuesB);
      } catch (error: unknown) {
        crossInsertError = (error as { code?: string }).code ?? null;
      }
      await client.query("ROLLBACK TO SAVEPOINT junction_cross_insert");
      await client.query("COMMIT");
      assertionsCount++;
      if (crossInsertError !== "42501") {
        console.error(`❌ ${tableName}: tenant A was not blocked from inserting tenant B's relationship.`);
        success = false;
      }

      // A matching organization_id alone must not permit references to either
      // side of a relationship owned by another tenant. Composite foreign keys
      // enforce this independently of RLS visibility.
      const mismatchedParentReferences = [
        {
          label: "left parent",
          values: [rowsMapB[junction.leftTable], rowsMapA[junction.rightTable], orgAId],
        },
        {
          label: "right parent",
          values: [rowsMapA[junction.leftTable], rowsMapB[junction.rightTable], orgAId],
        },
      ];
      for (const mismatch of mismatchedParentReferences) {
        await client.query("BEGIN");
        await client.query("SAVEPOINT junction_cross_tenant_reference");
        let referenceError: string | null = null;
        try {
          await client.query(insertSql, mismatch.values);
        } catch (error: unknown) {
          referenceError = (error as { code?: string }).code ?? null;
        }
        await client.query("ROLLBACK TO SAVEPOINT junction_cross_tenant_reference");
        await client.query("COMMIT");
        assertionsCount++;
        if (referenceError !== "23503") {
          console.error(`❌ ${tableName}: ${mismatch.label} from another tenant was not rejected by the composite foreign key (got ${referenceError ?? "success"}).`);
          success = false;
        }
      }

      const updateA = await client.query(
        `UPDATE ${tableName} SET created_at = NOW() WHERE ${keyPredicate}`,
        [valuesA[0], valuesA[1], orgAId],
      );
      assertionsCount++;
      if (updateA.rowCount !== 1) {
        console.error(`❌ ${tableName}: tenant A could not update its own relationship.`);
        success = false;
      }

      const junctionCrossTenantUpdate = await runCrossTenantUpdateProbe(
        client,
        tableName,
        keyPredicate,
        valuesB,
        "created_at",
      );
      assertionsCount += 3;
      if (!junctionCrossTenantUpdate.denied) {
        console.error("❌ " + tableName + ": cross-tenant relationship UPDATE was not denied (rowCount=" +
          junctionCrossTenantUpdate.rowCount + ", error=" + junctionCrossTenantUpdate.errorCode + ").");
        success = false;
      }
      if (!junctionCrossTenantUpdate.unchanged) {
        console.error("❌ " + tableName + ": Tenant B relationship changed after Tenant A's UPDATE attempt.");
        success = false;
      }

      await client.query("BEGIN");
      await client.query("SAVEPOINT junction_transfer_ownership");
      let transferError: string | null = null;
      try {
        await client.query(
          `UPDATE ${tableName} SET organization_id = $1 WHERE ${junction.leftColumn} = $2 AND ${junction.rightColumn} = $3 AND organization_id = $4`,
          [orgBId, valuesA[0], valuesA[1], orgAId],
        );
      } catch (error: unknown) {
        transferError = (error as { code?: string }).code ?? null;
      }
      await client.query("ROLLBACK TO SAVEPOINT junction_transfer_ownership");
      await client.query("COMMIT");
      assertionsCount++;
      if (transferError !== "42501") {
        console.error(`❌ ${tableName}: UPDATE was allowed to transfer a row to another organization.`);
        success = false;
      }

      const deleteB = await client.query(`DELETE FROM ${tableName} WHERE organization_id = $1`, [orgBId]);
      assertionsCount++;
      if (deleteB.rowCount !== 0) {
        console.error(`❌ ${tableName}: tenant A deleted a tenant B relationship.`);
        success = false;
      }

      const deleteA = await client.query(`DELETE FROM ${tableName} WHERE ${keyPredicate}`, [valuesA[0], valuesA[1], orgAId]);
      assertionsCount++;
      if (deleteA.rowCount !== 1) {
        console.error(`❌ ${tableName}: tenant A could not delete its own relationship.`);
        success = false;
      }

      const insertA = await client.query(insertSql, valuesA);
      assertionsCount++;
      if (insertA.rowCount !== 1) {
        console.error(`❌ ${tableName}: tenant A could not insert its own relationship.`);
        success = false;
      }
      await client.query(`DELETE FROM ${tableName} WHERE ${keyPredicate}`, [valuesA[0], valuesA[1], orgAId]);

      await client.query("RESET app.current_tenant_id");
      await client.query("RESET ROLE");
    }

    await verifyConcurrentWorkspaceAdminSerialization(pool);
    await verifyDomainVerificationAuthorizationSerialization(pool);

    console.log(`\nVerifying ${GLOBAL_TABLES.length} global tables (intentionally excluded from isolation)...`);
    for (const tableName of GLOBAL_TABLES) {
      await client.query("SET ROLE app_runtime");
      await client.query("RESET app.current_tenant_id");

      try {
        await client.query(`SELECT count(*) FROM ${tableName}`);
        assertionsCount++;
      } catch(error: unknown) {
        const err = error as Error & { code?: string };
        console.error(`❌ Global table ${tableName} is NOT readable by app_runtime: ${err.message}`);
        success = false;
      }
      await client.query("RESET ROLE");
    }

    if (success) {
      console.log(`✅ All isolation suites passed! Covered ${TENANT_SCOPED_TABLES.length} tenant tables with ${assertionsCount} assertions.`);
    } else {
      console.error(`❌ Isolation suite failed.`);
      process.exit(1);
    }

  } finally {
    client.release();
    try {
      await pool.end();
    } finally {
      // The application singleton pool is shared by all repository-level suites;
      // close it only after every integration scenario has finished.
      await PostgresClient.getInstance().closePools();
    }
  }
}

runTest().catch(err => {
  console.error(err);
  process.exit(1);
});
