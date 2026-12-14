import { afterEach, describe, expect, it, vi } from "vitest";
import { TenantContextManager } from "../../../../src/core/database/tenant-context";
import type { PostgresClient } from "../../../../src/features/admin/infrastructure/persistence/postgres";
import {
  AeoContentIntelligenceRepository,
  db,
} from "../../../../src/features/ai-intelligence/repositories";
import type {
  AeoAnalysis,
  FaqOpportunity,
  KgAlignment,
} from "../../../../src/features/ai-intelligence/domain/types";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AEO repository tenant isolation during in-memory fallback", () => {
  it("never returns another tenant's analysis or children when PostgreSQL reads fail", async () => {
    const tenantA = "tenant-a-fallback-test";
    const tenantB = "tenant-b-fallback-test";
    const pageB = "page-b-fallback-test";
    const analysisId = "analysis-b-fallback-test";
    const faqId = "faq-b-fallback-test";
    const kgId = "kg-b-fallback-test";
    const timestamp = "2026-01-01T00:00:00.000Z";
    const pg = {
      query: vi.fn().mockRejectedValue(new Error("simulated PostgreSQL outage")),
    } as unknown as PostgresClient;
    const repository = new AeoContentIntelligenceRepository(pg);

    vi.spyOn(TenantContextManager, "isSystemMode").mockReturnValue(false);
    vi.spyOn(TenantContextManager, "getRequiredTenantId").mockReturnValue(tenantA);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const seededAnalysis = {
      id: analysisId,
      organizationId: tenantB,
      pageId: pageB,
      createdAt: timestamp,
      updatedAt: timestamp,
    } as AeoAnalysis;
    db.aeoAnalyses.set(analysisId, seededAnalysis);
    db.faqOpportunities.set(faqId, {
      id: faqId,
      organizationId: tenantB,
      pageId: pageB,
    } as FaqOpportunity);
    db.kgAlignments.set(kgId, {
      id: kgId,
      organizationId: tenantB,
      pageId: pageB,
    } as KgAlignment);

    try {
      await expect(repository.findAnalysisById(tenantA, analysisId)).resolves.toBeNull();
      await expect(repository.findAnalysisByPageId(tenantA, pageB)).resolves.toBeNull();
      await expect(repository.findFaqOpportunitiesByPageId(tenantA, pageB)).resolves.toEqual([]);
      await expect(repository.findKgAlignmentsByPageId(tenantA, pageB)).resolves.toEqual([]);

      // Positive controls: each page lookup must return its row to the owning tenant.
      vi.mocked(TenantContextManager.getRequiredTenantId).mockReturnValue(tenantB);
      await expect(repository.findAnalysisById(tenantB, analysisId)).resolves.toEqual(seededAnalysis);
      await expect(repository.findAnalysisByPageId(tenantB, pageB)).resolves.toEqual(seededAnalysis);
      await expect(repository.findFaqOpportunitiesByPageId(tenantB, pageB)).resolves.toEqual([
        db.faqOpportunities.get(faqId),
      ]);
      await expect(repository.findKgAlignmentsByPageId(tenantB, pageB)).resolves.toEqual([
        db.kgAlignments.get(kgId),
      ]);
      expect(pg.query).toHaveBeenCalledTimes(8);
    } finally {
      db.aeoAnalyses.delete(analysisId);
      db.faqOpportunities.delete(faqId);
      db.kgAlignments.delete(kgId);
    }
  });
  it("propagates malformed persisted page-linked analyses instead of falling back to memory", async () => {
    const tenantId = "tenant-a-malformed-analysis-test";
    const pageId = "page-a-malformed-analysis-test";
    const malformedRow = {
      id: "analysis-a-malformed-analysis-test",
      tenant_id: tenantId,
      page_id: pageId,
      url: "https://example.invalid",
      target_keyword: "example",
      overall_aeo_score: 50,
      answerability_score: 50,
      entity_coverage_score: 50,
      semantic_coverage_score: 50,
      question_coverage_score: 50,
      citation_readiness_score: 50,
      structured_answer_quality_score: 50,
      analysis_details: {},
      scoring_version: "scoring-v1",
      analyzer_version: "analyzer-v1",
      created_at: new Date("2026-01-01T00:00:00.000Z"),
      updated_at: new Date("2026-01-01T00:00:00.000Z"),
    };
    const pg = {
      query: vi.fn().mockResolvedValue({ rowCount: 1, rows: [malformedRow] }),
    } as unknown as PostgresClient;
    const repository = new AeoContentIntelligenceRepository(pg);

    vi.spyOn(TenantContextManager, "isSystemMode").mockReturnValue(false);
    vi.spyOn(TenantContextManager, "getRequiredTenantId").mockReturnValue(tenantId);

    await expect(repository.findAnalysisById(tenantId, malformedRow.id))
      .rejects.toThrow(/missing required analysis details/);
    await expect(repository.findAnalysisByPageId(tenantId, pageId))
      .rejects.toThrow(/missing required analysis details/);
    await expect(repository.findAnalysesByPageId(tenantId, pageId))
      .rejects.toThrow(/missing required analysis details/);
    expect(pg.query).toHaveBeenCalledTimes(3);
  });
  it("propagates unsupported persisted KG alignment statuses instead of falling back to memory", async () => {
    const tenantId = "tenant-a-malformed-kg-test";
    const pageId = "page-a-malformed-kg-test";
    const malformedRow = {
      id: "kg-a-malformed-kg-test",
      tenant_id: tenantId,
      aeo_analysis_id: "analysis-a-malformed-kg-test",
      page_id: pageId,
      alignment_type: "kg_to_content",
      entity_name: "Example",
      entity_type: "Organization",
      wikidata_id: null,
      alignment_status: "unsupported_status",
      confidence: 0.5,
      property_name: null,
      expected_value: null,
      actual_value: null,
      created_at: new Date("2026-01-01T00:00:00.000Z"),
    };
    const pg = {
      query: vi.fn().mockResolvedValue({ rowCount: 1, rows: [malformedRow] }),
    } as unknown as PostgresClient;
    const repository = new AeoContentIntelligenceRepository(pg);

    vi.spyOn(TenantContextManager, "isSystemMode").mockReturnValue(false);
    vi.spyOn(TenantContextManager, "getRequiredTenantId").mockReturnValue(tenantId);

    await expect(repository.findKgAlignmentById(tenantId, malformedRow.id))
      .rejects.toThrow(/unsupported status/);
    await expect(repository.findKgAlignmentsByPageId(tenantId, pageId))
      .rejects.toThrow(/unsupported status/);
    await expect(repository.findAllKgAlignments(tenantId))
      .rejects.toThrow(/unsupported status/);
    expect(pg.query).toHaveBeenCalledTimes(3);
  });


});
