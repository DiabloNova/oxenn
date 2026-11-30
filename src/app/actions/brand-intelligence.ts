"use server";

import { AuthorizationError } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { TenantContextManager } from "@/core/database/tenant-context";
import { requireSession } from "@/services/auth/session";
import { requireWorkspaceMembership } from "@/services/auth/authorization";
import { BrandIntelligenceService } from "@/features/ai-intelligence/services/brand-intelligence-service";
import type { Brand } from "@/features/ai-intelligence/domain/types";
import { BrandIntelligenceRepository, BrandRepository } from "@/features/ai-intelligence/repositories";

/**
 * Exposes intelligence for an explicitly selected, persisted Workspace Brand.
 *
 * This action must never provision demo Brands or seed synthetic associations.
 * When a Workspace has multiple Brands, callers must pass the selected Brand ID.
 */
export async function getBrandIntelligenceOverviewAction(selectedBrandId?: string) {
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
    const requestId = `req-brand-intel-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const brandRepo = new BrandRepository();
      const service = new BrandIntelligenceService();
      const repo = new BrandIntelligenceRepository();

      const paginated = await brandRepo.findByOrganizationId(tenantId, {
        limit: 500,
        offset: 0
      });

      let brand: Brand | null = null;

      if (selectedBrandId) {
        // findById is tenant-scoped; never trust a client-supplied Brand ID by itself.
        brand = await brandRepo.findById(tenantId, selectedBrandId);
        if (!brand) {
          return {
            success: false,
            error: "BrandNotFound",
            details: {
              code: "BRAND_NOT_FOUND",
              message: "The selected Brand is not available in this Workspace."
            }
          };
        }
      } else if (paginated.totalCount === 0) {
        return {
          success: false,
          error: "BrandProfileRequired",
          details: {
            code: "BRAND_PROFILE_REQUIRED",
            message: "Create and save a Brand profile before viewing Brand Intelligence."
          }
        };
      } else if (paginated.totalCount !== 1 || paginated.data.length !== 1) {
        return {
          success: false,
          error: "BrandSelectionRequired",
          details: {
            code: "BRAND_SELECTION_REQUIRED",
            message: "This Workspace contains multiple Brands. Select the Brand to analyze.",
            brands: paginated.data.map(({ id, name }) => ({ id, name }))
          }
        };
      } else {
        brand = paginated.data[0];
      }

      if (!brand) {
        // Defensive guard: do not run analytics without a persisted Brand.
        return {
          success: false,
          error: "BrandProfileRequired",
          details: {
            code: "BRAND_PROFILE_REQUIRED",
            message: "Create and save a Brand profile before viewing Brand Intelligence."
          }
        };
      }

      // Calculate AI Brand Authority & Visibility only for the persisted Brand.
      const authorityMetrics = await service.calculateAIBrandAuthority(tenantId, brand.id);

      // Load only evidence already recorded for this Brand. Never create baseline associations here.
      const associations = await repo.findAssociationsByBrandId(tenantId, brand.id);

      // Expose structured alert signals (Task 4.4 Recommendations integration).
      const alerts = await service.detectBrandAlertSignals(tenantId, brand.id);

      return {
        success: true,
        result: {
          brand,
          authorityMetrics,
          associations,
          alerts
        }
      };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
