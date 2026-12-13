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

      // Positive control: the same fallback must return the row to its owning tenant.
      vi.mocked(TenantContextManager.getRequiredTenantId).mockReturnValue(tenantB);
      await expect(repository.findAnalysisById(tenantB, analysisId)).resolves.toBe(seededAnalysis);
      expect(pg.query).toHaveBeenCalledTimes(5);
    } finally {
      db.aeoAnalyses.delete(analysisId);
      db.faqOpportunities.delete(faqId);
      db.kgAlignments.delete(kgId);
    }
  });
});
