"use server";

import { AuthorizationError } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { requireSession } from "@/services/auth/session";
import { requireWorkspaceMembership } from "@/services/auth/authorization";
import { TenantContextManager } from "@/core/database/tenant-context";
import {
  PageRepository,
  WebsiteRepository,
  PostgresDiagnosticFindingRepository
} from "@/features/ai-intelligence/repositories";
import { SiteArchitectureAnalyzerService } from "@/features/ai-intelligence/services/site-architecture-analyzer-service";
import { normalizeWebsiteDomain } from "@/core/utils/website-url";

/**
 * Server Action: Analyzes site architecture intelligence for the active tenant context.
 * Calculates deterministic crawl depth, identifies orphan pages, checks internal link distribution,
 * evaluates URL hierarchy, and returns standardized findings and metrics.
 */
export async function getSiteArchitectureAction(websiteDomain?: string) {
  let session;
  try {
    session = await requireSession();
    if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
    await requireWorkspaceMembership(session.user.id, session.user.workspaceId);
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }

  const tenantId = session.user.workspaceId;
  const userId = session.user.id;

  try {
    const requestId = `req-site-arch-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const websiteRepo = new WebsiteRepository();
      const pageRepo = new PageRepository();
      const findingRepo = new PostgresDiagnosticFindingRepository();
      const analyzer = new SiteArchitectureAnalyzerService();

      // Resolve only a Website explicitly registered in this Workspace. Never create
      // a synthetic Website or sample Pages as a side effect of reading an analysis.
      const requestedDomain = websiteDomain
        ? normalizeWebsiteDomain(websiteDomain)
        : null;
      if (!requestedDomain) {
        return {
          success: false,
          error: "A valid registered Website domain is required for site architecture analysis."
        };
      }

      const website = await websiteRepo.findByDomain(tenantId, requestedDomain);
      if (!website) {
        return {
          success: false,
          error: "The requested Website is not registered in the active Workspace."
        };
      }

      // Analyze only the persisted Page inventory. An empty inventory is an explicit
      // unavailable state, not permission to manufacture homepage/blog fixtures.
      const pagesRes = await pageRepo.findByWebsiteId(tenantId, website.id);
      const pages = pagesRes.data;
      if (pages.length === 0) {
        return {
          success: false,
          error: "No persisted Pages are available for this Website yet."
        };
      }

      // The current repository does not expose a canonical internal-link inventory.
      // Keep this empty rather than inventing edges that could be presented as evidence.
      const links: Array<{ sourceUrl: string; targetUrl: string; normalizedTargetUrl: string; anchorText?: string }> = [];
      const rootUrl = new URL(website.normalizedUrl).origin + "/";

      // 4. Run Analysis
      const result = analyzer.analyzeArchitecture(tenantId, website.id, {
        pages,
        links,
        rootUrl
      });

      // 5. Persist findings to diagnostic repository
      for (const finding of result.findings) {
        await findingRepo.save({
          id: finding.id,
          organizationId: tenantId,
          websiteId: website.id,
          category: "technical",
          code: finding.code,
          title: finding.title,
          explanation: finding.explanation,
          severity: finding.severity,
          confidence: finding.confidence,
          status: "active",
          affectedResource: finding.affectedResource,
          evidence: finding.evidence,
          audit: {
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            createdBy: userId,
            updatedBy: userId,
            version: 1
          }
        });
      }

      return {
        success: true,
        result
      };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
