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

  it("fails closed when the Workspace has more than one active Website", async () => {
    mocks.query.mockImplementation(async (sql: string) => sql.includes("FROM websites")
      ? {
          rows: [
            { id: "website-1", domain: "oxenn.example", normalized_url: "https://oxenn.example" },
            { id: "website-2", domain: "other.example", normalized_url: "https://other.example" },
          ],
        }
      : { rows: [] });

    const result = await saveBrandProfileAction(validSaveInput);

    expect(result).toMatchObject({ success: false, code: "WEBSITE_AMBIGUOUS" });
    expect(mocks.findByOrganizationId).not.toHaveBeenCalled();
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).startsWith("UPDATE brands"))).toBe(false);
  });

  it("rejects a stale profile version without issuing an UPDATE", async () => {
    const brandId = "00000000-0000-4000-8000-000000000001";
    mocks.query.mockImplementation(async (sql: string) => sql.includes("FROM websites")
      ? {
          rows: [{
            id: "website-1",
            domain: "oxenn.example",
            normalized_url: "https://oxenn.example",
          }],
        }
      : { rows: [] });
    mocks.findByOrganizationId.mockResolvedValue({
      data: [{
        id: brandId,
        organizationId: "workspace-1",
        name: "Oxenn",
        website: "https://oxenn.example",
        audit: { version: 5 },
      }],
    });

    const result = await saveBrandProfileAction({
      ...validSaveInput,
      brandId,
      expectedVersion: 4,
    });

    expect(result).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
      currentVersion: 5,
    });
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).startsWith("UPDATE brands"))).toBe(false);
  });

  it("loads the sole Brand from the authenticated Workspace without accepting a client-selected Brand", async () => {
    mocks.requireRole.mockResolvedValue("viewer");
    mocks.query.mockResolvedValue({
      rows: [{ id: "website-1", domain: "oxenn.example", normalized_url: "https://oxenn.example" }],
    });
    mocks.findByOrganizationId.mockResolvedValue({
      data: [{
        id: "00000000-0000-4000-8000-000000000001",
        organizationId: "workspace-1",
        name: "Oxenn",
        website: "https://oxenn.example",
        audit: { version: 3 },
      }],
    });

    const result = await getBrandProfileAction();

    expect(mocks.findByOrganizationId).toHaveBeenCalledWith("workspace-1", { limit: 100, offset: 0 });
    expect(result).toMatchObject({ success: true, status: "ready", profile: { id: "00000000-0000-4000-8000-000000000001" } });
  });

  it("fails closed when legacy data contains multiple Brand records", async () => {
    mocks.query.mockResolvedValue({
      rows: [{ id: "website-1", domain: "oxenn.example", normalized_url: "https://oxenn.example" }],
    });
    mocks.findByOrganizationId.mockResolvedValue({
      data: [
        { id: "brand-1", organizationId: "workspace-1", name: "Oxenn", website: "https://oxenn.example", audit: { version: 1 } },
        { id: "brand-2", organizationId: "workspace-1", name: "Other", website: "https://oxenn.example", audit: { version: 1 } },
      ],
    });

    const result = await getBrandProfileAction();

    expect(result).toMatchObject({ success: true, status: "brand-data-inconsistent", canEdit: false });
  });

  it("does not update one arbitrary Brand when duplicate legacy rows exist", async () => {
    mocks.query.mockImplementation(async (sql: string) => sql.includes("FROM websites")
      ? { rows: [{ id: "website-1", domain: "oxenn.example", normalized_url: "https://oxenn.example" }] }
      : { rows: [] });
    mocks.findByOrganizationId.mockResolvedValue({
      data: [
        { id: "brand-1", organizationId: "workspace-1", name: "Oxenn", website: "https://oxenn.example", audit: { version: 1 } },
        { id: "brand-2", organizationId: "workspace-1", name: "Other", website: "https://oxenn.example", audit: { version: 1 } },
      ],
    });

    const result = await saveBrandProfileAction({ ...validSaveInput, brandId: "brand-1", expectedVersion: 1 });

    expect(result).toMatchObject({ success: false, code: "BRAND_DATA_INCONSISTENT" });
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).startsWith("UPDATE brands"))).toBe(false);
  });

});
