import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  requireRole: vi.fn(),
  runWithTenantContext: vi.fn(),
  getDbClient: vi.fn(),
  query: vi.fn(),
  findByOrganizationId: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({
  requireSession: mocks.requireSession,
}));
vi.mock("@/services/auth/authorization", () => ({
  requireRole: mocks.requireRole,
}));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: mocks.runWithTenantContext,
    getDbClient: mocks.getDbClient,
  },
}));
vi.mock("@/features/ai-intelligence/repositories", () => ({
  BrandRepository: class {
    findByOrganizationId = mocks.findByOrganizationId;
  },
}));

import { getBrandProfileAction, saveBrandProfileAction } from "@/app/actions/brand-profile";

const session = {
  user: { id: "user-1", role: "workspace_admin", workspaceId: "workspace-1" },
};

const validSaveInput = {
  brandId: null,
  expectedVersion: null,
  values: {
    brandName: "Oxenn",
    aliases: [],
    industry: "Software",
    originCountry: "Ireland",
    marketScope: "global" as const,
    targetMarkets: "Iran",
    primaryLanguage: "fa",
    additionalLanguages: "en",
    offerName: "",
    offerType: "" as const,
    offerDescription: "",
    valueProposition: "",
    differentiators: "",
    customerGroups: "",
    customerNeeds: "",
    purchaseCriteria: "",
    competitors: "",
    competitorUrls: "",
    brandTone: "",
    brandVoice: "",
    keyMessages: "",
    wordsToUse: "",
    wordsToAvoid: "",
    supportingEvidence: "",
    informationGaps: "",
  },
  reviewedSections: ["identity"] as ("identity")[],
};

describe("Brand Profile server-action boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSession.mockResolvedValue(session);
    mocks.requireRole.mockResolvedValue("workspace_admin");
    mocks.runWithTenantContext.mockImplementation(async (...args: unknown[]) => {
      const callback = args[args.length - 1] as () => Promise<unknown>;
      return callback();
    });
    mocks.getDbClient.mockReturnValue({ query: mocks.query });
    mocks.query.mockResolvedValue({ rows: [] });
    mocks.findByOrganizationId.mockResolvedValue({ data: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not enter tenant database work when the administrator role check fails", async () => {
    mocks.requireRole.mockRejectedValue(new Error("Workspace administrator required"));

    const result = await saveBrandProfileAction(validSaveInput);

    expect(mocks.requireRole).toHaveBeenCalledWith("workspace_admin", "workspace-1");
    expect(mocks.runWithTenantContext).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: false, code: "SAVE_FAILED" });
  });

  it("fails closed when the Workspace has no active Website", async () => {
    const result = await saveBrandProfileAction(validSaveInput);

    expect(mocks.runWithTenantContext).toHaveBeenCalledOnce();
    expect(mocks.query).toHaveBeenCalled();
    expect(mocks.findByOrganizationId).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: false, code: "WEBSITE_REQUIRED" });
  });

  it("scopes explicit Brand lookup to the authenticated Workspace", async () => {
    mocks.requireRole.mockResolvedValue("viewer");
    mocks.query.mockResolvedValue({
      rows: [{
        id: "website-1",
        domain: "oxenn.example",
        normalized_url: "https://oxenn.example",
      }],
    });

    const result = await getBrandProfileAction("brand-from-another-workspace");

    expect(mocks.findByOrganizationId).toHaveBeenCalledWith(
      "workspace-1",
      { limit: 100, offset: 0 },
    );
    expect(result).toMatchObject({
      success: false,
      code: "BRAND_NOT_FOUND",
    });
  });
});
