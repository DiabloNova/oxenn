"use server";

import { AuthorizationError, requireWorkspaceMembership } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { requireSession } from "@/services/auth/session";

/**
 * Technical SEO must only report measurements derived from a real crawl of a
 * registered Website. The previous implementation created a demo Website and
 * Pages, then passed fabricated SeoSignals to the analyzers and persisted the
 * resulting findings. Until the acquisition pipeline is bound to a selected
 * Website, fail closed with an explicit unavailable state and perform no writes.
 */
export async function getTechnicalSeoDashboardAction() {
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
        pages: [],
        findings: [],
        recommendations: []
      }
    };
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
