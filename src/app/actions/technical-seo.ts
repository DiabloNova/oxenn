"use server";

import { requireWorkspaceSession } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";

/**
 * Technical SEO is unavailable until the dashboard can consume persisted,
 * real-crawl evidence for the Workspace's registered Website.
 *
 * Do not seed Pages, create mock SeoSignals, execute analyzers against
 * fabricated observations, or persist findings without crawl provenance.
 */
export async function getTechnicalSeoDashboardAction() {
  try {
    await requireWorkspaceSession();

    return {
      success: true as const,
      result: {
        status: "unavailable" as const,
        reason: "real_website_crawl_required" as const,
        pages: [],
        findings: [],
        recommendations: [],
      },
    };
  } catch (error: unknown) {
    return mapErrorToResult(error);
  }
}
