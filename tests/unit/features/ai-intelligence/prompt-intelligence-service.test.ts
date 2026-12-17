import { beforeEach, describe, expect, it, vi } from "vitest";
const providerMocks = vi.hoisted(() => ({ getProvider: vi.fn() }));
const tenantContextMocks = vi.hoisted(() => ({
  runWithTenantContext: vi.fn(async (...args: unknown[]) => (args[3] as () => Promise<unknown>)()),
}));
vi.mock("@/services/ai/ai-visibility-provider", () => ({ AIVisibilityProviderRegistry: { getProvider: providerMocks.getProvider } }));
vi.mock("@/core/database/tenant-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/core/database/tenant-context")>();
  return {
    ...actual,
    TenantContextManager: Object.assign(actual.TenantContextManager, {
      runWithTenantContext: tenantContextMocks.runWithTenantContext,
    }),
  };
});
import { PromptIntelligenceService } from "@/features/ai-intelligence/services/prompt-intelligence-service";
import type { PromptIntelligenceRepository, BrandRepository, CompetitorRepository } from "@/features/ai-intelligence/repositories";
import type { PromptDefinition, PromptExecution, Brand } from "@/features/ai-intelligence/domain/types";
import type { CitationIntelligenceService } from "@/features/ai-intelligence/services/citation-intelligence-service";
import { TenantContextManager } from "@/core/database/tenant-context";

describe("PromptIntelligenceService execution input guard", () => {
  const definition = {
    id: "prompt-test",
    brandId: "brand-test",
    promptTemplate: "Describe {topic}",
    variables: [{ name: "topic", defaultValue: "SEO" }],
    version: 1,
  } as unknown as PromptDefinition;

  const findDefinitionById = vi.fn();
  const saveExecution = vi.fn();
  const findBrandById = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    findDefinitionById.mockResolvedValue(definition);
  });

  function createService() {
    const repository = {
      findDefinitionById,
      saveExecution,
    } as unknown as PromptIntelligenceRepository;
    const brandRepository = {
      findById: findBrandById,
    } as unknown as BrandRepository;
    const competitorRepository = {} as CompetitorRepository;
    return new PromptIntelligenceService(repository, brandRepository, competitorRepository);
  }

  it("rejects over-limit variable maps before brand lookup or execution persistence", async () => {
    const values = Object.fromEntries(Array.from({ length: 21 }, (_, index) => [`v${index}`, "x"]));
    await expect(
      createService().executePrompt("tenant-test", "prompt-test", values, "sonar-medium"),
    ).rejects.toThrow("Invalid prompt variable values");
    expect(findBrandById).not.toHaveBeenCalled();
    expect(saveExecution).not.toHaveBeenCalled();
  });

  it("rejects variable names longer than 80 characters before brand lookup or execution persistence", async () => {
    const values = { ["k".repeat(81)]: "x" };
    await expect(
      createService().executePrompt("tenant-test", "prompt-test", values, "sonar-medium"),
    ).rejects.toThrow("Invalid prompt variable values");
    expect(findBrandById).not.toHaveBeenCalled();
    expect(saveExecution).not.toHaveBeenCalled();
  });

  it("rejects variable values longer than 2000 characters before brand lookup or execution persistence", async () => {
    const values = { topic: "x".repeat(2001) };
    await expect(
      createService().executePrompt("tenant-test", "prompt-test", values, "sonar-medium"),
    ).rejects.toThrow("Invalid prompt variable values");
    expect(findBrandById).not.toHaveBeenCalled();
    expect(saveExecution).not.toHaveBeenCalled();
  });

  it("rejects variable names not declared by the prompt definition", async () => {
    await expect(
      createService().executePrompt("tenant-test", "prompt-test", { topic: "SEO", unknown: "value" }, "sonar-medium"),
    ).rejects.toThrow("Unknown prompt variable(s): unknown");
    expect(findBrandById).not.toHaveBeenCalled();
    expect(saveExecution).not.toHaveBeenCalled();
  });

  it("rejects an undeclared variable during model comparison before any persistence", async () => {
    await expect(
      createService().executeComparison("tenant-test", "prompt-test", { topic: "SEO", unknown: "value" }, ["sonar-medium"]),
    ).rejects.toThrow("Unknown prompt variable(s): unknown");
    expect(findBrandById).not.toHaveBeenCalled();
    expect(saveExecution).not.toHaveBeenCalled();
  });
  it("rejects inactive or unsupported models before creating an execution", async () => {
    findBrandById.mockResolvedValue({
      id: "brand-test",
      organizationId: "tenant-test",
      name: "Example Brand",
      website: "https://example.test",
      audit: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: "test", updatedBy: "test", version: 1 },
    });

    await expect(
      createService().executePrompt("tenant-test", "prompt-test", { topic: "SEO" }, "sonar-medium"),
    ).rejects.toThrow("PROMPT_MODEL_UNAVAILABLE");

    expect(saveExecution).not.toHaveBeenCalled();
    expect(providerMocks.getProvider).not.toHaveBeenCalled();
  });

  it("resolves provider credentials before persisting a queued execution", async () => {
    findBrandById.mockResolvedValue({
      id: "brand-test",
      organizationId: "tenant-test",
      name: "Example Brand",
      website: "https://example.test",
      audit: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: "test", updatedBy: "test", version: 1 },
    });
    providerMocks.getProvider.mockImplementation(() => {
      throw new Error("AI_VISIBILITY_PROVIDER_UNAVAILABLE");
    });

    await expect(
      createService().executePrompt("tenant-test", "prompt-test", { topic: "SEO" }, "gemini-3.8-flash"),
    ).rejects.toThrow("AI_VISIBILITY_PROVIDER_UNAVAILABLE");

    expect(saveExecution).not.toHaveBeenCalled();
  });

  function createCitationDiscoveryHarness(
    discovery: ReturnType<typeof vi.fn>,
    providerResult: Record<string, unknown> = {},
  ) {
    const rows = new Map<string, PromptExecution>();
    const promptDefinition: PromptDefinition = {
      ...definition,
      organizationId: "tenant-test",
      brandId: "brand-test",
      locale: "en",
      competitors: [],
    };
    const saveExecutionMock = vi.fn(async (execution: PromptExecution) => {
      rows.set(execution.id, { ...execution });
      return execution;
    });
    const repository = {
      findDefinitionById: vi.fn().mockResolvedValue(promptDefinition),
      saveExecution: saveExecutionMock,
      findExecutionById: vi.fn(async (_organizationId: string, id: string) => rows.get(id) ?? null),
      savePosition: vi.fn(),
    } as unknown as PromptIntelligenceRepository;
    const brand: Brand = {
      id: "brand-test",
      organizationId: "tenant-test",
      name: "Example Brand",
      website: "https://example.com",
      audit: {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: "test",
        updatedBy: "test",
        version: 1,
      },
    };
    const brandRepository = {
      findById: vi.fn().mockResolvedValue(brand),
    } as unknown as BrandRepository;
    const citationService = {
      discoverCitationsFromExecution: discovery,
    } as unknown as CitationIntelligenceService;

    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockResolvedValue({
        status: "success",
        provider: "Google",
        model: "gemini-3.8-flash",
        version: "3.8",
        responseOrigin: "live",
        response: "No links here",
        latencyMs: 1,
        executedAt: new Date().toISOString(),
        ...providerResult,
      }),
    });

    return {
      service: new PromptIntelligenceService(
        repository,
        brandRepository,
        {} as CompetitorRepository,
        citationService,
      ),
      repository,
      citationService,
    };
  }

  it("runs citation discovery after successful execution persistence", async () => {
    const discovery = vi.fn().mockResolvedValue([]);
    const { service, repository, citationService } = createCitationDiscoveryHarness(discovery, { groundingSources: [{ url: "https://source.example/article", title: "Grounded source", excerpt: "Provider-grounded source excerpt." }] });

    const execution = await service.executePrompt(
      "tenant-test",
      "prompt-test",
      { topic: "SEO" },
      "gemini-3.8-flash",
    );

    expect(execution.status).toBe("succeeded");
    expect(citationService.discoverCitationsFromExecution).toHaveBeenCalledWith(
      "tenant-test",
      execution.id,
      [{ url: "https://source.example/article", title: "Grounded source", excerpt: "Provider-grounded source excerpt." }],
    );
    // Without an enclosing tenant transaction, citation discovery runs directly;
    // it must not open a second transaction just to perform optional analysis.
    expect(tenantContextMocks.runWithTenantContext).not.toHaveBeenCalled();
    expect(repository.saveExecution).toHaveBeenCalledTimes(3);
  });

  it("does not create citation evidence from URLs in free-form model text", async () => {
    const discovery = vi.fn().mockResolvedValue([]);
    const { service, citationService } = createCitationDiscoveryHarness(discovery, {
      response: "This answer mentions https://unverified.example/source but provides no grounding metadata.",
    });

    const execution = await service.executePrompt(
      "tenant-test",
      "prompt-test",
      { topic: "SEO" },
      "gemini-3.8-flash",
    );

    expect(execution.status).toBe("succeeded");
    expect(citationService.discoverCitationsFromExecution).not.toHaveBeenCalled();
  });

  it("passes the exact selected Gemini model to the provider adapter", async () => {
    const discovery = vi.fn().mockResolvedValue([]);
    const { service } = createCitationDiscoveryHarness(discovery, {
      model: "gemini-3.1-pro-preview",
    });

    await service.executePrompt(
      "tenant-test",
      "prompt-test",
      { topic: "SEO" },
      "gemini-3.1-pro-preview",
    );

    expect(providerMocks.getProvider).toHaveBeenCalledWith("gemini", "gemini-3.1-pro-preview");
  });

  it("preserves a provider-declared simulated response and skips citation evidence", async () => {
    const discovery = vi.fn().mockResolvedValue([]);
    const { service, repository } = createCitationDiscoveryHarness(discovery);
    providerMocks.getProvider.mockReturnValue({
      executePrompt: vi.fn().mockResolvedValue({
        status: "success",
        provider: "MockEngine",
        model: "sonar-medium",
        version: "1.0.0",
        responseOrigin: "simulated",
        response: "Synthetic result with https://secure-site.com",
        executedAt: new Date().toISOString(),
      }),
    });

    const execution = await service.executePrompt(
      "tenant-test", "prompt-test", { topic: "SEO" }, "gemini-3.8-flash",
    );

    expect(providerMocks.getProvider).toHaveBeenCalledWith("gemini", "gemini-3.8-flash");
    expect(execution).toMatchObject({
      provider: "MockEngine",
      model: "sonar-medium",
      modelVersion: "1.0.0",
      responseOrigin: "simulated",
      status: "succeeded",
    });
    expect(repository.saveExecution).toHaveBeenLastCalledWith(
      expect.objectContaining({ provider: "MockEngine", responseOrigin: "simulated" }),
    );
    expect(discovery).not.toHaveBeenCalled();
    expect(tenantContextMocks.runWithTenantContext).not.toHaveBeenCalled();
  });

  it("does not mark a successful execution failed when citation discovery fails", async () => {
    const discovery = vi.fn().mockRejectedValue(new Error("citation persistence unavailable"));
    const { service, citationService } = createCitationDiscoveryHarness(discovery, { groundingSources: [{ url: "https://source.example/article", title: "Grounded source", excerpt: "Provider-grounded source excerpt." }] });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const execution = await service.executePrompt(
        "tenant-test",
        "prompt-test",
        { topic: "SEO" },
        "gemini-3.8-flash",
      );

      expect(execution.status).toBe("succeeded");
      expect(citationService.discoverCitationsFromExecution).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("records the answering provider and skips citation discovery for simulated responses", async () => {
    const discovery = vi.fn().mockResolvedValue([]);
    const { service, repository } = createCitationDiscoveryHarness(discovery, {
      provider: "MockEngine",
      model: "sonar-medium",
      version: "1.0.0",
      response: "Learn more at https://secure-site.com.",
      // A provider's explicit simulator marker wins over inconsistent origin metadata.
      responseOrigin: "live",
      simulated: true,
    });

    // The test provider deliberately returns simulated data; the service must preserve that provenance.
    const execution = await service.executePrompt(
      "tenant-test",
      "prompt-test",
      { topic: "SEO" },
      "gemini-3.8-flash",
    );

    expect(execution.status).toBe("succeeded");
    expect(execution).toMatchObject({
      provider: "MockEngine",
      model: "sonar-medium",
      modelVersion: "1.0.0",
      responseOrigin: "simulated",
    });
    expect(await repository.findExecutionById("tenant-test", execution.id)).toMatchObject({
      provider: "MockEngine",
      responseOrigin: "simulated",
    });
    expect(discovery).not.toHaveBeenCalled();
  });

  describe("inside an active tenant transaction", () => {
    function withActiveTransaction() {
      const dbClient = { query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }) };
      const context = vi.spyOn(TenantContextManager, "getContext").mockReturnValue({
        tenantId: "tenant-test",
        userId: "user-test",
        requestId: "request-test",
        executionMode: "tenant",
        dbClient,
      });
      return { context };
    }

    it("runs citation discovery in a savepoint that is released on success", async () => {
      const { context } = withActiveTransaction();
      try {
        const discovery = vi.fn().mockResolvedValue([]);
        const { service } = createCitationDiscoveryHarness(discovery, { groundingSources: [{ url: "https://source.example/article", title: "Grounded source", excerpt: "Provider-grounded source excerpt." }] });
        const execution = await service.executePrompt("tenant-test", "prompt-test", { topic: "SEO" }, "gemini-3.8-flash");

        expect(execution.status).toBe("succeeded");
        expect(discovery).toHaveBeenCalledOnce();
        expect(tenantContextMocks.runWithTenantContext).toHaveBeenCalledOnce();
        expect(tenantContextMocks.runWithTenantContext).toHaveBeenCalledWith(
          "tenant-test",
          "user-test",
          "request-test",
          expect.any(Function),
          { requireNewSavepoint: true },
        );
      } finally {
        context.mockRestore();
      }
    });

    it("keeps the execution successful when citation discovery fails inside an isolated tenant savepoint", async () => {
      const { context } = withActiveTransaction();
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        const discovery = vi.fn().mockRejectedValue(new Error("statement timeout"));
        const { service } = createCitationDiscoveryHarness(discovery, { groundingSources: [{ url: "https://source.example/article", title: "Grounded source", excerpt: "Provider-grounded source excerpt." }] });
        const execution = await service.executePrompt("tenant-test", "prompt-test", { topic: "SEO" }, "gemini-3.8-flash");

        expect(execution.status).toBe("succeeded");
        expect(tenantContextMocks.runWithTenantContext).toHaveBeenCalledOnce();
        expect(tenantContextMocks.runWithTenantContext).toHaveBeenCalledWith(
          "tenant-test",
          "user-test",
          "request-test",
          expect.any(Function),
          { requireNewSavepoint: true },
        );
        expect(log).toHaveBeenCalled();
      } finally {
        log.mockRestore();
        context.mockRestore();
      }
    });
  });

});
