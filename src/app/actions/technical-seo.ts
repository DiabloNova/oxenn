"use server";

import { TenantContextManager } from "@/core/database/tenant-context";
import { WebsiteRepository } from "@/features/ai-intelligence/repositories";
import { requireWorkspaceSession } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";

type TechnicalSeoUnavailableReason =
  | "registered_website_required"
  | "website_requires_restoration"
  | "real_website_crawl_required";

function unavailableResult(reason: TechnicalSeoUnavailableReason) {
  return {
    success: true as const,
    result: {
      status: "unavailable" as const,
      reason,
      pages: [],
      findings: [],
      recommendations: [],
    },
  };
}

/**
 * Technical SEO remains disabled until the dashboard can consume persisted,
 * real-crawl evidence for the Workspace's registered Website.
 *
 * The Workspace's permanent Website slot is validated, but this action does
 * not seed Pages, create mock SeoSignals, execute analyzers against fabricated
 * observations, or persist findings without crawl provenance.
 */
export async function getTechnicalSeoDashboardAction() {
  try {
    const session = await requireWorkspaceSession();
    const tenantId = session.user.workspaceId;
    const userId = session.user.id;
    const requestId = `req-tech-seo-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(
      tenantId,
      userId,
      requestId,
      async () => {
        // Include soft-deleted rows so a deleted Website is not mistaken for
        // an unused Workspace slot.
        const website = await new WebsiteRepository().findByOrganizationId(
          tenantId,
          true,
        );

        if (!website) {
          return unavailableResult("registered_website_required");
        }

        if (website.audit.deletedAt) {
          return unavailableResult("website_requires_restoration");
        }

        // Validate persisted configuration, but do not treat it as crawl data.
        new URL(website.normalizedUrl);

        return unavailableResult("real_website_crawl_required");
      },
    );
  } catch (error: unknown) {
    return mapErrorToResult(error);
  }
}
