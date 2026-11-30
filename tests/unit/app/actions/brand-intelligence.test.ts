import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  requireMembership: vi.fn(),
  runWithTenantContext: vi.fn(),
  getBrandProfile: vi.fn(),
  findBrandById: vi.fn(),
  calculateMetrics: vi.fn(),
  detectAlerts: vi.fn(),
  findAssociations: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/services/auth/authorization", () => ({
  AuthorizationError: class extends Error {
    constructor(_status: number, message: string) { super(message); }
  },
  requireWorkspaceMembership: mocks.requireMembership,
}));
vi.mock("@/services/auth/error-mapping", () => ({
  mapErrorToResult: (error: unknown) => ({
    success: false,
    error: error instanceof Error ? error.message : "Unexpected error",
  }),
}));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: { runWithTenantContext: mocks.runWithTenantContext },
}));
vi.mock("@/app/actions/brand-profile", () => ({
  getBrandProfileAction: mocks.getBrandProfile,
}));
vi.mock("@/features/ai-intelligence/services/brand-intelligence-service", () => ({
  BrandIntelligenceService: class {
    calculateAIBrandAuthority = mocks.calculateMetrics;
    detectBrandAlertSignals = mocks.detectAlerts;
  },
}));
vi.mock("@/features/ai-intelligence/repositories", () => ({
  BrandRepository: class {
    findById = mocks.findBrandById;
  },
  BrandIntelligenceRepository: class {
    findAssociationsByBrandId = mocks.findAssociations;
  },
}));

import { getBrandIntelligenceOverviewAction } from "@/app/actions/brand-intelligence";

const brand = {
  id: "brand-1",
  organizationId: "workspace-1",
  name: "Acme",
  website: "https://acme.example",
};

describe("Brand Intelligence profile gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSession.mockResolvedValue({ user: { id: "user-1", workspaceId: "workspace-1" } });
    mocks.requireMembership.mockResolvedValue(undefined);
    mocks.runWithTenantContext.mockImplementation(async (...args: unknown[]) => {
      const callback = args[args.length - 1] as () => Promise<unknown>;
      return callback();
    });
    mocks.findBrandById.mockResolvedValue(brand);
    mocks.calculateMetrics.mockResolvedValue({ overallAuthorityScore: null, measurementStatus: "insufficient-data" });
    mocks.detectAlerts.mockResolvedValue([]);
    mocks.findAssociations.mockResolvedValue([]);
  });

  it("does not create or calculate a fallback Brand when the profile is empty", async () => {
    mocks.getBrandProfile.mockResolvedValue({
      success: true,
      status: "empty",
      canEdit: true,
      brands: [],
    });

    const result = await getBrandIntelligenceOverviewAction();

    expect(result).toMatchObject({
      success: true,
      result: { status: "brand-profile-required", brands: [] },
    });
    expect(mocks.runWithTenantContext).not.toHaveBeenCalled();
    expect(mocks.findBrandById).not.toHaveBeenCalled();
    expect(mocks.calculateMetrics).not.toHaveBeenCalled();
    expect(mocks.findAssociations).not.toHaveBeenCalled();
  });

  it("requires explicit selection when the Workspace contains multiple Brands", async () => {
    mocks.getBrandProfile.mockResolvedValue({
      success: true,
      status: "brand-selection-required",
      canEdit: true,
      brands: [
        { id: "brand-1", name: "Acme", version: 1 },
        { id: "brand-2", name: "Other", version: 1 },
      ],
    });

    const result = await getBrandIntelligenceOverviewAction();

    expect(result).toMatchObject({
      success: true,
      result: { status: "brand-selection-required" },
    });
    expect(mocks.findBrandById).not.toHaveBeenCalled();
    expect(mocks.calculateMetrics).not.toHaveBeenCalled();
  });

  it("does not analyze a legacy or unreviewed identity profile", async () => {
    mocks.getBrandProfile.mockResolvedValue({
      success: true,
      status: "ready",
      canEdit: true,
      brands: [{ id: "brand-1", name: "Acme", version: 1 }],
      profile: {
        id: "brand-1",
        version: 1,
        sourceStatus: "legacy",
        reviewedSections: [],
        values: { brandName: "Acme", website: "https://acme.example" },
      },
    });

    const result = await getBrandIntelligenceOverviewAction("brand-1");

    expect(result).toMatchObject({
      success: true,
      result: { status: "brand-review-required" },
    });
    expect(mocks.findBrandById).not.toHaveBeenCalled();
    expect(mocks.calculateMetrics).not.toHaveBeenCalled();
  });

  it("loads the exact selected Brand and excludes the old synthetic association placeholders", async () => {
    mocks.getBrandProfile.mockResolvedValue({
      success: true,
      status: "ready",
      canEdit: true,
      brands: [{ id: "brand-1", name: "Acme", version: 2 }],
      profile: {
        id: "brand-1",
        version: 2,
        sourceStatus: "structured",
        reviewedSections: ["identity"],
        values: { brandName: "Acme", website: "https://acme.example" },
      },
    });
    mocks.findAssociations.mockResolvedValue([
      { id: "legacy", supportingContext: "رشا گستر راهکارهای جامعی در سئو معنایی ارائه می‌دهد." },
      { id: "real", supportingContext: "Acme is referenced with semantic search." },
    ]);

    const result = await getBrandIntelligenceOverviewAction("brand-1");

    expect(mocks.getBrandProfile).toHaveBeenCalledWith("brand-1");
    expect(mocks.findBrandById).toHaveBeenCalledWith("workspace-1", "brand-1");
    expect(mocks.calculateMetrics).toHaveBeenCalledWith("workspace-1", "brand-1");
    expect(result).toMatchObject({
      success: true,
      result: {
        status: "ready",
        brand: { id: "brand-1" },
        associations: [{ id: "real" }],
      },
    });
  });
});
