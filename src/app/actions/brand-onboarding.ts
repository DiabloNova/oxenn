"use server";

import { createHash, randomUUID } from "crypto";
import { AuthorizationError } from "@/services/auth/authorization";
import { requireSession, getCookieStore } from "@/services/auth/session";
import { TenantContextManager } from "@/core/database/tenant-context";
import { lockActiveUser, lockActiveWorkspace } from "@/services/auth/workspace-locks";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";

export type BrandOnboardingInput = {
  organizationType: "brand";
  websiteUrl: string;
  brandName: string;
  aliases: string[];
  marketScope: "global" | "primary_plus_international" | "countrywide" | "regional" | "local";
  country: string;
  primaryLanguage: string;
};

const MARKET_SCOPES = new Set<BrandOnboardingInput["marketScope"]>([
  "global",
  "primary_plus_international",
  "countrywide",
  "regional",
  "local",
]);

/**
 * Completes the first-run Brand onboarding in one transaction.
 * A Workspace is never committed without its one initial Website, Brand,
 * and owner membership. The current user-only session is attached to that
 * Workspace before the transaction commits.
 */
export async function completeBrandOnboardingAction(input: BrandOnboardingInput) {
  const session = await requireSession();
  const user = session.user;
  if (!user) throw new AuthorizationError(401, "Unauthorized: No active session user.");

  // Idempotent retry: a previous request may have committed even if the client
  // did not receive its response.
  if (user.workspaceId) {
    return { success: true as const, workspaceId: user.workspaceId, alreadyCompleted: true as const };
  }

  if (!input || input.organizationType !== "brand") {
    throw new AuthorizationError(400, "The Brand onboarding path is required. Agency onboarding has a separate domain design.");
  }

  const brandName = typeof input.brandName === "string" ? input.brandName.trim() : "";
  const country = typeof input.country === "string" ? input.country.trim() : "";
  const primaryLanguage = typeof input.primaryLanguage === "string" ? input.primaryLanguage.trim() : "";
  if (!brandName || brandName.length > 160 || !country || country.length > 120 || !primaryLanguage || primaryLanguage.length > 64) {
    throw new AuthorizationError(400, "Brand name, country, and primary language are required.");
  }
  if (!MARKET_SCOPES.has(input.marketScope)) {
    throw new AuthorizationError(400, "Choose a valid target-market scope.");
  }

  const normalizedWebsite = normalizeWebsiteUrl(input.websiteUrl);
  if (!normalizedWebsite) {
    throw new AuthorizationError(400, "Enter a public HTTP(S) Website domain.");
  }
  const { domain, normalizedUrl } = normalizedWebsite;

  const aliases = Array.isArray(input.aliases)
    ? [...new Map(input.aliases
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 120)
        .map((value) => [value.toLocaleLowerCase(), value])).values()].slice(0, 20)
    : [];

  const cookieStore = await getCookieStore();
  const rawSessionToken = cookieStore.get("oxenn_session")?.value;
  if (!rawSessionToken) throw new AuthorizationError(401, "The authenticated session could not be verified.");
  const sessionTokenHash = createHash("sha256").update(rawSessionToken).digest("hex");

  const workspaceId = randomUUID();
  const websiteId = randomUUID();
  const brandId = randomUUID();
  const workspaceSlug = `ws-${workspaceId.slice(0, 8)}`;
  const properties = {
    organizationType: "brand",
    website: normalizedUrl,
    websiteId,
    marketScope: input.marketScope,
    country,
    primaryLanguage,
    provenance: {
      organizationType: "user_confirmed",
      website: "user_confirmed",
      brandName: "user_confirmed",
      aliases: "user_confirmed",
      marketScope: "user_confirmed",
      country: "user_confirmed",
      primaryLanguage: "user_confirmed",
    },
  };

  let provisioning: { workspaceId: string; alreadyCompleted: boolean };
  try {
    provisioning = await TenantContextManager.runWithSystemContext(user.id, "sys-create-workspace", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Failed to get DB client in system context");
      if (!(await lockActiveUser(client, user.id))) {
        throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
      }

      const { rows: sessionRows } = await client.query(
        `SELECT workspace_id AS "workspaceId"
         FROM sessions
         WHERE token_hash = $1
           AND user_id = $2
           AND revoked_at IS NULL
           AND expires_at > NOW()
         FOR UPDATE`,
        [sessionTokenHash, user.id],
      );
      if (sessionRows.length !== 1) {
        throw new AuthorizationError(401, "The authenticated onboarding session is no longer active.");
      }
      if (sessionRows[0].workspaceId) {
        return { workspaceId: String(sessionRows[0].workspaceId), alreadyCompleted: true };
      }

      const { rows: existingMemberships } = await client.query(
        `SELECT om.organization_id, om.role
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id AND o.deleted_at IS NULL
         WHERE om.user_id = $1
         ORDER BY om.created_at ASC, om.organization_id ASC
         LIMIT 1`,
        [user.id],
      );
      if (existingMemberships.length > 0) {
        const existingWorkspaceId = String(existingMemberships[0].organization_id);
        if (!(await lockActiveWorkspace(client, existingWorkspaceId))) {
          throw new AuthorizationError(409, "Your existing Workspace is no longer active. Please contact its administrator.");
        }

        // A user-only session may be left behind when another device completed
        // onboarding first. Reattach it to the same deterministic default
        // membership used by login and email verification instead of trapping
        // the user in an unrecoverable 409 loop.
        const { rows: attachedSessions } = await client.query(
          `UPDATE sessions s
           SET workspace_id = $1, role_snapshot = m.role
           FROM organization_members m
           WHERE m.organization_id = $1
             AND m.user_id = $3
             AND s.token_hash = $2
             AND s.user_id = $3
             AND s.workspace_id IS NULL
             AND s.revoked_at IS NULL
             AND s.expires_at > NOW()
           RETURNING s.id`,
          [existingWorkspaceId, sessionTokenHash, user.id],
        );
        if (attachedSessions.length !== 1) {
          throw new AuthorizationError(409, "The onboarding session could not be attached. Please sign in again.");
        }
        return { workspaceId: existingWorkspaceId, alreadyCompleted: true };
      }

      await client.query(
        "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)",
        [workspaceId, brandName, workspaceSlug],
      );

      await client.query(
        `INSERT INTO websites (
          id, organization_id, domain, normalized_url, status, created_by, updated_by
        ) VALUES ($1, $2, $3, $4, 'active', $5, $5)`,
        [websiteId, workspaceId, domain, normalizedUrl, user.id],
      );

      await client.query(
        `INSERT INTO brands (
          id, organization_id, name, canonical_domain, aliases, target_markets, properties, created_by, updated_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $8)`,
        [brandId, workspaceId, brandName, domain, aliases, [country], JSON.stringify(properties), user.id],
      );

      await client.query(
        "INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'workspace_admin')",
        [workspaceId, user.id],
      );

      const { rows: attachedSessions } = await client.query(
        `UPDATE sessions
         SET workspace_id = $1, role_snapshot = 'workspace_admin'
         WHERE token_hash = $2
           AND user_id = $3
           AND workspace_id IS NULL
           AND revoked_at IS NULL
           AND expires_at > NOW()
         RETURNING id`,
        [workspaceId, sessionTokenHash, user.id],
      );
      if (attachedSessions.length !== 1) {
        throw new AuthorizationError(409, "The onboarding session changed. Refresh the page and try again.");
      }
      return { workspaceId, alreadyCompleted: false };
    });
  } catch (error) {
    if (error instanceof AuthorizationError) throw error;
    console.error("Brand onboarding transaction failed.", error instanceof Error ? error.message : "Unknown database error");
    throw new AuthorizationError(500, "Brand onboarding could not be completed. Please try again.");
  }

  const expiresAt = session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  cookieStore.set("tenant_id", provisioning.workspaceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });

  return { success: true as const, workspaceId: provisioning.workspaceId, websiteId: provisioning.alreadyCompleted ? null : websiteId, brandId: provisioning.alreadyCompleted ? null : brandId, alreadyCompleted: provisioning.alreadyCompleted };
}
