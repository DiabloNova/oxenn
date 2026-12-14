import { afterEach, describe, expect, it, vi } from "vitest";
import { AIVisibilityAuditEngine } from "@/features/ai-intelligence/services/ai-visibility-audit-engine";
import {
  AIVisibilityAuditRepository,
  BrandRepository,
} from "@/features/ai-intelligence/repositories";
import type {
  AIVisibilityAudit,
  AuditPrompt,
  Brand,
} from "@/features/ai-intelligence/domain/types";
import {
  AIVisibilityProviderRegistry,
  type AIVisibilityProviderResult,
  type IAIVisibilityProvider,
} from "@/services/ai/ai-visibility-provider";

const brand = {
  id: "brand-acme",
  organizationId: "org-acme",
  name: "Acme",
  website: "https://acme.example",
  audit: {
    createdAt: "2026-12-14T00:00:00.000Z",
    updatedAt: "2026-12-14T00:00:00.000Z",
    createdBy: "test",
    updatedBy: "test",
    version: 1,
  },
} as unknown as Brand;

const successfulResult = (prompt: string): AIVisibilityProviderResult => ({
  provider: "test-provider",
  model: "test-model",
  responseOrigin: "simulated",
  prompt,
  response: "Acme is an industry leader and a software platform. https://acme.example",
  executedAt: "2026-12-14T00:00:00.000Z",
  latencyMs: 5,
  status: "success",
  simulated: true,
});

function createEngine() {
  return new AIVisibilityAuditEngine(
    {} as unknown as BrandRepository,
    {} as unknown as AIVisibilityAuditRepository,
  );
}

function createAuditHarness(
  executePrompt: IAIVisibilityProvider["executePrompt"],
) {
  const savedAudits: AIVisibilityAudit[] = [];
  const savedPrompts: AuditPrompt[] = [];

  const brandRepository = {
    findById: vi.fn().mockResolvedValue(brand),
  } as unknown as BrandRepository;

  const auditRepository = {
    save: vi.fn(async (audit: AIVisibilityAudit) => {
      savedAudits.push(structuredClone(audit));
      return audit;
    }),
    savePrompt: vi.fn(async (prompt: AuditPrompt) => {
      savedPrompts.push(structuredClone(prompt));
      return prompt;
    }),
  } as unknown as AIVisibilityAuditRepository;

  const provider: IAIVisibilityProvider = { executePrompt };
  vi.spyOn(AIVisibilityProviderRegistry, "getProvider").mockReturnValue(provider);

  return {
    engine: new AIVisibilityAuditEngine(brandRepository, auditRepository),
    brandRepository,
    auditRepository,
    savedAudits,
    savedPrompts,
    provider,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AIVisibilityAuditEngine.analyzeResponse", () => {
  it("recognizes a recommended brand mention and a citation to the target domain", () => {
    const result = createEngine().analyzeResponse(
      "I highly recommend Acme as a software platform. https://acme.example",
      "Acme",
      ["acme"],
      "acme.example",
      "brand discovery",
    );

    expect(result.brandMentions.detected).toBe(true);
    expect(result.answerVisibility.level).toBe("recommended_preferred");
    expect(result.answerInclusion.status).toBe("recommended_preferred");
    expect(result.citationPresence.citations).toEqual([
      expect.objectContaining({
        domain: "acme.example",
        isTargetDomain: true,
      }),
    ]);
    expect(result.sourceAuthority.status).toBe("resolved");
  });

  it("marks a directly mentioned industry leader as prominently included", () => {
    const result = createEngine().analyzeResponse(
      "Acme is an industry leader in software.",
      "Acme",
      ["acme"],
      "acme.example",
      "brand discovery",
    );

    expect(result.answerVisibility.level).toBe("prominently_included");
    expect(result.answerInclusion.status).toBe("prominently_included");
  });

  it("marks a similar-name mention as ambiguous when a competitor is nearby", () => {
    const result = createEngine().analyzeResponse(
      "Some other brand Rasha Trading competitor is a trading company.",
      "Rasha Gostar",
      ["rasha"],
      "secure-site.com",
      "brand discovery",
    );

    expect(result.brandMentions.detected).toBe(true);
    expect(result.entityRecognition.status).toBe("ambiguously_recognized");
  });

  it("detects an indirect reference when only the target domain is cited", () => {
    const result = createEngine().analyzeResponse(
      "Read the documentation at https://acme.example for more information.",
      "Acme",
      ["acme"],
      "acme.example",
      "brand discovery",
    );

    expect(result.brandMentions.detected).toBe(false);
    expect(result.answerVisibility.level).toBe("indirectly_referenced");
    expect(result.citationPresence.present).toBe(true);
    expect(result.answerInclusion.status).toBe("absent");
  });

  it("keeps an answer with no brand or domain evidence absent", () => {
    const result = createEngine().analyzeResponse(
      "Conversational search is evolving through large language models.",
      "Acme",
      ["acme"],
      "acme.example",
      "brand discovery",
    );

    expect(result.brandMentions.detected).toBe(false);
    expect(result.answerVisibility.level).toBe("not_mentioned");
    expect(result.answerInclusion.status).toBe("absent");
    expect(result.citationPresence.present).toBe(false);
  });
});

describe("AIVisibilityAuditEngine.executeAudit", () => {
  it("completes all seven prompts and persists their analyses", async () => {
    const executePrompt = vi.fn(async (prompt: string) => successfulResult(prompt));
    const harness = createAuditHarness(executePrompt);

    const audit = await harness.engine.executeAudit("org-acme", "brand-acme", "actor-1", "mock");

    expect(audit.status).toBe("COMPLETED");
    expect(audit.promptsCoverage).toEqual({
      total: 7,
      executed: 7,
      analyzed: 7,
      failed: 0,
      skipped: 0,
    });
    expect(executePrompt).toHaveBeenCalledTimes(7);
    expect(harness.savedPrompts.filter((prompt) => prompt.status === "COMPLETED")).toHaveLength(7);
    expect(harness.savedAudits.at(-1)?.status).toBe("COMPLETED");
    expect(audit.evidenceSummary.citations).toHaveLength(7);
  });

  it("completes the audit while preserving successful results when one prompt fails", async () => {
    let calls = 0;
    const executePrompt = vi.fn(async (prompt: string) => {
      calls += 1;
      if (calls === 3) {
        return {
          provider: "test-provider",
          model: "test-model",
          responseOrigin: "simulated" as const,
          prompt,
          response: "",
          executedAt: "2026-12-14T00:00:00.000Z",
          status: "failed" as const,
          error: "simulated provider failure",
          simulated: true,
        };
      }
      return successfulResult(prompt);
    });
    const harness = createAuditHarness(executePrompt);

    const audit = await harness.engine.executeAudit("org-acme", "brand-acme", "actor-1", "mock");

    expect(audit.status).toBe("COMPLETED");
    expect(audit.promptsCoverage).toEqual({
      total: 7,
      executed: 7,
      analyzed: 6,
      failed: 1,
      skipped: 0,
    });
    expect(harness.savedPrompts.filter((prompt) => prompt.status === "FAILED")).toHaveLength(1);
    expect(harness.savedPrompts.filter((prompt) => prompt.status === "COMPLETED")).toHaveLength(6);
  });

  it("marks the audit failed when every provider prompt fails", async () => {
    const executePrompt = vi.fn(async (prompt: string): Promise<AIVisibilityProviderResult> => ({
      provider: "test-provider",
      model: "test-model",
      responseOrigin: "simulated",
      prompt,
      response: "",
      executedAt: "2026-12-14T00:00:00.000Z",
      status: "failed",
      error: "simulated provider failure",
      simulated: true,
    }));
    const harness = createAuditHarness(executePrompt);

    const audit = await harness.engine.executeAudit("org-acme", "brand-acme", "actor-1", "mock");

    expect(audit.status).toBe("FAILED");
    expect(audit.overallScore).toBe(0);
    expect(audit.promptsCoverage).toEqual({
      total: 7,
      executed: 7,
      analyzed: 0,
      failed: 7,
      skipped: 0,
    });
    expect(harness.savedAudits.at(-1)?.status).toBe("FAILED");
  });

  it("rejects an unknown brand before creating any audit records", async () => {
    const brandRepository = {
      findById: vi.fn().mockResolvedValue(null),
    } as unknown as BrandRepository;
    const auditRepository = {
      save: vi.fn(),
      savePrompt: vi.fn(),
    } as unknown as AIVisibilityAuditRepository;
    const engine = new AIVisibilityAuditEngine(brandRepository, auditRepository);

    await expect(
      engine.executeAudit("org-acme", "missing-brand", "actor-1", "mock"),
    ).rejects.toThrow("Brand with ID missing-brand not found");

    expect(auditRepository.save).not.toHaveBeenCalled();
    expect(auditRepository.savePrompt).not.toHaveBeenCalled();
  });
});
