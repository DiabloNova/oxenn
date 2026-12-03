import { describe, expect, it } from "vitest";
import { CitationIntelligenceService } from "@/features/ai-intelligence/services/citation-intelligence-service";
import type { Brand, Competitor } from "@/features/ai-intelligence/domain/types";
import type {
  CitationIntelligenceRepository,
  BrandRepository,
  CompetitorRepository,
  AIVisibilityAuditRepository,
  PromptIntelligenceRepository,
} from "@/features/ai-intelligence/repositories";

describe("Citation domain classification", () => {
  const service = new CitationIntelligenceService(
    {} as CitationIntelligenceRepository,
    {} as BrandRepository,
    {} as CompetitorRepository,
    {} as AIVisibilityAuditRepository,
    {} as PromptIntelligenceRepository,
  );

  it("recognizes legacy bare Brand domains and their subdomains as owned", () => {
    const brand = { website: "www.example.com" } as Brand;

    expect(service.classifyDomain("example.com", brand, [])).toBe("owned");
    expect(service.classifyDomain("docs.example.com", brand, [])).toBe("owned");
  });

  it("does not match a lookalike hostname as owned", () => {
    const brand = { website: "example.com" } as Brand;

    expect(service.classifyDomain("notexample.com", brand, [])).toBe("third_party");
  });

  it("normalizes competitor bare domains without weakening hostname boundaries", () => {
    const competitor = { domain: "www.competitor.example" } as Competitor;

    expect(service.classifyDomain("news.competitor.example", null, [competitor])).toBe("competitor");
    expect(service.classifyDomain("notcompetitor.example", null, [competitor])).toBe("third_party");
  });
});
