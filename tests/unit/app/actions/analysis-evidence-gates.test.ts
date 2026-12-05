import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireWorkspaceSessionMock,
  websiteFindByOrganizationIdMock,
  runWithTenantContextMock,
} = vi.hoisted(() => ({
  requireWorkspaceSessionMock: vi.fn(),
  websiteFindByOrganizationIdMock: vi.fn(),
  runWithTenantContextMock: vi.fn(),
}));

vi.mock("@/services/auth/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/services/auth/authorization")>(
    "@/services/auth/authorization",
  );

  return {
    ...actual,
    requireWorkspaceSession: requireWorkspaceSessionMock,
  };
});

vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: runWithTenantContextMock,
  },
}));

vi.mock("@/features/ai-intelligence/repositories", () => ({
  WebsiteRepository: vi.fn(function WebsiteRepositoryMock() {
    return {
      findByOrganizationId: websiteFindByOrganizationIdMock,
    };
  }),
}));

import { getTechnicalSeoDashboardAction } from "@/app/actions/technical-seo";
import { getSiteArchitectureAction } from "@/app/actions/site-architecture";

const activeWebsite = {
  id: "website-test",
  organizationId: "workspace-test",
  domain: "example.com",
  normalizedUrl: "https://example.com",
  audit: {
    deletedAt: null,
  },
};

describe("analysis actions require real crawl evidence", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    requireWorkspaceSessionMock.mockResolvedValue({
      user: {
        id: "user-test",
        workspaceId: "workspace-test",
        role: "workspace_admin",
      },
    });

    websiteFindByOrganizationIdMock.mockResolvedValue(activeWebsite);

    runWithTenantContextMock.mockImplementation(
      async (
        _tenantId: string,
        _userId: string,
        _requestId: string,
        operation: () => Promise<unknown>,
      ) => operation(),
    );
  });

  it("returns an explicit unavailable Technical SEO state for the registered Website", async () => {
    const result = await getTechnicalSeoDashboardAction();

    expect(result).toEqual({
      success: true,
      result: {
        status: "unavailable",
        reason: "real_website_crawl_required",
        pages: [],
        findings: [],
        recommendations: [],
      },
    });
    expect(requireWorkspaceSessionMock).toHaveBeenCalledTimes(1);
    expect(runWithTenantContextMock).toHaveBeenCalledTimes(1);
    expect(websiteFindByOrganizationIdMock).toHaveBeenCalledWith(
      "workspace-test",
      true,
    );
  });

  it("returns unavailable Site Architecture without fabricating a crawl graph", async () => {
    const result = await getSiteArchitectureAction("https://www.example.com/path");

    expect(result).toEqual({
      success: true,
      result: {
        status: "unavailable",
        reason: "real_website_crawl_required",
        findings: [],
        crawlDepths: [],
        orphanCandidates: [],
        metrics: {
          totalPagesAnalyzed: 0,
          totalInternalLinks: 0,
          maxCrawlDepth: 0,
          avgCrawlDepth: 0,
          orphanPageCount: 0,
          deepPagesCount: 0,
        },
      },
    });
    expect(websiteFindByOrganizationIdMock).toHaveBeenCalledWith(
      "workspace-test",
      true,
    );
  });

  it("does not mistake a Workspace without a Website for a completed audit", async () => {
    websiteFindByOrganizationIdMock.mockResolvedValueOnce(null);

    const result = await getTechnicalSeoDashboardAction();

    expect(result).toMatchObject({
      success: true,
      result: {
        status: "unavailable",
        reason: "registered_website_required",
        pages: [],
        findings: [],
        recommendations: [],
      },
    });
  });

  it("preserves the permanent Website slot when the Website is soft-deleted", async () => {
    websiteFindByOrganizationIdMock.mockResolvedValueOnce({
      ...activeWebsite,
      audit: { deletedAt: "2026-12-01T00:00:00.000Z" },
    });

    const result = await getSiteArchitectureAction();

    expect(result).toMatchObject({
      success: true,
      result: {
        status: "unavailable",
        reason: "website_requires_restoration",
      },
    });
    expect(websiteFindByOrganizationIdMock).toHaveBeenCalledWith(
      "workspace-test",
      true,
    );
  });

  it("rejects malformed requested Website domains as client input errors", async () => {
    const result = await getSiteArchitectureAction("not a valid domain");

    expect(result).toMatchObject({
      success: false,
      error: "BadRequest",
      details: {
        field: "websiteDomain",
        reason: "invalid_domain",
      },
    });
  });

  it("rejects a requested domain that does not belong to the Workspace Website", async () => {
    const result = await getSiteArchitectureAction("other.example");

    expect(result).toMatchObject({
      success: false,
      error: "Forbidden",
      details: {
        field: "websiteDomain",
        reason: "workspace_website_mismatch",
      },
    });
  });

  it("does not return analysis data when Workspace authorization fails", async () => {
    requireWorkspaceSessionMock.mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), { name: "AuthorizationError" }),
    );

    const result = await getTechnicalSeoDashboardAction();

    expect(result).toEqual({
      success: false,
      error: "Forbidden",
    });
    expect(runWithTenantContextMock).not.toHaveBeenCalled();
  });

  it("does not return Site Architecture data when Workspace authorization fails", async () => {
    requireWorkspaceSessionMock.mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), { name: "AuthorizationError" }),
    );

    const result = await getSiteArchitectureAction();

    expect(result).toEqual({
      success: false,
      error: "Forbidden",
    });
    expect(runWithTenantContextMock).not.toHaveBeenCalled();
  });
});
