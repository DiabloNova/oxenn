"use server";

import { z } from "zod";
import { requireRole } from "@/services/auth/authorization";
import { requireSession } from "@/services/auth/session";
import { TenantContextManager } from "@/core/database/tenant-context";
import { BrandRepository } from "@/features/ai-intelligence/repositories";
import { buildSectionReviewMetadata } from "@/features/brand-profile/provenance";
import type { Brand } from "@/features/ai-intelligence/domain/types";
import {
  BRAND_PROFILE_SECTION_IDS,
  EMPTY_BRAND_PROFILE_FIELDS,
  type BrandProfileFields,
  type BrandProfileLoadResult,
  type BrandProfileOption,
  type BrandProfileSectionId,
  type BrandProfileSnapshot,
  type BrandProfileSaveResult,
  type BrandProfileWebsite,
  type BrandProfileValues,
} from "@/features/brand-profile/contracts";

const boundedText = z.string().max(8000);
const brandProfileFieldsSchema = z.object({
  brandName: z.string().trim().min(1).max(180),
  aliases: z.array(z.string().trim().max(180)).max(20),
  industry: z.string().trim().max(180),
  originCountry: z.string().trim().min(1).max(120),
  marketScope: z.enum(["global", "domestic-international", "national", "regional", "local"]),
  targetMarkets: z.string().max(3000),
  primaryLanguage: z.string().trim().min(1).max(80),
  additionalLanguages: z.string().max(300),
  offerName: z.string().trim().max(180),
  offerType: z.enum(["", "physical", "digital", "service", "mixed"]),
  offerDescription: boundedText,
  valueProposition: boundedText,
  differentiators: boundedText,
  customerGroups: boundedText,
  customerNeeds: boundedText,
  purchaseCriteria: boundedText,
  competitors: boundedText,
  competitorUrls: boundedText,
  brandTone: z.string().trim().max(80),
  brandVoice: boundedText,
  keyMessages: boundedText,
  wordsToUse: boundedText,
  wordsToAvoid: boundedText,
  supportingEvidence: boundedText,
  informationGaps: boundedText,
});

const saveProfileSchema = z.object({
  brandId: z.string().uuid().nullable(),
  expectedVersion: z.number().int().positive().nullable(),
  values: brandProfileFieldsSchema,
  reviewedSections: z.array(z.enum(BRAND_PROFILE_SECTION_IDS)).max(BRAND_PROFILE_SECTION_IDS.length),
}).superRefine((input, context) => {
  if (input.brandId === null && input.expectedVersion !== null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expectedVersion"],
      message: "A new Brand profile cannot have an existing version.",
    });
  }
  if (input.brandId !== null && input.expectedVersion === null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expectedVersion"],
      message: "An existing Brand profile requires an expected version.",
    });
  }
});

interface WebsiteRow {
  id: string;
  domain: string;
  normalized_url: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
}

function getBrandWebsiteDomain(value: string): string | null {
  try {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const domain = normalizeDomain(parsed.hostname);
    return domain || null;
  } catch {
    return null;
  }
}

function resolveWorkspaceWebsite(row: WebsiteRow): BrandProfileWebsite | null {
  try {
    const rawUrl = row.normalized_url?.trim() || row.domain?.trim();
    if (!rawUrl) return null;
    const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : "https://" + rawUrl;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const domain = normalizeDomain(parsed.hostname);
    if (!domain || domain !== normalizeDomain(row.domain)) return null;
    return { id: row.id, url: parsed.origin, domain };
  } catch {
    return null;
  }
}

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toBrandOption(brand: Brand): BrandProfileOption {
  return {
    id: brand.id,
    name: brand.name,
    version: brand.audit.version,
  };
}

function toBrandProfileSnapshot(brand: Brand, website: BrandProfileWebsite): BrandProfileSnapshot {
  const properties = isRecord(brand.properties) ? brand.properties : {};
  const storedProfile = isRecord(properties.brandProfile) ? properties.brandProfile : {};
  const rawValues = isRecord(storedProfile.values) ? storedProfile.values : {};
  const reviewedValues = Array.isArray(storedProfile.reviewedSections)
    ? storedProfile.reviewedSections
    : [];
  const reviewedSections = reviewedValues.filter(
    (section): section is BrandProfileSectionId =>
      typeof section === "string" &&
      (BRAND_PROFILE_SECTION_IDS as readonly string[]).includes(section),
  );
  const sectionReviews = isRecord(storedProfile.sectionReviews) ? storedProfile.sectionReviews : {};
  const hasCompleteProvenance = BRAND_PROFILE_SECTION_IDS.every((section) => {
    const review = sectionReviews[section];
    return isRecord(review) &&
      ["user-provided", "website-extracted", "inferred", "legacy-unknown"].includes(String(review.source));
  });
  const hasUnknownProvenance = !hasCompleteProvenance || Object.values(sectionReviews).some(
    (review): boolean => isRecord(review) && review.source === "legacy-unknown",
  );

  const values: BrandProfileValues = {
    ...EMPTY_BRAND_PROFILE_FIELDS,
    brandName: brand.name,
    aliases: brand.aliases?.length ? [...brand.aliases] : [""],
    industry: brand.industry ?? "",
    originCountry: normalizeString(properties.country),
    marketScope: normalizeString(rawValues.marketScope),
    targetMarkets: typeof rawValues.targetMarkets === "string"
      ? rawValues.targetMarkets
      : (brand.targetMarkets ?? []).join("\n"),
    primaryLanguage: normalizeString(rawValues.primaryLanguage),
    additionalLanguages: normalizeString(rawValues.additionalLanguages),
    offerName: normalizeString(rawValues.offerName),
    offerType: normalizeString(rawValues.offerType),
    offerDescription: normalizeString(rawValues.offerDescription),
    valueProposition: normalizeString(rawValues.valueProposition),
    differentiators: normalizeString(rawValues.differentiators),
    customerGroups: normalizeString(rawValues.customerGroups),
    customerNeeds: normalizeString(rawValues.customerNeeds),
    purchaseCriteria: normalizeString(rawValues.purchaseCriteria),
    competitors: normalizeString(rawValues.competitors),
    competitorUrls: normalizeString(rawValues.competitorUrls),
    brandTone: normalizeString(rawValues.brandTone),
    brandVoice: normalizeString(rawValues.brandVoice),
    keyMessages: normalizeString(rawValues.keyMessages),
    wordsToUse: normalizeString(rawValues.wordsToUse),
    wordsToAvoid: normalizeString(rawValues.wordsToAvoid),
    supportingEvidence: normalizeString(rawValues.supportingEvidence),
    informationGaps: normalizeString(rawValues.informationGaps),
    website: website.url,
  };

  const updatedAt = brand.audit.updatedAt instanceof Date
    ? brand.audit.updatedAt.toISOString()
    : String(brand.audit.updatedAt);
  const savedAtCandidate = normalizeString(storedProfile.savedAt, updatedAt);
  const savedAt = Number.isFinite(Date.parse(savedAtCandidate)) ? savedAtCandidate : updatedAt;

  return {
    id: brand.id,
    version: brand.audit.version,
    updatedAt,
    savedAt,
    sourceStatus: storedProfile.schemaVersion === 1 && !hasUnknownProvenance ? "structured" : "legacy",
    values,
    reviewedSections,
  };
}

async function getWorkspaceWebsite(
  client: { query: (sql: string, values?: unknown[]) => Promise<{ rows: WebsiteRow[] }> },
  workspaceId: string,
  lockRows = false,
): Promise<
  | { status: "ready"; website: BrandProfileWebsite }
  | { status: "missing" }
  | { status: "ambiguous" }
  | { status: "inconsistent" }
> {
  const lockClause = lockRows ? " FOR SHARE" : "";
  const result = await client.query(
    `SELECT id, domain, normalized_url
     FROM websites
     WHERE organization_id = $1 AND deleted_at IS NULL AND status = 'active'
     ORDER BY created_at ASC, id ASC
     LIMIT 2${lockClause}`,
    [workspaceId],
  );
  if (result.rows.length === 0) return { status: "missing" };
  if (result.rows.length !== 1) return { status: "ambiguous" };
  const website = resolveWorkspaceWebsite(result.rows[0]);
  return website ? { status: "ready", website } : { status: "inconsistent" };
}

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === "Unauthorized: Active session is missing, invalid or expired.") {
    return "Your session is no longer valid. Sign in again.";
  }
  return "The Brand profile could not be processed. Refresh the page and try again.";
}

export async function getBrandProfileAction(selectedBrandId?: string): Promise<BrandProfileLoadResult> {
  try {
    const session = await requireSession();
    const user = session.user;
    const workspaceId = user?.workspaceId;
    if (!user || !workspaceId) {
      return {
        success: false,
        code: "WORKSPACE_REQUIRED",
        message: "Complete Workspace setup before managing a Brand profile.",
      };
    }

    const role = await requireRole("viewer", workspaceId);
    return await TenantContextManager.runWithTenantContext(
      workspaceId,
      user.id,
      `brand-profile-read-${Date.now()}`,
      async () => {
        const client = TenantContextManager.getDbClient();
        if (!client) throw new Error("Tenant database client is unavailable.");

        const websiteResult = await getWorkspaceWebsite(client, workspaceId);
        if (websiteResult.status === "missing") {
          return {
            success: true,
            status: "website-missing",
            canEdit: false,
            brands: [],
            message: "This Workspace does not have an active registered website yet.",
          };
        }
        if (websiteResult.status === "ambiguous") {
          return {
            success: true,
            status: "website-ambiguous",
            canEdit: false,
            brands: [],
            message: "More than one active website is attached to this Workspace. Profile editing is paused until the website scope is resolved.",
          };
        }
        if (websiteResult.status === "inconsistent") {
          return {
            success: true,
            status: "website-inconsistent",
            canEdit: false,
            brands: [],
            message: "The stored website address is inconsistent. Profile editing is paused to protect website ownership.",
          };
        }

        const repository = new BrandRepository();
        const result = await repository.findByOrganizationId(workspaceId, { limit: 100, offset: 0 });
        const brands = result.data.map(toBrandOption);

        if (selectedBrandId) {
          const brand = result.data.find((item) => item.id === selectedBrandId);
          if (!brand) {
            return {
              success: false,
              code: "BRAND_NOT_FOUND",
              message: "The selected Brand is not available in this Workspace. Reload the page.",
            };
          }
          const brandDomain = getBrandWebsiteDomain(brand.website);
          if (!brandDomain || brandDomain !== websiteResult.website.domain) {
            return {
              success: true,
              status: "brand-website-mismatch",
              canEdit: false,
              website: websiteResult.website,
              brands,
              message: "The selected Brand is linked to a different website. Profile editing is paused to protect Workspace ownership.",
            };
          }
          return {
            success: true,
            status: "ready",
            canEdit: role !== "viewer",
            website: websiteResult.website,
            brands,
            profile: toBrandProfileSnapshot(brand, websiteResult.website),
          };
        }

        if (result.data.length > 1) {
          return {
            success: true,
            status: "brand-selection-required",
            canEdit: false,
            website: websiteResult.website,
            brands,
            message: "This Workspace contains more than one Brand. Select the Brand you want to manage.",
          };
        }

        if (result.data.length === 0) {
          return {
            success: true,
            status: "empty",
            canEdit: role !== "viewer",
            website: websiteResult.website,
            brands: [],
          };
        }

        const brand = result.data[0];
        const brandDomain = getBrandWebsiteDomain(brand.website);
        if (!brandDomain || brandDomain !== websiteResult.website.domain) {
          return {
            success: true,
            status: "brand-website-mismatch",
            canEdit: false,
            website: websiteResult.website,
            brands,
            message: "The stored Brand is linked to a different website. Profile editing is paused to protect Workspace ownership.",
          };
        }

        return {
          success: true,
          status: "ready",
          canEdit: role !== "viewer",
          website: websiteResult.website,
          brands,
          profile: toBrandProfileSnapshot(brand, websiteResult.website),
        };
      },
    );
  } catch (error) {
    console.error("[getBrandProfileAction]", error);
    return { success: false, code: "LOAD_FAILED", message: getSafeErrorMessage(error) };
  }
}

function splitTargetMarkets(value: string): string[] {
  return Array.from(new Set(value.split(/[\n,;]+/).map((part) => part.trim()).filter(Boolean)));
}

function getSectionValues(
  values: BrandProfileValues,
  section: BrandProfileSectionId,
): Record<string, unknown> {
  switch (section) {
    case "identity":
      return {
        brandName: values.brandName,
        aliases: values.aliases.filter(Boolean),
        industry: values.industry,
        originCountry: values.originCountry,
      };
    case "market":
      return {
        marketScope: values.marketScope,
        targetMarkets: values.targetMarkets,
        primaryLanguage: values.primaryLanguage,
        additionalLanguages: values.additionalLanguages,
      };
    case "offer":
      return {
        offerName: values.offerName,
        offerType: values.offerType,
        offerDescription: values.offerDescription,
        valueProposition: values.valueProposition,
        differentiators: values.differentiators,
      };
    case "audience":
      return {
        customerGroups: values.customerGroups,
        customerNeeds: values.customerNeeds,
        purchaseCriteria: values.purchaseCriteria,
      };
    case "competitors":
      return {
        competitors: values.competitors,
        competitorUrls: values.competitorUrls,
      };
    case "voice":
      return {
        brandTone: values.brandTone,
        brandVoice: values.brandVoice,
        keyMessages: values.keyMessages,
        wordsToUse: values.wordsToUse,
        wordsToAvoid: values.wordsToAvoid,
      };
    case "evidence":
      return {
        supportingEvidence: values.supportingEvidence,
        informationGaps: values.informationGaps,
      };
  }
  throw new Error("Unsupported Brand profile section.");
}

function findModifiedSections(
  previous: BrandProfileValues | undefined,
  next: BrandProfileFields,
): BrandProfileSectionId[] {
  if (!previous) return [];
  const nextValues: BrandProfileValues = { ...next, website: previous.website };
  return BRAND_PROFILE_SECTION_IDS.filter(
    (section) => JSON.stringify(getSectionValues(previous, section)) !==
      JSON.stringify(getSectionValues(nextValues, section)),
  );
}

function buildBrandProfileProperties(
  existing: Record<string, unknown> | undefined,
  values: BrandProfileFields,
  reviewedSections: BrandProfileSectionId[],
  modifiedSections: BrandProfileSectionId[],
  userId: string,
  timestamp: string,
): Record<string, unknown> {
  const currentProperties = existing ? { ...existing } : {};
  const existingBrandProfile = isRecord(currentProperties.brandProfile) ? currentProperties.brandProfile : {};
  const existingSectionReviews = isRecord(existingBrandProfile.sectionReviews)
    ? existingBrandProfile.sectionReviews
    : {};
  const allowedSources = new Set(["user-provided", "website-extracted", "inferred", "legacy-unknown"]);
  const defaultSource = existingBrandProfile.schemaVersion === 1
    ? normalizeString(existingBrandProfile.source, "legacy-unknown")
    : existing ? "legacy-unknown" : "user-provided";
  const profileSource = allowedSources.has(defaultSource) ? defaultSource : "legacy-unknown";
  const extractedFields = Array.isArray(existingBrandProfile.extractedFields) ? existingBrandProfile.extractedFields : [];
  const inferredFields = Array.isArray(existingBrandProfile.inferredFields) ? existingBrandProfile.inferredFields : [];
  const sectionReviews = Object.fromEntries(
    BRAND_PROFILE_SECTION_IDS.map((section) => {
      const previous = isRecord(existingSectionReviews[section]) ? existingSectionReviews[section] : {};
      const previousSource = normalizeString(previous.source, profileSource);
      const retainedSource = allowedSources.has(previousSource) ? previousSource : "legacy-unknown";
      const source = modifiedSections.includes(section) ? "user-provided" : retainedSource;
      const isReviewed = reviewedSections.includes(section);
      return [
        section,
        buildSectionReviewMetadata(
          previous,
          source,
          isReviewed,
          modifiedSections.includes(section),
          userId,
          timestamp,
        ),
      ];
    }),
  );

  return {
    ...currentProperties,
    country: values.originCountry,
    brandProfile: {
      schemaVersion: 1,
      values,
      source: profileSource,
      savedAt: timestamp,
      savedBy: userId,
      reviewedSections,
      sectionReviews,
      extractedFields,
      inferredFields,
    },
  };
}

export async function saveBrandProfileAction(input: {
  brandId: string | null;
  expectedVersion: number | null;
  values: BrandProfileFields;
  reviewedSections: BrandProfileSectionId[];
}): Promise<BrandProfileSaveResult> {
  const parsed = saveProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      code: "VALIDATION_FAILED",
      message: "Some profile information is invalid or exceeds the permitted length. Review the fields and try again.",
    };
  }

  try {
    const session = await requireSession();
    const user = session.user;
    const workspaceId = user?.workspaceId;
    if (!user || !workspaceId) {
      return {
        success: false,
        code: "WORKSPACE_REQUIRED",
        message: "Complete Workspace setup before saving a Brand profile.",
      };
    }

    await requireRole("workspace_admin", workspaceId);

    return await TenantContextManager.runWithTenantContext(
      workspaceId,
      user.id,
      `brand-profile-save-${Date.now()}`,
      async () => {
        const client = TenantContextManager.getDbClient();
        if (!client) throw new Error("Tenant database client is unavailable.");

        // Serialize Brand-profile creation and edits within this Workspace.
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
          [workspaceId, "brand-profile"],
        );

        const websiteResult = await getWorkspaceWebsite(client, workspaceId, true);
        if (websiteResult.status === "missing") {
          return { success: false, code: "WEBSITE_REQUIRED", message: "This Workspace has no registered website. The profile was not saved." };
        }
        if (websiteResult.status === "ambiguous") {
          return { success: false, code: "WEBSITE_AMBIGUOUS", message: "More than one active website is attached to this Workspace. The profile was not saved." };
        }
        if (websiteResult.status === "inconsistent") {
          return { success: false, code: "WEBSITE_INCONSISTENT", message: "The stored website address is inconsistent. The profile was not saved." };
        }

        // Lock the current Brand rows before comparing the submitted version.
        await client.query(
          `SELECT id
           FROM brands
           WHERE organization_id = $1 AND deleted_at IS NULL
           ORDER BY created_at ASC, id ASC
           FOR UPDATE`,
          [workspaceId],
        );

        const repository = new BrandRepository();
        const result = await repository.findByOrganizationId(workspaceId, { limit: 100, offset: 0 });
        let currentBrand: Brand | null = null;

        if (parsed.data.brandId) {
          currentBrand = result.data.find((brand) => brand.id === parsed.data.brandId) ?? null;
          if (!currentBrand) {
            return { success: false, code: "BRAND_NOT_FOUND", message: "The selected Brand is no longer available. Reload the profile before saving." };
          }
          if (parsed.data.expectedVersion !== currentBrand.audit.version) {
            return {
              success: false,
              code: "VERSION_CONFLICT",
              currentVersion: currentBrand.audit.version,
              message: "This Brand profile was changed elsewhere. Your draft has been kept; reload the saved profile before applying further changes.",
            };
          }
          const currentBrandDomain = getBrandWebsiteDomain(currentBrand.website);
          if (!currentBrandDomain || currentBrandDomain !== websiteResult.website.domain) {
            return { success: false, code: "BRAND_WEBSITE_MISMATCH", message: "The selected Brand is linked to a different website. No changes were saved." };
          }
        } else if (result.data.length > 0) {
          return {
            success: false,
            code: result.data.length > 1 ? "BRAND_SELECTION_REQUIRED" : "PROFILE_CREATED_ELSEWHERE",
            message: "A Brand profile already exists in this Workspace. Reload the page and select it before saving.",
          };
        }

        const timestamp = new Date().toISOString();
        const values: BrandProfileFields = {
          ...parsed.data.values,
          brandName: parsed.data.values.brandName.trim(),
          aliases: Array.from(new Set(parsed.data.values.aliases.map((alias) => alias.trim()).filter(Boolean))),
        };
        const targetMarkets = splitTargetMarkets(values.targetMarkets);
        const previousValues = currentBrand
          ? toBrandProfileSnapshot(currentBrand, websiteResult.website).values
          : undefined;
        const modifiedSections = findModifiedSections(previousValues, values);
        const properties = buildBrandProfileProperties(
          currentBrand?.properties,
          values,
          parsed.data.reviewedSections,
          modifiedSections,
          user.id,
          timestamp,
        );
        properties.website = websiteResult.website.url;

        const nextBrand: Brand = currentBrand
          ? {
              ...currentBrand,
              name: values.brandName,
              website: websiteResult.website.url,
              industry: values.industry || undefined,
              country: values.originCountry || undefined,
              aliases: values.aliases,
              targetMarkets,
              properties,
              audit: {
                ...currentBrand.audit,
                updatedAt: timestamp,
                updatedBy: user.id,
                version: currentBrand.audit.version + 1,
              },
            }
          : {
              id: crypto.randomUUID(),
              organizationId: workspaceId,
              name: values.brandName,
              website: websiteResult.website.url,
              industry: values.industry || undefined,
              country: values.originCountry || undefined,
              aliases: values.aliases,
              targetMarkets,
              properties,
              audit: {
                createdAt: timestamp,
                updatedAt: timestamp,
                createdBy: user.id,
                updatedBy: user.id,
                version: 1,
              },
            };

        let saved: Brand;
        if (currentBrand) {
          if (parsed.data.expectedVersion === null) {
            return {
              success: false,
              code: "VERSION_REQUIRED",
              message: "Reload the saved Brand profile before editing it. The expected version is missing.",
            };
          }

          // Compare-and-swap the version in the UPDATE itself. The row lock above
          // serializes this action; the version predicate also protects against stale writers.
          const update = await client.query(
            `UPDATE brands
             SET name = $1,
                 canonical_domain = $2,
                 aliases = $3,
                 industry = $4,
                 target_markets = $5,
                 properties = $6::jsonb,
                 updated_at = $7,
                 updated_by = $8,
                 version = $9
             WHERE id = $10
               AND organization_id = $11
               AND deleted_at IS NULL
               AND version = $12
             RETURNING id`,
            [
              values.brandName,
              websiteResult.website.domain,
              values.aliases,
              values.industry || null,
              targetMarkets,
              JSON.stringify(properties),
              timestamp,
              user.id,
              currentBrand.audit.version + 1,
              currentBrand.id,
              workspaceId,
              parsed.data.expectedVersion,
            ],
          );

          if (!update.rowCount) {
            const latest = await repository.findById(workspaceId, currentBrand.id);
            return {
              success: false,
              code: "VERSION_CONFLICT",
              currentVersion: latest?.audit.version,
              message: "This Brand profile changed while you were editing it. Your draft has been kept; reload the saved profile before applying further changes.",
            };
          }

          const reloaded = await repository.findById(workspaceId, currentBrand.id);
          if (!reloaded) {
            throw new Error("The saved Brand profile could not be reloaded after update.");
          }
          saved = reloaded;
        } else {
          saved = await repository.save(nextBrand);
        }

        return {
          success: true,
          profile: toBrandProfileSnapshot(saved, websiteResult.website),
        };
      },
    );
  } catch (error) {
    console.error("[saveBrandProfileAction]", error);
    return {
      success: false,
      code: "SAVE_FAILED",
      message: getSafeErrorMessage(error),
    };
  }
}
