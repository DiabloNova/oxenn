"use server";

import { z } from "zod";
import { AuthorizationError } from "@/services/auth/authorization";
import { requireSession } from "@/services/auth/session";
import { TenantContextManager } from "@/core/database/tenant-context";
import { lockActiveUser } from "@/services/auth/workspace-locks";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";
import { isBusinessSector } from "@/config/business-sectors";

const competitorSchema = z.object({
  domain: z.string().trim().min(1).max(253).nullable(),
  name: z.string().trim().min(2).max(160),
  url: z.string().trim().max(2048).nullable(),
  title: z.string().max(240),
  description: z.string().max(500),
  provider: z.enum(["brave", "tavily", "exa", "manual"]),
  rank: z.number().int().nonnegative(),
  evidenceQuery: z.string().max(600),
  manuallyAdded: z.boolean(),
  selected: z.literal(true),
}).strict();

const readinessSchema = z.object({
  organizationType: z.literal("brand"),
  websiteUrl: z.string().trim().min(1).max(2048),
  brandName: z.string().trim().min(1).max(160),
  businessSector: z.string().trim().min(1).max(100),
  aliases: z.array(z.string().trim().min(1).max(120)).max(20),
  marketScope: z.enum(["global", "primary_plus_international", "countrywide", "regional", "local"]),
  country: z.string().trim().min(2).max(120),
  marketCity: z.string().trim().max(120),
  marketRegion: z.string().trim().max(120),
  primaryLanguage: z.enum(["fa", "en", "ar", "de", "fr", "es", "tr", "other"]),
  competitors: z.array(competitorSchema).min(3).max(6),
}).strict().superRefine((value, context) => {
  if (!isBusinessSector(value.businessSector)) {
    context.addIssue({ code: "custom", path: ["businessSector"], message: "Unsupported business sector." });
  }
  if (value.marketScope === "local" && (value.marketCity.length < 2 || value.marketRegion.length < 2)) {
    context.addIssue({ code: "custom", path: ["marketCity"], message: "A city and region are required for local markets." });
  }
  if (value.marketScope === "regional" && value.marketRegion.length < 2) {
    context.addIssue({ code: "custom", path: ["marketRegion"], message: "A region is required for regional markets." });
  }
  const names = value.competitors.map((item) => item.name.trim().toLocaleLowerCase());
  if (new Set(names).size !== names.length) {
    context.addIssue({ code: "custom", path: ["competitors"], message: "Competitors must be unique." });
  }
  const domains = value.competitors.flatMap((item) => item.domain ? [item.domain.toLocaleLowerCase()] : []);
  if (new Set(domains).size !== domains.length) {
    context.addIssue({ code: "custom", path: ["competitors"], message: "Competitor domains must be unique." });
  }
  for (const [index, competitor] of value.competitors.entries()) {
    if (competitor.provider === "manual") {
      if (!competitor.manuallyAdded || competitor.domain !== null || competitor.url !== null) {
        context.addIssue({ code: "custom", path: ["competitors", index], message: "Manual competitors cannot claim a verified website." });
      }
    } else if (competitor.manuallyAdded || !competitor.domain || !competitor.url || !normalizeWebsiteUrl(competitor.url)) {
      context.addIssue({ code: "custom", path: ["competitors", index], message: "Discovered competitors require a valid website." });
    }
  }
});

export type ConfirmedBrandReadinessData = z.infer<typeof readinessSchema>;
export type ConfirmedBrandReadinessRecord = {
  data: ConfirmedBrandReadinessData;
  version: number;
  confirmedAt: string;
};

async function getAuthenticatedUserId(): Promise<string> {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
  return session.user.id;
}

/** Persist only the exact snapshot the user reviewed and explicitly confirmed. */
export async function confirmBrandReadinessAction(input: unknown) {
  const request = z.object({
    confirmationAcknowledged: z.literal(true),
    data: readinessSchema,
  }).strict().safeParse(input);
  if (!request.success) return { success: false as const, errorCode: "INVALID_BRAND_READINESS" as const };
  const parsed = request.data.data;

  const userId = await getAuthenticatedUserId();
  const normalizedWebsite = normalizeWebsiteUrl(parsed.websiteUrl);
  if (!normalizedWebsite) return { success: false as const, errorCode: "INVALID_WEBSITE" as const };

  const aliases = [...new Map(parsed.aliases.map((value) => [value.toLocaleLowerCase(), value.trim()])).values()];
  const competitors = parsed.competitors.map((competitor) => {
    if (!competitor.url) return competitor;
    const normalized = normalizeWebsiteUrl(competitor.url);
    if (!normalized) return competitor;
    const safeUrl = new URL(normalized.normalizedUrl);
    safeUrl.search = "";
    safeUrl.hash = "";
    return { ...competitor, url: safeUrl.toString() };
  });
  const data: ConfirmedBrandReadinessData = {
    ...parsed,
    websiteUrl: normalizedWebsite.normalizedUrl,
    aliases,
    competitors,
  };

  return TenantContextManager.runWithSystemContext(userId, "sys-brand-readiness", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in account context.");
    if (!(await lockActiveUser(client, userId))) throw new AuthorizationError(401, "Account is no longer active.");

    const { rows } = await client.query(
      `INSERT INTO user_brand_readiness (user_id, data, version, confirmed_at, created_at, updated_at)
       VALUES ($1, $2::jsonb, 1, NOW(), NOW(), NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         data = EXCLUDED.data,
         version = CASE
           WHEN user_brand_readiness.data IS DISTINCT FROM EXCLUDED.data
           THEN user_brand_readiness.version + 1
           ELSE user_brand_readiness.version
         END,
         confirmed_at = CASE
           WHEN user_brand_readiness.data IS DISTINCT FROM EXCLUDED.data THEN NOW()
           ELSE user_brand_readiness.confirmed_at
         END,
         updated_at = NOW()
       RETURNING version, confirmed_at`,
      [userId, JSON.stringify(data)],
    );
    if (rows.length !== 1) throw new Error("Confirmed brand readiness was not persisted.");
    return {
      success: true as const,
      version: Number(rows[0].version),
      confirmedAt: new Date(rows[0].confirmed_at).toISOString(),
      data,
    };
  });
}

/** Read the last explicitly confirmed snapshot for the authenticated account only. */
export async function getConfirmedBrandReadinessAction(): Promise<ConfirmedBrandReadinessRecord | null> {
  const userId = await getAuthenticatedUserId();
  return TenantContextManager.runWithSystemContext(userId, "sys-brand-readiness", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in account context.");
    if (!(await lockActiveUser(client, userId))) throw new AuthorizationError(401, "Account is no longer active.");
    const { rows } = await client.query(
      `SELECT data, version, confirmed_at
       FROM user_brand_readiness
       WHERE user_id = $1
       LIMIT 1`,
      [userId],
    );
    if (rows.length !== 1) return null;
    return {
      data: rows[0].data as ConfirmedBrandReadinessData,
      version: Number(rows[0].version),
      confirmedAt: new Date(rows[0].confirmed_at).toISOString(),
    };
  });
}
