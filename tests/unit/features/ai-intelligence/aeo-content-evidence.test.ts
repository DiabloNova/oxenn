import { describe, expect, it, vi } from "vitest";
import { AeoContentIntelligenceService } from "@/features/ai-intelligence/services/aeo-content-intelligence-service";
import type {
  AeoContentIntelligenceRepository,
  PageRepository,
} from "@/features/ai-intelligence/repositories";
import type { IBrandRepository } from "@/features/ai-intelligence/repositories/interfaces";
import type { Page } from "@/features/ai-intelligence/domain/types";

const page: Page = {
  id: "page-aeo-evidence-test",
  organizationId: "tenant-aeo-evidence-test",
  websiteId: "website-aeo-evidence-test",
  url: "https://example.test/guides/aeo",
  normalizedUrl: "https://example.test/guides/aeo",
  path: "/guides/aeo",
  indexability: "indexable",
  title: "AEO guide",
  description: "A short metadata description is not the page body.",
  audit: {
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
    createdBy: "test",
    updatedBy: "test",
    version: 1,
  },
};

function createService() {
  const pageRepository = {
    findById: vi.fn().mockResolvedValue(page),
  } as unknown as PageRepository;

  const service = new AeoContentIntelligenceService(
    {} as AeoContentIntelligenceRepository,
    pageRepository,
    {} as IBrandRepository,
  );

  return { service, pageRepository };
}

describe("AEO content evidence boundary", () => {
  it("rejects metadata-only pages instead of synthesizing page-body content", async () => {
    const { service, pageRepository } = createService();

    await expect(
      service.executeAnalysis(page.organizationId, page.id),
    ).rejects.toThrow("AEO_CONTENT_UNAVAILABLE");

    expect(pageRepository.findById).toHaveBeenCalledWith(page.organizationId, page.id);
  });

  it("rejects acquired content whose URL does not match the selected page", async () => {
    const { service } = createService();

    await expect(
      service.executeAnalysis(page.organizationId, page.id, {
        contentEvidence: {
          text: "This is acquired page content with enough body text to analyze.",
          sourceUrl: "https://attacker.example/guides/aeo",
          acquiredAt: "2026-12-17T00:00:00.000Z",
          acquisitionMethod: "website_crawl",
        },
      }),
    ).rejects.toThrow("AEO_CONTENT_SOURCE_MISMATCH");
  });

  it("rejects acquired content with an invalid acquisition timestamp", async () => {
    const { service } = createService();

    await expect(
      service.executeAnalysis(page.organizationId, page.id, {
        contentEvidence: {
          text: "This is acquired page content with enough body text to analyze.",
          sourceUrl: page.url,
          acquiredAt: "not-a-timestamp",
          acquisitionMethod: "website_crawl",
        },
      }),
    ).rejects.toThrow("AEO_CONTENT_TIMESTAMP_INVALID");
  });
});
