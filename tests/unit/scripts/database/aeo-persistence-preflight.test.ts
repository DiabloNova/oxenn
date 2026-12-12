import { describe, expect, it, vi } from "vitest";
import {
  AEO_AUDITOR_ROLE,
  runAeoPersistencePreflight,
} from "../../../../scripts/database/aeo-persistence-preflight";
import type { DatabaseClient, QueryResult } from "../../../../scripts/database/kg-migration-integrity";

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
} = {}) {
  const responses: QueryResult[] = [
    { rows: [] }, // BEGIN READ ONLY
    { rows: [] }, // SET LOCAL statement_timeout
    { rows: [auditorIdentity(options.identity)] },
    {
      rows: ["aeo_analyses", "faq_opportunities", "kg_alignments"].map((table_name) => ({
        table_name,
        rls_enabled: true,
        rls_forced: true,
      })),
    },
    {
      rows: [
        ...allowedColumns.map(([table_name, column_name]) => ({ table_name, column_name, can_select: true })),
        ...(options.extraColumnGrant ? [options.extraColumnGrant] : []),
      ],
    },
    { rows: [{ can_use_public: true }] },
    { rows: [{ unexpected_write_grants: "0" }] },
    { rows: [{ sequence_privilege_count: "0" }] },
    { rows: [{ unrelated_read_grants: "0" }] },
    { rows: [{ executable_security_definers: "0" }] },
    { rows: [{ unrelated_schema_usage: "0" }] },
    {
      rows: [{ hasAnalyses: true, hasFaqOpportunities: true, hasKgAlignments: true }],
    },
    { rows: options.duplicateFaqs ?? [] },
    { rows: [] },
    { rows: [] },
    { rows: [] }, // ROLLBACK
  ];

  const client: DatabaseClient = {
    connect: vi.fn(async () => undefined),
    query: vi.fn(async (_sql: string, _values?: readonly unknown[]) => {
      const response = responses.shift();
      if (!response) throw new Error("Unexpected AEO auditor query.");
      return response;
    }),
    end: vi.fn(async () => undefined),
  };

  return { client, remaining: () => responses.length };
}

describe("AEO persistence migration auditor", () => {
  it("validates the dedicated read-only auditor and runs the global data preflight", async () => {
    const { client, remaining } = createClient();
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
    expect(remaining()).toBe(0);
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
});
