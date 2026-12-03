import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { TenantContextManager } from "../../src/core/database/tenant-context";
import { PostgresClient } from "../../src/features/admin/infrastructure/persistence/postgres";
import { PromptIntelligenceRepository } from "../../src/features/ai-intelligence/repositories";
import type { PromptExecution } from "../../src/features/ai-intelligence/domain/types";

type Queryable = {
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

async function assertCount(
  client: Queryable,
  label: string,
  sql: string,
  values: unknown[],
  expected: number,
): Promise<number> {
  const result = await client.query(sql, values);
  const actual = Number(result.rows[0]?.count ?? Number.NaN);
  if (actual !== expected) {
    throw new Error(label + ": expected " + expected + " row(s), received " + actual + ".");
  }
  return 1;
}

function postgresErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  return String((error as { code?: unknown }).code ?? "");
}

/**
 * Exercises the production TenantContextManager savepoint path against the
 * isolated PostgreSQL database created by tests/isolation/suite.ts.
 *
 * The app_runtime role is applied inside each transaction so FORCE RLS and the
 * tenant policies are exercised instead of being bypassed by the fixture role.
 */
export async function verifyPromptExecutionSavepointIntegrity(
  fixtureClient: PoolClient,
): Promise<number> {
  const suffix = randomUUID().replaceAll("-", "");
  const organizationAId = randomUUID();
  const organizationBId = randomUUID();
  const brandAId = randomUUID();
  const brandBId = randomUUID();
  const promptAId = randomUUID();
  const promptBId = randomUUID();
  const executionAId = randomUUID();
  const executionBId = randomUUID();
  const rejectedExecutionId = randomUUID();
  const positionAId = randomUUID();
  const positionBId = randomUUID();
  const citationUrl = "https://savepoint-" + suffix + ".example.invalid/evidence";
  let assertions = 0;

  try {
    await fixtureClient.query(
      "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)",
      [
        organizationAId, "Savepoint isolation A", "savepoint-a-" + suffix,
        organizationBId, "Savepoint isolation B", "savepoint-b-" + suffix,
      ],
    );
    await fixtureClient.query(
      "INSERT INTO brands (id, organization_id, name, canonical_domain) VALUES ($1, $2, $3, $4), ($5, $6, $7, $8)",
      [
        brandAId, organizationAId, "Savepoint Brand A", "a-" + suffix + ".example.invalid",
        brandBId, organizationBId, "Savepoint Brand B", "b-" + suffix + ".example.invalid",
      ],
    );
    await fixtureClient.query(
      "INSERT INTO prompt_definitions (id, organization_id, brand_id, name, prompt_template, category, intent, locale, variables, competitors, tags) " +
      "VALUES ($1, $2, $3, 'Savepoint Prompt A', 'Describe {topic}', 'general', 'informational', 'en-US', '{}'::jsonb, '{}'::text[], '{}'::text[]), " +
      "($4, $5, $6, 'Savepoint Prompt B', 'Describe {topic}', 'general', 'informational', 'en-US', '{}'::jsonb, '{}'::text[], '{}'::text[])",
      [promptAId, organizationAId, brandAId, promptBId, organizationBId, brandBId],
    );
    await fixtureClient.query(
      "INSERT INTO prompt_executions (id, organization_id, prompt_id, prompt_version, resolved_prompt_text, variables_values, status, provider, model, response_text, executed_at) " +
      "VALUES ($1, $2, $3, 1, 'Persisted execution A', '{}'::jsonb, 'succeeded', 'isolation-test', 'savepoint-test', 'response A must survive', NOW()), " +
      "($4, $5, $6, 1, 'Persisted execution B', '{}'::jsonb, 'succeeded', 'isolation-test', 'savepoint-test', 'response B must survive', NOW())",
      [executionAId, organizationAId, promptAId, executionBId, organizationBId, promptBId],
    );
    await fixtureClient.query(
      "INSERT INTO position_observations (id, organization_id, source_execution_id, subject_entity_id, presence, evidence_excerpt, evidence_structure, confidence) " +
      "VALUES ($1, $2, $3, 'brand-a', 'present', 'position A must survive', 'paragraph', 0.95), " +
      "($4, $5, $6, 'brand-b', 'present', 'position B must survive', 'paragraph', 0.90)",
      [positionAId, organizationAId, executionAId, positionBId, organizationBId, executionBId],
    );

    const tenantClient = (): Queryable => {
      const current = TenantContextManager.getDbClient() as Queryable | null;
      if (!current) throw new Error("Expected an active tenant PostgreSQL transaction.");
      return current;
    };

    await TenantContextManager.runWithTenantContext(
      organizationAId,
      "savepoint-isolation-test",
      "savepoint-a-" + suffix,
      async () => {
        const db = tenantClient();
        await db.query("SET LOCAL ROLE app_runtime");
        assertions += await assertCount(
          db, "Tenant A own execution",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [executionAId], 1,
        );
        assertions += await assertCount(
          db, "Tenant A cannot read Tenant B execution",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [executionBId], 0,
        );
        assertions += await assertCount(
          db, "Tenant A own position",
          "SELECT count(*)::int AS count FROM position_observations WHERE id = $1",
          [positionAId], 1,
        );
        assertions += await assertCount(
          db, "Tenant A cannot read Tenant B position",
          "SELECT count(*)::int AS count FROM position_observations WHERE id = $1",
          [positionBId], 0,
        );

        // Exercise the repository's real INSERT ... ON CONFLICT SQL against PostgreSQL,
        // not only a mocked query client, while the tenant transaction and RLS role are active.
        const repositoryTimestamp = new Date().toISOString();
        const executionRepository = new PromptIntelligenceRepository(PostgresClient.getInstance());
        await executionRepository.saveExecution({
          id: executionAId,
          organizationId: organizationAId,
          promptId: promptAId,
          promptVersion: 1,
          resolvedPromptText: "Persisted execution A",
          variablesValues: {},
          status: "succeeded",
          provider: "Google",
          model: "gemini-1.5-flash",
          modelVersion: "1.5",
          responseOrigin: "live",
          responseText: "response updated via repository",
          attempts: 2,
          maxAttempts: 3,
          executedAt: repositoryTimestamp,
          createdAt: repositoryTimestamp,
          updatedAt: repositoryTimestamp,
        } as PromptExecution);
        assertions += await assertCount(
          db, "Repository upsert updates provider metadata and response",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1 AND provider = $2 AND model = $3 AND model_version = $4 AND response_origin = $5 AND response_text = $6",
          [executionAId, "Google", "gemini-1.5-flash", "1.5", "live", "response updated via repository"], 1,
        );

        let divisionByZeroCode: string | null = null;
        try {
          await TenantContextManager.runWithTenantContext(
            organizationAId,
            "savepoint-isolation-test",
            "citation-failure-" + suffix,
            async () => {
              const nested = tenantClient();
              await nested.query(
                "INSERT INTO citation_sources (organization_id, url, domain) VALUES ($1, $2, $3)",
                [organizationAId, citationUrl, "savepoint-" + suffix + ".example.invalid"],
              );
              await nested.query("SELECT 1 / 0");
            },
            { requireNewSavepoint: true },
          );
        } catch (error: unknown) {
          divisionByZeroCode = postgresErrorCode(error);
        }
        if (divisionByZeroCode !== "22012") {
          throw new Error(
            "Citation discovery failure did not preserve PostgreSQL SQLSTATE 22012 (received " +
            (divisionByZeroCode ?? "no error") + ").",
          );
        }
        assertions += 1;

        await db.query("SELECT 1");
        assertions += 1;
        assertions += await assertCount(
          db, "Failed citation write was rolled back",
          "SELECT count(*)::int AS count FROM citation_sources WHERE url = $1",
          [citationUrl], 0,
        );
        assertions += await assertCount(
          db, "Execution survived citation rollback",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [executionAId], 1,
        );
        assertions += await assertCount(
          db, "Position survived citation rollback",
          "SELECT count(*)::int AS count FROM position_observations WHERE id = $1",
          [positionAId], 1,
        );

        let tenantViolationCode: string | null = null;
        try {
          await TenantContextManager.runWithTenantContext(
            organizationAId,
            "savepoint-isolation-test",
            "tenant-write-" + suffix,
            async () => {
              const nested = tenantClient();
              await nested.query(
                "INSERT INTO prompt_executions (id, organization_id, prompt_id, prompt_version, resolved_prompt_text, variables_values, status, provider, model, response_text, executed_at) " +
                "VALUES ($1, $2, $3, 1, 'Cross-tenant attempt', '{}'::jsonb, 'succeeded', 'isolation-test', 'savepoint-test', 'must be rejected', NOW())",
                [rejectedExecutionId, organizationBId, promptBId],
              );
            },
            { requireNewSavepoint: true },
          );
        } catch (error: unknown) {
          tenantViolationCode = postgresErrorCode(error);
        }
        if (tenantViolationCode !== "42501") {
          throw new Error(
            "Cross-tenant execution write should fail with RLS SQLSTATE 42501 (received " +
            (tenantViolationCode ?? "no error") + ").",
          );
        }
        assertions += 1;
        await db.query("SELECT 1");
        assertions += 1;
        assertions += await assertCount(
          db, "Rejected cross-tenant execution was not persisted",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [rejectedExecutionId], 0,
        );
      },
    );

    await TenantContextManager.runWithTenantContext(
      organizationBId,
      "savepoint-isolation-test",
      "savepoint-b-" + suffix,
      async () => {
        const db = tenantClient();
        await db.query("SET LOCAL ROLE app_runtime");
        assertions += await assertCount(
          db, "Tenant B own execution",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [executionBId], 1,
        );
        assertions += await assertCount(
          db, "Tenant B cannot read Tenant A execution",
          "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1",
          [executionAId], 0,
        );
        assertions += await assertCount(
          db, "Tenant B own position",
          "SELECT count(*)::int AS count FROM position_observations WHERE id = $1",
          [positionBId], 1,
        );
        assertions += await assertCount(
          db, "Tenant B cannot read Tenant A position",
          "SELECT count(*)::int AS count FROM position_observations WHERE id = $1",
          [positionAId], 0,
        );
      },
    );

    assertions += await assertCount(
      fixtureClient, "Committed execution A",
      "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1 AND response_text = $2",
      [executionAId, "response updated via repository"], 1,
    );
    assertions += await assertCount(
      fixtureClient, "Committed position A",
      "SELECT count(*)::int AS count FROM position_observations WHERE id = $1 AND evidence_excerpt = $2",
      [positionAId, "position A must survive"], 1,
    );
    assertions += await assertCount(
      fixtureClient, "Committed execution B",
      "SELECT count(*)::int AS count FROM prompt_executions WHERE id = $1 AND response_text = $2",
      [executionBId, "response B must survive"], 1,
    );
    assertions += await assertCount(
      fixtureClient, "Committed position B",
      "SELECT count(*)::int AS count FROM position_observations WHERE id = $1 AND evidence_excerpt = $2",
      [positionBId, "position B must survive"], 1,
    );

    return assertions;
  } finally {
    try {
      await fixtureClient.query(
        "DELETE FROM organizations WHERE id = ANY($1::uuid[])",
        [[organizationAId, organizationBId]],
      );
    } finally {
      await PostgresClient.getInstance().closePools();
    }
  }
}
