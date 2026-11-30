"use server";

import { AuthorizationError } from "@/services/auth/authorization";
import { mapErrorToResult } from "@/services/auth/error-mapping";
import { TenantContextManager } from "@/core/database/tenant-context";
import { requireSession } from "@/services/auth/session";
import { requireWorkspaceMembership } from "@/services/auth/authorization";
import { getBrandProfileAction } from "./brand-profile";
import { BrandIntelligenceService } from "@/features/ai-intelligence/services/brand-intelligence-service";
import { BrandIntelligenceRepository, BrandRepository } from "@/features/ai-intelligence/repositories";

/**
 * Returns evidence-backed Brand Intelligence for the explicitly scoped, reviewed
 * Brand profile. Read requests must never create Brand or association records.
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
    // Reuse the canonical Brand Profile resolver so website ownership, multi-Brand
    // selection, legacy provenance, and Workspace scope have one source of truth.
    const profileLoad = await getBrandProfileAction(selectedBrandId);

    if (!profileLoad.success) {
      return { success: false, error: profileLoad.message };
    }

    if (profileLoad.status === "empty") {
      return {
        success: true,
        result: {
          status: "brand-profile-required" as const,
          brands: profileLoad.brands,
          message: "ابتدا اطلاعات برند را در صفحه «برند شما» ثبت و ذخیره کنید.",
        },
      };
    }

    if (profileLoad.status === "brand-selection-required") {
      return {
        success: true,
        result: {
          status: "brand-selection-required" as const,
          brands: profileLoad.brands,
          message: "برای جلوگیری از ترکیب داده‌ها، ابتدا برند موردنظر را در همین صفحه انتخاب کنید.",
        },
      };
    }

    if (profileLoad.status !== "ready" || !profileLoad.profile) {
      return {
        success: true,
        result: {
          status: "profile-not-ready" as const,
          brands: profileLoad.brands,
          message: profileLoad.message || "دامنه یا محدوده وب‌سایت برند هنوز برای تحلیل تأیید نشده است.",
        },
      };
    }

    if (
      !profileLoad.profile.reviewedSections.includes("identity")
    ) {
      return {
        success: true,
        result: {
          status: "brand-review-required" as const,
          brands: profileLoad.brands,
          message: "پیش از تحلیل، بخش هویت برند را در صفحه «برند شما» بررسی و تأیید کنید.",
        },
      };
    }

    const brandId = profileLoad.profile.id;
    const requestId = `req-brand-intel-${Date.now()}`;

    return await TenantContextManager.runWithTenantContext(tenantId, userId, requestId, async () => {
      const brandRepo = new BrandRepository();
      const brand = await brandRepo.findById(tenantId, brandId);

      // The Brand Profile action validates Website ownership. Re-read this exact
      // Brand under the tenant context instead of silently choosing the first row.
      if (!brand) {
        return { success: false, error: "The selected Brand profile is no longer available. Reload the profile." };
      }

      const service = new BrandIntelligenceService();
      const repo = new BrandIntelligenceRepository();

      const authorityMetrics = await service.calculateAIBrandAuthority(tenantId, brand.id);
      const storedAssociations = await repo.findAssociationsByBrandId(tenantId, brand.id);

      // Exclude the three known onboarding placeholders created by the former
      // automatic seeding path. Keep historical rows untouched: without reliable
      // provenance they must not be deleted speculatively.
      const legacyPlaceholderContexts = new Set([
        "رشا گستر راهکارهای جامعی در سئو معنایی ارائه می‌دهد.",
        "سرویس‌های رشا گستر پایداری استناد بالایی در AEO ایجاد می‌کنند.",
        "این ابزار پایش با تحلیل‌های دقیق خود یک انتخاب ممتاز است.",
      ]);
      const associations = storedAssociations.filter(
        (association) => !legacyPlaceholderContexts.has(association.supportingContext),
      );

      const alerts = await service.detectBrandAlertSignals(tenantId, brand.id);

      return {
        success: true,
        result: {
          status: "ready" as const,
          brand,
          brands: profileLoad.brands,
          authorityMetrics,
          associations,
          alerts,
        },
      };
    });
  } catch (err: unknown) {
    return mapErrorToResult(err);
  }
}
