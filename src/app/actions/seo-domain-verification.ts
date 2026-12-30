"use server";

import { resolveTxt } from "node:dns/promises";
import { z } from "zod";
import { TenantContextManager } from "@/core/database/tenant-context";
import { WebsiteRepository } from "@/features/ai-intelligence/repositories";
import {
  createDomainVerificationChallenge,
  hashDomainVerificationSessionToken,
  verifyDomainVerificationToken,
} from "@/features/seo/domain/domain-verification-challenge";
import { AuthorizationError, requireRole, requireWorkspaceSession } from "@/services/auth/authorization";
import { getCookieStore } from "@/services/auth/session";
import { mapErrorToResult } from "@/services/auth/error-mapping";

const verificationInputSchema = z.object({
  token: z.string().min(1).max(2048),
}).strict();

async function withActiveWebsite<T>(
  userId: string,
  workspaceId: string,
  work: (website: NonNullable<Awaited<ReturnType<WebsiteRepository["findByOrganizationId"]>>>) => Promise<T>,
): Promise<T | { success: false; error: string }> {
  return TenantContextManager.runWithTenantContext(
    workspaceId,
    userId,
    `req-seo-domain-verification-${Date.now()}`,
    async () => {
      const website = await new WebsiteRepository().findByOrganizationId(workspaceId, true);
      if (!website) {
        return { success: false as const, error: "WEBSITE_REQUIRED" };
      }
      if (website.audit.deletedAt) {
        return { success: false as const, error: "WEBSITE_REQUIRES_RESTORATION" };
      }
      return work(website);
    },
  );
}

/** Read the persisted verification state for the active Workspace Website. */
export async function getSeoDomainVerificationStatusAction() {
  try {
    const session = await requireWorkspaceSession();
    const workspaceId = session.user.workspaceId;
    const userId = session.user.id;

    return await withActiveWebsite(userId, workspaceId, async (website) => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Database client unavailable in SEO tenant context");
      const { rows } = await client.query(
        `SELECT website.domain,
                CASE WHEN proof.consumed_at IS NULL THEN 'unverified' ELSE 'verified' END AS status,
                CASE WHEN proof.consumed_at IS NULL THEN NULL ELSE 'dns_txt' END AS method,
                proof.consumed_at AS "verifiedAt"
         FROM websites AS website
         LEFT JOIN LATERAL (
           SELECT challenge.user_id, challenge.consumed_at
           FROM domain_verification_challenges AS challenge
           WHERE challenge.domain = website.domain
             AND challenge.consumed_at IS NOT NULL
           ORDER BY challenge.consumed_at DESC
           LIMIT 1
         ) AS proof ON TRUE
         WHERE website.id = $1
           AND website.organization_id = $2
           AND website.deleted_at IS NULL
         LIMIT 1`,
        [website.id, workspaceId],
      );
      if (rows.length !== 1) return { success: false as const, error: "WEBSITE_REQUIRED" };
      return { success: true as const, result: rows[0] };
    });
  } catch (error) {
    return mapErrorToResult(error);
  }
}

/** Start a short-lived, actor- and session-bound DNS TXT challenge for the Workspace Website. */
export async function startSeoDomainVerificationAction() {
  try {
    const session = await requireWorkspaceSession();
    const workspaceId = session.user.workspaceId;
    const userId = session.user.id;
    await requireRole("workspace_admin", workspaceId);

    const cookieStore = await getCookieStore();
    const rawSessionToken = cookieStore.get("oxenn_session")?.value;
    if (!rawSessionToken) throw new AuthorizationError(401, "The authenticated session could not be verified.");
    const sessionTokenHash = hashDomainVerificationSessionToken(rawSessionToken);

    return await withActiveWebsite(userId, workspaceId, async (website) => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Database client unavailable in SEO tenant context");

      const { rows: currentRows } = await client.query(
        `SELECT CASE WHEN proof.consumed_at IS NULL THEN 'unverified' ELSE 'verified' END AS status,
                proof.consumed_at AS "verifiedAt"
         FROM websites AS website
         LEFT JOIN LATERAL (
           SELECT challenge.consumed_at
           FROM domain_verification_challenges AS challenge
           WHERE challenge.domain = website.domain
             AND challenge.consumed_at IS NOT NULL
           ORDER BY challenge.consumed_at DESC
           LIMIT 1
         ) AS proof ON TRUE
         WHERE website.id = $1
           AND website.organization_id = $2
           AND website.deleted_at IS NULL
         LIMIT 1`,
        [website.id, workspaceId],
      );
      if (currentRows.length !== 1) return { success: false as const, error: "WEBSITE_REQUIRED" };
      if (currentRows[0].status === "verified") {
        return { success: true as const, result: { alreadyVerified: true as const, verifiedAt: currentRows[0].verifiedAt } };
      }

      const challenge = createDomainVerificationChallenge(userId, website.domain);
      await client.query(
        `DELETE FROM domain_verification_challenges
         WHERE user_id = $1 AND domain = $2 AND expires_at <= NOW() AND consumed_at IS NULL`,
        [userId, website.domain],
      );
      await client.query(
        `INSERT INTO domain_verification_challenges
          (id, user_id, session_token_hash, domain, nonce_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [challenge.challengeId, userId, sessionTokenHash, website.domain, challenge.nonceHash, challenge.expiresAt],
      );

      return { success: true as const, result: { alreadyVerified: false as const, verification: challenge.verification } };
    });
  } catch (error) {
    return mapErrorToResult(error);
  }
}

/** Verify DNS outside database transactions, then atomically revalidate and consume the challenge. */
export async function confirmSeoDomainVerificationAction(input: unknown) {
  try {
    const parsed = verificationInputSchema.safeParse(input);
    if (!parsed.success) return { success: false as const, error: "BadRequest" };

    const session = await requireWorkspaceSession();
    const workspaceId = session.user.workspaceId;
    const userId = session.user.id;
    await requireRole("workspace_admin", workspaceId);

    const cookieStore = await getCookieStore();
    const rawSessionToken = cookieStore.get("oxenn_session")?.value;
    if (!rawSessionToken) throw new AuthorizationError(401, "The authenticated session could not be verified.");
    const sessionTokenHash = hashDomainVerificationSessionToken(rawSessionToken);

    const prepared = await withActiveWebsite(userId, workspaceId, async (website) => {
      const payload = verifyDomainVerificationToken(parsed.data.token, userId, website.domain);
      if (!payload) return { success: false as const, error: "VERIFICATION_CHALLENGE_INVALID" };
      return {
        success: true as const,
        domain: website.domain,
        recordName: `_oxenn-verification.${website.domain}`,
        recordValue: `oxenn-domain-verification=${payload.nonce}`,
      };
    });
    if (!prepared.success) return prepared;

    // DNS can be slow. Never hold a tenant transaction or row locks while waiting.
    let recordExists = false;
    try {
      const records = await resolveTxt(prepared.recordName);
      recordExists = records.some((chunks) => chunks.join("") === prepared.recordValue);
    } catch {
      recordExists = false;
    }
    if (!recordExists) return { success: false as const, error: "DNS_RECORD_NOT_FOUND" };

    // Re-read the Website and validate the token again in a fresh transaction after DNS.
    return await withActiveWebsite(userId, workspaceId, async (website) => {
      if (website.domain !== prepared.domain) {
        return { success: false as const, error: "VERIFICATION_CHALLENGE_INVALID" };
      }

      const verifiedPayload = verifyDomainVerificationToken(parsed.data.token, userId, website.domain);
      if (!verifiedPayload) return { success: false as const, error: "VERIFICATION_CHALLENGE_INVALID" };

      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Database client unavailable in SEO tenant context");
      const { rows } = await client.query(
        `WITH active_organization AS MATERIALIZED (
           SELECT organization.id
           FROM organizations AS organization
           WHERE organization.id = $2
             AND organization.deleted_at IS NULL
           FOR SHARE
         ),
         active_website AS MATERIALIZED (
           SELECT website.id, website.domain
           FROM websites AS website
           INNER JOIN active_organization AS organization
             ON organization.id = website.organization_id
           WHERE website.id = $1
             AND website.organization_id = $2
             AND website.domain = $3
             AND website.deleted_at IS NULL
           FOR UPDATE OF website
         ),
         active_session AS MATERIALIZED (
           SELECT active_session.token_hash
           FROM sessions AS active_session
           WHERE active_session.user_id = $5
             AND active_session.token_hash = $6
             AND active_session.workspace_id = $2
             AND active_session.revoked_at IS NULL
             AND active_session.expires_at > statement_timestamp()
           FOR SHARE
         ),
         active_membership AS MATERIALIZED (
           SELECT membership.user_id
           FROM organization_members AS membership
           INNER JOIN active_organization AS organization
             ON organization.id = membership.organization_id
           WHERE membership.user_id = $5
             AND membership.organization_id = $2
             AND membership.role IN ('workspace_admin', 'super_admin')
           FOR SHARE OF membership
         ),
         consumed_challenge AS (
           UPDATE domain_verification_challenges AS challenge
           SET consumed_at = statement_timestamp()
           FROM active_website
           WHERE challenge.id = $4
             AND challenge.user_id = $5
             AND challenge.session_token_hash = $6
             AND challenge.domain = active_website.domain
             AND challenge.nonce_hash = $7
             AND challenge.expires_at = $8
             AND challenge.expires_at > statement_timestamp()
             AND challenge.consumed_at IS NULL
             AND EXISTS (
               SELECT 1
               FROM active_session
               WHERE active_session.token_hash = challenge.session_token_hash
             )
             AND EXISTS (
               SELECT 1
               FROM active_membership
               WHERE active_membership.user_id = challenge.user_id
             )
           RETURNING challenge.domain, challenge.user_id, challenge.consumed_at
         )
         SELECT active_website.domain,
                'verified'::text AS status,
                'dns_txt'::text AS method,
                consumed_challenge.consumed_at AS "verifiedAt"
         FROM active_website
         INNER JOIN consumed_challenge
           ON consumed_challenge.domain = active_website.domain`,
        [
          website.id,
          workspaceId,
          website.domain,
          verifiedPayload.challengeId,
          userId,
          sessionTokenHash,
          verifiedPayload.nonceHash,
          new Date(verifiedPayload.expiresAt),
        ],
      );
      if (rows.length !== 1) return { success: false as const, error: "VERIFICATION_CHALLENGE_INVALID" };
      return { success: true as const, result: rows[0] };
    });
  } catch (error) {
    return mapErrorToResult(error);
  }
}
