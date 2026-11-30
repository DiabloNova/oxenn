import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  requireWorkspaceMembership: vi.fn(),
  runWithTenantContext: vi.fn(),
  findByOrganizationId: vi.fn(),
  findById: vi.fn(),
  saveBrand: vi.fn(),
  findAssociationsByBrandId: vi.fn(),
  saveAssociation: vi.fn(),
  calculateAIBrandAuthority: vi.fn(),
  detectBrandAlertSignals: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({
  requireSession: mocks.requireSession,
}));

vi.mock("@/services/auth/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {
    constructor(_status: number, message: string) {
      super(message);
      this.name = "AuthorizationError";
    }
  },
  requireWorkspaceMembership: mocks.requireWorkspaceMembership,
}));

vi.mock("@/services/auth/error-mapping", () => ({
  mapErrorToResult: (error: unknown) => ({
    success: false,
    error: error instanceof Error ? error.message : "InternalServerError",
  }),
}));

vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: mocks.runWithTenantContext,
  },
}));

vi.mock("@/features/ai-intelligence/repositories", () => ({
  BrandRepository: class {
    findByOrganizationId = mocks.findByOrganizationId;
    findById = mocks.findById;
    save = mocks.saveBrand;
  },
  BrandIntelligenceRepository: class {
    findAssociationsByBrandId = mocks.findAssociationsByBrandId;
    saveAssociation = mocks.saveAssociation;
  },
}));

vi.mock("@/features/ai-intelligence/services/brand-intelligence-service", () => ({
  BrandIntelligenceService: class {
    calculateAIBrandAuthority = mocks.calculateAIBrandAuthority;
    detectBrandAlertSignals = mocks.detectBrandAlertSignals;
  },
}));

import { getBrandIntelligenceOverviewAction } from "@/app/actions/brand-intelligence";

const workspace = { id: "workspace-1", userId: "user-1" };
const brand = {
  id: "brand-1",
  organizationId: workspace.id,
  name: "Oxenn",
  website: "https://oxenn.example",
  aliases: ["Oxenn Labs"],
  audit: {
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
    createdBy: workspace.userId,
    updatedBy: workspace.userId,
    version: 1,
  },
};

function brandList(data: (typeof brand)[], totalCount = data.length) {
  return { data, totalCount, limit: 500, offset: 0 };
}

describe("getBrandIntelligenceOverviewAction Brand resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSession.mockResolvedValue({ user: { id: workspace.userId, workspaceId: workspace.id } });
    mocks.requireWorkspaceMembership.mockResolvedValue(undefined);
    mocks.runWithTenantContext.mockImplementation(
      async (_tenantId: string, _userId: string, _requestId: string, callback: () => Promise<unknown>) => callback(),
    );
    mocks.findByOrganizationId.mockResolvedValue(brandList([brand]));
    mocks.findById.mockResolvedValue(brand);
    mocks.findAssociationsByBrandId.mockResolvedValue([]);
    mocks.calculateAIBrandAuthority.mockResolvedValue({
      overallAuthorityScore: 0,
      mentionCoverage: 0,
      modelCoverage: 0,
      recommendationPresenceScore: 0,
      positiveContextRatio: 0,
      citationSupportScore: 0,
      associationStrength: 0,
    });
    mocks.detectBrandAlertSignals.mockResolvedValue([]);
  });

  it("does not create a demo Brand or seed associations when the Workspace has no Brand", async () => {
    mocks.findByOrganizationId.mockResolvedValue(brandList([]));

    const result = await getBrandIntelligenceOverviewAction();

    expect(result).toMatchObject({
      success: false,
      error: "BrandProfileRequired",
      details: {
        code: "BRAND_PROFILE_REQUIRED",
      },
    });
    expect(mocks.saveBrand).not.toHaveBeenCalled();
    expect(mocks.saveAssociation).not.toHaveBeenCalled();
    expect(mocks.calculateAIBrandAuthority).not.toHaveBeenCalled();
    expect(mocks.detectBrandAlertSignals).not.toHaveBeenCalled();
  });

  it("requires an explicit Brand selection when the Workspace contains multiple Brands", async () => {
    const secondBrand = { ...brand, id: "brand-2", name: "Oxenn Labs" };
    mocks.findByOrganizationId.mockResolvedValue(brandList([brand, secondBrand]));

    const result = await getBrandIntelligenceOverviewAction();

    expect(result).toMatchObject({
      success: false,
      error: "BrandSelectionRequired",
      details: {
        code: "BRAND_SELECTION_REQUIRED",
        brands: [
          { id: "brand-1", name: "Oxenn" },
          { id: "brand-2", name: "Oxenn Labs" },
        ],
      },
    });
    expect(mocks.calculateAIBrandAuthority).not.toHaveBeenCalled();
  });

  it("uses the selected Brand only after resolving it inside the active Workspace", async () => {
    const selectedBrand = { ...brand, id: "brand-2", name: "Oxenn Labs" };
    mocks.findById.mockResolvedValue(selectedBrand);
    mocks.findAssociationsByBrandId.mockResolvedValue([{ id: "association-1", brandId: selectedBrand.id }]);

    const result = await getBrandIntelligenceOverviewAction(selectedBrand.id);

    expect(mocks.findById).toHaveBeenCalledWith(workspace.id, selectedBrand.id);
    expect(mocks.calculateAIBrandAuthority).toHaveBeenCalledWith(workspace.id, selectedBrand.id);
    expect(mocks.findAssociationsByBrandId).toHaveBeenCalledWith(workspace.id, selectedBrand.id);
    expect(result).toMatchObject({
      success: true,
      result: {
        brand: { id: "brand-2", name: "Oxenn Labs" },
        associations: [{ id: "association-1", brandId: "brand-2" }],
      },
    });
    expect(mocks.saveBrand).not.toHaveBeenCalled();
    expect(mocks.saveAssociation).not.toHaveBeenCalled();
  });

  it("fails closed when a selected Brand does not belong to the active Workspace", async () => {
    mocks.findById.mockResolvedValue(null);

    const result = await getBrandIntelligenceOverviewAction("brand-from-another-workspace");

    expect(result).toMatchObject({
      success: false,
      error: "BrandNotFound",
      details: {
        code: "BRAND_NOT_FOUND",
      },
    });
    expect(mocks.calculateAIBrandAuthority).not.toHaveBeenCalled();
    expect(mocks.findAssociationsByBrandId).not.toHaveBeenCalled();
  });

  it("preserves the existing no-selection behavior when exactly one Brand exists", async () => {
    const result = await getBrandIntelligenceOverviewAction();

    expect(result).toMatchObject({
      success: true,
      result: {
        brand: { id: "brand-1", name: "Oxenn" },
        associations: [],
        alerts: [],
      },
    });
    expect(mocks.calculateAIBrandAuthority).toHaveBeenCalledWith(workspace.id, brand.id);
  });
});
