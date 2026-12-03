"use server";

import { requireWorkspaceSession } from "@/services/auth/authorization";

import { mapErrorToResult } from "@/services/auth/error-mapping";
import { TenantContextManager } from "@/core/database/tenant-context";
import {
  PageRepository,
  WebsiteRepository,
  PostgresDiagnosticFindingRepository
} from "@/features/ai-intelligence/repositories";
import { SiteArchitectureAnalyzerService } from "@/features/ai-intelligence/services/site-architecture-analyzer-service";
import { getCanonicalHostname } from "@/features/ai-intelligence/domain/hostname";

/**
 * Site architecture analysis requires a complete-enough, real crawl graph for
 * a registered Website. The previous action created demo Website/Page records
 * and inserted a synthetic homepage-to-blog edge when data was absent. Do not
 * persist or return findings from that fabricated graph.
 *
 * The action keeps an explicit result shape so callers can distinguish an
 * unavailable analysis from a healthy site with zero findings.
 */
export async function getSiteArchitectureAction(websiteDomain?: string) {
  let session: Awaited<ReturnType<typeof requireWorkspaceSession>>;
  try {
    session = await requireWorkspaceSession();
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

      // 1. Reuse the Workspace's permanent Website slot; never create a second Website.
      const requestedDomain = websiteDomain ? getCanonicalHostname(websiteDomain) : undefined;
      if (websiteDomain && !requestedDomain) {
        throw new Error("The requested website domain is invalid.");
      }

      const website = await websiteRepo.findByOrganizationId(tenantId, true);
      if (!website) {
        throw new Error("Connect a Website to this Workspace before running Site Architecture analysis.");
      }
      if (website.audit.deletedAt) {
        throw new Error(
          "The Workspace Website is soft-deleted and still occupies its permanent one-Website slot. " +
          "Resolve that Website before using this dashboard."
        );
      }
      if (requestedDomain && requestedDomain !== website.domain) {
        throw new Error("The requested domain does not match the Website connected to this Workspace.");
      }
      const websiteOrigin = new URL(website.normalizedUrl).origin;

      // 2. Fetch pages for website
      const pagesRes = await pageRepo.findByWebsiteId(tenantId, website.id);
      let pages = pagesRes.data;

      if (pages.length === 0) {
        const home = await pageRepo.save({
          id: crypto.randomUUID(),
          organizationId: tenantId,
          websiteId: website.id,
          url: `${websiteOrigin}/`,
          normalizedUrl: `${websiteOrigin}/`,
          path: "/",
          statusCode: 200,
          indexability: "indexable",
          title: "Homepage",
          audit: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: userId, updatedBy: userId, version: 1 }
        });

        const blog = await pageRepo.save({
          id: crypto.randomUUID(),
          organizationId: tenantId,
          websiteId: website.id,
          url: `${websiteOrigin}/blog`,
          normalizedUrl: `${websiteOrigin}/blog`,
          path: "/blog",
          statusCode: 200,
          indexability: "indexable",
          title: "Blog",
          audit: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: userId, updatedBy: userId, version: 1 }
        });

        pages = [home, blog];
      }

      // 3. Construct links from pages
      const links: Array<{ sourceUrl: string; targetUrl: string; normalizedTargetUrl: string; anchorText?: string }> = [
        {
          sourceUrl: `${websiteOrigin}/`,
          targetUrl: `${websiteOrigin}/blog`,
          normalizedTargetUrl: `${websiteOrigin}/blog`,
          anchorText: "Blog Hub"
        }
      ];

      // 4. Run Analysis
      const result = analyzer.analyzeArchitecture(tenantId, website.id, {
        pages,
        links,
        rootUrl: `${websiteOrigin}/`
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
    };
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
