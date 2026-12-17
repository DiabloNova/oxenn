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
import type { Brand } from "@/features/ai-intelligence/domain/types";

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

  const saveAudit = vi.fn(async (audit: unknown) => audit);
  const savePrompt = vi.fn(async (prompt: unknown) => prompt);

  beforeEach(() => {
    vi.clearAllMocks();
    saveAudit.mockImplementation(async (audit: unknown) => audit);
    savePrompt.mockImplementation(async (prompt: unknown) => prompt);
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
