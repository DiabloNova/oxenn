"use server";

import { z } from "zod";
import { TenantContextManager } from "@/core/database/tenant-context";
import { requireSession } from "@/services/auth/session";
import { requireWorkspaceMembership, AuthorizationError } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { CitationIntelligenceService } from "@/features/ai-intelligence/services/citation-intelligence-service";
import { CitationIntelligenceRepository } from "@/features/ai-intelligence/repositories";

/**
 * Exposes aggregated citation intelligence and trends metrics for the active workspace.
 */
export async function getCitationsDashboardDataAction() {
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
  const isRtl = true; // default RTL support for bilingual views

  try {
    const requestId = `req-cit-dash-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const repo = new CitationIntelligenceRepository();
      const service = new CitationIntelligenceService();

      const sourcesRes = await repo.findSources(tenantId);
      const sources = sourcesRes.data;

      const occurrences = await repo.findAllOccurrences(tenantId);

      // 1. Calculate Citation Share (brand vs competitors vs third party)
      const ownedCount = occurrences.filter(o => {
        const s = sources.find(src => src.id === o.sourceId);
        return s && s.classification === "owned";
      }).length;

      const competitorCount = occurrences.filter(o => {
        const s = sources.find(src => src.id === o.sourceId);
        return s && s.classification === "competitor";
      }).length;

      const totalCount = occurrences.length;

      const brandShare = totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0;
      const competitorShare = totalCount > 0 ? Math.round((competitorCount / totalCount) * 100) : 0;
      const otherShare = Math.max(0, 100 - brandShare - competitorShare);

      // 2. Discover Citation Gaps (Task 4.4 Recommendations integration)
      const gaps = await service.detectCitationGaps(tenantId);

      // Keep an empty Workspace empty. Dashboard reads must not manufacture citation
      // sources or occurrences that later analytics would mistake for evidence.
      const activeSources = [...sources];

      // Read persisted occurrences only; no onboarding/demo evidence is inserted here.
      const finalOccurrences = await repo.findAllOccurrences(tenantId);

      // 4. Construct time series trend
      // Let's bucket by day over the last 7 days
      const trends: Array<{ date: string; owned: number; competitor: number; total: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const dateStr = d.toLocaleDateString(isRtl ? "fa-IR" : "en-US", { month: "short", day: "numeric" });

        // Count occurrences on this day
        const dayOccs = finalOccurrences.filter(o => {
          const occDate = new Date(o.createdAt);
          return occDate.toDateString() === d.toDateString();
        });

        const dayOwned = dayOccs.filter(o => {
          const s = activeSources.find(src => src.id === o.sourceId);
          return s && s.classification === "owned";
        }).length;

        const dayComp = dayOccs.filter(o => {
          const s = activeSources.find(src => src.id === o.sourceId);
          return s && s.classification === "competitor";
        }).length;

        trends.push({
          date: dateStr,
          owned: dayOwned,
          competitor: dayComp,
          total: dayOccs.length
        });
      }

      return {
        success: true,
        result: {
          sources: activeSources,
          occurrences: finalOccurrences,
          share: {
            brandShare,
            competitorShare,
            otherShare
          },
          gaps,
          trends
        }
      };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
