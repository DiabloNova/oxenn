"use server";

import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "crypto";
import { resolveTxt } from "node:dns/promises";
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
 * Completes the first-run Brand onboarding in one transaction.
 * A Workspace is never committed without its one initial Website, Brand,
 * and owner membership. First-time Website claims require a session-bound
 * DNS TXT proof of authority before the provisioning transaction begins.
 * The current user-only session is attached before the transaction commits.
 */
function isWebsiteDomainConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; constraint?: unknown };
  return databaseError.code === "23505" && databaseError.constraint === "idx_websites_domain";
}

const DOMAIN_VERIFICATION_TTL_MS = 60 * 60 * 1000;

type DomainVerificationPayload = {
  version: 1;
  userId: string;
  domain: string;
  expiresAt: number;
  nonce: string;
};

type DomainVerificationChallenge = {
  domain: string;
  token: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
  expiresAt: string;
};

function createDomainVerificationChallenge(
  sessionToken: string,
  userId: string,
  domain: string,
): DomainVerificationChallenge {
  const expiresAt = Date.now() + DOMAIN_VERIFICATION_TTL_MS;
  const payload: DomainVerificationPayload = {
    version: 1,
    userId,
    domain,
    expiresAt,
    nonce: randomBytes(18).toString("base64url"),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", sessionToken).update(encodedPayload).digest("base64url");
  const token = encodedPayload + "." + signature;
  const recordName = "_oxenn-verification." + domain;
  if (Buffer.byteLength(recordName, "ascii") > 253) {
    throw new AuthorizationError(400, "The canonical Website domain is too long to verify.");
  }
  return {
    domain,
    token,
    recordName,
    recordType: "TXT",
    recordValue: "oxenn-domain-verification=" + token,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

function verifyDomainVerificationToken(
  token: string,
  sessionToken: string,
  userId: string,
  domain: string,
): DomainVerificationPayload | null {
  const [encodedPayload, suppliedSignature, ...extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra.length > 0) return null;

  const expectedSignature = createHmac("sha256", sessionToken).update(encodedPayload).digest();
  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<DomainVerificationPayload>;
    if (
      payload.version !== 1 ||
      payload.userId !== userId ||
      payload.domain !== domain ||
      typeof payload.expiresAt !== "number" ||
      !Number.isSafeInteger(payload.expiresAt) ||
      payload.expiresAt <= Date.now() ||
      typeof payload.nonce !== "string" ||
      !/^[A-Za-z0-9_-]{20,64}$/.test(payload.nonce)
    ) {
      return null;
    }
    return payload as DomainVerificationPayload;
  } catch {
    return null;
  }
}

async function hasDomainVerificationRecord(challenge: DomainVerificationChallenge): Promise<boolean> {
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
  const { domain, normalizedUrl } = normalizedWebsite;

  const aliases = [...new Map(validInput.aliases
    .map((value) => value.trim())
    .map((value) => [value.toLocaleLowerCase(), value])).values()];

  const cookieStore = await getCookieStore();
  const rawSessionToken = cookieStore.get("oxenn_session")?.value;
  if (!rawSessionToken) throw new AuthorizationError(401, "The authenticated session could not be verified.");
  const sessionTokenHash = createHash("sha256").update(rawSessionToken).digest("hex");

  // Do not require a fresh domain proof when this session already belongs to a
  // Workspace or the user already has a membership to recover. The final
  // provisioning transaction repeats these checks under its own locks.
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

  if (requiresDomainVerification) {
    const challenge = createDomainVerificationChallenge(rawSessionToken, user.id, domain);
    if (!validInput.domainVerificationToken) {
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge };
    }
    const verifiedPayload = verifyDomainVerificationToken(
      validInput.domainVerificationToken,
      rawSessionToken,
      user.id,
      domain,
    );
    if (!verifiedPayload) {
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_REQUIRED" as const, verification: challenge };
    }
    const suppliedChallenge: DomainVerificationChallenge = {
      domain,
      token: validInput.domainVerificationToken,
      recordName: "_oxenn-verification." + domain,
      recordType: "TXT",
      recordValue: "oxenn-domain-verification=" + validInput.domainVerificationToken,
      expiresAt: new Date(verifiedPayload.expiresAt).toISOString(),
    };
    if (!(await hasDomainVerificationRecord(suppliedChallenge))) {
      return { success: false as const, errorCode: "DOMAIN_VERIFICATION_PENDING" as const, verification: suppliedChallenge };
    }
  }

  const workspaceId = randomUUID();
  const websiteId = randomUUID();
  const brandId = randomUUID();
  const workspaceSlug = `ws-${workspaceId.slice(0, 8)}`;
  const properties = {
    organizationType: "brand",
    website: normalizedUrl,
    websiteId,
    marketScope: validInput.marketScope,
    country,
    primaryLanguage,
    provenance: {
      organizationType: "user_confirmed",
      website: "dns_txt_verified",
      brandName: "user_confirmed",
      aliases: "user_confirmed",
      marketScope: "user_confirmed",
      country: "user_confirmed",
      primaryLanguage: "user_confirmed",
    },
  };

  let provisioning: { workspaceId: string; alreadyCompleted: boolean; outcome: "already_provisioned" | "existing_workspace" | "created" };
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
        [brandId, workspaceId, brandName, domain, aliases, [], JSON.stringify(properties), user.id],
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
      return { workspaceId, alreadyCompleted: false, outcome: "created" };
    });
  } catch (error) {
    if (isWebsiteDomainConflict(error)) {
      return { success: false as const, errorCode: "DOMAIN_ALREADY_CLAIMED" as const };
    }
    if (error instanceof AuthorizationError) throw error;
    console.error("Brand onboarding transaction failed.", error instanceof Error ? error.message : "Unknown database error");
    throw new AuthorizationError(500, "Brand onboarding could not be completed. Please try again.");
  }

  const expiresAt = session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  await setTenantCookie(provisioning.workspaceId, expiresAt);

  return { success: true as const, workspaceId: provisioning.workspaceId, websiteId: provisioning.alreadyCompleted ? null : websiteId, brandId: provisioning.alreadyCompleted ? null : brandId, alreadyCompleted: provisioning.alreadyCompleted, outcome: provisioning.outcome };
}
