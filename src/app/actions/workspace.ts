"use server";

import { AuthorizationError } from "@/services/auth/authorization";
import { requireSession, createSession, getCookieStore, setTenantCookie } from "@/services/auth/session";
import { requireWorkspaceMembership, requireRole } from "@/services/auth/authorization";
import { TenantContextManager } from "@/core/database/tenant-context";
import { drizzle } from "drizzle-orm/node-postgres";
import { users, organizations, organizationMembers, organizationInvitations, websites } from "../../../database/schema";
import { eq, and, isNull } from "drizzle-orm";
import { randomUUID, createHash } from "crypto";
import crypto from "crypto";
import { cookies } from "next/headers";
import { getEmailSender } from "@/services/email/adapters";
import { lockActiveUser, lockActiveWorkspace } from "@/services/auth/workspace-locks";
import { canChangeWorkspaceMember } from "@/services/auth/workspace-admin-invariant";
import type { UserRole } from "@/types/auth";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";


/**
 * Serialize every operation that can reduce workspace administrators on the
 * organization row. All such operations (including account deactivation) must
 * acquire this same lock before reading the administrator count.
 */
async function lockWorkspaceAndVerifyAdmin(
  client: NonNullable<ReturnType<typeof TenantContextManager.getDbClient>>,
  workspaceId: string,
  actorUserId: string,
  actorRole: UserRole
): Promise<boolean> {
  // Match account deactivation's user → workspace lock order. This makes a
  // previously verified super_admin override unusable after account closure.
  if (!(await lockActiveUser(client, actorUserId))) {
    throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
  }

  const workspaceIsActive = await lockActiveWorkspace(client, workspaceId);

  if (!workspaceIsActive) return false;

  // Re-check the direct target-workspace membership after taking the lock.
  // requireRole performed the authoritative cross-workspace role lookup before
  // this tenant transaction; carry its result in instead of opening a second
  // system transaction while this one holds the organization row lock.
  const { rows: actorRows } = await client.query(
    `SELECT m.role
     FROM organization_members m
     INNER JOIN users u ON u.id = m.user_id AND u.deleted_at IS NULL
     WHERE m.user_id = $1 AND m.organization_id = $2`,
    [actorUserId, workspaceId]
  );
  const targetRole = actorRows[0]?.role;

  if (
    targetRole !== "workspace_admin" &&
    targetRole !== "super_admin" &&
    actorRole !== "super_admin"
  ) {
    throw new AuthorizationError(403, "Forbidden: Workspace administrator privileges are no longer active.");
  }

  return true;
}

export async function createWorkspaceAction(name: string, websiteUrl: unknown) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
  if (!session.user.workspaceId) {
    throw new AuthorizationError(409, "Use guided Website onboarding to create the first Workspace.");
  }

  const normalizedName = name.trim();
  if (!normalizedName) throw new AuthorizationError(400, "Workspace name is required.");

  const normalizedWebsite = normalizeWebsiteUrl(websiteUrl);
  if (!normalizedWebsite) {
    throw new AuthorizationError(400, "A valid Website domain or absolute HTTP(S) URL is required.");
  }
  const { domain, normalizedUrl } = normalizedWebsite;

  const orgId = randomUUID();
  const orgSlug = `${normalizedName.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${randomUUID().slice(0, 4)}`;
  const websiteId = randomUUID();

  // The system-context lease owns one transaction: no Workspace can commit without
  // its initial Website and administrator membership.
  await TenantContextManager.runWithSystemContext(session.user.id, "sys-create-workspace", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in system context");
    if (!(await lockActiveUser(client, session.user!.id))) {
      throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
    }

    const db = drizzle(client);
    await db.insert(organizations).values({ id: orgId, name: normalizedName, slug: orgSlug });
    await db.insert(websites).values({
      id: websiteId,
      organizationId: orgId,
      domain,
      normalizedUrl,
      status: "active",
      createdBy: session.user!.id,
      updatedBy: session.user!.id
    });
    await db.insert(organizationMembers).values({
      organizationId: orgId,
      userId: session.user!.id,
      role: "workspace_admin"
    });
  });

  return { id: orgId, name: normalizedName, slug: orgSlug, website: { id: websiteId, domain, normalizedUrl } };
}

export async function listWorkspacesAction() {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");

  return await TenantContextManager.runWithSystemContext(session.user.id, "sys-list-workspaces", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in system context");
    const db = drizzle(client);

    const records = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        role: organizationMembers.role
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
      .where(and(
        eq(organizationMembers.userId, session.user!.id),
        isNull(organizations.deletedAt)
      ));

    return records;
  });
}

export async function inviteUserAction(workspaceId: string, email: string, role: string) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
  if (role === "super_admin") throw new AuthorizationError(403, "Forbidden: super_admin can only be assigned by operators.");
  if (role !== "workspace_admin" && role !== "viewer") {
    throw new AuthorizationError(400, "Bad Request: Invalid workspace role.");
  }
  await requireWorkspaceMembership(session.user.id, workspaceId);
  const actorRole = await requireRole("workspace_admin", workspaceId);

  // Fail before creating a pending invitation if the transactional sender is unavailable.
  const sender = getEmailSender();

  const result = await TenantContextManager.runWithTenantContext(workspaceId, session.user.id, "ctx-invite-user", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in tenant context");

    const workspaceIsActive = await lockWorkspaceAndVerifyAdmin(
      client,
      workspaceId,
      session.user!.id,
      actorRole
    );
    if (!workspaceIsActive) {
      throw new AuthorizationError(403, "Forbidden: Workspace is inactive or administrator access was revoked.");
    }

    const db = drizzle(client);
    const existing = await db
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .innerJoin(users, eq(organizationMembers.userId, users.id))
      .where(and(
        eq(users.email, email),
        eq(organizationMembers.organizationId, workspaceId)
      ))
      .limit(1);
    if (existing.length > 0) throw new Error("User already exists in workspace.");

    const token = randomUUID();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.insert(organizationInvitations).values({
      organizationId: workspaceId,
      email,
      role,
      tokenHash,
      expiresAt
    });

    const orgs = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, workspaceId)).limit(1);
    return {
      email,
      workspaceName: orgs[0]?.name || "Workspace",
      token,
      tokenHash,
      inviterName: session.user!.name
    };
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  try {
    await sender.send({
      to: result.email,
      templateId: "workspace_invitation",
      params: {
        workspaceName: result.workspaceName,
        inviterName: result.inviterName,
        url: `${appUrl}/en/accept-invite?token=${result.token}`
      }
    });
  } catch (error) {
    console.error("Workspace invitation email delivery failed.", error);
    try {
      await TenantContextManager.runWithTenantContext(workspaceId, session.user.id, "ctx-revoke-undelivered-invite", async () => {
        const client = TenantContextManager.getDbClient();
        if (!client) throw new Error("Failed to get DB client in tenant context");
        await client.query(
          "UPDATE organization_invitations SET status = 'revoked', updated_at = NOW() WHERE organization_id = $1 AND token_hash = $2 AND status = 'pending'",
          [workspaceId, result.tokenHash],
        );
      });
    } catch (cleanupError) {
      console.error("Failed to revoke an undelivered workspace invitation.", cleanupError);
    }
    throw new Error("The invitation could not be delivered. Please retry; no active invitation will be shared.");
  }

  return { success: true };


}

export async function acceptInvitationAction(token: string) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");

  const attachUserOnlySession = !session.user.workspaceId;
  const cookieStore = attachUserOnlySession ? await getCookieStore() : null;
  const rawSessionToken = cookieStore?.get("oxenn_session")?.value;
  if (attachUserOnlySession && !rawSessionToken) {
    throw new AuthorizationError(401, "The authenticated session could not be verified.");
  }
  const sessionTokenHash = rawSessionToken
    ? crypto.createHash("sha256").update(rawSessionToken).digest("hex")
    : null;

  const result = await TenantContextManager.runWithSystemContext(session.user.id, "sys-accept-invitation", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in system context");
    if (!(await lockActiveUser(client, session.user!.id))) {
      throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
    }

    const db = drizzle(client);
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const invites = await db
      .select()
      .from(organizationInvitations)
      .where(and(
        eq(organizationInvitations.tokenHash, tokenHash),
        eq(organizationInvitations.status, "pending")
      ))
      .limit(1);

    if (invites.length === 0) throw new Error("Invalid or expired invitation");

    const invite = invites[0];
    if (new Date(invite.expiresAt) < new Date()) {
      await db.update(organizationInvitations).set({ status: "expired" }).where(eq(organizationInvitations.id, invite.id));
      throw new Error("Invitation expired");
    }

    if (invite.email !== session.user!.email) {
      throw new Error("Invitation email does not match authenticated user");
    }

    // Serialize acceptance with Workspace closure and re-check active state.
    if (!(await lockActiveWorkspace(client, invite.organizationId))) {
      throw new Error("Workspace is inactive");
    }

    await db.insert(organizationMembers).values({
      organizationId: invite.organizationId,
      userId: session.user!.id,
      role: invite.role
    });

    await db.update(organizationInvitations).set({ status: "accepted" }).where(eq(organizationInvitations.id, invite.id));

    // An accepted invitation is an explicit Workspace choice. Attach a
    // user-only session to that exact membership in the same transaction so
    // the user can enter the dashboard without logout/login recovery.
    if (attachUserOnlySession) {
      const { rows: attachedSessions } = await client.query(
        `UPDATE sessions
         SET workspace_id = $1, role_snapshot = $2
         WHERE token_hash = $3
           AND user_id = $4
           AND workspace_id IS NULL
           AND revoked_at IS NULL
           AND expires_at > NOW()
         RETURNING id`,
        [invite.organizationId, invite.role, sessionTokenHash, session.user!.id]
      );
      if (attachedSessions.length !== 1) {
        throw new AuthorizationError(409, "The invitation was accepted but the session could not be attached. Please sign in again.");
      }
    }

    return { success: true, workspaceId: invite.organizationId };
  });

  // Update the tenant cookie only after the system transaction has committed.
  if (attachUserOnlySession) {
    await setTenantCookie(
      result.workspaceId,
      session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + 24 * 60 * 60 * 1000),
    );
  }
  return result;
}

export async function removeMemberAction(workspaceId: string, memberId: string) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
  await requireWorkspaceMembership(session.user.id, workspaceId);
  const actorRole = await requireRole("workspace_admin", workspaceId);

  return await TenantContextManager.runWithTenantContext(workspaceId, session.user.id, "ctx-remove-member", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in tenant context");

    const workspaceIsActive = await lockWorkspaceAndVerifyAdmin(
      client,
      workspaceId,
      session.user!.id,
      actorRole
    );
    if (!workspaceIsActive) return { success: false, errorCode: "WORKSPACE_INACTIVE" as const };

    const changeDecision = await canChangeWorkspaceMember(client, workspaceId, memberId, { kind: "remove" });
    if (changeDecision === "target_not_found") {
      return { success: false, errorCode: "MEMBER_NOT_FOUND" as const };
    }
    if (changeDecision === "last_admin") {
      return { success: false, errorCode: "LAST_WORKSPACE_ADMIN" as const };
    }

    await client.query(
      `DELETE FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [workspaceId, memberId]
    );

    await client.query(
      `UPDATE sessions
       SET revoked_at = NOW()
       WHERE user_id = $1 AND workspace_id = $2 AND revoked_at IS NULL`,
      [memberId, workspaceId]
    );

    return { success: true as const };
  });
}

export async function updateMemberRoleAction(workspaceId: string, memberId: string, role: string) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");
  if (role === "super_admin") throw new AuthorizationError(403, "Forbidden: super_admin can only be assigned by operators.");
  if (role !== "workspace_admin" && role !== "viewer") {
    throw new AuthorizationError(400, "Bad Request: Invalid workspace role.");
  }
  await requireWorkspaceMembership(session.user.id, workspaceId);
  const actorRole = await requireRole("workspace_admin", workspaceId);

  return await TenantContextManager.runWithTenantContext(workspaceId, session.user.id, "ctx-update-role", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in tenant context");

    const workspaceIsActive = await lockWorkspaceAndVerifyAdmin(
      client,
      workspaceId,
      session.user!.id,
      actorRole
    );
    if (!workspaceIsActive) return { success: false, errorCode: "WORKSPACE_INACTIVE" as const };

    const changeDecision = await canChangeWorkspaceMember(client, workspaceId, memberId, { kind: "role", newRole: role });
    if (changeDecision === "target_not_found") {
      return { success: false, errorCode: "MEMBER_NOT_FOUND" as const };
    }
    if (changeDecision === "last_admin") {
      return { success: false, errorCode: "LAST_WORKSPACE_ADMIN" as const };
    }

    await client.query(
      `UPDATE organization_members
       SET role = $3, updated_at = NOW()
       WHERE organization_id = $1 AND user_id = $2`,
      [workspaceId, memberId, role]
    );

    return { success: true as const };
  });
}

export async function switchWorkspaceAction(workspaceId: string) {
  const session = await requireSession();
  if (!session.user) throw new AuthorizationError(401, "Unauthorized: No active session user.");

  await requireWorkspaceMembership(session.user.id, workspaceId);

  const cookieStore = await getCookieStore();
  const cookie = cookieStore.get("oxenn_session");
  if (!cookie || !cookie.value) throw new Error("Unauthorized");

  const rawOldToken = cookie.value;
  const oldTokenHash = crypto.createHash("sha256").update(rawOldToken).digest("hex");

  const rawNewToken = crypto.randomBytes(32).toString("base64url");
  const newTokenHash = crypto.createHash("sha256").update(rawNewToken).digest("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Re-fetch role for new workspace
  const newRole = await TenantContextManager.runWithSystemContext(session.user.id, "sys-switch-workspace", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in system context");

    if (!(await lockActiveUser(client, session.user!.id))) {
      throw new AuthorizationError(401, "Unauthorized: Account is no longer active.");
    }

    if (!(await lockActiveWorkspace(client, workspaceId))) {
      throw new AuthorizationError(403, "Forbidden: Workspace is inactive.");
    }

    const { rows } = await client.query(`
      SELECT role FROM organization_members
      WHERE user_id = $1 AND organization_id = $2
    `, [session.user!.id, workspaceId]);

    const role = rows[0]?.role;
    if (!role) throw new Error("Membership not found");

    const { rows: newSessionRows } = await client.query(`
      INSERT INTO sessions (user_id, token_hash, workspace_id, role_snapshot, expires_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, [session.user!.id, newTokenHash, workspaceId, role, expiresAt.toISOString()]);

    const newSessionId = newSessionRows[0].id;

    const upd = await client.query(`
      UPDATE sessions
      SET revoked_at = NOW(), replaced_by = $1
      WHERE token_hash = $2 AND user_id = $3 AND revoked_at IS NULL AND expires_at > NOW()
    `, [newSessionId, oldTokenHash, session.user!.id]);

    if (upd.rowCount !== 1) {
      throw new Error("Unauthorized: session no longer valid");
    }

    return role;
  });

  cookieStore.set("oxenn_session", rawNewToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });

  return { success: true, workspaceId };
}
