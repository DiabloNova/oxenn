export type AeoPersistencePreflightQuery = (
  statement: string,
) => Promise<{ rows: Array<Record<string, unknown>> }>;

interface AeoTableState {
  hasAnalyses: boolean;
  hasFaqOpportunities: boolean;
  hasKgAlignments: boolean;
}

interface DuplicateFaqKey {
  tenantId: string;
  analysisId: string;
  duplicateCount: number;
  sampleIds: string[];
}

interface TenantReferenceViolation {
  childId: string;
  childTenantId: string;
  parentTenantId: string | null;
}

/**
 * Read-only guard for the AEO persistence migrations. The caller must provide
 * a cross-tenant, read-only auditor query function inside a read-only transaction.
 * This function never repairs or deletes legacy rows.
 */
export async function assertAeoPersistenceMigrationPreconditions(
  query: AeoPersistencePreflightQuery,
): Promise<void> {
  const tableStateResult = await query(`
    SELECT
      to_regclass('public.aeo_analyses') IS NOT NULL AS "hasAnalyses",
      to_regclass('public.faq_opportunities') IS NOT NULL AS "hasFaqOpportunities",
      to_regclass('public.kg_alignments') IS NOT NULL AS "hasKgAlignments"
  `);
  const tableStateRow = tableStateResult.rows[0];
  if (
    !tableStateRow ||
    typeof tableStateRow.hasAnalyses !== "boolean" ||
    typeof tableStateRow.hasFaqOpportunities !== "boolean" ||
    typeof tableStateRow.hasKgAlignments !== "boolean"
  ) {
    throw new Error("AEO migration preflight could not determine the current table state.");
  }
  const tableState: AeoTableState = {
    hasAnalyses: tableStateRow.hasAnalyses,
    hasFaqOpportunities: tableStateRow.hasFaqOpportunities,
    hasKgAlignments: tableStateRow.hasKgAlignments,
  };

  const present = [
    tableState.hasAnalyses,
    tableState.hasFaqOpportunities,
    tableState.hasKgAlignments,
  ];

  if (present.every((exists) => !exists)) {
    return;
  }

  if (!present.every(Boolean)) {
    throw new Error(
      "AEO migration preflight found a partial legacy schema. Expected aeo_analyses, faq_opportunities and kg_alignments to exist together.",
    );
  }

  const duplicateFaqsResult = await query(`
    SELECT
      tenant_id::text AS "tenantId",
      aeo_analysis_id::text AS "analysisId",
      count(*)::int AS "duplicateCount",
      (array_agg(id::text ORDER BY id))[1:5] AS "sampleIds"
    FROM public.faq_opportunities
    GROUP BY tenant_id, aeo_analysis_id, question_text
    HAVING count(*) > 1
    LIMIT 5
  `);
  const duplicateFaqs = duplicateFaqsResult.rows as unknown as DuplicateFaqKey[];

  const faqTenantMismatchesResult = await query(`
    SELECT
      child.id::text AS "childId",
      child.tenant_id::text AS "childTenantId",
      parent.tenant_id::text AS "parentTenantId"
    FROM public.faq_opportunities AS child
    LEFT JOIN public.aeo_analyses AS parent
      ON parent.id = child.aeo_analysis_id
    WHERE parent.id IS NULL
       OR child.tenant_id IS DISTINCT FROM parent.tenant_id
    LIMIT 5
  `);
  const faqTenantMismatches = faqTenantMismatchesResult.rows as unknown as TenantReferenceViolation[];

  const kgTenantMismatchesResult = await query(`
    SELECT
      child.id::text AS "childId",
      child.tenant_id::text AS "childTenantId",
      parent.tenant_id::text AS "parentTenantId"
    FROM public.kg_alignments AS child
    LEFT JOIN public.aeo_analyses AS parent
      ON parent.id = child.aeo_analysis_id
    WHERE parent.id IS NULL
       OR child.tenant_id IS DISTINCT FROM parent.tenant_id
    LIMIT 5
  `);
  const kgTenantMismatches = kgTenantMismatchesResult.rows as unknown as TenantReferenceViolation[];

  const violations = {
    duplicateFaqNaturalKeys: duplicateFaqs,
    faqTenantReferenceMismatches: faqTenantMismatches,
    kgTenantReferenceMismatches: kgTenantMismatches,
  };

  if (
    violations.duplicateFaqNaturalKeys.length > 0 ||
    violations.faqTenantReferenceMismatches.length > 0 ||
    violations.kgTenantReferenceMismatches.length > 0
  ) {
    throw new Error(
      "AEO migration preflight failed. No migration should be started; resolve the reported legacy data conflicts without automatically deleting user data. " +
        JSON.stringify(violations),
    );
  }

}
