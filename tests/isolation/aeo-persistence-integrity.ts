import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import {
  DEFAULT_ACL_PRIVILEGE_INVENTORY_SQL,
  DEFAULT_ROUTINE_EXECUTE_PRIVILEGE_INVENTORY_SQL,
  EXISTING_RELATION_WRITE_PRIVILEGE_INVENTORY_SQL,
} from "../../scripts/database/aeo-persistence-preflight";
import { TenantContextManager } from "../../src/core/database/tenant-context";
import { PostgresClient } from "../../src/features/admin/infrastructure/persistence/postgres";
import {
  AeoContentIntelligenceRepository,
} from "../../src/features/ai-intelligence/repositories";
import type {
  AeoAnalysisWithPage,
  FaqOpportunity,
  KgAlignment,
} from "../../src/features/ai-intelligence/domain/types";

type Queryable = {
  query(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
};

function postgresErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  return String((error as { code?: unknown }).code ?? "");
}



/**
 * PostgreSQL LIKE treats underscores as single-character wildcards. These
 * lookalike application schemas must therefore remain visible to the auditor.
 */
async function verifyNonSystemSchemaPrefixInventoryAgainstPostgres(client: PoolClient): Promise<number> {
  const suffix = randomUUID().replaceAll("-", "");
  const auditorRole = `aeo_prefix_auditor_${suffix}`;
  const probeSchemas = [`pgxtoast_probe_${suffix}`, `pgxtemp_probe_${suffix}`];
  let assertions = 0;

  await client.query("BEGIN");
  try {
    await client.query("RESET ROLE");
    await client.query(`CREATE ROLE "${auditorRole}" NOLOGIN BYPASSRLS`);
    for (const schema of probeSchemas) {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`CREATE TABLE "${schema}".probe (id integer PRIMARY KEY)`);
      await client.query(`GRANT USAGE ON SCHEMA "${schema}" TO "${auditorRole}"`);
      await client.query(`GRANT INSERT ON TABLE "${schema}".probe TO "${auditorRole}"`);
    }

    const writeGrants = await readExistingRelationWriteInventory(client, auditorRole);
    if (writeGrants < probeSchemas.length) {
      throw new Error(
        "AEO relation inventory incorrectly excluded lookalike non-system schemas whose names contain wildcard-matching underscores.",
      );
    }
    assertions++;
  } finally {
    await client.query("ROLLBACK");
  }

  const remainingRole = await client.query(
    "SELECT COUNT(*)::text AS remaining FROM pg_roles WHERE rolname = $1",
    [auditorRole],
  );
  const remainingSchemas = await client.query(
    "SELECT COUNT(*)::text AS remaining FROM pg_namespace WHERE nspname = ANY($1::text[])",
    [probeSchemas],
  );
  if (Number(remainingRole.rows[0]?.remaining ?? Number.NaN) !== 0 ||
      Number(remainingSchemas.rows[0]?.remaining ?? Number.NaN) !== 0) {
    throw new Error("AEO schema-prefix probe left temporary roles or schemas behind after rollback.");
  }
  assertions++;
  return assertions;
}

async function readDefaultAclInventory(
  client: PoolClient,
  migratorRole: string,
  auditorRole: string,
): Promise<{ table: number; sequence: number; routine: number }> {
  await client.query(`SET ROLE "${auditorRole}"`);
  // Do not issue RESET ROLE after a failed catalog query: PostgreSQL marks
  // the transaction aborted, so RESET would mask the original permission or
  // catalog error. The caller owns this transaction and always rolls it back.
  const result = await client.query(DEFAULT_ACL_PRIVILEGE_INVENTORY_SQL, [migratorRole]);
  const routineResult = await client.query(DEFAULT_ROUTINE_EXECUTE_PRIVILEGE_INVENTORY_SQL);
  await client.query("RESET ROLE");
  return {
    table: Number(result.rows[0]?.unexpected_default_table_privileges ?? Number.NaN),
    sequence: Number(result.rows[0]?.unexpected_default_sequence_privileges ?? Number.NaN),
    routine: Number(routineResult.rows[0]?.unexpected_default_routine_execute_privileges ?? Number.NaN),
  };
}

async function readExistingRelationWriteInventory(client: PoolClient, auditorRole: string): Promise<number> {
  await client.query(`SET ROLE "${auditorRole}"`);
  // A failed query aborts the caller's transaction; let its ROLLBACK reset
  // the role instead of masking the original error with RESET ROLE.
  const result = await client.query(EXISTING_RELATION_WRITE_PRIVILEGE_INVENTORY_SQL);
  await client.query("RESET ROLE");
  return Number(result.rows[0]?.unexpected_write_grants ?? Number.NaN);
}

/**
 * Exercises the exact default and existing-relation ACL inventory queries used
 * by the migration preflight against a disposable PostgreSQL cluster. All
 * global roles, grants, defaults and probe relations live in one transaction
 * and are rolled back even if an assertion or connection fails.
 */
async function verifyDefaultAclInventoryAgainstPostgres(client: PoolClient): Promise<number> {
  const suffix = randomUUID().replaceAll("-", "");
  const migratorRole = `aeo_acl_migrator_${suffix}`;
  const auditorRole = `aeo_acl_auditor_${suffix}`;
  const inheritedRole = `aeo_acl_member_${suffix}`;
  const unrelatedRole = `aeo_acl_unrelated_${suffix}`;
  const probeRelation = `aeo_acl_probe_${suffix}`;
  const probeSchema = `aeo_acl_schema_${suffix}`;
  const serverVersion = Number((await client.query("SHOW server_version_num")).rows[0]?.server_version_num ?? 0);
  let assertions = 0;

  await client.query("BEGIN");
  try {
    await client.query("RESET ROLE");
    await client.query(`CREATE ROLE "${migratorRole}" NOLOGIN`);
    await client.query(`CREATE ROLE "${auditorRole}" NOLOGIN BYPASSRLS`);
    await client.query(`CREATE ROLE "${inheritedRole}" NOLOGIN`);
    await client.query(`CREATE ROLE "${unrelatedRole}" NOLOGIN`);

    // Isolate this probe to one schema visible to the auditor. PostgreSQL's
    // default function ACL grants EXECUTE to PUBLIC even when pg_default_acl
    // has no function row for a creator role.
    const existingSchemas = await client.query(
      "SELECT nspname FROM pg_namespace " +
      "WHERE nspname NOT IN ('pg_catalog', 'information_schema') " +
      "AND NOT starts_with(nspname, 'pg_toast') " +
      "AND NOT starts_with(nspname, 'pg_temp_') " +
      "AND has_schema_privilege($1, oid, 'USAGE')",
      [auditorRole],
    );
    for (const row of existingSchemas.rows) {
      const schemaIdentifier = String(row.nspname).replaceAll('"', '""');
      await client.query(`REVOKE USAGE ON SCHEMA "${schemaIdentifier}" FROM PUBLIC`);
    }
    await client.query(`CREATE SCHEMA "${probeSchema}"`);
    await client.query(`GRANT USAGE ON SCHEMA "${probeSchema}" TO "${auditorRole}"`);
    await client.query(`GRANT USAGE, CREATE ON SCHEMA "${probeSchema}" TO "${migratorRole}"`);

    let inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table !== 0 || inventory.sequence !== 0) {
      throw new Error("AEO default ACL inventory reported table or sequence grants before the disposable probe created any.");
    }
    if (inventory.routine < 1) {
      throw new Error("AEO routine default inventory missed PostgreSQL's built-in PUBLIC EXECUTE default.");
    }
    const migratorFunctionDefaultRows = await client.query(
      "SELECT COUNT(*)::text AS count FROM pg_default_acl WHERE defaclrole = (SELECT oid FROM pg_roles WHERE rolname = $1) AND defaclobjtype = 'f' AND (defaclnamespace = 0 OR defaclnamespace = to_regnamespace($2))",
      [migratorRole, probeSchema],
    );
    if (Number(migratorFunctionDefaultRows.rows[0]?.count ?? Number.NaN) !== 0) {
      throw new Error("The new migrator role unexpectedly had a function default ACL row before the missing-row fallback test.");
    }
    const builtInRoutineDefaultCount = inventory.routine;
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== builtInRoutineDefaultCount) {
      throw new Error("A schema-specific REVOKE must not cancel the global default PUBLIC EXECUTE privilege.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== builtInRoutineDefaultCount - 1) {
      throw new Error("AEO routine default inventory missed the PUBLIC default or failed to account for a global revoke.");
    }
    const afterGlobalRevokeCount = inventory.routine;
    assertions++;

    await client.query(`SET ROLE "${migratorRole}"`);
    await client.query(`CREATE FUNCTION "${probeSchema}".safe_definer_probe() RETURNS integer LANGUAGE sql SECURITY DEFINER AS 'SELECT 1'`);
    await client.query("RESET ROLE");
    const safeFunctionPrivilege = await client.query(
      "SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') AS can_execute",
      [auditorRole, `${probeSchema}.safe_definer_probe()`],
    );
    if (safeFunctionPrivilege.rows[0]?.can_execute === true || safeFunctionPrivilege.rows[0]?.can_execute === "t") {
      throw new Error("A newly created SECURITY DEFINER function remained executable by the auditor after the global PUBLIC default was revoked.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" GRANT EXECUTE ON FUNCTIONS TO PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount + 1) {
      throw new Error("AEO routine default inventory missed a schema-specific PUBLIC EXECUTE grant.");
    }
    await client.query(`SET ROLE "${migratorRole}"`);
    await client.query(`CREATE FUNCTION "${probeSchema}".unsafe_definer_probe() RETURNS integer LANGUAGE sql SECURITY DEFINER AS 'SELECT 1'`);
    await client.query("RESET ROLE");
    const unsafeFunctionPrivilege = await client.query(
      "SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') AS can_execute",
      [auditorRole, `${probeSchema}.unsafe_definer_probe()`],
    );
    if (unsafeFunctionPrivilege.rows[0]?.can_execute !== true && unsafeFunctionPrivilege.rows[0]?.can_execute !== "t") {
      throw new Error("A newly created SECURITY DEFINER function did not inherit the unsafe schema-specific PUBLIC EXECUTE default.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`,
    );
    await client.query(`REVOKE EXECUTE ON FUNCTION "${probeSchema}".unsafe_definer_probe() FROM PUBLIC`);
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount) {
      throw new Error("AEO routine default inventory did not clear the schema-specific PUBLIC EXECUTE grant.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" GRANT EXECUTE ON FUNCTIONS TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount + 1) {
      throw new Error("AEO routine default inventory missed a direct schema-specific EXECUTE grant to the auditor.");
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" REVOKE EXECUTE ON FUNCTIONS FROM "${auditorRole}"`,
    );
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" GRANT EXECUTE ON FUNCTIONS TO PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount + 1) {
      throw new Error("AEO routine default inventory missed a global PUBLIC EXECUTE grant.");
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount) {
      throw new Error("AEO routine default inventory did not return to the safe baseline after global ACL cleanup.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" GRANT EXECUTE ON FUNCTIONS TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount + 1) {
      throw new Error("AEO routine default inventory missed a global direct EXECUTE grant to the auditor.");
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" REVOKE EXECUTE ON FUNCTIONS FROM "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount) {
      throw new Error("AEO routine default inventory did not clear the global direct auditor grant.");
    }
    assertions++;

    if (serverVersion >= 160000) {
      await client.query(`GRANT "${inheritedRole}" TO "${auditorRole}" WITH INHERIT FALSE, SET TRUE`);
    } else {
      await client.query(`GRANT "${inheritedRole}" TO "${auditorRole}"`);
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" GRANT EXECUTE ON FUNCTIONS TO "${inheritedRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.routine !== afterGlobalRevokeCount + 1) {
      throw new Error("AEO routine default inventory missed EXECUTE granted to a role exercisable by the auditor.");
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA "${probeSchema}" REVOKE EXECUTE ON FUNCTIONS FROM "${inheritedRole}"`,
    );
    await client.query(`REVOKE "${inheritedRole}" FROM "${auditorRole}"`);
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT DELETE ON TABLES TO "${unrelatedRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table !== 0 || inventory.sequence !== 0) {
      throw new Error("AEO default ACL inventory incorrectly treated an unrelated role grant as auditor access.");
    }
    assertions++;

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT SELECT ON TABLES TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table === 0) {
      throw new Error("AEO default ACL inventory missed a direct default table SELECT grant.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE SELECT ON TABLES FROM "${auditorRole}"`,
    );

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT DELETE ON TABLES TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table === 0) {
      throw new Error("AEO default ACL inventory missed a direct default table write grant.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE DELETE ON TABLES FROM "${auditorRole}"`,
    );

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT INSERT ON TABLES TO PUBLIC`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table === 0) {
      throw new Error("AEO default ACL inventory missed a PUBLIC default table grant.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE INSERT ON TABLES FROM PUBLIC`,
    );

    if (serverVersion >= 160000) {
      await client.query(`GRANT "${inheritedRole}" TO "${auditorRole}" WITH INHERIT FALSE, SET TRUE`);
    } else {
      await client.query(`GRANT "${inheritedRole}" TO "${auditorRole}"`);
    }
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT TRUNCATE ON TABLES TO "${inheritedRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table === 0) {
      throw new Error("AEO default ACL inventory missed a default table grant available through SET ROLE membership.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM "${inheritedRole}"`,
    );
    await client.query(`REVOKE "${inheritedRole}" FROM "${auditorRole}"`);

    if (serverVersion >= 160000) {
      await client.query(`GRANT "${inheritedRole}" TO "${auditorRole}" WITH INHERIT FALSE, SET FALSE`);
      await client.query(
        `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT TRUNCATE ON TABLES TO "${inheritedRole}"`,
      );
      inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
      if (inventory.table !== 0) {
        throw new Error("AEO default ACL inventory treated a role grant with neither INHERIT nor SET as exercisable.");
      }
      assertions++;
      await client.query(
        `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM "${inheritedRole}"`,
      );
      await client.query(`REVOKE "${inheritedRole}" FROM "${auditorRole}"`);
    }

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" GRANT UPDATE ON TABLES TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.table === 0) {
      throw new Error("AEO default ACL inventory missed a global default table grant.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" REVOKE UPDATE ON TABLES FROM "${auditorRole}"`,
    );

    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO "${auditorRole}"`,
    );
    inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
    if (inventory.sequence < 3) {
      throw new Error("AEO default ACL inventory missed one or more default sequence privileges.");
    }
    assertions++;
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE USAGE, SELECT, UPDATE ON SEQUENCES FROM "${auditorRole}"`,
    );

    if (serverVersion >= 170000) {
      await client.query(
        `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public GRANT MAINTAIN ON TABLES TO "${auditorRole}"`,
      );
      inventory = await readDefaultAclInventory(client, migratorRole, auditorRole);
      if (inventory.table === 0) {
        throw new Error("AEO default ACL inventory missed a PostgreSQL 17 default table MAINTAIN grant.");
      }
      assertions++;
      await client.query(
        `ALTER DEFAULT PRIVILEGES FOR ROLE "${migratorRole}" IN SCHEMA public REVOKE MAINTAIN ON TABLES FROM "${auditorRole}"`,
      );

      await client.query(`CREATE TABLE public."${probeRelation}" (id integer PRIMARY KEY)`);
      await client.query(`GRANT MAINTAIN ON TABLE public."${probeRelation}" TO "${auditorRole}"`);
      const existingRelationGrants = await readExistingRelationWriteInventory(client, auditorRole);
      if (existingRelationGrants === 0) {
        throw new Error("AEO existing-relation inventory missed a PostgreSQL 17 MAINTAIN grant.");
      }
      assertions++;
    }

    // Force the catalog inventory to fail while SET ROLE is active. The
    // helper must preserve PostgreSQL's original permission error; the outer
    // transaction rollback is responsible for clearing the role state.
    await client.query(`REVOKE SELECT ON pg_catalog.pg_default_acl FROM PUBLIC, "${auditorRole}"`);
    let originalCatalogError: unknown;
    try {
      await readDefaultAclInventory(client, migratorRole, auditorRole);
    } catch (error: unknown) {
      originalCatalogError = error;
    }
    if (postgresErrorCode(originalCatalogError) !== "42501") {
      throw new Error(
        `AEO catalog inventory did not preserve the original permission error; received ${postgresErrorCode(originalCatalogError) ?? "no error"}.`,
      );
    }
    assertions++;
  } finally {
    await client.query("ROLLBACK");
  }

  const remainingRoles = await client.query(
    "SELECT COUNT(*)::text AS remaining FROM pg_roles WHERE rolname = ANY($1::text[])",
    [[migratorRole, auditorRole, inheritedRole, unrelatedRole]],
  );
  const remainingRelation = await client.query("SELECT to_regclass($1) AS relation", [`public.${probeRelation}`]);
  const remainingSchema = await client.query("SELECT to_regnamespace($1) AS schema", [probeSchema]);
  if (Number(remainingRoles.rows[0]?.remaining ?? Number.NaN) !== 0 ||
      (remainingRelation.rows[0]?.relation !== null && remainingRelation.rows[0]?.relation !== undefined) ||
      (remainingSchema.rows[0]?.schema !== null && remainingSchema.rows[0]?.schema !== undefined)) {
    throw new Error("AEO disposable PostgreSQL ACL probe left temporary roles, relations, or schemas behind after rollback.");
  }
  assertions++;
  return assertions;
}

async function expectPostgresError(
  client: PoolClient,
  label: string,
  expectedCode: string,
  statement: string,
  values: readonly unknown[],
): Promise<void> {
  const savepoint = `aeo_integrity_${randomUUID().replaceAll("-", "")}`;
  await client.query("BEGIN");
  await client.query(`SAVEPOINT ${savepoint}`);

  let actualCode: string | null = null;
  try {
    await client.query(statement, [...values]);
  } catch (error: unknown) {
    actualCode = postgresErrorCode(error);
  }

  await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
  await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  await client.query("COMMIT");

  if (actualCode !== expectedCode) {
    throw new Error(
      `${label}: expected PostgreSQL error ${expectedCode}, received ${actualCode ?? "success"}.`,
    );
  }
}

async function assertCount(
  client: Queryable,
  label: string,
  sql: string,
  values: unknown[],
  expected: number,
): Promise<void> {
  const result = await client.query(sql, values);
  const actual = Number(result.rows[0]?.count ?? Number.NaN);
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected} row(s), received ${actual}.`);
  }
}

async function withTenantContext<T>(
  organizationId: string,
  requestId: string,
  work: (db: Queryable) => Promise<T>,
): Promise<T> {
  return TenantContextManager.runWithTenantContext(
    organizationId,
    "aeo-isolation-test",
    requestId,
    async () => {
      const db = TenantContextManager.getDbClient() as Queryable | null;
      if (!db) throw new Error("Expected an active tenant PostgreSQL transaction.");
      await db.query("SET LOCAL ROLE app_runtime");
      return work(db);
    },
  );
}

function createAnalysis(
  organizationId: string,
  pageId: string,
  id: string,
  url: string,
  timestamp: string,
): AeoAnalysisWithPage {
  const componentScores = {
    answerability: 80,
    entityCoverage: 75,
    semanticCoverage: 70,
    questionCoverage: 65,
    citationReadiness: 60,
    structuredAnswerQuality: 55,
  };

  return {
    id,
    organizationId,
    pageId,
    url,
    targetKeyword: null,
    overallScore: 69,
    analysisDetails: {},
    scoringVersion: "isolation-score-v1",
    analyzerVersion: "isolation-analyzer-v1",
    answerability: {
      level: "directly_answerable",
      evidence: "Disposable AEO isolation fixture",
      coveredDimensions: ["core-topic"],
      missingDimensions: [],
      confidence: 1,
    },
    entityCoverage: [],
    semanticCoverage: {
      score: componentScores.semanticCoverage,
      conceptsCovered: ["core-topic"],
      conceptsMissing: [],
      gapsIdentified: [],
    },
    questionCoverage: {
      score: componentScores.questionCoverage,
      questionUniverseType: "isolation-fixture",
      totalQuestions: 1,
      answeredCount: 0,
      unansweredCount: 1,
      items: [{
        question: "What is the fixture purpose?",
        status: "unanswered",
        evidence: "No answer block exists in the fixture.",
      }],
    },
    citationReadiness: {
      level: "medium",
      score: componentScores.citationReadiness,
      hasFactualClaims: true,
      hasConciseAnswerBlock: false,
      hasSourceAttribution: false,
      hasAuthorInfo: false,
      hasPublicationDate: false,
      hasCanonicalUrl: true,
      evidence: "Disposable AEO isolation fixture",
      confidence: 1,
    },
    structuredAnswerQuality: {
      score: componentScores.structuredAnswerQuality,
      headingHierarchyOk: true,
      hasDirectAnswerParagraphs: false,
      hasLists: false,
      hasTables: false,
      hasDefinitions: false,
      hasFAQStructure: false,
      sectionClarityOk: true,
      findings: {
        headingStructure: "Fixture heading",
        answerDirectness: "No direct answer",
        questionAnswerPairing: "One unanswered question",
        listQuality: "No list",
        tableQuality: "No table",
        definitionQuality: "No definition",
        sectionClarity: "Clear",
        semanticStructure: "Minimal",
      },
    },
    kgAlignment: {
      score: 50,
      alignedCount: 0,
      mismatchedCount: 1,
      items: [{
        alignmentType: "kg_to_content",
        entityName: "Isolation Fixture Entity",
        entityType: "Brand",
        propertyName: "name",
        expectedValue: "Isolation Fixture Entity",
        status: "unmapped",
        evidence: "No external mapping is supplied by the fixture.",
      }],
    },
    componentScores,
    provenance: {
      provider: "isolation-test",
      model: "fixture",
      modelVersion: "1",
      timestamp,
      latencyMs: 1,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createFaq(
  organizationId: string,
  analysisId: string,
  pageId: string,
  id: string,
  question: string,
  createdAt: string,
): FaqOpportunity {
  return {
    id,
    organizationId,
    analysisId,
    pageId,
    question,
    sourceType: "observed_unanswered_question",
    evidenceSourceId: null,
    priority: "high",
    impactScore: 85,
    status: "active",
    userIntent: "Informational",
    suggestedAnswer: "Initial curated answer",
    createdAt,
  };
}

function createKgAlignment(
  organizationId: string,
  analysisId: string,
  pageId: string,
  id: string,
  createdAt: string,
  alignmentType: KgAlignment["alignmentType"] = "kg_to_content",
): KgAlignment {
  return {
    id,
    organizationId,
    analysisId,
    pageId,
    alignmentType,
    entityName: "Isolation Fixture Entity",
    entityType: "Brand",
    wikidataId: null,
    confidence: null,
    propertyName: "name",
    expectedValue: "Isolation Fixture Entity",
    actualValue: null,
    status: "unmapped",
    createdAt,
  };
}

/**
 * Exercises AEO persistence, composite ownership constraints, unique indexes,
 * historical-row mapping and atomic parent/child rollback against the
 * disposable PostgreSQL database created by tests/isolation/suite.ts.
 */
export async function verifyAeoPersistenceIntegrity(
  fixtureClient: PoolClient,
): Promise<number> {
  const suffix = randomUUID().replaceAll("-", "");
  const organizationAId = randomUUID();
  const organizationBId = randomUUID();
  const websiteAId = randomUUID();
  const websiteBId = randomUUID();
  const pageAId = randomUUID();
  const pageBId = randomUUID();
  const analysisAId = randomUUID();
  const analysisBId = randomUUID();
  const legacyAnalysisId = randomUUID();
  const rollbackAnalysisId = randomUUID();
  const legacyFaqId = randomUUID();
  const legacyKgId = randomUUID();
  const timestamp = new Date().toISOString();
  const repository = new AeoContentIntelligenceRepository(PostgresClient.getInstance());
  let assertions = 0;

  try {
    await fixtureClient.query("RESET ROLE");
    assertions += await verifyNonSystemSchemaPrefixInventoryAgainstPostgres(fixtureClient);
    assertions += await verifyDefaultAclInventoryAgainstPostgres(fixtureClient);
    await fixtureClient.query(
      `INSERT INTO organizations (id, name, slug)
       VALUES ($1, 'AEO isolation A', $2), ($3, 'AEO isolation B', $4)`,
      [
        organizationAId,
        `aeo-isolation-a-${suffix}`,
        organizationBId,
        `aeo-isolation-b-${suffix}`,
      ],
    );
    await fixtureClient.query(
      `INSERT INTO websites (id, organization_id, domain, normalized_url)
       VALUES
         ($1, $2, $3, $4),
         ($5, $6, $7, $8)`,
      [
        websiteAId,
        organizationAId,
        `aeo-a-${suffix}.example.invalid`,
        `https://aeo-a-${suffix}.example.invalid`,
        websiteBId,
        organizationBId,
        `aeo-b-${suffix}.example.invalid`,
        `https://aeo-b-${suffix}.example.invalid`,
      ],
    );
    await fixtureClient.query(
      `INSERT INTO pages (id, organization_id, website_id, url, normalized_url, path)
       VALUES
         ($1, $2, $3, $4, $4, '/'),
         ($5, $6, $7, $8, $8, '/')`,
      [
        pageAId,
        organizationAId,
        websiteAId,
        `https://aeo-a-${suffix}.example.invalid/`,
        pageBId,
        organizationBId,
        websiteBId,
        `https://aeo-b-${suffix}.example.invalid/`,
      ],
    );

    // A legacy parent and its old-shape children remain readable after the
    // newly added AEO fields default to NULL.
    await fixtureClient.query(
      `INSERT INTO aeo_analyses (
         id, tenant_id, url, target_keyword, overall_aeo_score,
         answerability_score, entity_coverage_score, semantic_coverage_score,
         question_coverage_score, citation_readiness_score,
         structured_answer_quality_score, analysis_details
       )
       VALUES ($1, $2, $3, 'historic-keyword', 42, 40, 41, 42, 43, 44, 45, '{}'::jsonb)`,
      [legacyAnalysisId, organizationAId, `https://legacy-${suffix}.example.invalid/`],
    );
    await fixtureClient.query(
      `INSERT INTO faq_opportunities (id, tenant_id, aeo_analysis_id, question_text)
       VALUES ($1, $2, $3, 'Historical FAQ remains intact')`,
      [legacyFaqId, organizationAId, legacyAnalysisId],
    );
    await fixtureClient.query(
      `INSERT INTO kg_alignments (
         id, tenant_id, aeo_analysis_id, entity_name, entity_type,
         alignment_status, confidence
       ) VALUES ($1, $2, $3, 'Historical Entity', 'Brand', 'unmapped', 0)`,
      [legacyKgId, organizationAId, legacyAnalysisId],
    );

    await withTenantContext(organizationAId, `aeo-legacy-read-${suffix}`, async () => {
      const legacy = await repository.findAnalysisById(organizationAId, legacyAnalysisId);
      if (
        !legacy ||
        legacy.pageId !== null ||
        legacy.targetKeyword !== "historic-keyword" ||
        legacy.overallScore !== 42
      ) {
        throw new Error("Historical AEO analysis could not be read without losing its legacy fields.");
      }
      assertions++;
      const legacyFaq = await repository.findFaqOpportunityById(organizationAId, legacyFaqId);
      if (
        !legacyFaq ||
        legacyFaq.pageId !== null ||
        legacyFaq.sourceType !== null ||
        legacyFaq.priority !== null ||
        legacyFaq.status !== null
      ) {
        throw new Error("Historical FAQ opportunity did not preserve nullable legacy metadata.");
      }
      assertions++;
      const legacyKg = await repository.findKgAlignmentById(organizationAId, legacyKgId);
      if (
        !legacyKg ||
        legacyKg.pageId !== null ||
        legacyKg.alignmentType !== null ||
        legacyKg.confidence !== 0
      ) {
        throw new Error("Historical KG alignment did not preserve its nullable metadata and stored confidence.");
      }
      assertions++;
    });

    const analysisA = createAnalysis(
      organizationAId,
      pageAId,
      analysisAId,
      `https://aeo-a-${suffix}.example.invalid/`,
      timestamp,
    );
    const faqA = createFaq(
      organizationAId,
      analysisAId,
      pageAId,
      randomUUID(),
      "What does tenant isolation protect?",
      timestamp,
    );
    const kgA = createKgAlignment(
      organizationAId,
      analysisAId,
      pageAId,
      randomUUID(),
      timestamp,
    );

    await withTenantContext(
      organizationAId,
      `aeo-save-a-${suffix}`,
      async () => repository.saveAnalysisWithChildren(analysisA, [faqA], [kgA]),
    );
    assertions++;

    await withTenantContext(organizationAId, `aeo-parent-only-save-${suffix}`, async () => {
      const parentOnlyUpdate = await repository.saveAnalysis({
        ...analysisA,
        overallScore: analysisA.overallScore + 1,
      });
      const preservedFaqs = await repository.findFaqOpportunitiesByPageId(organizationAId, pageAId);
      const preservedKgs = await repository.findKgAlignmentsByPageId(organizationAId, pageAId);
      if (
        parentOnlyUpdate.id !== analysisAId ||
        preservedFaqs.length !== 1 ||
        preservedKgs.length !== 1
      ) {
        throw new Error("Parent-only AEO analysis persistence unexpectedly removed existing child rows.");
      }
      assertions++;
    });

    await withTenantContext(organizationAId, `aeo-null-confidence-${suffix}`, async () => {
      const initialKgs = await repository.findKgAlignmentsByPageId(organizationAId, pageAId);
      if (initialKgs.length !== 1 || initialKgs[0]?.confidence !== null) {
        throw new Error("An unknown KG confidence was not persisted and read back as NULL.");
      }
      assertions++;
    });

    await withTenantContext(organizationAId, `aeo-null-alignment-type-write-${suffix}`, async () => {
      let rejected = false;
      try {
        await repository.saveKgAlignment({
          ...kgA,
          id: randomUUID(),
          alignmentType: null,
        });
      } catch (error) {
        rejected = error instanceof Error && error.message.includes("stable alignment type");
      }
      if (!rejected) {
        throw new Error("KG persistence accepted a new alignment without a stable natural-key type.");
      }
      assertions++;
    });

    await fixtureClient.query(
      `UPDATE faq_opportunities
       SET user_intent = 'Comparative',
           suggested_answer = 'Preserve this curated answer',
           status = 'implemented'
       WHERE id = $1 AND tenant_id = $2`,
      [faqA.id, organizationAId],
    );
    await fixtureClient.query(
      `UPDATE kg_alignments
       SET wikidata_id = 'Q123456', confidence = 0.93
       WHERE id = $1 AND tenant_id = $2`,
      [kgA.id, organizationAId],
    );

    const refreshedFaq = {
      ...faqA,
      id: randomUUID(),
      userIntent: null,
      suggestedAnswer: null,
    };
    const refreshedKg = {
      ...kgA,
      id: randomUUID(),
      wikidataId: null,
      confidence: null,
    };
    await withTenantContext(organizationAId, `aeo-upsert-a-${suffix}`, async () => {
      const savedFaq = await repository.saveFaqOpportunity(refreshedFaq);
      if (
        savedFaq.id !== faqA.id ||
        savedFaq.userIntent !== "Comparative" ||
        savedFaq.suggestedAnswer !== "Preserve this curated answer" ||
        savedFaq.status !== "implemented"
      ) {
        throw new Error("FAQ upsert did not return the canonical persisted row after preserving curated fields.");
      }
      assertions++;

      const savedKg = await repository.saveKgAlignment(refreshedKg);
      if (
        savedKg.id !== kgA.id ||
        savedKg.wikidataId !== "Q123456" ||
        savedKg.confidence !== 0.93
      ) {
        throw new Error("KG upsert did not return the canonical persisted row or preserve known confidence.");
      }
      assertions++;
    });

    await withTenantContext(organizationAId, `aeo-readback-a-${suffix}`, async () => {
      const persistedA = await repository.findAnalysisByPageId(organizationAId, pageAId);
      if (!persistedA || persistedA.id !== analysisAId || persistedA.pageId !== pageAId) {
        throw new Error("AEO parent analysis was not persisted and read back by its tenant-owned page.");
      }
      assertions++;

      const persistedFaqsA = await repository.findFaqOpportunitiesByPageId(organizationAId, pageAId);
      if (
        persistedFaqsA.length !== 1 ||
        persistedFaqsA[0]?.analysisId !== analysisAId ||
        persistedFaqsA[0]?.userIntent !== "Comparative" ||
        persistedFaqsA[0]?.suggestedAnswer !== "Preserve this curated answer" ||
        persistedFaqsA[0]?.status !== "implemented"
      ) {
        throw new Error("AEO FAQ child did not preserve its canonical tenant, parent and curated fields.");
      }
      assertions++;

      const persistedKgsA = await repository.findKgAlignmentsByPageId(organizationAId, pageAId);
      if (
        persistedKgsA.length !== 1 ||
        persistedKgsA[0]?.analysisId !== analysisAId ||
        persistedKgsA[0]?.wikidataId !== "Q123456" ||
        persistedKgsA[0]?.confidence !== 0.93
      ) {
        throw new Error("AEO KG child did not preserve its canonical parent, Wikidata ID and known confidence.");
      }
      assertions++;
    });

    // A second tenant can persist its own analysis without seeing Tenant A's rows.
    const analysisB = createAnalysis(
      organizationBId,
      pageBId,
      analysisBId,
      `https://aeo-b-${suffix}.example.invalid/`,
      timestamp,
    );
    const faqB = createFaq(
      organizationBId,
      analysisBId,
      pageBId,
      randomUUID(),
      "What does tenant B own?",
      timestamp,
    );
    const kgB = createKgAlignment(
      organizationBId,
      analysisBId,
      pageBId,
      randomUUID(),
      timestamp,
    );
    await withTenantContext(
      organizationBId,
      `aeo-save-b-${suffix}`,
      async () => repository.saveAnalysisWithChildren(analysisB, [faqB], [kgB]),
    );
    assertions++;

    await withTenantContext(organizationAId, `aeo-read-a-${suffix}`, async (db) => {
      // Query PostgreSQL directly: repository read helpers intentionally fall
      // back to in-memory maps after database errors, which could disguise a
      // failed query as a successful empty result in this isolation test.
      const ownAnalysis = await db.query(
        "SELECT count(*)::int AS count FROM public.aeo_analyses WHERE tenant_id = $1 AND id = $2",
        [organizationAId, analysisAId],
      );
      const foreignAnalysis = await db.query(
        "SELECT count(*)::int AS count FROM public.aeo_analyses WHERE id = $1",
        [analysisBId],
      );
      if (Number(ownAnalysis.rows[0]?.count) !== 1 || Number(foreignAnalysis.rows[0]?.count) !== 0) {
        throw new Error("Tenant A could not read its own AEO analysis or read Tenant B's analysis.");
      }

      const ownFaqs = await db.query(
        "SELECT count(*)::int AS count FROM public.faq_opportunities WHERE tenant_id = $1 AND aeo_analysis_id = $2",
        [organizationAId, analysisAId],
      );
      const foreignFaqs = await db.query(
        "SELECT count(*)::int AS count FROM public.faq_opportunities WHERE aeo_analysis_id = $1",
        [analysisBId],
      );
      if (Number(ownFaqs.rows[0]?.count) !== 1 || Number(foreignFaqs.rows[0]?.count) !== 0) {
        throw new Error("AEO FAQ reads crossed or lost tenant boundaries.");
      }

      const ownKgs = await db.query(
        "SELECT count(*)::int AS count FROM public.kg_alignments WHERE tenant_id = $1 AND aeo_analysis_id = $2",
        [organizationAId, analysisAId],
      );
      const foreignKgs = await db.query(
        "SELECT count(*)::int AS count FROM public.kg_alignments WHERE aeo_analysis_id = $1",
        [analysisBId],
      );
      if (Number(ownKgs.rows[0]?.count) !== 1 || Number(foreignKgs.rows[0]?.count) !== 0) {
        throw new Error("AEO KG reads crossed or lost tenant boundaries.");
      }
    });
    assertions += 4;

    const repositoryCrossTenantReads = await withTenantContext(
      organizationAId,
      `aeo-repository-cross-tenant-${suffix}`,
      async () => ({
        analysisById: await repository.findAnalysisById(organizationAId, analysisBId),
        analysisByPage: await repository.findAnalysisByPageId(organizationAId, pageBId),
        faqsByPage: await repository.findFaqOpportunitiesByPageId(organizationAId, pageBId),
        kgsByPage: await repository.findKgAlignmentsByPageId(organizationAId, pageBId),
      }),
    );
    if (
      repositoryCrossTenantReads.analysisById !== null ||
      repositoryCrossTenantReads.analysisByPage !== null ||
      repositoryCrossTenantReads.faqsByPage.length !== 0 ||
      repositoryCrossTenantReads.kgsByPage.length !== 0
    ) {
      throw new Error("AEO repository reads exposed Tenant B data while the active PostgreSQL context belonged to Tenant A.");
    }
    assertions++;

    // A page-linked analysis must carry both version keys so the idempotency
    // index cannot be bypassed by NULL or blank version values.
    await expectPostgresError(
      fixtureClient,
      "AEO accepted a page-linked analysis without a scoring version",
      "23514",
      `INSERT INTO aeo_analyses (
         id, tenant_id, page_id, url, overall_aeo_score,
         answerability_score, entity_coverage_score, semantic_coverage_score,
         question_coverage_score, citation_readiness_score,
         structured_answer_quality_score, scoring_version, analyzer_version
       ) VALUES ($1, $2, $3, $4, 1, 1, 1, 1, 1, 1, 1, NULL, 'isolation-analyzer-v1')`,
      [randomUUID(), organizationAId, pageAId, analysisA.url],
    );
    assertions++;

    // The database check must use the same Unicode whitespace definition as String.trim().
    const whitespaceVersionCases = [
      { label: "scoring version with tabs", scoringVersion: "\t\t", analyzerVersion: "isolation-analyzer-v1" },
      { label: "analyzer version with non-breaking spaces", scoringVersion: "isolation-score-v1", analyzerVersion: "\u00a0\u00a0" },
      { label: "scoring version with non-breaking spaces", scoringVersion: "\u00a0\u00a0", analyzerVersion: "isolation-analyzer-v1" },
      { label: "analyzer version with tabs", scoringVersion: "isolation-score-v1", analyzerVersion: "\t\t" },
    ] as const;
    for (const invalidVersion of whitespaceVersionCases) {
      await expectPostgresError(
        fixtureClient,
        `AEO accepted a page-linked analysis with a ${invalidVersion.label}`,
        "23514",
        `INSERT INTO aeo_analyses (
           id, tenant_id, page_id, url, overall_aeo_score,
           answerability_score, entity_coverage_score, semantic_coverage_score,
           question_coverage_score, citation_readiness_score,
           structured_answer_quality_score, scoring_version, analyzer_version
         ) VALUES ($1, $2, $3, $4, 1, 1, 1, 1, 1, 1, 1, $5, $6)`,
        [randomUUID(), organizationAId, pageAId, analysisA.url, invalidVersion.scoringVersion, invalidVersion.analyzerVersion],
      );
      assertions++;
    }

    // Composite foreign keys must reject a tenant A row pointing to Tenant B's page or analysis.
    await expectPostgresError(
      fixtureClient,
      "AEO analysis accepted a page owned by another tenant",
      "23503",
      `INSERT INTO aeo_analyses (
         id, tenant_id, page_id, url, overall_aeo_score,
         answerability_score, entity_coverage_score, semantic_coverage_score,
         question_coverage_score, citation_readiness_score,
         structured_answer_quality_score, scoring_version, analyzer_version
       ) VALUES ($1, $2, $3, $4, 1, 1, 1, 1, 1, 1, 1, 'isolation-score-v1', 'isolation-analyzer-v1')`,
      [randomUUID(), organizationAId, pageBId, `https://cross-${suffix}.example.invalid/`],
    );
    assertions++;

    await expectPostgresError(
      fixtureClient,
      "FAQ opportunity accepted another tenant's analysis",
      "23503",
      `INSERT INTO faq_opportunities (id, tenant_id, aeo_analysis_id, question_text)
       VALUES ($1, $2, $3, 'Cross-tenant FAQ reference')`,
      [randomUUID(), organizationAId, analysisBId],
    );
    assertions++;

    await expectPostgresError(
      fixtureClient,
      "KG alignment accepted another tenant's analysis",
      "23503",
      `INSERT INTO kg_alignments (id, tenant_id, aeo_analysis_id, entity_name, entity_type)
       VALUES ($1, $2, $3, 'Cross Tenant Entity', 'Brand')`,
      [randomUUID(), organizationAId, analysisBId],
    );
    assertions++;

    // All three database uniqueness contracts are exercised against PostgreSQL.
    await expectPostgresError(
      fixtureClient,
      "AEO accepted a duplicate page/analyzer/scoring version",
      "23505",
      `INSERT INTO aeo_analyses (
         id, tenant_id, page_id, url, overall_aeo_score,
         answerability_score, entity_coverage_score, semantic_coverage_score,
         question_coverage_score, citation_readiness_score,
         structured_answer_quality_score, analysis_details,
         scoring_version, analyzer_version
       ) VALUES ($1, $2, $3, $4, 1, 1, 1, 1, 1, 1, 1, '{}'::jsonb, $5, $6)`,
      [
        randomUUID(),
        organizationAId,
        pageAId,
        analysisA.url,
        analysisA.scoringVersion,
        analysisA.analyzerVersion,
      ],
    );
    assertions++;

    await expectPostgresError(
      fixtureClient,
      "FAQ accepted a duplicate question for the same analysis",
      "23505",
      `INSERT INTO faq_opportunities (id, tenant_id, aeo_analysis_id, question_text)
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), organizationAId, analysisAId, faqA.question],
    );
    assertions++;

    await expectPostgresError(
      fixtureClient,
      "KG alignment accepted a duplicate entity/property mapping",
      "23505",
      `INSERT INTO kg_alignments (
         id, tenant_id, aeo_analysis_id, entity_name, entity_type,
         alignment_type, property_name
       ) VALUES ($1, $2, $3, $4, 'Brand', 'kg_to_content', 'name')`,
      [randomUUID(), organizationAId, analysisAId, kgA.entityName],
    );
    assertions++;

    // A later analyzer version creates a second historical parent. Re-running
    // the original version must make that parent active again by updated_at,
    // even though its created_at remains older than the second version.
    const newerVersionTimestamp = new Date(Date.parse(timestamp) + 500).toISOString();
    const newerVersionAnalysis: AeoAnalysisWithPage = {
      ...analysisA,
      id: randomUUID(),
      scoringVersion: "isolation-score-v2",
      analyzerVersion: "isolation-analyzer-v2",
      createdAt: newerVersionTimestamp,
      updatedAt: newerVersionTimestamp,
    };
    await withTenantContext(
      organizationAId,
      `aeo-save-newer-version-${suffix}`,
      async () => repository.saveAnalysisWithChildren(newerVersionAnalysis, [], []),
    );
    assertions++;

    // A rerun reuses the same page/analyzer/scoring parent but sends a fresh
    // generated ID and a complete new child snapshot. Existing parent/child IDs
    // must remain canonical for matching natural keys, while stale children vanish.
    const rerunTimestamp = new Date(Date.parse(timestamp) + 1_000).toISOString();
    const rerunAnalysisId = randomUUID();
    const rerunQuestion = "What changed in the latest analysis run?";
    const rerunEntityName = "Current AEO Entity";
    const rerunAnalysis: AeoAnalysisWithPage = {
      ...analysisA,
      id: rerunAnalysisId,
      questionCoverage: {
        ...analysisA.questionCoverage,
        totalQuestions: 1,
        answeredCount: 0,
        unansweredCount: 1,
        items: [{
          question: rerunQuestion,
          status: "unanswered",
          evidence: "This question is present only in the latest analysis snapshot."
        }]
      },
      kgAlignment: {
        ...analysisA.kgAlignment,
        items: [{
          ...analysisA.kgAlignment.items[0]!,
          entityName: rerunEntityName,
          expectedValue: rerunEntityName
        }]
      },
      createdAt: rerunTimestamp,
      updatedAt: rerunTimestamp
    };
    const rerunFaq = createFaq(
      organizationAId,
      rerunAnalysisId,
      pageAId,
      randomUUID(),
      rerunQuestion,
      rerunTimestamp
    );
    const rerunKg = createKgAlignment(
      organizationAId,
      rerunAnalysisId,
      pageAId,
      randomUUID(),
      rerunTimestamp
    );
    rerunKg.entityName = rerunEntityName;
    rerunKg.expectedValue = rerunEntityName;

    const canonicalRerun = await withTenantContext(
      organizationAId,
      `aeo-rerun-${suffix}`,
      async () => repository.saveAnalysisWithChildren(rerunAnalysis, [rerunFaq], [rerunKg])
    );
    if (canonicalRerun.id !== analysisAId || canonicalRerun.questionCoverage.items[0]?.question !== rerunQuestion) {
      throw new Error("AEO rerun did not retain the canonical parent ID while updating the latest analysis details.");
    }
    assertions++;

    const latestChildren = await withTenantContext(
      organizationAId,
      `aeo-rerun-readback-${suffix}`,
      async () => ({
        activeAnalysis: await repository.findAnalysisByPageId(organizationAId, pageAId),
        faqs: await repository.findFaqOpportunitiesByPageId(organizationAId, pageAId),
        kgs: await repository.findKgAlignmentsByPageId(organizationAId, pageAId),
        staleFaq: await repository.findFaqOpportunityById(organizationAId, faqA.id),
        staleKg: await repository.findKgAlignmentById(organizationAId, kgA.id)
      })
    );
    const activeAnalysis = latestChildren.activeAnalysis;
    if (
      !activeAnalysis ||
      activeAnalysis.id !== analysisAId ||
      activeAnalysis.questionCoverage.items[0]?.question !== rerunQuestion
    ) {
      throw new Error("AEO active-analysis reads did not select the most recently updated analysis version.");
    }
    assertions++;

    if (
      latestChildren.faqs.length !== 1 ||
      latestChildren.faqs[0]?.question !== rerunQuestion ||
      latestChildren.faqs[0]?.analysisId !== analysisAId
    ) {
      throw new Error("AEO rerun retained a stale FAQ or attached the replacement to a non-canonical parent.");
    }
    assertions++;
    if (latestChildren.staleFaq !== null) {
      throw new Error("AEO rerun did not remove the FAQ that disappeared from the latest analysis snapshot.");
    }
    assertions++;
    if (
      latestChildren.kgs.length !== 1 ||
      latestChildren.kgs[0]?.entityName !== rerunEntityName ||
      latestChildren.kgs[0]?.analysisId !== analysisAId
    ) {
      throw new Error("AEO rerun retained a stale KG alignment or attached the replacement to a non-canonical parent.");
    }
    assertions++;
    if (latestChildren.staleKg !== null) {
      throw new Error("AEO rerun did not remove the KG alignment that disappeared from the latest analysis snapshot.");
    }
    assertions++;

    // Fail after the parent and FAQ have been inserted: the invalid KG enum-like
    // value reaches the database CHECK, and the complete aggregate must roll back.
    const rollbackAnalysis = createAnalysis(
      organizationAId,
      pageAId,
      rollbackAnalysisId,
      analysisA.url,
      timestamp,
    );
    rollbackAnalysis.scoringVersion = "rollback-score-v1";
    rollbackAnalysis.analyzerVersion = "rollback-analyzer-v1";
    const rollbackFaq = createFaq(
      organizationAId,
      rollbackAnalysisId,
      pageAId,
      randomUUID(),
      "This FAQ must roll back with its parent",
      timestamp,
    );
    const invalidKg = createKgAlignment(
      organizationAId,
      rollbackAnalysisId,
      pageAId,
      randomUUID(),
      timestamp,
      "invalid" as unknown as KgAlignment["alignmentType"],
    );
    let rollbackErrorCode: string | null = null;
    try {
      await withTenantContext(
        organizationAId,
        `aeo-rollback-${suffix}`,
        async () => repository.saveAnalysisWithChildren(rollbackAnalysis, [rollbackFaq], [invalidKg]),
      );
    } catch (error: unknown) {
      rollbackErrorCode = postgresErrorCode(error);
    }
    if (rollbackErrorCode !== "23514") {
      throw new Error(
        `AEO child failure should raise CHECK violation 23514 (received ${rollbackErrorCode ?? "no error"}).`,
      );
    }
    assertions++;

    await assertCount(
      fixtureClient,
      "Failed aggregate left an AEO parent behind",
      "SELECT count(*)::int AS count FROM aeo_analyses WHERE id = $1 AND tenant_id = $2",
      [rollbackAnalysisId, organizationAId],
      0,
    );
    assertions++;
    await assertCount(
      fixtureClient,
      "Failed aggregate left its FAQ child behind",
      "SELECT count(*)::int AS count FROM faq_opportunities WHERE aeo_analysis_id = $1 AND tenant_id = $2",
      [rollbackAnalysisId, organizationAId],
      0,
    );
    assertions++;
    await assertCount(
      fixtureClient,
      "Failed aggregate left a KG child behind",
      "SELECT count(*)::int AS count FROM kg_alignments WHERE aeo_analysis_id = $1 AND tenant_id = $2",
      [rollbackAnalysisId, organizationAId],
      0,
    );
    assertions++;

    return assertions;
  } finally {
    await fixtureClient.query("RESET ROLE");
    await fixtureClient.query(
      "DELETE FROM organizations WHERE id = ANY($1::uuid[])",
      [[organizationAId, organizationBId]],
    );
  }
}
