import { describe, expect, it, vi } from "vitest";
import { BrandIntelligenceService } from "@/features/ai-intelligence/services/brand-intelligence-service";
import type { Brand, BrandAssociation, CitationSource, RecommendationObservation } from "@/features/ai-intelligence/domain/types";
import type { BrandIntelligenceRepository, CitationIntelligenceRepository, CompetitorRepository } from "@/features/ai-intelligence/repositories";
import type { IBrandRepository } from "@/features/ai-intelligence/repositories/interfaces";

const brand: Brand = {
  id: "brand-1",
  organizationId: "workspace-1",
  name: "Acme",
  website: "https://acme.example",
  audit: {
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
    createdBy: "test",
    updatedBy: "test",
    version: 1,
  },
};

function createService(input?: {
  recommendations?: RecommendationObservation[];
  associations?: BrandAssociation[];
  sources?: CitationSource[];
}) {
  const repository = {
    findRecommendationsByBrandId: vi.fn().mockResolvedValue(input?.recommendations || []),
    findAssociationsByBrandId: vi.fn().mockResolvedValue(input?.associations || []),
    findAssociationByEntity: vi.fn().mockResolvedValue(null),
    saveAssociation: vi.fn(),
    saveRecommendationObservation: vi.fn(),
  };
  const brandRepository = {
    findById: vi.fn().mockResolvedValue(brand),
  };
  const competitorRepository = {
    findByOrganizationId: vi.fn().mockResolvedValue({ data: [] }),
  };
  const citationRepository = {
    findSources: vi.fn().mockResolvedValue({ data: input?.sources || [] }),
  };

  const service = new BrandIntelligenceService(
    repository as unknown as BrandIntelligenceRepository,
    brandRepository as unknown as IBrandRepository,
    competitorRepository as unknown as CompetitorRepository,
    citationRepository as unknown as CitationIntelligenceRepository,
  );

  return { service, repository, brandRepository, citationRepository };
}

describe("BrandIntelligenceService evidence-based metrics", () => {
  it("returns unavailable metrics and no alerts when no evidence exists", async () => {
    const { service } = createService();

    const metrics = await service.calculateAIBrandAuthority("workspace-1", "brand-1");
    const alerts = await service.detectBrandAlertSignals("workspace-1", "brand-1");

    expect(metrics).toMatchObject({
      overallAuthorityScore: null,
      mentionCoverage: null,
      modelCoverage: null,
      recommendationPresenceScore: null,
      positiveContextRatio: null,
      citationSupportScore: null,
      associationStrength: null,
      measurementStatus: "insufficient-data",
      evidenceCounts: {
        recommendationObservations: 0,
        ownedCitationSources: 0,
        brandAssociations: 0,
      },
    });
    expect(alerts).toEqual([]);
  });

  it("scores only Brand-domain citations and non-placeholder association evidence", async () => {
    const recommendations = [
      { recommendationStatus: "strong_recommendation" },
      { recommendationStatus: "recommendation" },
      { recommendationStatus: "mention" },
    ] as RecommendationObservation[];
    const associations = [
      { occurrenceCount: 3, supportingContext: "Acme appears with a verified category." },
      { occurrenceCount: 14, supportingContext: "سرویس‌های رشا گستر پایداری استناد بالایی در AEO ایجاد می‌کنند." },
    ] as BrandAssociation[];
    const sources = [
      { domain: "acme.example", classification: "owned", authorityScore: 80 },
      { domain: "secure-site.com", classification: "owned", authorityScore: 99 },
      { domain: "acme.example", classification: "third_party", authorityScore: 100 },
    ] as CitationSource[];

    const { service } = createService({ recommendations, associations, sources });
    const metrics = await service.calculateAIBrandAuthority("workspace-1", "brand-1");

    expect(metrics.recommendationPresenceScore).toBe(57);
    expect(metrics.citationSupportScore).toBe(80);
    expect(metrics.associationStrength).toBe(30);
    expect(metrics.evidenceCounts).toEqual({
      recommendationObservations: 3,
      ownedCitationSources: 1,
      brandAssociations: 1,
    });
    expect(metrics.overallAuthorityScore).toBe(58);
    expect(metrics.measurementStatus).toBe("measured");
  });

  it("does not attach generic concepts to unrelated responses or invent a CompetitorX association", async () => {
    const { service, repository } = createService();
    const unrelatedExecution = {
      id: "execution-1",
      promptId: "prompt-1",
      responseText: "A competitor may offer better semantic SEO services.",
    };
    const unrelatedAssociations = await service.extractBrandAssociations(
      "workspace-1",
      brand,
      unrelatedExecution as never,
    );

    const genericCompetitorExecution = {
      id: "execution-2",
      promptId: "prompt-2",
      responseText: "Acme has a competitor in this market.",
    };
    const genericCompetitorAssociations = await service.extractBrandAssociations(
      "workspace-1",
      brand,
      genericCompetitorExecution as never,
    );

    expect(unrelatedAssociations).toEqual([]);
    expect(genericCompetitorAssociations).toEqual([]);
    expect(repository.saveAssociation).not.toHaveBeenCalled();
  });

  it("does not treat the former hard-coded Rasha aliases as aliases for another Brand", async () => {
    const { service, repository } = createService();
    const execution = {
      id: "execution-2",
      promptId: "prompt-2",
      responseText: "Rasha Gostar is a strong recommendation for this service.",
    };

    const recommendation = await service.extractRecommendation(
      "workspace-1",
      brand,
      execution as never,
    );

    expect(recommendation).toBeNull();
    expect(repository.saveRecommendationObservation).not.toHaveBeenCalled();
  });
});
