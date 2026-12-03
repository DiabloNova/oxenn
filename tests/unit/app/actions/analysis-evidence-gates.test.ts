import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireWorkspaceSessionMock } = vi.hoisted(() => ({
  requireWorkspaceSessionMock: vi.fn(),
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

import { getTechnicalSeoDashboardAction } from "@/app/actions/technical-seo";
import { getSiteArchitectureAction } from "@/app/actions/site-architecture";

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
  });

  it("returns an explicit unavailable Technical SEO state without mock pages or findings", async () => {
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
  });

  it("returns an explicit unavailable Site Architecture state without a fabricated graph", async () => {
    const result = await getSiteArchitectureAction("untrusted-example.invalid");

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
    expect(requireWorkspaceSessionMock).toHaveBeenCalledTimes(1);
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
  });
});
