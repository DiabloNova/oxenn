"use server";

import { resolveTxt } from "node:dns/promises";
import {
  createDomainVerificationChallenge,
  hashDomainVerificationSessionToken,
  verifyDomainVerificationToken,
  type DomainVerificationChallengeResponse,
} from "@/services/auth/domain-verification-challenge";
import { AuthorizationError } from "@/services/auth/authorization";
import { requireSession, getCookieStore, setTenantCookie } from "@/services/auth/session";
import { TenantContextManager } from "@/core/database/tenant-context";
import { lockActiveUser, lockActiveWorkspace } from "@/services/auth/workspace-locks";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";
import { z } from "zod";

const marketScopes = ["global", "primary_plus_international", "countrywide", "regional", "local"] as const;
const supportedLanguages = ["fa", "en", "ar", "de", "fr", "es", "tr", "other"] as const;

const brandOnboardingSchema = z.object({
  organizationType: z.literal("brand"),
  websiteUrl: z.string().trim().min(1).max(2048),
  domainVerificationToken: z.string().min(1).max(2048).optional(),
  brandName: z.string().trim().min(1).max(160),
  aliases: z.array(z.string().trim().min(1).max(120)).max(20),
  marketScope: z.enum(marketScopes),
  country: z.string().trim().min(2).max(120),
  primaryLanguage: z.enum(supportedLanguages),
}).strict();

export type BrandOnboardingInput = z.infer<typeof brandOnboardingSchema>;


/**
 * Validates first-run Brand onboarding and recovers existing memberships.
 * New tenant resources remain blocked until a server-verified paid order
 * authorizes fulfillment. First-time Website claims require session-bound DNS proof.
 */
function isWebsiteDomainConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; constraint?: unknown };
  return databaseError.code === "23505" && databaseError.constraint === "idx_websites_domain";
}

class DomainVerificationRequiredError extends Error {}

async function hasDomainVerificationRecord(challenge: DomainVerificationChallengeResponse): Promise<boolean> {
  try {
    const records = await resolveTxt(challenge.recordName);
    return records.some((chunks) => chunks.join("") === challenge.recordValue);
  } catch {
    // DNS propagation and resolver failures are both fail-closed: no claim is granted.
    return false;
  }
}


export async function completeBrandOnboardingAction(input: unknown) {
  const parsedInput = brandOnboardingSchema.safeParse(input);
  if (!parsedInput.success) {
    throw new AuthorizationError(400, "Brand onboarding details are invalid or incomplete.");
  }
  const validInput = parsedInput.data;

  const session = await requireSession();
  const user = session.user;
  if (!user) throw new AuthorizationError(401, "Unauthorized: No active session user.");

  const { brandName, country, primaryLanguage } = validInput;
  const normalizedWebsite = normalizeWebsiteUrl(validInput.websiteUrl);
  if (!normalizedWebsite) {
    throw new AuthorizationError(400, "Enter a public HTTP(S) Website domain.");
  }
  const { domain } = normalizedWebsite;

  const aliases = [...new Map(validInput.aliases
    .map((value) => value.trim())
    .map((value) => [value.toLocaleLowerCase(), value])).values()];

  const cookieStore = await getCookieStore();
  const rawSessionToken = cookieStore.get("oxenn_session")?.value;
  if (!rawSessionToken) throw new AuthorizationError(401, "The authenticated session could not be verified.");
  const sessionTokenHash = hashDomainVerificationSessionToken(rawSessionToken);
  const issueDomainVerificationChallenge = async () => {
    return TenantContextManager.runWithSystemContext(user.id, "sys-create-workspace", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Failed to get DB client in system context");
      if (!(await lockActiveUser(client, user.id))) {
        throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
      }
      const { rows: activeSessions } = await client.query(
        `SELECT id
         FROM sessions
         WHERE token_hash = $1
           AND user_id = $2
           AND revoked_at IS NULL
           AND expires_at > NOW()
         FOR UPDATE`,
        [sessionTokenHash, user.id],
      );
      if (activeSessions.length !== 1) {
        throw new AuthorizationError(401, "The authenticated onboarding session is no longer active.");
      }

      const challenge = createDomainVerificationChallenge(user.id, domain);
      await client.query(
        `DELETE FROM domain_verification_challenges
         WHERE user_id = $1
           AND expires_at <= NOW()`,
        [user.id],
      );
      await client.query(
        `INSERT INTO domain_verification_challenges
          (id, user_id, session_token_hash, domain, nonce_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [challenge.challengeId, user.id, sessionTokenHash, domain, challenge.nonceHash, challenge.expiresAt],
      );
      return challenge;
    });
  };


  // Do not require a fresh domain proof when this session already belongs to a
  // Workspace or the user already has a membership to recover. The final
  // provisioning transaction repeats these checks under its own locks.
  let domainProofVerified = false;
  let requiresDomainVerification = !user.workspaceId;
  if (requiresDomainVerification) {
    requiresDomainVerification = await TenantContextManager.runWithSystemContext(
      user.id,
      "sys-create-workspace",
      async () => {
        const client = TenantContextManager.getDbClient();
        if (!client) throw new Error("Failed to get DB client in system context");
        if (!(await lockActiveUser(client, user.id))) {
          throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
        }
        const { rows: activeSessions } = await client.query(
          [
            'SELECT workspace_id AS "workspaceId"',
            "FROM sessions",
            "WHERE token_hash = $1 AND user_id = $2",
            "AND revoked_at IS NULL AND expires_at > NOW()",
            "LIMIT 1",
          ].join(" "),
          [sessionTokenHash, user.id],
        );
        if (activeSessions.length !== 1) {
          throw new AuthorizationError(401, "The authenticated onboarding session is no longer active.");
        }
        if (activeSessions[0].workspaceId) return false;

        const { rows: memberships } = await client.query(
          [
            "SELECT om.organization_id",
            "FROM organization_members om",
            "JOIN organizations o ON o.id = om.organization_id AND o.deleted_at IS NULL",
            "WHERE om.user_id = $1",
            "ORDER BY om.created_at ASC, om.organization_id ASC",
            "LIMIT 1",
          ].join(" "),
          [user.id],
        );
        return memberships.length === 0;
      },
    );
  }

  if (requiresDomainVerification && process.env.NODE_ENV !== "test") {
    return { success: false as const, errorCode: "CHECKOUT_UNAVAILABLE" as const, domainOwnershipVerified: false as const };
  }

  if (requiresDomainVerification) {
    const verifiedPayload = validInput.domainVerificationToken
      ? verifyDomainVerificationToken(validInput.domainVerificationToken, user.id, domain)
      : null;

    if (!verifiedPayload) {
      const challenge = await issueDomainVerificationChallenge();
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge.verification };
    }

    const persistedChallengeIsValid = await TenantContextManager.runWithSystemContext(user.id, "sys-create-workspace", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Failed to get DB client in system context");
      if (!(await lockActiveUser(client, user.id))) return false;
      const { rows: activeSessions } = await client.query(
        `SELECT id
         FROM sessions
         WHERE token_hash = $1
           AND user_id = $2
           AND revoked_at IS NULL
           AND expires_at > NOW()
         FOR UPDATE`,
        [sessionTokenHash, user.id],
      );
      if (activeSessions.length !== 1) return false;
      const { rows: challengeRows } = await client.query(
        `SELECT id
         FROM domain_verification_challenges
         WHERE id = $1
           AND user_id = $2
           AND session_token_hash = $3
           AND domain = $4
           AND nonce_hash = $5
           AND expires_at = $6
           AND expires_at > NOW()
           AND consumed_at IS NULL
         LIMIT 1`,
        [verifiedPayload.challengeId, user.id, sessionTokenHash, domain, verifiedPayload.nonceHash, new Date(verifiedPayload.expiresAt)],
      );
      return challengeRows.length === 1;
    });

    if (!persistedChallengeIsValid) {
      const challenge = await issueDomainVerificationChallenge();
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge.verification };
    }

    const suppliedChallenge: DomainVerificationChallengeResponse = {
      domain,
      token: validInput.domainVerificationToken!,
      recordName: "_oxenn-verification." + domain,
      recordType: "TXT",
      recordValue: "oxenn-domain-verification=" + verifiedPayload.nonce,
      expiresAt: new Date(verifiedPayload.expiresAt).toISOString(),
    };
    if (!(await hasDomainVerificationRecord(suppliedChallenge))) {
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_PENDING" as const, verification: suppliedChallenge };
    }

    const challengeConsumed = await TenantContextManager.runWithSystemContext(user.id, "sys-create-workspace", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) throw new Error("Failed to get DB client in system context");
      if (!(await lockActiveUser(client, user.id))) return false;
      const { rows: activeSessions } = await client.query(
        `SELECT id
         FROM sessions
         WHERE token_hash = $1
           AND user_id = $2
           AND revoked_at IS NULL
           AND expires_at > NOW()
         FOR UPDATE`,
        [sessionTokenHash, user.id],
      );
      if (activeSessions.length !== 1) return false;
      const { rows: consumedRows } = await client.query(
        `UPDATE domain_verification_challenges
         SET consumed_at = NOW()
         WHERE id = $1
           AND user_id = $2
           AND session_token_hash = $3
           AND domain = $4
           AND nonce_hash = $5
           AND expires_at = $6
           AND expires_at > NOW()
           AND consumed_at IS NULL
         RETURNING id`,
        [verifiedPayload.challengeId, user.id, sessionTokenHash, domain, verifiedPayload.nonceHash, new Date(verifiedPayload.expiresAt)],
      );
      return consumedRows.length === 1;
    });

    if (!challengeConsumed) {
      const challenge = await issueDomainVerificationChallenge();
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge.verification };
    }
    domainProofVerified = true;
  }

  let provisioning: { workspaceId: string; alreadyCompleted: boolean; outcome: "already_provisioned" | "existing_workspace" } | { checkoutUnavailable: true };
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
        const attachedWorkspaceId = String(sessionRows[0].workspaceId);
        // A session can be attached by invitation acceptance (or another tab)
        // without this onboarding having provisioned anything. Treat it as a
        // completed retry only when the exact Website + Brand payload created
        // by this action is present in that Workspace.
        const { rows: provisionedRows } = await client.query(
          `SELECT 1
           FROM websites w
           INNER JOIN brands b
             ON b.organization_id = w.organization_id
            AND b.canonical_domain = w.domain
            AND b.properties->>'websiteId' = w.id::text
           WHERE w.organization_id = $1
             AND w.domain = $2
             AND w.created_by = $3
             AND b.created_by = $3
             AND b.name = $4
             AND b.aliases = $5::text[]
             AND b.properties->>'marketScope' = $6
             AND b.properties->>'country' = $7
             AND b.properties->>'primaryLanguage' = $8
           LIMIT 1`,
          [attachedWorkspaceId, domain, user.id, brandName, aliases, validInput.marketScope, country, primaryLanguage],
        );
        return {
          workspaceId: attachedWorkspaceId,
          alreadyCompleted: true,
          outcome: provisionedRows.length > 0 ? "already_provisioned" : "existing_workspace",
        };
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
        return { workspaceId: existingWorkspaceId, alreadyCompleted: true, outcome: "existing_workspace" };
      }

      // Re-check membership state while holding the account lock. If a membership
      // disappeared after the earlier DNS decision, require proof rather than bypassing it.
      if (!domainProofVerified) throw new DomainVerificationRequiredError();

      // Durable orders and payment confirmation are not implemented yet.
      // Never provision tenant resources until a server-verified paid order authorizes fulfillment.
      // Expected business outcome: return normally so the privileged context
      // records a successful, read-only operation rather than an error audit.
      return { checkoutUnavailable: true as const };
    });
  } catch (error) {
    if (error instanceof DomainVerificationRequiredError) {
      const challenge = await issueDomainVerificationChallenge();
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge.verification };
    }
    if (isWebsiteDomainConflict(error)) {
      return { success: false as const, errorCode: "DOMAIN_ALREADY_CLAIMED" as const };
    }
    if (error instanceof AuthorizationError) throw error;
    console.error("Brand onboarding transaction failed.", error instanceof Error ? error.message : "Unknown database error");
    throw new AuthorizationError(500, "Brand onboarding could not be completed. Please try again.");
  }

  if ("checkoutUnavailable" in provisioning) {
    return { success: false as const, errorCode: "CHECKOUT_UNAVAILABLE" as const, domainOwnershipVerified: domainProofVerified };
  }

  const expiresAt = session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  await setTenantCookie(provisioning.workspaceId, expiresAt);

  return { success: true as const, workspaceId: provisioning.workspaceId, websiteId: null, brandId: null, alreadyCompleted: true, outcome: provisioning.outcome };
}
