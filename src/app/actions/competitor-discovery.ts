"use server";

import { z } from "zod";
import { requireSession } from "@/services/auth/session";
import {
  CompetitorSearchService,
  type CompetitorSearchRequest,
} from "@/features/ai-intelligence/services/competitor-search-service";
import { CompetitorSearchRateLimiter } from "@/features/ai-intelligence/services/competitor-search-rate-limiter";
import { BUSINESS_SECTOR_VALUES } from "@/config/business-sectors";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";

const discoveryInputSchema = z.object({
  brandName: z.string().trim().min(1).max(160),
  businessSector: z.enum(BUSINESS_SECTOR_VALUES),
  aliases: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  websiteUrl: z.string().trim().min(1).max(2048),
  country: z.string().trim().min(2).max(120),
  primaryLanguage: z.enum(["fa", "en", "ar", "de", "fr", "es", "tr", "other"]),
  marketScope: z.enum(["global", "primary_plus_international", "countrywide", "regional", "local"]),
}).strict();

/**
 * Performs bounded, server-side competitor discovery for an authenticated
 * onboarding session. Search results are suggestions only and are not saved
 * as confirmed competitors or used to provision a Workspace.
 */
export async function discoverCompetitorsAction(input: unknown) {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch {
    return { success: false as const, code: "UNAUTHENTICATED" as const };
  }
  if (!session.user) {
    return { success: false as const, code: "UNAUTHENTICATED" as const };
  }

  const parsed = discoveryInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, code: "INVALID_INPUT" as const };
  }
  if (!normalizeWebsiteUrl(parsed.data.websiteUrl)) {
    return { success: false as const, code: "INVALID_WEBSITE" as const };
  }

  const service = new CompetitorSearchService();
  if (!service.isConfigured()) {
    return { success: false as const, code: "SEARCH_NOT_CONFIGURED" as const };
  }

  try {
    const rateLimit = await new CompetitorSearchRateLimiter().consume(session.user.id);
    if (!rateLimit.allowed) {
      return {
        success: false as const,
        code: "RATE_LIMITED" as const,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      };
    }

    const request: CompetitorSearchRequest = parsed.data;
    const result = await service.discover(request);
    return { success: true as const, result };
  } catch (error) {
    if (error instanceof Error && error.message === "COMPETITOR_SEARCH_NOT_CONFIGURED") {
      return { success: false as const, code: "SEARCH_NOT_CONFIGURED" as const };
    }
    if (error instanceof Error && error.message === "INVALID_COMPETITOR_SEARCH_WEBSITE") {
      return { success: false as const, code: "INVALID_WEBSITE" as const };
    }
    console.error(
      "[competitor-discovery] Search failed.",
      error instanceof Error ? error.message : "Unknown error",
    );
    return { success: false as const, code: "SEARCH_UNAVAILABLE" as const };
  }
}
