"use server";

import { TenantContextManager } from "@/core/database/tenant-context";
import { WebsiteRepository } from "@/features/ai-intelligence/repositories";
import { getCanonicalHostname } from "@/features/ai-intelligence/domain/hostname";
import { requireWorkspaceSession } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";

type SiteArchitectureUnavailableReason =
  | "registered_website_required"
  | "website_requires_restoration"
  | "real_website_crawl_required";

function unavailableResult(reason: SiteArchitectureUnavailableReason) {
  return {
    success: true as const,
    result: {
      status: "unavailable" as const,
      reason,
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
}

/**
 * Site Architecture analysis remains disabled until its page graph and link
 * evidence can be proven to originate from a real crawl.
 *
 * The Workspace's permanent Website slot and optional requested domain are
 * still validated. This action never seeds Pages, fabricates links, runs the
 * analyzer on placeholders, or persists findings without crawl provenance.
 */
export async function getSiteArchitectureAction(websiteDomain?: string) {
  try {
    const session = await requireWorkspaceSession();
    const tenantId = session.user.workspaceId;
    const userId = session.user.id;
    const requestId = `req-site-arch-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(
      tenantId,
      userId,
      requestId,
      async () => {
        const requestedDomain = websiteDomain
          ? getCanonicalHostname(websiteDomain)
          : undefined;

        if (websiteDomain && !requestedDomain) {
          return {
            success: false as const,
            error: "BadRequest",
            details: {
              field: "websiteDomain",
              reason: "invalid_domain",
            },
          };
        }

        // Include soft-deleted rows because they continue to occupy the
        // Workspace's unique Website slot.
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

        if (requestedDomain && requestedDomain !== website.domain) {
          return {
            success: false as const,
            error: "Forbidden",
            details: {
              field: "websiteDomain",
              reason: "workspace_website_mismatch",
            },
          };
        }

        return unavailableResult("real_website_crawl_required");
      },
    );
  } catch (error: unknown) {
    return mapErrorToResult(error);
  }
}
