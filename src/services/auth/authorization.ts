import { NextRequest, NextResponse } from "next/server";
import { requireSession, getSession } from "./session";
import { UserRole } from "@/types/auth";
import { TenantContextManager } from "@/core/database/tenant-context";

export class AuthorizationError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Asserts that the authenticated user has workspace membership access for the target workspaceId.
 * - A super_admin can access any workspace.
 * - Otherwise, queries the database authoritatively to verify that the user is a member of the given workspace.
 * - This prevents any cross-tenant workspace membership bypass.
 */
export async function requireWorkspaceMembership(userId: string, workspaceId: string): Promise<void> {
  const session = await requireSession();

  if (!session.user) {
    throw new AuthorizationError(401, "Unauthorized: No active session user.");
  }

  if (session.user!.id !== userId) {
      throw new AuthorizationError(403, "Forbidden: User ID mismatch.");
  }
  if (!session.user.workspaceId) {
    throw new AuthorizationError(409, "Complete Website onboarding before accessing Workspace data.");
  }

  // Authoritatively verify membership against the database using system context
  const hasAccess = await TenantContextManager.runWithSystemContext(session.user!.id, "sys-auth-check", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) {
          throw new Error("Failed to get DB client in system context");
      }

      // Check if user is super_admin in their active workspace
      const { rows: activeRows } = await client.query(
          "SELECT m.role FROM organization_members m JOIN organizations o ON m.organization_id = o.id WHERE m.user_id = $1 AND m.organization_id = $2 AND o.deleted_at IS NULL",
          [userId, session.user!.workspaceId]
      );
      if (activeRows.length > 0 && activeRows[0].role === "super_admin") {
          return true; // A super_admin has access to all tenants/workspaces
      }

      // Normal membership check
      const { rows } = await client.query(
          "SELECT 1 FROM organization_members m JOIN organizations o ON m.organization_id = o.id WHERE m.user_id = $1 AND m.organization_id = $2 AND o.deleted_at IS NULL",
          [userId, workspaceId]
      );
      return rows.length > 0;
  });

  if (!hasAccess) {
    throw new AuthorizationError(403, "Forbidden: User is not a member of the requested workspace.");
  }
}

/**
 * Enforces RBAC permissions on the server.
 * Maps required roles to a hierarchy where:
 * - super_admin = 3
 * - workspace_admin = 2
 * - viewer = 1
 */
export async function requireRole(requiredRole: UserRole, targetWorkspaceId?: string): Promise<UserRole> {
  const session = await requireSession();
  if (!session.user) {
    throw new AuthorizationError(401, "Unauthorized: No active session user.");
  }
  if (!session.user.workspaceId) {
    throw new AuthorizationError(409, "Complete Website onboarding before requesting Workspace permissions.");
  }

  // Authoritatively fetch role from database instead of trusting session snapshot
  const dbRole = await TenantContextManager.runWithSystemContext(session.user!.id, "sys-auth-role-check", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) {
          throw new Error("Failed to get DB client in system context");
      }
      // First check if they are super_admin in their active workspace
      const { rows: activeRows } = await client.query(
          "SELECT m.role FROM organization_members m JOIN organizations o ON m.organization_id = o.id WHERE m.user_id = $1 AND m.organization_id = $2 AND o.deleted_at IS NULL",
          [session.user!.id, session.user!.workspaceId]
      );
      const activeRoleDb = activeRows.length > 0 ? activeRows[0].role : null;

      if (activeRoleDb === "super_admin") {
          return "super_admin";
      }

      // If targeting a different workspace and not super_admin, fetch role for target
      if (targetWorkspaceId && targetWorkspaceId !== session.user!.workspaceId) {
          const { rows: targetRows } = await client.query(
              "SELECT m.role FROM organization_members m JOIN organizations o ON m.organization_id = o.id WHERE m.user_id = $1 AND m.organization_id = $2 AND o.deleted_at IS NULL",
              [session.user!.id, targetWorkspaceId]
          );
          return targetRows.length > 0 ? targetRows[0].role : null;
      }

      return activeRoleDb;
  });

  if (!dbRole) {
      throw new AuthorizationError(403, "Forbidden: User is not a member of the requested workspace.");
  }
  const activeRole = dbRole as UserRole;

  const roleHierarchy: Record<UserRole, number> = {
    super_admin: 3,
    workspace_admin: 2,
    viewer: 1,
  };

  const userRoleValue = roleHierarchy[activeRole] || 0;
  const requiredRoleValue = roleHierarchy[requiredRole] || 0;

  if (userRoleValue < requiredRoleValue) {
    throw new AuthorizationError(403, `Forbidden: Insufficient privileges. Required role: "${requiredRole}".`);
  }

  return activeRole;
}

/**
 * Resolves API identity exclusively from the server-validated, database-backed
 * session cookie. Caller-supplied identity headers are never authentication.
 *
 * Integrations that need non-cookie authentication must use a separately
 * designed, cryptographically verified API credential instead of user headers.
 */
export async function authorizeApiRequest(_req: NextRequest): Promise<{ userId: string; tenantId: string }> {
  void _req;
  const session = await getSession();

  if (!session?.user) {
    throw new AuthorizationError(401, "Unauthorized: A valid authenticated session is required.");
  }
  if (!session.user.workspaceId) {
    throw new AuthorizationError(409, "Complete Website onboarding before using Workspace APIs.");
  }

  return {
    userId: session.user.id,
    tenantId: session.user.workspaceId,
  };
}


/** Convert a known authorization failure into a safe HTTP response. */
export function authorizationErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof AuthorizationError)) return null;

  const unauthorized = error.statusCode === 401;
  return NextResponse.json(
    { error: unauthorized ? "Unauthorized" : "Forbidden", message: error.message },
    { status: error.statusCode }
  );
}
