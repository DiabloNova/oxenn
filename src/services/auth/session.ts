import { cookies as nextCookies } from "next/headers";
import crypto from "crypto";
import { User, Session } from "@/types/auth";
import { TenantContextManager } from "@/core/database/tenant-context";
import { lockActiveUser, lockActiveWorkspace } from "@/services/auth/workspace-locks";

let cookiesFn = nextCookies;

/**
 * Utility to override cookies function for unit testing environments.
 */
export function setCookiesMock(mockFn: unknown) {
  cookiesFn = mockFn as typeof nextCookies;
}

/**
 * Exposes the active (or mocked) cookie store for session actions.
 */
export async function getCookieStore() {
  return await cookiesFn();
}

/** Synchronizes the tenant cookie after a Workspace attachment has committed. */
export async function setTenantCookie(workspaceId: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookiesFn();
  cookieStore.set("tenant_id", workspaceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

const COOKIE_NAME = "oxenn_session";
const SESSION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Creates a DB-backed session and sets secure cookies.
 */
export async function createSession(user: User): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + SESSION_EXPIRY_MS);

  await TenantContextManager.runWithSystemContext(user.id, "sys-login", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) {
      throw new Error("Failed to get DB client in system context");
    }

    // Serialize session creation with account deactivation so no new usable
    // session can be committed after the account has been soft-deleted.
    if (!(await lockActiveUser(client, user.id))) {
      throw new Error("Cannot create a session for an inactive account.");
    }

    if (user.workspaceId) {
      if (!(await lockActiveWorkspace(client, user.workspaceId))) {
        throw new Error("Cannot create a session for an inactive workspace.");
      }

      const { rows: memberships } = await client.query(
        `SELECT 1
         FROM organization_members
         WHERE organization_id = $1 AND user_id = $2
         LIMIT 1`,
        [user.workspaceId, user.id]
      );
      if (memberships.length === 0) {
        throw new Error("Cannot create a session without an active workspace membership.");
      }
      if (!user.role) {
        throw new Error("Cannot create a workspace session without an active role.");
      }
    } else if (user.role !== null) {
      throw new Error("A user without a Workspace cannot have a workspace role.");
    }

    await client.query(`
      INSERT INTO sessions (
        user_id, token_hash, workspace_id, role_snapshot, expires_at
      ) VALUES (
        $1, $2, $3, $4, $5
      )
    `, [user.id, tokenHash, user.workspaceId, user.role, expiresAt.toISOString()]);
  });

  const cookieStore = await cookiesFn();
  cookieStore.set(COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });

  // Keep setting plain cookies for legacy compatibility one-cycle deletion requirement
  if (user.workspaceId) {
    cookieStore.set("tenant_id", user.workspaceId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: expiresAt,
    });
  } else {
    cookieStore.delete("tenant_id");
  }
  cookieStore.set("user_id", user.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Parses and verifies the session token from the cookie, checking against the database.
 * Infrastructure failures remain errors (so callers can return 500), but their
 * underlying details are never exposed to API clients.
 */
export async function getSession(): Promise<Session | null> {
  try {
    const cookieStore = await cookiesFn();
    const cookie = cookieStore.get(COOKIE_NAME);
    if (!cookie || !cookie.value) {
      return null;
    }

    const rawToken = cookie.value;
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const sessionData = await TenantContextManager.runWithSystemContext(null, "sys-auth-check", async () => {
      const client = TenantContextManager.getDbClient();
      if (!client) {
        throw new Error("Failed to get DB client in system context");
      }
      const { rows } = await client.query(`
        SELECT s.id, s.user_id as "userId", s.workspace_id as "workspaceId", s.expires_at as "expiresAt", s.revoked_at as "revokedAt", s.replaced_by as "replacedBy",
               u.email, u.name, up.username,
               m.role
        FROM sessions s
        JOIN users u ON s.user_id = u.id AND u.deleted_at IS NULL
        LEFT JOIN organizations o ON o.id = s.workspace_id AND o.deleted_at IS NULL
        LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN organization_members m ON s.workspace_id = m.organization_id AND s.user_id = m.user_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()
          AND (s.workspace_id IS NULL OR o.id IS NOT NULL)
      `, [tokenHash]);

      return rows[0];
    });

    if (!sessionData) return null;
    // Fail closed if a session was revoked or superseded, even if a query/mock
    // unexpectedly returns such a row.
    if (sessionData.revokedAt || sessionData.replacedBy) return null;
    if (sessionData.workspaceId && !sessionData.role) return null; // Workspace sessions require an active membership and role

    return {
      user: {
        id: sessionData.userId,
        name: sessionData.name,
        email: sessionData.email,
        username: sessionData.username ?? null,
        role: sessionData.role,
        workspaceId: sessionData.workspaceId,
      },
      expiresAt: sessionData.expiresAt.toISOString(),
      status: "authenticated",
    };
  } catch {
    throw new Error("Unable to retrieve session");
  }
}

/**
 * Asserts that an active, valid session exists on the server, otherwise fails closed by throwing an error.
 */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session || !session.user) {
    throw new Error("Unauthorized: Active session is missing, invalid or expired.");
  }
  return session;
}

/**
 * Helper to retrieve only the User entity from a validated session.
 */
export async function getAuthenticatedUser(): Promise<User | null> {
  const session = await getSession();
  return session ? session.user : null;
}

/**
 * Invalidates the authoritative session on the server and deletes the cookies.
 */
export async function invalidateSession(): Promise<void> {
  const cookieStore = await cookiesFn();
  const cookie = cookieStore.get(COOKIE_NAME);

  try {
    if (cookie && cookie.value) {
      const rawToken = cookie.value;
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

      await TenantContextManager.runWithSystemContext(null, "sys-login", async () => {
        const client = TenantContextManager.getDbClient();
        if (!client) throw new Error("Failed to get DB client in system context");

        await client.query(`
          UPDATE sessions
          SET revoked_at = NOW()
          WHERE token_hash = $1 AND revoked_at IS NULL
        `, [tokenHash]);
      });
    }
  } finally {
    cookieStore.delete(COOKIE_NAME);
    cookieStore.delete("tenant_id");
    cookieStore.delete("user_id");
  }
}

export async function revokeAllForUser(userId: string): Promise<void> {
  await TenantContextManager.runWithSystemContext(userId, "sys-login", async () => {
    const client = TenantContextManager.getDbClient();
    if (!client) throw new Error("Failed to get DB client in system context");

    await client.query(`
      UPDATE sessions
      SET revoked_at = NOW()
      WHERE user_id = $1 AND revoked_at IS NULL
    `, [userId]);
  });
}
