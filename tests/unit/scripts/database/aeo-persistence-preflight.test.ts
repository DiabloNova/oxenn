import { describe, expect, it, vi } from "vitest";
import {
  AEO_AUDITOR_ROLE,
  runAeoPersistencePreflight,
} from "../../../../scripts/database/aeo-persistence-preflight";
import type { DatabaseClient } from "../../../../scripts/database/kg-migration-integrity";

const auditUrl =
  "postgresql://oxenn_workspace_aeo_auditor:secret@ep-example.eu-central-1.aws.neon.tech:5432/oxenn_workspace?sslmode=require&channel_binding=require";
const migrationUrl =
  "postgresql://oxenn_workspace_migrator:secret@ep-example.eu-central-1.aws.neon.tech:5432/oxenn_workspace?sslmode=verify-full";

function auditorIdentity(overrides: Record<string, unknown> = {}) {
  return {
    database_name: "oxenn_workspace",
    role_name: AEO_AUDITOR_ROLE,
    transaction_read_only: "on",
    default_transaction_read_only: "on",
    row_security: "on",
    can_login: true,
    is_superuser: false,
    can_create_database: false,
    can_create_role: false,
    can_replicate: false,
    bypasses_rls: true,
    can_create_in_database: false,
    can_connect_platform_admin: false,
    can_create_in_public: false,
    inherits_roles: false,
    owns_any_application_relation: false,
    owns_application_schema: false,
    owns_database: false,
    role_memberships: [],
    ...overrides,
  };
}

const allowedColumns = [
  ["aeo_analyses", "id"],
  ["aeo_analyses", "tenant_id"],
  ["faq_opportunities", "id"],
  ["faq_opportunities", "tenant_id"],
  ["faq_opportunities", "aeo_analysis_id"],
  ["faq_opportunities", "question_text"],
  ["kg_alignments", "id"],
  ["kg_alignments", "tenant_id"],
  ["kg_alignments", "aeo_analysis_id"],
];

function createClient(options: {
  identity?: Record<string, unknown>;
  extraColumnGrant?: Record<string, unknown>;
  duplicateFaqs?: Array<Record<string, unknown>>;
  tableState?: { hasAnalyses: boolean; hasFaqOpportunities: boolean; hasKgAlignments: boolean };
  unrelatedSchemaPrivileges?: string;
  unrelatedReadGrants?: string;
  unexpectedDefaultTablePrivileges?: string;
  unexpectedDefaultSequencePrivileges?: string;
  unexpectedDefaultRoutineExecutePrivileges?: string;
  unexpectedWriteGrants?: string;
  faqTenantMismatches?: Array<Record<string, unknown>>;
  kgTenantMismatches?: Array<Record<string, unknown>>;
  missingColumnGrant?: string;
} = {}) {
  const query = vi.fn(async (sql: string, _values?: readonly unknown[]) => {
    if (sql === "BEGIN READ ONLY" || sql === "ROLLBACK" || sql.startsWith("SET LOCAL")) return { rows: [] };
    if (sql.includes('current_database()')) return { rows: [auditorIdentity(options.identity)] };
    if (sql.includes("to_regclass('public.aeo_analyses')")) return { rows: [options.tableState ?? { hasAnalyses: true, hasFaqOpportunities: true, hasKgAlignments: true }] };
    if (sql.includes('relation.relrowsecurity AS rls_enabled')) return { rows: ['aeo_analyses', 'faq_opportunities', 'kg_alignments'].map((table_name) => ({ table_name, rls_enabled: true, rls_forced: true })) };
    if (sql.includes('has_column_privilege(current_user')) return { rows: [...allowedColumns.map(([table_name, column_name]) => ({ table_name, column_name, can_select: options.missingColumnGrant !== table_name + '.' + column_name })), ...(options.extraColumnGrant ? [options.extraColumnGrant] : [])] };
    if (sql.includes('AS can_use_public')) return { rows: [{ can_use_public: true }] };
    if (sql.includes('AS unexpected_default_table_privileges')) return { rows: [{
      unexpected_default_table_privileges: options.unexpectedDefaultTablePrivileges ?? '0',
      unexpected_default_sequence_privileges: options.unexpectedDefaultSequencePrivileges ?? '0',
    }] };
    if (sql.includes("AS unexpected_default_routine_execute_privileges")) return { rows: [{ unexpected_default_routine_execute_privileges: options.unexpectedDefaultRoutineExecutePrivileges ?? "0" }] };
    if (sql.includes('AS unexpected_write_grants')) return { rows: [{ unexpected_write_grants: options.unexpectedWriteGrants ?? '0' }] };
    if (sql.includes('sequence_privilege_count')) return { rows: [{ sequence_privilege_count: '0' }] };
    if (sql.includes('AS unrelated_read_grants')) return { rows: [{ unrelated_read_grants: options.unrelatedReadGrants ?? '0' }] };
    if (sql.includes('AS executable_security_definers')) return { rows: [{ executable_security_definers: '0' }] };
    if (sql.includes('AS unrelated_schema_privileges')) return { rows: [{ unrelated_schema_privileges: options.unrelatedSchemaPrivileges ?? '0' }] };
    if (sql.includes('GROUP BY tenant_id, aeo_analysis_id, question_text')) return { rows: options.duplicateFaqs ?? [] };
    if (sql.includes('FROM public.faq_opportunities AS child')) return { rows: options.faqTenantMismatches ?? [] };
    if (sql.includes('FROM public.kg_alignments AS child')) return { rows: options.kgTenantMismatches ?? [] };
    throw new Error('Unexpected AEO auditor query: ' + sql);
  });
  const client: DatabaseClient = { connect: vi.fn(async () => undefined), query, end: vi.fn(async () => undefined) };
  return { client, query };
}
describe("AEO persistence migration auditor", () => {
  it("validates the dedicated read-only auditor and runs the global data preflight", async () => {
    const { client, query } = createClient();
    const log = vi.fn();

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
        log,
      }),
    ).resolves.toBeUndefined();

    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.query).toHaveBeenCalledWith("BEGIN READ ONLY");
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith("AEO persistence migration preflight passed.");
    expect(query).toHaveBeenCalled();
  });

  it("skips AEO table privilege checks on a fresh database", async () => {
    const { client, query } = createClient({ tableState: { hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false } });
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).resolves.toBeUndefined();
    expect(query.mock.calls.some(([sql]) => sql.includes('relation.relrowsecurity AS rls_enabled'))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });

  it("rejects a partial AEO schema before checking table privileges", async () => {
    const { client, query } = createClient({ tableState: { hasAnalyses: true, hasFaqOpportunities: false, hasKgAlignments: false } });
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).rejects.toThrow(/partial legacy schema/i);
    expect(query.mock.calls.some(([sql]) => sql.includes('relation.relrowsecurity AS rls_enabled'))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });

  it("rejects migrator default table SELECT or write grants to the auditor or PUBLIC even before AEO tables exist", async () => {
    const { client, query } = createClient({
      tableState: { hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false },
      unexpectedDefaultTablePrivileges: "1",
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/default table SELECT, write, or maintenance privilege/i);

    const defaultAclQuery = query.mock.calls.find(([sql]) => sql.includes("AS unexpected_default_table_privileges"));
    expect(defaultAclQuery?.[1]).toEqual(["oxenn_workspace_migrator"]);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("rejects migrator default sequence USAGE, SELECT or UPDATE grants before AEO tables exist", async () => {
    const { client } = createClient({
      tableState: { hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false },
      unexpectedDefaultSequencePrivileges: "1",
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/default sequence privilege/i);

    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("rejects PostgreSQL 17 MAINTAIN grants on existing application relations", async () => {
    const { client, query } = createClient({
      unexpectedWriteGrants: "1",
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/maintenance, or schema-changing privilege/i);

    const relationAclQuery = query.mock.calls.find(([sql]) => sql.includes("AS unexpected_write_grants"));
    expect(relationAclQuery).toBeDefined();
    expect(String(relationAclQuery?.[0] ?? "")).toContain("current_setting('server_version_num')::integer >= 170000");
    expect(String(relationAclQuery?.[0] ?? "")).toContain("has_table_privilege(current_user, relation.oid, 'MAINTAIN')");
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("rejects CREATE privilege on an unrelated schema", async () => {
    const { client } = createClient({ unrelatedSchemaPrivileges: '1' });
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).rejects.toThrow(/USAGE or CREATE on a non-system schema/i);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });

  it("rejects auditor credentials that target a different database endpoint", async () => {
    const { client } = createClient();
    const otherMigrationUrl = migrationUrl.replace("ep-example.eu-central-1", "ep-other.eu-central-1");

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: otherMigrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/same direct PostgreSQL endpoint and database/i);

    expect(client.connect).not.toHaveBeenCalled();
  });

  it("rejects an auditor with an unexpected role before inspecting data", async () => {
    const { client } = createClient({ identity: { role_name: "oxenn_workspace_auditor" } });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/read-only least-privilege contract/i);

    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });

  it("rejects read access to any AEO column outside the exact allowlist", async () => {
    const { client } = createClient({
      extraColumnGrant: { table_name: "aeo_analyses", column_name: "analysis_details", can_select: true },
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/unapproved AEO table column/i);

    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });

  it("fails closed when legacy data would violate the new unique key", async () => {
    const { client } = createClient({
      duplicateFaqs: [
        { tenantId: "tenant-a", analysisId: "analysis-a", duplicateCount: 2, sampleIds: ["faq-a", "faq-b"] },
      ],
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/duplicateFaqNaturalKeys/i);

    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.end).toHaveBeenCalledOnce();
  });
  it("runs general privilege inventories on a fresh database", async () => {
    const { client, query } = createClient({ tableState: { hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false }, unrelatedReadGrants: "1" });
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).rejects.toThrow(/read access outside the three explicitly approved AEO tables/i);
    expect(query.mock.calls.some(([sql]) => sql.includes("AS unrelated_read_grants"))).toBe(true);
    expect(query.mock.calls.some(([sql]) => sql.includes("relation.relrowsecurity AS rls_enabled"))).toBe(false);
  });

  it.each([
    ["FAQ cross-tenant", { faqTenantMismatches: [{ childId: "faq-cross-tenant", childTenantId: "tenant-a", parentTenantId: "tenant-b" }] }],
    ["KG cross-tenant", { kgTenantMismatches: [{ childId: "kg-cross-tenant", childTenantId: "tenant-a", parentTenantId: "tenant-b" }] }],
    ["orphaned FAQ", { faqTenantMismatches: [{ childId: "faq-orphan", childTenantId: "tenant-a", parentTenantId: null }] }],
    ["orphaned KG", { kgTenantMismatches: [{ childId: "kg-orphan", childTenantId: "tenant-a", parentTenantId: null }] }],
  ])("blocks migration when %s child rows reference a missing or different-tenant analysis", async (_label, options) => {
    const { client } = createClient(options);
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).rejects.toThrow(/AEO migration preflight failed/i);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("rejects a missing required column-level SELECT grant", async () => {
    const { client } = createClient({ missingColumnGrant: "faq_opportunities.question_text" });
    await expect(runAeoPersistencePreflight({ env: { OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl, OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl }, clientFactory: () => client })).rejects.toThrow(/missing an explicitly required column-level SELECT grant/i);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });


  it("rejects default routine EXECUTE grants to PUBLIC or the auditor before AEO tables exist", async () => {
    const { client, query } = createClient({
      tableState: { hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false },
      unexpectedDefaultRoutineExecutePrivileges: "1",
    });

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).rejects.toThrow(/default routine EXECUTE privilege/i);

    const routineAclQuery = query.mock.calls.find(([sql]) =>
      String(sql).includes("AS unexpected_default_routine_execute_privileges"),
    );
    expect(routineAclQuery).toBeDefined();
    const sql = String(routineAclQuery?.[0] ?? "");
    expect(sql).toContain("acldefault('f'");
    expect(sql).toContain("LEFT JOIN pg_default_acl AS global_defaults");
    expect(sql).toContain("LEFT JOIN pg_default_acl AS schema_defaults");
    expect(sql).toContain("has_schema_privilege(creator.oid, namespace.oid, 'CREATE')");
    expect(sql).toContain("has_schema_privilege(current_user, namespace.oid, 'USAGE')");
    expect(sql).toContain("acl.privilege_type = 'EXECUTE'");
    expect(sql).toContain("acl.grantee = 0");
    expect(sql).toContain("acl.grantee = auditor_role.oid");
    expect(sql).toContain("pg_has_role(auditor_role.oid, acl.grantee, 'USAGE')");
    expect(sql).toContain("pg_has_role(auditor_role.oid, acl.grantee, 'SET')");
    expect(sql).toContain("pg_has_role(auditor_role.oid, acl.grantee, 'MEMBER')");
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("inspects global and public-schema default ACLs for table and sequence privileges", async () => {
    const { client, query } = createClient();

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).resolves.toBeUndefined();

    const defaultAclQuery = query.mock.calls.find(([sql]) => sql.includes("FROM pg_default_acl AS defaults"));
    expect(defaultAclQuery).toBeDefined();
    const sql = String(defaultAclQuery?.[0] ?? "");

    expect(sql).toContain("defaults.defaclobjtype IN ('r', 'S')");
    expect(sql).toContain("THEN 's'::\"char\"");
    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"]) {
      expect(sql).toContain("'" + privilege + "'");
    }
    for (const privilege of ["USAGE", "SELECT", "UPDATE"]) {
      expect(sql).toContain("'" + privilege + "'");
    }
    expect(sql).toContain("acl.grantee = 0");
    expect(sql).toContain("acl.grantee = auditor_role.oid");
    expect(sql).toContain("current_setting('server_version_num')::integer >= 160000");
    expect(sql).toContain("pg_has_role(auditor_role.oid, acl.grantee, 'USAGE')");
    expect(sql).toContain("pg_has_role(auditor_role.oid, acl.grantee, 'SET')");
    expect(sql).toContain("'MEMBER'");
    expect(sql).toContain("defaults.defaclnamespace = 0");
    expect(sql).toContain("'public'::regnamespace");
  });


  it("uses literal PostgreSQL prefixes in every application-schema privilege inventory", async () => {
    const { client, query } = createClient();

    await expect(
      runAeoPersistencePreflight({
        env: {
          OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL: auditUrl,
          OXENN_WORKSPACE_MIGRATION_DATABASE_URL: migrationUrl,
        },
        clientFactory: () => client,
      }),
    ).resolves.toBeUndefined();

    const inventoryAliases = [
      "AS unexpected_write_grants",
      "AS unrelated_read_grants",
      "AS executable_security_definers",
      "AS unrelated_schema_privileges",
    ];
    for (const alias of inventoryAliases) {
      const inventoryQuery = query.mock.calls.find(([sql]) => String(sql).includes(alias));
      expect(inventoryQuery, alias).toBeDefined();
      const sql = String(inventoryQuery?.[0] ?? "");
      expect(sql).toContain("starts_with(namespace.nspname, 'pg_toast')");
      expect(sql).toContain("starts_with(namespace.nspname, 'pg_temp_')");
      expect(sql).not.toContain("NOT LIKE 'pg_toast%'");
      expect(sql).not.toContain("NOT LIKE 'pg_temp_%'");
    }

    // The AEO preflight reuses the KG auditor's shared sequence and ownership inventories.
    for (const [label, marker, expectedOccurrences] of [
      ["shared sequence inventory", "sequence_privilege_count", 1],
      ["shared auditor ownership inventory", "owns_any_application_relation", 2],
    ] as const) {
      const inventoryQuery = query.mock.calls.find(([sql]) => String(sql).includes(marker));
      expect(inventoryQuery, label).toBeDefined();
      const sql = String(inventoryQuery?.[0] ?? "");
      expect(sql.split("starts_with(namespace.nspname, 'pg_toast')").length - 1).toBe(expectedOccurrences);
      expect(sql.split("starts_with(namespace.nspname, 'pg_temp_')").length - 1).toBe(expectedOccurrences);
      expect(sql).not.toContain("NOT LIKE 'pg_toast%'");
      expect(sql).not.toContain("NOT LIKE 'pg_temp_%'");
    }
  });

});
