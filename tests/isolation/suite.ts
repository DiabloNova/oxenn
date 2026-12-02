import { Pool, PoolClient } from "pg";
import { runMigrations } from "../../src/core/database/migrator";
import { TENANT_SCOPED_TABLES } from "../../src/core/database/tenant-tables.generated";
import { canChangeWorkspaceMember } from "../../src/services/auth/workspace-admin-invariant";
import { lockActiveWorkspace } from "../../src/services/auth/workspace-locks";
import * as crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  DISPOSABLE_POSTGRES_MARKER,
  resolveIsolationDatabaseConfig,
} from "./disposable-database";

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
 * Exercises the Workspace Brand cardinality and Citation tenant/idempotency
 * constraints under real concurrent PostgreSQL statements. This is run only
 * against the fresh disposable database created by this suite.
 */
async function verifyConcurrentBrandAndCitationIntegrity(pool: Pool): Promise<void> {
  const setup = await pool.connect();
  const organizationA = randomUUID();
  const organizationB = randomUUID();
  const sourceId = randomUUID();

  try {
    await setup.query(
      "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)",
      [organizationA, "Brand/Citation tenant A", `brand-citation-a-${organizationA}`, organizationB, "Brand/Citation tenant B", `brand-citation-b-${organizationB}`],
    );

    // Synchronize both writes before either reaches PostgreSQL so the unique
    // constraint, not application-level pre-checking, arbitrates the race.
    let ready = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const insertBrand = async (suffix: string) => {
      ready += 1;
      if (ready === 2) release();
      await gate;
      return pool.query(
        `INSERT INTO brands (id, organization_id, name, canonical_domain)
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), organizationA, `Concurrent Brand ${suffix}`, `brand-${suffix}.example`],
      );
    };
    const brandWrites = await Promise.allSettled([insertBrand("one"), insertBrand("two")]);
    const brandSucceeded = brandWrites.filter((result) => result.status === "fulfilled").length;
    const brandFailed = brandWrites.filter((result) => result.status === "rejected");
    if (brandSucceeded !== 1 || brandFailed.length !== 1 ||
        (brandFailed[0] as PromiseRejectedResult).reason?.code !== "23505") {
      throw new Error("Concurrent Brand creation did not enforce exactly one Brand per Workspace via a unique constraint.");
    }

    await setup.query(
      `INSERT INTO citation_sources (id, organization_id, url, domain)
       VALUES ($1, $2, $3, $4)`,
      [sourceId, organizationA, "https://source.example/article", "source.example"],
    );

    let crossTenantError: string | null = null;
    try {
      await setup.query(
        `INSERT INTO citation_occurrences (id, organization_id, source_id, url)
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), organizationB, sourceId, "https://source.example/cross-tenant"],
      );
    } catch (error: unknown) {
      crossTenantError = (error as { code?: string }).code ?? null;
    }
    if (crossTenantError !== "23503") {
      throw new Error(`Citation composite tenant FK did not reject a cross-Workspace source reference (got ${crossTenantError ?? "success"}).`);
    }

    const insertOccurrence = async (observationId: string | null, url: string) => pool.query(
      `WITH inserted AS (
         INSERT INTO citation_occurrences (id, organization_id, source_id, observation_id, url, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT DO NOTHING
         RETURNING *
       ), updated_source AS (
         UPDATE citation_sources AS source
         SET occurrence_count = source.occurrence_count + 1,
             last_seen_at = NOW(), updated_at = NOW()
         FROM inserted
         WHERE source.id = inserted.source_id
           AND source.organization_id = inserted.organization_id
         RETURNING source.id
       )
       SELECT inserted.id FROM inserted INNER JOIN updated_source ON true`,
      [randomUUID(), organizationA, sourceId, observationId, url],
    );

    for (const observationId of [randomUUID(), null]) {
      let occurrenceReady = 0;
      let releaseOccurrences!: () => void;
      const occurrenceGate = new Promise<void>((resolve) => { releaseOccurrences = resolve; });
      const concurrentInsert = async () => {
        occurrenceReady += 1;
        if (occurrenceReady === 2) releaseOccurrences();
        await occurrenceGate;
        return insertOccurrence(observationId, `https://source.example/${observationId ?? "no-observation"}`);
      };
      await Promise.all([concurrentInsert(), concurrentInsert()]);
    }

    const persisted = await setup.query<{ count: string; occurrence_count: number }>(
      `SELECT COUNT(*)::text AS count, MAX(s.occurrence_count)::int AS occurrence_count
       FROM citation_occurrences o
       INNER JOIN citation_sources s ON s.id = o.source_id AND s.organization_id = o.organization_id
       WHERE o.organization_id = $1 AND o.source_id = $2`,
      [organizationA, sourceId],
    );
    if (persisted.rows[0]?.count !== "2" || Number(persisted.rows[0]?.occurrence_count) !== 2) {
      throw new Error("Concurrent Citation writes were not idempotent for both NULL and non-NULL observation IDs, or the source counter was incremented more than once.");
    }

    console.log("✅ Concurrent Workspace Brand uniqueness, Citation tenant FK, and Citation idempotency passed on disposable PostgreSQL.");
  } finally {
    await setup.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[organizationA, organizationB]]).catch(() => undefined);
    setup.release();
  }
}

async function runTest() {
  const testDbUrl = await setupTestDb();
  console.log("Database initialized and migrations applied in the job-scoped disposable database.");

  const pool = new Pool({ connectionString: testDbUrl });
  const client = await pool.connect();

  try {
    await verifyConcurrentBrandAndCitationIntegrity(pool);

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

    let success = true;
    let assertionsCount = 0;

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
          if (colName === 'policy' || colName === 'result' || colName === 'normalized_result' || colName === 'crawl_policy' || colName === 'snapshot_metadata' || colName === 'event_metadata' || colName === 'properties' || colName === 'capabilities' || colName === 'metada
... (output truncated, full output saved to: /mnt/files/.composio/output/bash_nose_stdout.txt)
Run 'cat /mnt/files/.composio/output/bash_nose_stdout.txt' to view the full output, or use 'head -n 100 /mnt/files/.composio/output/bash_nose_stdout.txt' / 'tail -n 100 /mnt/files/.composio/output/bash_nose_stdout.txt' to view parts of it.