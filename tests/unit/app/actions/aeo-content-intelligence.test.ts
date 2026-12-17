import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireWorkspaceSession: vi.fn(),
  findWebsite: vi.fn(),
  findByWebsiteId: vi.fn(),
  findAnalysisByPageId: vi.fn(),
  savePage: vi.fn(),
  executeAnalysis: vi.fn(),
  detectSignals: vi.fn(),
}));

vi.mock("@/services/auth/authorization", () => ({
  requireWorkspaceSession: mocks.requireWorkspaceSession,
}));

vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: async (
      _tenantId: string,
      _userId: string,
      _requestId: string,
      callback: () => Promise<unknown>,
    ) => callback(),
  },
}));

vi.mock("@/features/ai-intelligence/repositories", () => ({
  AeoContentIntelligenceRepository: class {
    findAnalysisByPageId = mocks.findAnalysisByPageId;
  },
  PageRepository: class {
    findByWebsiteId = mocks.findByWebsiteId;
    save = mocks.savePage;
  },
  WebsiteRepository: class {
    findByOrganizationId = mocks.findWebsite;
  },
}));

vi.mock("@/features/ai-intelligence/services/aeo-content-intelligence-service", () => ({
  AeoContentIntelligenceService: class {
    executeAnalysis = mocks.executeAnalysis;
    detectAeoAlertSignals = mocks.detectSignals;
  },
}));

import { getAeoContentDashboardDataAction } from "@/app/actions/aeo-content-intelligence";

describe("AEO dashboard read behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireWorkspaceSession.mockResolvedValue({
      user: { workspaceId: "tenant-test", id: "user-test" },
    });
    mocks.findWebsite.mockResolvedValue({
      id: "website-test",
      normalizedUrl: "https://example.test",
      audit: { deletedAt: undefined },
    });
    mocks.findByWebsiteId.mockResolvedValue({ data: [], totalCount: 0, limit: 50, offset: 0 });
    mocks.findAnalysisByPageId.mockResolvedValue(null);
    mocks.detectSignals.mockResolvedValue([]);
  });

  it("does not seed demo pages or execute an analysis when no crawled pages exist", async () => {
    const response = await getAeoContentDashboardDataAction();

    expect(response.success).toBe(true);
    if (!response.success || !("result" in response)) {
      throw new Error("Expected a successful empty AEO dashboard result.");
    }

    expect(response.result.pages).toEqual([]);
    expect(response.result.analyses).toEqual([]);
    expect(mocks.savePage).not.toHaveBeenCalled();
    expect(mocks.executeAnalysis).not.toHaveBeenCalled();
  });
});
