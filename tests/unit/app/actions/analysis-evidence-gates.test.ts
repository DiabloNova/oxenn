import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireSessionMock, requireWorkspaceMembershipMock } = vi.hoisted(() => ({
  requireSessionMock: vi.fn(),
  requireWorkspaceMembershipMock: vi.fn()
}));

vi.mock("@/services/auth/session", () => ({
  requireSession: requireSessionMock
}));

vi.mock("@/services/auth/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/services/auth/authorization")>(
    "@/services/auth/authorization"
  );
  return {
    ...actual,
    requireWorkspaceMembership: requireWorkspaceMembershipMock
  };
});

import { getTechnicalSeoDashboardAction } from "@/app/actions/technical-seo";
import { getSiteArchitectureAction } from "@/app/actions/site-architecture";

describe("analysis actions require real crawl evidence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireSessionMock.mockResolvedValue({
      user: { id: "user-test", workspaceId: "workspace-test" }
    });
    requireWorkspaceMembershipMock.mockResolvedValue(true);
  });

  it("returns an explicit unavailable Technical SEO state without seeded findings", async () => {
    const result = await getTechnicalSeoDashboardAction();

    expect(result).toEqual({
      success: true,
      result: {
        status: "unavailable",
        reason: "real_website_crawl_required",
        pages: [],
        findings: [],
        recommendations: []
      }
    });
    expect(requireWorkspaceMembershipMock).toHaveBeenCalledWith("user-test", "workspace-test");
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
          deepPagesCount: 0
        }
      }
    });
    expect(requireWorkspaceMembershipMock).toHaveBeenCalledWith("user-test", "workspace-test");
  });

  it("does not return analysis data when Workspace membership fails", async () => {
    requireWorkspaceMembershipMock.mockRejectedValueOnce(new Error("Forbidden"));

    const result = await getTechnicalSeoDashboardAction();
    expect(result.success).toBe(false);
  });
});
