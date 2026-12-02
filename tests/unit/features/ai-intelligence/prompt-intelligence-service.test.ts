import { beforeEach, describe, expect, it, vi } from "vitest";
const providerMocks = vi.hoisted(() => ({ getProvider: vi.fn() }));
vi.mock("@/services/ai/ai-visibility-provider", () => ({ AIVisibilityProviderRegistry: { getProvider: providerMocks.getProvider } }));
import { PromptIntelligenceService } from "@/features/ai-intelligence/services/prompt-intelligence-service";
import type { PromptIntelligenceRepository, BrandRepository, CompetitorRepository } from "@/features/ai-intelligence/repositories";
import type { PromptDefinition, Brand } from "@/features/ai-intelligence/domain/types";
import type { CitationIntelligenceService } from "@/features/ai-intelligence/services/citation-intelligence-service";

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
  it("runs citation discovery after successful execution persistence", async () => {
    const rows = new Map<string, any>();
    const def = { ...definition, organizationId: "tenant-test", brandId: "brand-test", locale: "en", competitors: [] } as PromptDefinition;
    const repo = { findDefinitionById: vi.fn().mockResolvedValue(def), saveExecution: vi.fn(async (x:any)=>{rows.set(x.id,{...x});return x;}), findExecutionById: vi.fn(async(_t:string,id:string)=>rows.get(id)||null), savePosition: vi.fn() } as unknown as PromptIntelligenceRepository;
    const brand:Brand={id:"brand-test",organizationId:"tenant-test",name:"Example Brand",website:"https://example.com",audit:{createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),createdBy:"test",updatedBy:"test",version:1}};
    const brandRepo={findById:vi.fn().mockResolvedValue(brand)} as unknown as BrandRepository;
    const citation={discoverCitationsFromExecution:vi.fn().mockResolvedValue([])} as unknown as CitationIntelligenceService;
    providerMocks.getProvider.mockReturnValue({executePrompt:vi.fn().mockResolvedValue({status:"success",response:"No links here",latencyMs:1,executedAt:new Date().toISOString()})});
    const service=new PromptIntelligenceService(repo,brandRepo,{} as CompetitorRepository,citation);
    const execution=await service.executePrompt("tenant-test","prompt-test",{topic:"SEO"},"sonar-medium");
    expect(execution.status).toBe("succeeded"); expect(citation.discoverCitationsFromExecution).toHaveBeenCalledWith("tenant-test",execution.id); expect(repo.saveExecution).toHaveBeenCalledTimes(3);
  });

  it("does not mark a successful execution failed when citation discovery fails", async () => {
    const rows=new Map<string,any>(); const def={...definition,organizationId:"tenant-test",brandId:"brand-test",locale:"en",competitors:[]} as PromptDefinition;
    const repo={findDefinitionById:vi.fn().mockResolvedValue(def),saveExecution:vi.fn(async(x:any)=>{rows.set(x.id,{...x});return x;}),findExecutionById:vi.fn(async(_t:string,id:string)=>rows.get(id)||null),savePosition:vi.fn()} as unknown as PromptIntelligenceRepository;
    const brand:Brand={id:"brand-test",organizationId:"tenant-test",name:"Example Brand",website:"https://example.com",audit:{createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),createdBy:"test",updatedBy:"test",version:1}};
    const brandRepo={findById:vi.fn().mockResolvedValue(brand)} as unknown as BrandRepository;
    const citation={discoverCitationsFromExecution:vi.fn().mockRejectedValue(new Error("citation persistence unavailable"))} as unknown as CitationIntelligenceService;
    providerMocks.getProvider.mockReturnValue({executePrompt:vi.fn().mockResolvedValue({status:"success",response:"No links here",latencyMs:1,executedAt:new Date().toISOString()})});
    const log=vi.spyOn(console,"error").mockImplementation(()=>undefined);
    try { const service=new PromptIntelligenceService(repo,brandRepo,{} as CompetitorRepository,citation); const execution=await service.executePrompt("tenant-test","prompt-test",{topic:"SEO"},"sonar-medium"); expect(execution.status).toBe("succeeded"); expect(citation.discoverCitationsFromExecution).toHaveBeenCalledOnce(); expect(log).toHaveBeenCalled(); } finally { log.mockRestore(); }
  });

});
