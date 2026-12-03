import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";
import { readFileSync } from "node:fs";
import * as path from "path";

type MigrationJournal = {
  entries: Array<{ tag: string; when: number }>;
};

/**
 * Fail before migration 0021 if existing citation occurrences cannot be
 * linked to real prompt executions and tenant-owned citation sources.
 * The caller holds an ACCESS EXCLUSIVE lock on citation_occurrences while
 * this check and the Drizzle migration run on the same database connection.
 */
export async function assertCitationOccurrencesMigrationSafe(client: Client): Promise<void> {
  const tableResult = await client.query(
    "SELECT to_regclass('public.citation_occurrences') AS table_name;",
  );
  if (!tableResult.rows[0]?.table_name) return;

  const columnResult = await client.query(
    "SELECT EXISTS (" +
      "SELECT 1 FROM information_schema.columns " +
      "WHERE table_schema = 'public' AND table_name = 'citation_occurrences' " +
      "AND column_name = 'execution_id'" +
    ") AS has_execution_id;",
  );

  if (columnResult.rows[0]?.has_execution_id) {
    throw new Error(
      "Migration 0021 preflight failed: execution_id already exists although migration 0021 is still pending. " +
      "Reconcile the database schema and Drizzle migration history before retrying; no rows were modified.",
    );
  }

  const rowsResult = await client.query(
    "SELECT EXISTS (SELECT 1 FROM public.citation_occurrences LIMIT 1) AS has_rows;",
  );
  if (rowsResult.rows[0]?.has_rows) {
    throw new Error(
      "Migration 0021 preflight failed: citation_occurrences contains legacy rows but has no execution_id. " +
      "These rows cannot be linked to successful prompt executions without reliable provenance. " +
      "Resolve or archive the legacy rows explicitly before retrying; no rows were modified.",
    );
  }
}

async function isCitationExecutionMigrationPending(pool: Pool | Client, migrationsFolder: string): Promise<boolean> {
  const journal = JSON.parse(
    readFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "utf8"),
  ) as MigrationJournal;
  const citationMigration = journal.entries.find((entry) => entry.tag === "0021_nasty_taskmaster");
  if (!citationMigration) {
    throw new Error("Migration journal does not contain the expected citation execution migration 0021.");
  }

  const historyResult = await pool.query(
    "SELECT to_regclass('public.__drizzle_migrations') AS table_name;",
  );
  if (!historyResult.rows[0]?.table_name) return true;

  const lastMigrationResult = await pool.query(
    "SELECT created_at FROM public.__drizzle_migrations ORDER BY created_at DESC LIMIT 1;",
  );
  const lastAppliedAt = Number(lastMigrationResult.rows[0]?.created_at ?? 0);
  return lastAppliedAt < citationMigration.when;
}

async function ensureVectorExtension(client: Client | Pool): Promise<void> {
  try {
    console.log("[Migration Runner] Ensuring pgvector extension is created...");
    await client.query("CREATE EXTENSION IF NOT EXISTS vector;");
  } catch (extError: unknown) {
    const err = extError as { code?: string; message?: string };
    if (err.code === "42501" || (err.message && err.message.includes("permission denied"))) {
      console.error("\n[Migration Runner] FATAL: Insufficient privileges to create the 'vector' extension.");
      console.error("Please run the following script as a database superuser:");
      console.error("  psql -U postgres -d your_db -f database/bootstrap.sql\n");
      throw new Error("Insufficient privileges to create 'vector' extension.");
    }
    console.error("[Migration Runner] Failed to create vector extension:", err.message);
    throw extError;
  }
}

export async function runMigrations(databaseUrl?: string) {
  const connectionString = databaseUrl || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("MIGRATION_DATABASE_URL or DATABASE_URL environment variable is required to run migrations.");
  }

  const pool = new Pool({
    connectionString,
    max: 1,
  });

  try {
    const migrationsFolder = path.resolve(process.cwd(), "database/drizzle");
    console.log(`[Migration Runner] Executing Drizzle migrations from: ${migrationsFolder}`);

    const migrationConfig = {
      migrationsFolder,
      migrationsTable: "__drizzle_migrations",
      migrationsSchema: "public",
    };
    const citationMigrationPending = await isCitationExecutionMigrationPending(pool, migrationsFolder);
    const citationTableResult = await pool.query(
      "SELECT to_regclass('public.citation_occurrences') AS table_name;",
    );

    if (citationMigrationPending && citationTableResult.rows[0]?.table_name) {
      // Keep the preflight and migration on one connection under the same lock.
      // This closes the race where an old application instance could insert a
      // legacy occurrence after the check but before execution_id becomes NOT NULL.
      const migrationClient = new Client({ connectionString });
      await migrationClient.connect();
      try {
        await migrationClient.query("BEGIN;");
        await migrationClient.query(
          "LOCK TABLE public.citation_occurrences IN ACCESS EXCLUSIVE MODE;",
        );
        // Another migration runner may have completed 0021 while this
        // process was waiting for the table lock. Re-check history after
        // acquiring the lock so concurrent deploys remain idempotent.
        const migrationStillPending = await isCitationExecutionMigrationPending(
          migrationClient,
          migrationsFolder,
        );
        if (migrationStillPending) {
          const rlsState = await migrationClient.query(
            "SELECT relrowsecurity AS rls_enabled, relforcerowsecurity AS rls_forced " +
            "FROM pg_class WHERE oid = 'public.citation_occurrences'::regclass;",
          );
          const rlsEnabled = Boolean(rlsState.rows[0]?.rls_enabled);
          const rlsForced = Boolean(rlsState.rows[0]?.rls_forced);
          if (rlsEnabled) {
            // The migration role intentionally does not have BYPASSRLS. Temporarily
            // disable RLS only inside this locked transaction so the preflight can
            // inspect every tenant row; no other session can access the table.
            await migrationClient.query(
              "ALTER TABLE public.citation_occurrences DISABLE ROW LEVEL SECURITY;",
            );
          }
          await assertCitationOccurrencesMigrationSafe(migrationClient);
          if (rlsEnabled) {
            await migrationClient.query(
              "ALTER TABLE public.citation_occurrences ENABLE ROW LEVEL SECURITY;",
            );
            await migrationClient.query(
              rlsForced
                ? "ALTER TABLE public.citation_occurrences FORCE ROW LEVEL SECURITY;"
                : "ALTER TABLE public.citation_occurrences NO FORCE ROW LEVEL SECURITY;",
            );
          }
        }
        await ensureVectorExtension(migrationClient);
        await migrate(drizzle(migrationClient), migrationConfig);
      } catch (error) {
        // Drizzle may already have rolled the transaction back; a second
        // ROLLBACK is harmless and ensures failures before migrate also release the lock.
        await migrationClient.query("ROLLBACK;").catch(() => undefined);
        throw error;
      } finally {
        await migrationClient.end();
      }
    } else {
      await ensureVectorExtension(pool);
      // Store Drizzle migration metadata in public to avoid CREATE SCHEMA permission issues.
      await migrate(drizzle(pool), migrationConfig);
    }

    console.log("[Migration Runner] All migrations applied successfully.");
  } finally {
    await pool.end();
  }
}

// Allow direct CLI execution
if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err: unknown) => {
      console.error("[Migration Runner] Migration failed:", err);
      process.exit(1);
    });
}
