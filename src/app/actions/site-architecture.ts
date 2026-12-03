"use server";

import { requireWorkspaceSession } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";

/**
 * Site Architecture analysis is intentionally gated until the application can
 * prove that its page graph and internal links came from a real crawl.
 *
 * In particular, this action must not create placeholder Pages or synthesize
 * links to make the analyzer appear operational. Keep the existing response
 * shape so dashboard consumers can distinguish an unavailable analysis from a
 * valid analysis that produced zero findings.
 */
export async function getSiteArchitectureAction(websiteDomain?: string) {
  // Retain the argument for the existing server-action call contract. The
  // domain is not used as evidence; only a persisted crawl can establish that.
  void websiteDomain;

  try {
    await requireWorkspaceSession();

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
          deepPagesCount: 0,
        },
      },
    };
  } catch (error: unknown) {
    return mapErrorToResult(error);
  }
}
