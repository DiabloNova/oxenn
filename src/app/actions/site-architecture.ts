"use server";

import { AuthorizationError, requireWorkspaceMembership } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { requireSession } from "@/services/auth/session";

/**
 * Site architecture analysis requires a complete-enough, real crawl graph for
 * a registered Website. The previous action created demo Website/Page records
 * and inserted a synthetic homepage-to-blog edge when data was absent. Do not
 * persist or return findings from that fabricated graph.
 *
 * The action keeps an explicit result shape so callers can distinguish an
 * unavailable analysis from a healthy site with zero findings.
 */
export async function getSiteArchitectureAction(_websiteDomain?: string) {
  try {
    const session = await requireSession();
    if (!session.user) {
      throw new AuthorizationError(401, "Unauthorized: No active session user.");
    }

    await requireWorkspaceMembership(session.user.id, session.user.workspaceId);

    return {
      success: true as const,
      result: {
        status: "unavailable" as const,
        reason: "real_website_crawl_required" as const,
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
    };
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
