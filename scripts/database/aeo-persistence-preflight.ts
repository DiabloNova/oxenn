import { Client } from "pg";
import { sanitizeErrorMessage } from "../../src/core/utils/error-sanitizer";
import { assertAeoPersistenceMigrationPreconditions } from "../../src/core/database/aeo-persistence-preflight";
import {
  assertAuditorIdentity,
  AUDITOR_IDENTITY_SQL,
  parseWorkspaceDatabaseUrl,
  MIGRATOR_ROLE,
  SEQUENCE_PRIVILEGE_INVENTORY_SQL,
  type ClientFactory,
  type DatabaseClient,
} from "./kg-migration-integrity";

export const AEO_AUDITOR_ROLE = "oxenn_workspace_aeo_auditor";
export const AEO_AUDIT_URL_ENV = "OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL";

const AEO_TABLES = ["aeo_analyses", "faq_opportunities", "kg_alignments"] as const;
const ALLOWED_COLUMNS: Readonly<Record<(typeof AEO_TABLES)[number], ReadonlySet<string>>> = {
  aeo_analyses: new Set(["id", "tenant_id"]),
  faq_opportunities: new Set(["id", "tenant_id", "aeo_analysis_id", "question_text"]),
  kg_alignments: new Set(["id", "tenant_id", "aeo_analysis_id"]),
};

/**
 * Inspect privileges that will be copied onto future tables and sequences
 * created by the Workspace migrator. Global defaults and public-schema
 * defaults are separate catalog entries and both must be checked.
 */
export const DEFAULT_ACL_PRIVILEGE_INVENTORY_SQL = [
  "SELECT",
  "  (COUNT(*) FILTER (WHERE defaults.defaclobjtype = 'r' AND acl.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN')))::text AS unexpected_default_table_privileges,",
  "  (COUNT(*) FILTER (WHERE defaults.defaclobjtype = 'S' AND acl.privilege_type IN ('USAGE', 'SELECT', 'UPDATE')))::text AS unexpected_default_sequence_privileges",
  "FROM pg_default_acl AS defaults",
  "JOIN pg_roles AS owner_role ON owner_role.oid = defaults.defaclrole",
  "JOIN pg_roles AS auditor_role ON auditor_role.rolname = current_user",
  "CROSS JOIN LATERAL aclexplode(COALESCE(defaults.defaclacl, acldefault(CASE WHEN defaults.defaclobjtype = 'S' THEN 's'::\"char\" ELSE defaults.defaclobjtype END, defaults.defaclrole))) AS acl",
  "WHERE owner_role.rolname = $1",
  "  AND defaults.defaclobjtype IN ('r', 'S')",
  "  AND (defaults.defaclnamespace = 0 OR defaults.defaclnamespace = 'public'::regnamespace)",
  "  AND CASE",
  "    WHEN acl.grantee = 0 THEN true",
  "    WHEN acl.grantee = auditor_role.oid THEN true",
  "    WHEN current_setting('server_version_num')::integer >= 160000 THEN (pg_has_role(auditor_role.oid, acl.grantee, 'USAGE') OR pg_has_role(auditor_role.oid, acl.grantee, 'SET'))",
  "    ELSE pg_has_role(auditor_role.oid, acl.grantee, 'MEMBER')",
  "  END",
].join("\n");


/**
 * Inspect effective default EXECUTE grants for routines created by every
 * role that can CREATE in a non-system schema visible to the auditor.
 *
 * A missing pg_default_acl row is meaningful: acldefault('f', owner) still
 * grants EXECUTE to PUBLIC. Schema-specific defaults are additive to global
 * defaults, so both catalogs must be expanded independently.
 */
export const DEFAULT_ROUTINE_EXECUTE_PRIVILEGE_INVENTORY_SQL = [
  "SELECT COUNT(*)::text AS unexpected_default_routine_execute_privileges",
  "FROM pg_roles AS creator",
  "JOIN pg_roles AS auditor_role ON auditor_role.rolname = current_user",
  "CROSS JOIN pg_namespace AS namespace",
  "LEFT JOIN pg_default_acl AS global_defaults",
  "  ON global_defaults.defaclrole = creator.oid",
  "  AND global_defaults.defaclnamespace = 0",
  "  AND global_defaults.defaclobjtype = 'f'",
  "LEFT JOIN pg_default_acl AS schema_defaults",
  "  ON schema_defaults.defaclrole = creator.oid",
  "  AND schema_defaults.defaclnamespace = namespace.oid",
  "  AND schema_defaults.defaclobjtype = 'f'",
  "CROSS JOIN LATERAL (",
  "  SELECT acl.grantee, acl.privilege_type",
  "  FROM aclexplode(COALESCE(global_defaults.defaclacl, acldefault('f'::\"char\", creator.oid))) AS acl",
  "  UNION ALL",
  "  SELECT acl.grantee, acl.privilege_type",
  "  FROM aclexplode(schema_defaults.defaclacl) AS acl",
  ") AS acl",
  "WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')",
  "  AND NOT starts_with(namespace.nspname, 'pg_toast')",
  "  AND NOT starts_with(namespace.nspname, 'pg_temp_')",
  "  AND has_schema_privilege(current_user, namespace.oid, 'USAGE')",
  "  AND has_schema_privilege(creator.oid, namespace.oid, 'CREATE')",
  "  AND acl.privilege_type = 'EXECUTE'",
  "  AND CASE",
  "    WHEN acl.grantee = 0 THEN true",
  "    WHEN acl.grantee = auditor_role.oid THEN true",
  "    WHEN current_setting('server_version_num')::integer >= 160000 THEN (pg_has_role(auditor_role.oid, acl.grantee, 'USAGE') OR pg_has_role(auditor_role.oid, acl.grantee, 'SET'))",
  "    ELSE pg_has_role(auditor_role.oid, acl.grantee, 'MEMBER')",
  "  END",
].join("\n");


/** Effective write/maintenance access on already-created application relations. */
export const EXISTING_RELATION_WRITE_PRIVILEGE_INVENTORY_SQL = [
  "SELECT COUNT(*)::text AS unexpected_write_grants",
  "FROM pg_class AS relation",
  "JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace",
  "WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')",
  "  AND NOT starts_with(namespace.nspname, 'pg_toast') AND NOT starts_with(namespace.nspname, 'pg_temp_')",
  "  AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')",
  "  AND (has_table_privilege(current_user, relation.oid, 'INSERT')",
  "    OR has_table_privilege(current_user, relation.oid, 'UPDATE')",
  "    OR has_table_privilege(current_user, relation.oid, 'DELETE')",
  "    OR has_table_privilege(current_user, relation.oid, 'TRUNCATE')",
  "    OR has_table_privilege(current_user, relation.oid, 'REFERENCES')",
  "    OR has_table_privilege(current_user, relation.oid, 'TRIGGER')",
  "    OR CASE WHEN current_setting('server_version_num')::integer >= 170000 THEN has_table_privilege(current_user, relation.oid, 'MAINTAIN') ELSE false END",
  "    OR has_any_column_privilege(current_user, relation.oid, 'INSERT')",
  "    OR has_any_column_privilege(current_user, relation.oid, 'UPDATE')",
  "    OR has_any_column_privilege(current_user, relation.oid, 'REFERENCES'))",
].join("\n");

export interface AeoPreflightEnvironment {
  OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL?: string;
  OXENN_WORKSPACE_MIGRATION_DATABASE_URL?: string;
}

export interface AeoPreflightOptions {
  env?: AeoPreflightEnvironment;
  clientFactory?: ClientFactory;
  log?: (message: string) => void;
}

function defaultClientFactory(connectionString: string, applicationName: string): DatabaseClient {
  return new Client({
    connectionString,
    application_name: applicationName,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 60_000,
    query_timeout: 65_000,
  }) as unknown as DatabaseClient;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function asBoolean(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

function asCount(value: unknown, label: string): number {
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Database returned an invalid count for " + label + ".");
  }
  return count;
}

function firstRow(
  result: { rows: Array<Record<string, unknown>> },
  label: string,
): Record<string, unknown> {
  const row = result.rows[0];
  if (!row) throw new Error("Database returned no result for " + label + ".");
  return row;
}

function safeError(error: unknown, connectionString: string): Error {
  const raw = error instanceof Error ? error.message : String(error);
  const withoutDetails = raw.split(/\b(?:DETAIL|CONTEXT|SQL query):/i, 1)[0] ?? raw;
  const sanitized = sanitizeErrorMessage(withoutDetails, connectionString);
  return new Error(sanitized, { cause: error });
}

async function verifyAeoAuditorPrivileges(client: DatabaseClient, verifyAeoTables = true): Promise<void> {
  if (verifyAeoTables) {
    const rlsResult = await client.query(
      [
        "SELECT relation.relname AS table_name, relation.relrowsecurity AS rls_enabled,",
        "       relation.relforcerowsecurity AS rls_forced",
        "FROM pg_class AS relation",
        "JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace",
        "WHERE namespace.nspname = 'public' AND relation.relname = ANY($1::text[])",
      ].join("\n"),
      [AEO_TABLES],
    );
    const rlsByTable = new Map(
      rlsResult.rows.map((row) => [
        asString(row.table_name),
        asBoolean(row.rls_enabled) && asBoolean(row.rls_forced),
      ]),
    );
    if (AEO_TABLES.some((table) => rlsByTable.get(table) !== true)) {
      throw new Error("AEO auditor requires RLS to be enabled and forced on all three AEO tables.");
    }

    const columnResult = await client.query(
      [
        "SELECT relation.relname AS table_name, attribute.attname AS column_name,",
        "       has_column_privilege(current_user, relation.oid, attribute.attname, 'SELECT') AS can_select",
        "FROM pg_class AS relation",
        "JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace",
        "JOIN pg_attribute AS attribute ON attribute.attrelid = relation.oid",
        "WHERE namespace.nspname = 'public'",
        "  AND relation.relname = ANY($1::text[])",
        "  AND attribute.attnum > 0 AND NOT attribute.attisdropped",
      ].join("\n"),
      [AEO_TABLES],
    );

    const checked = new Set<string>();
    for (const row of columnResult.rows) {
      const table = asString(row.table_name) as (typeof AEO_TABLES)[number];
      const column = asString(row.column_name);
      const key = table + "." + column;
      const allowed = ALLOWED_COLUMNS[table]?.has(column) === true;
      if (asBoolean(row.can_select) !== allowed) {
        throw new Error(
          allowed
            ? "AEO auditor is missing an explicitly required column-level SELECT grant."
            : "AEO auditor can read an unapproved AEO table column; remove that grant before migration.",
        );
      }
      checked.add(key);
    }

    for (const [table, columns] of Object.entries(ALLOWED_COLUMNS)) {
      for (const column of columns) {
        if (!checked.has(table + "." + column)) {
          throw new Error("AEO auditor privilege verification did not find a required column.");
        }
      }
    }

  }

  const publicSchema = firstRow(
    await client.query("SELECT has_schema_privilege(current_user, 'public', 'USAGE') AS can_use_public"),
    "AEO auditor public schema privilege",
  );
  if (!asBoolean(publicSchema.can_use_public)) {
    throw new Error("AEO auditor is missing USAGE on the public schema.");
  }

  const defaultAclInventory = firstRow(
    await client.query(DEFAULT_ACL_PRIVILEGE_INVENTORY_SQL, [MIGRATOR_ROLE]),
    "AEO auditor default table and sequence privilege inventory",
  );
  const defaultTablePrivileges = asCount(
    defaultAclInventory.unexpected_default_table_privileges,
    "AEO auditor default table privilege inventory",
  );
  if (defaultTablePrivileges !== 0) {
    throw new Error(
      "AEO auditor or PUBLIC has an unexpected default table SELECT, write, or maintenance privilege from the Workspace migrator.",
    );
  }
  const defaultSequencePrivileges = asCount(
    defaultAclInventory.unexpected_default_sequence_privileges,
    "AEO auditor default sequence privilege inventory",
  );
  if (defaultSequencePrivileges !== 0) {
    throw new Error(
      "AEO auditor or PUBLIC has an unexpected default sequence privilege from the Workspace migrator.",
    );
  }

  const defaultRoutineExecutePrivileges = asCount(
    firstRow(
      await client.query(DEFAULT_ROUTINE_EXECUTE_PRIVILEGE_INVENTORY_SQL),
      "AEO auditor default routine EXECUTE privilege inventory",
    ).unexpected_default_routine_execute_privileges,
    "AEO auditor default routine EXECUTE privilege inventory",
  );
  if (defaultRoutineExecutePrivileges !== 0) {
    throw new Error(
      "AEO auditor, PUBLIC, or an exercisable role has an unexpected default routine EXECUTE privilege in a schema accessible to the auditor.",
    );
  }

  const writeGrants = asCount(
    firstRow(
      await client.query(EXISTING_RELATION_WRITE_PRIVILEGE_INVENTORY_SQL),
      "AEO auditor write privilege inventory",
    ).unexpected_write_grants,
    "AEO auditor write privilege inventory",
  );
  if (writeGrants !== 0) {
    throw new Error("AEO auditor has a write, maintenance, or schema-changing privilege on an application relation.");
  }

  const sequencePrivileges = asCount(
    firstRow(await client.query(SEQUENCE_PRIVILEGE_INVENTORY_SQL), "AEO auditor sequence privilege inventory")
      .sequence_privilege_count,
    "AEO auditor sequence privilege inventory",
  );
  if (sequencePrivileges !== 0) {
    throw new Error("AEO auditor has sequence access; revoke all sequence privileges before preflight.");
  }

  const unrelatedReadGrants = asCount(
    firstRow(
      await client.query(
        [
          "SELECT COUNT(*)::text AS unrelated_read_grants",
          "FROM pg_class AS relation",
          "JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace",
          "WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')",
          "  AND NOT starts_with(namespace.nspname, 'pg_toast') AND NOT starts_with(namespace.nspname, 'pg_temp_')",
          "  AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')",
          "  AND NOT (namespace.nspname = 'public' AND relation.relname = ANY($1::text[]))",
          "  AND (has_table_privilege(current_user, relation.oid, 'SELECT')",
          "    OR has_any_column_privilege(current_user, relation.oid, 'SELECT'))",
        ].join("\n"),
        [AEO_TABLES],
      ),
      "AEO auditor unrelated read privilege inventory",
    ).unrelated_read_grants,
    "AEO auditor unrelated read privilege inventory",
  );
  if (unrelatedReadGrants !== 0) {
    throw new Error("AEO auditor has read access outside the three explicitly approved AEO tables.");
  }

  const executableDefiners = asCount(
    firstRow(
      await client.query(
        [
          "SELECT COUNT(*)::text AS executable_security_definers",
          "FROM pg_proc AS routine",
          "JOIN pg_namespace AS namespace ON namespace.oid = routine.pronamespace",
          "WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')",
          "  AND NOT starts_with(namespace.nspname, 'pg_toast') AND NOT starts_with(namespace.nspname, 'pg_temp_')",
          "  AND has_schema_privilege(current_user, namespace.oid, 'USAGE')",
          "  AND routine.prosecdef AND has_function_privilege(current_user, routine.oid, 'EXECUTE')",
        ].join("\n"),
      ),
      "AEO auditor SECURITY DEFINER function inventory",
    ).executable_security_definers,
    "AEO auditor SECURITY DEFINER function inventory",
  );
  if (executableDefiners !== 0) {
    throw new Error("AEO auditor can execute a non-system SECURITY DEFINER function.");
  }

  const unrelatedSchemaUsage = asCount(
    firstRow(
      await client.query(
        [
          "SELECT COUNT(*)::text AS unrelated_schema_privileges",
          "FROM pg_namespace AS namespace",
          "WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema', 'public')",
          "  AND NOT starts_with(namespace.nspname, 'pg_toast') AND NOT starts_with(namespace.nspname, 'pg_temp_')",
          "  AND (has_schema_privilege(current_user, namespace.oid, 'USAGE') OR has_schema_privilege(current_user, namespace.oid, 'CREATE'))",
        ].join("\n"),
      ),
      "AEO auditor schema privilege inventory",
    ).unrelated_schema_privileges,
    "AEO auditor schema privilege inventory",
  );
  if (unrelatedSchemaUsage !== 0) {
    throw new Error("AEO auditor has USAGE or CREATE on a non-system schema outside public.");
  }
}

export async function runAeoPersistencePreflight(options: AeoPreflightOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const factory = options.clientFactory ?? defaultClientFactory;
  const connectionString = env.OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL;
  const auditTarget = parseWorkspaceDatabaseUrl(connectionString, AEO_AUDITOR_ROLE, AEO_AUDIT_URL_ENV);
  const migrationTarget = parseWorkspaceDatabaseUrl(
    env.OXENN_WORKSPACE_MIGRATION_DATABASE_URL,
    MIGRATOR_ROLE,
    "Workspace migration URL",
  );
  if (
    auditTarget.host !== migrationTarget.host ||
    auditTarget.port !== migrationTarget.port ||
    auditTarget.database !== migrationTarget.database
  ) {
    throw new Error("AEO auditor and Workspace migration URLs must target the same direct PostgreSQL endpoint and database.");
  }

  const client = factory(connectionString as string, "oxenn-aeo-persistence-auditor");
  let connected = false;
  let transactionOpen = false;
  let failure: unknown;

  try {
    await client.connect();
    connected = true;
    await client.query("BEGIN READ ONLY");
    transactionOpen = true;
    await client.query("SET LOCAL statement_timeout = '30000ms'");

    const identity = firstRow(await client.query(AUDITOR_IDENTITY_SQL), "AEO auditor identity");
    assertAuditorIdentity(identity, AEO_AUDITOR_ROLE);
    await assertAeoPersistenceMigrationPreconditions(async (statement) => {
      const result = await client.query(statement);
      if (statement.includes("to_regclass('public.aeo_analyses')")) {
        const tableState = result.rows[0];
        const hasCompleteAeoSchema =
          tableState?.hasAnalyses === true &&
          tableState?.hasFaqOpportunities === true &&
          tableState?.hasKgAlignments === true;
        const hasNoAeoTables =
          tableState?.hasAnalyses === false &&
          tableState?.hasFaqOpportunities === false &&
          tableState?.hasKgAlignments === false;
        if (hasCompleteAeoSchema || hasNoAeoTables) {
          await verifyAeoAuditorPrivileges(client, hasCompleteAeoSchema);
        }
      }
      return result;
    });
  } catch (error) {
    failure = error;
  }

  if (connected && transactionOpen) {
    try {
      await client.query("ROLLBACK");
    } catch (error) {
      failure = failure ?? error;
    }
  }

  try {
    await client.end();
  } catch (error) {
    if (connected) failure = failure ?? error;
  }

  if (failure) throw safeError(failure, connectionString as string);
  options.log?.("AEO persistence migration preflight passed.");
}

if (require.main === module) {
  runAeoPersistencePreflight()
    .then(() => console.log("AEO persistence migration preflight completed successfully."))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : "AEO persistence migration preflight failed.");
      process.exitCode = 1;
    });
}
