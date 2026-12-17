import { beforeEach, describe, expect, it, vi } from "vitest";

const providerMocks = vi.hoisted(() => ({ getProvider: vi.fn() }));
vi.mock("@/services/ai/ai-visibility-provider", () => ({
  AIVisibilityProviderRegistry: { getProvider: providerMocks.getProvider },
}));

import { AIVisibilityAuditEngine } from "@/features/ai-intelligence/services/ai-visibility-audit-engine";
import type {
  AIVisibilityAuditRepository,
  BrandRepository,
} from "@/features/ai-intelligence/repositories";
import type { AIVisibilityAudit, AuditPrompt, Brand } from "@/features/ai-intelligence/domain/types";

describe("AI visibility audit evidence semantics", () => {
  const brand: Brand = {
    id: "brand-visibility-test",
    organizationId: "tenant-visibility-test",
    name: "Example Brand",
    website: "https://example.test",
    audit: {
      createdAt: "2026-12-17T00:00:00.000Z",
      updatedAt: "2026-12-17T00:00:00.000Z",
      createdBy: "test",
      updatedBy: "test",
      version: 1,
    },
  };

  const savedPrompts = new Map<string, AuditPrompt>();
  const saveAudit = vi.fn(async (audit: AIVisibilityAudit) => audit);
  const savePrompt = vi.fn(async (prompt: AuditPrompt) => {
    savedPrompts.set(prompt.id, { ...prompt });
    return prompt;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    savedPrompts.clear();
    saveAudit.mockImplementation(async (audit: AIVisibilityAudit) => audit);
    savePrompt.mockImplementation(async (prompt: AuditPrompt) => {
      savedPrompts.set(prompt.id, { ...prompt });
      return prompt;
    });
    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockResolvedValue({
        provider: "Google",
        model: "gemini-test",
        responseOrigin: "live",
        prompt: "test prompt",
        response: "",
        executedAt: "2026-12-17T00:00:00.000Z",
        status: "failed",
        error: "provider unavailable",
      }),
    });
  });

  it("counts only structured provider grounding metadata as citations", () => {
    const engine = new AIVisibilityAuditEngine(
      {} as BrandRepository,
      {} as AIVisibilityAuditRepository,
    );

    const analysis = engine.analyzeResponse(
      "Example Brand provides products and services.",
      "Example Brand",
      ["Example Brand"],
      "example.test",
      "brand discovery",
      [{ url: "https://source.example/article", title: "Grounded source" }],
    );

    expect(analysis.citationPresence.status).toBe("observed");
    expect(analysis.citationPresence.present).toBe(true);
    expect(analysis.citationPresence.citations).toHaveLength(1);
    expect(analysis.sourceAuthority.status).toBe("unknown");
  });

  it("matches Persian brand mentions across Arabic Yeh/Kaf variants", () => {
    const engine = new AIVisibilityAuditEngine(
      {} as BrandRepository,
      {} as AIVisibilityAuditRepository,
    );

    const analysis = engine.analyzeResponse(
      "پژوهشكده نوين یک مجموعه فناوری است.",
      "پژوهشکده نوین",
      ["پژوهشکده نوین"],
      "",
      "brand discovery",
    );

    expect(analysis.brandMentions.detected).toBe(true);
    expect(analysis.brandMentions.count).toBe(1);
  });

  it("persists the live provider and model provenance with each successful observation", async () => {
    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockResolvedValue({
        provider: "Google",
        model: "gemini-test",
        version: "test-version",
        responseOrigin: "live",
        prompt: "Describe Example Brand",
        response: "Example Brand provides software services. Visit https://example.test for details.",
        executedAt: "2026-12-17T00:00:00.000Z",
        latencyMs: 12,
        status: "success",
        reproducibilityMetadata: { temperature: 0.1 },
      }),
    });

    const brandRepository = {
      findById: vi.fn().mockResolvedValue(brand),
    } as unknown as BrandRepository;
    const auditRepository = {
      save: saveAudit,
      savePrompt,
    } as unknown as AIVisibilityAuditRepository;

    const audit = await new AIVisibilityAuditEngine(
      brandRepository,
      auditRepository,
    ).executeAudit(brand.organizationId, brand.id, "test-user", "gemini");

    expect(audit.status).toBe("COMPLETED");
    expect(audit.analyzerVersion).toBe("2.0.0");
    expect(savedPrompts.size).toBe(7);

    const firstPrompt = Array.from(savedPrompts.values())[0];
    expect(firstPrompt.analysis.provenance).toEqual(
      expect.objectContaining({
        provider: "Google",
        model: "gemini-test",
        version: "test-version",
        responseOrigin: "live",
        executedAt: "2026-12-17T00:00:00.000Z",
      }),
    );
    expect(firstPrompt.analysis.citationPresence?.status).toBe("not_observed");
    expect(firstPrompt.analysis.citationPresence?.present).toBe(false);
    expect(firstPrompt.analysis.unverifiedReferences).toEqual([
      { url: "https://example.test/", domain: "example.test" },
    ]);
    expect(audit.metrics.citationPresenceScore).toBeNull();
    expect(audit.metrics.sourceAuthorityScore).toBeNull();
  });

  it("withholds the aggregate score when fewer than four of seven samples succeed", async () => {
    let callCount = 0;
    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockImplementation(async () => {
        callCount += 1;
        if (callCount <= 2) {
          return {
            provider: "Google",
            model: "gemini-test",
            version: "test-version",
            responseOrigin: "live",
            prompt: "Describe Example Brand",
            response: "Example Brand provides software services. More details: https://example.test",
            executedAt: "2026-12-17T00:00:00.000Z",
            latencyMs: 12,
            status: "success",
          };
        }
        return {
          provider: "Google",
          model: "gemini-test",
          responseOrigin: "live",
          prompt: "Describe Example Brand",
          response: "",
          executedAt: "2026-12-17T00:00:00.000Z",
          status: "failed",
          error: "sample unavailable",
        };
      }),
    });

    const brandRepository = {
      findById: vi.fn().mockResolvedValue(brand),
    } as unknown as BrandRepository;
    const auditRepository = {
      save: saveAudit,
      savePrompt,
    } as unknown as AIVisibilityAuditRepository;

    const audit = await new AIVisibilityAuditEngine(
      brandRepository,
      auditRepository,
    ).executeAudit(brand.organizationId, brand.id, "test-user", "gemini");

    expect(audit.status).toBe("COMPLETED");
    expect(audit.promptsCoverage.analyzed).toBe(2);
    expect(audit.promptsCoverage.failed).toBe(5);
    expect(audit.overallScore).toBeNull();
  });

  it("never scores simulated responses as customer observations", async () => {
    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockResolvedValue({
        provider: "MockEngine",
        model: "simulator",
        responseOrigin: "simulated",
        prompt: "Describe Example Brand",
        response: "Example Brand provides software services.",
        executedAt: "2026-12-17T00:00:00.000Z",
        status: "success",
        simulated: true,
      }),
    });

    const brandRepository = {
      findById: vi.fn().mockResolvedValue(brand),
    } as unknown as BrandRepository;
    const auditRepository = {
      save: saveAudit,
      savePrompt,
    } as unknown as AIVisibilityAuditRepository;

    const audit = await new AIVisibilityAuditEngine(
      brandRepository,
      auditRepository,
    ).executeAudit(brand.organizationId, brand.id, "test-user", "mock");

    expect(audit.status).toBe("COMPLETED");
    expect(audit.overallScore).toBeNull();
    expect(audit.promptsCoverage.analyzed).toBe(0);
    expect(audit.promptsCoverage.simulated).toBe(7);
    expect(audit.evidenceSummary.mentions).toEqual([]);
  });

  it("keeps the score unknown when every provider prompt fails", async () => {
    const brandRepository = {
      findById: vi.fn().mockResolvedValue(brand),
    } as unknown as BrandRepository;
    const auditRepository = {
      save: saveAudit,
      savePrompt,
    } as unknown as AIVisibilityAuditRepository;

    const audit = await new AIVisibilityAuditEngine(
      brandRepository,
      auditRepository,
    ).executeAudit(brand.organizationId, brand.id, "test-user", "gemini");

    expect(audit.status).toBe("FAILED");
    expect(audit.overallScore).toBeNull();
    expect(audit.promptsCoverage.failed).toBe(audit.promptsCoverage.total);
    expect(audit.promptsCoverage.analyzed).toBe(0);
  });
});
