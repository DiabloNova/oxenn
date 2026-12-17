"use server";

import { requireWorkspaceSession } from "@/services/auth/authorization";

import { mapErrorToResult } from "@/services/auth/error-mapping";
import { z } from "zod";
import { TenantContextManager } from "@/core/database/tenant-context";
import { AeoContentIntelligenceService } from "@/features/ai-intelligence/services/aeo-content-intelligence-service";
import { AeoContentIntelligenceRepository, PageRepository, WebsiteRepository } from "@/features/ai-intelligence/repositories";

/**
 * Exposes only persisted AEO content evidence for the active workspace.
 * It never creates demo Pages or runs an analysis as a side effect of viewing the dashboard.
 */
export async function getAeoContentDashboardDataAction() {
  let session: Awaited<ReturnType<typeof requireWorkspaceSession>>;
  try {
    session = await requireWorkspaceSession();
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }

  const tenantId = session.user.workspaceId;
  const userId = session.user.id;

  try {
    const requestId = `req-aeo-content-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const repo = new AeoContentIntelligenceRepository();
      const pageRepo = new PageRepository();
      const websiteRepo = new WebsiteRepository();
      const service = new AeoContentIntelligenceService();

      // 1. Fetch current website and pages for tenant
      const website = await websiteRepo.findByOrganizationId(tenantId, true);
      if (!website) {
        throw new Error("Connect a Website to this Workspace before opening AEO Content Intelligence.");
      }
      if (website.audit.deletedAt) {
        throw new Error(
          "The Workspace Website is soft-deleted and still occupies its permanent one-Website slot. " +
          "Resolve that Website before using this dashboard."
        );
      }
      const pagesRes = await pageRepo.findByWebsiteId(tenantId, website.id);
      const pages = pagesRes.data;

      // Existing Page rows contain crawl metadata, not the acquired page body.
      // Do not seed demo pages or manufacture AEO analyses while reading a dashboard.
      const analyses = [];
      for (const pg of pages) {
        const analysis = await repo.findAnalysisByPageId(tenantId, pg.id);
        // Historical v1 records may contain demo-derived content and fixed provenance.
        // Only expose v2 analyses created from acquired page-body evidence.
        if (
          analysis &&
          analysis.analyzerVersion === "2.0.0" &&
          analysis.provenance.provider === "website-crawl"
        ) {
          analyses.push(analysis);
        }
      }

      // 3. Fetch FAQ Opportunities
      const faqOpportunities = await repo.findAllFaqOpportunities(tenantId);

      // 4. Fetch KG Alignments
      const kgAlignments = await repo.findAllKgAlignments(tenantId);

      // 5. Expose Recommendation Alerts (Task 4.4 integration)
      const recommendationSignals = [];
      for (const pg of pages) {
        const signals = await service.detectAeoAlertSignals(tenantId, pg.id);
        recommendationSignals.push(...signals.map(s => ({ ...s, pageId: pg.id, path: pg.path })));
      }

      return {
        success: true,
        result: {
          pages,
          analyses,
          faqOpportunities,
          kgAlignments,
          recommendationSignals
        }
      };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}

/**
 * Execute AEO Content analysis for a given page on demand
 */
export async function runAeoAnalysisForPageAction(pageId: string) {
  let session: Awaited<ReturnType<typeof requireWorkspaceSession>>;
  try {
    session = await requireWorkspaceSession();
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }

  const tenantId = session.user.workspaceId;
  const userId = session.user.id;

  try {
    const requestId = `req-aeo-analysis-run-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const service = new AeoContentIntelligenceService();
      const analysis = await service.executeAnalysis(tenantId, pageId);
      return { success: true, result: analysis };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
