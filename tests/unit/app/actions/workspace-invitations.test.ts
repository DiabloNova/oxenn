import { describe, it, expect, vi, beforeEach } from "vitest";
import { acceptInvitationAction, inviteUserAction } from "@/app/actions/workspace";
import { createHash } from "crypto";
import { CaptureEmailSender } from "@/services/email/adapters";

const { queryMock, cookieStore, setTenantCookieMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
  cookieStore: { get: vi.fn(() => ({ value: "raw-session-token" })), set: vi.fn() },
  setTenantCookieMock: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({
  requireSession: vi.fn().mockResolvedValue({
    user: { id: "user-1", name: "Alice", email: "alice@example.com", workspaceId: null },
  }),
  getCookieStore: vi.fn(async () => cookieStore),
  setTenantCookie: setTenantCookieMock,
}));

vi.mock("@/services/auth/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/auth/authorization")>();
  return {
    ...actual,
    requireWorkspaceMembership: vi.fn(),
    requireRole: vi.fn().mockResolvedValue("workspace_admin"),
  };
});



const mockInsert = vi.fn().mockReturnValue({ values: vi.fn() });
const mockWhere = vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) });
const mockDirectWhere = vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([{ name: "Test Org" }]) });
const mockFrom = vi.fn().mockReturnValue({ innerJoin: vi.fn().mockReturnValue({ where: mockWhere }), where: mockDirectWhere });
const mockSelect = vi.fn().mockReturnValue({ from: mockFrom });
const mockUpdateWhere = vi.fn().mockResolvedValue([]);
const mockUpdateSet = vi.fn().mockReturnValue({ where: mockUpdateWhere });
const mockUpdate = vi.fn().mockReturnValue({ set: mockUpdateSet });

vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: vi.fn(async (tenantId, userId, purpose, callback) => {
      return await callback();
    }),
    runWithSystemContext: vi.fn(async (userId, purpose, callback) => {
      return await callback();
    }),
    getDbClient: vi.fn(() => ({ query: queryMock })),
  },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: vi.fn(),
    and: vi.fn(),
  };
});

vi.mock("drizzle-orm/node-postgres", () => ({
  drizzle: vi.fn(() => ({
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  })),
}));



describe("inviteUserAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "user-1" }], rowCount: 1 };
      }
      if (sql.includes("FROM organizations") && sql.includes("FOR UPDATE")) {
        return { rows: [{ id: "org-1" }], rowCount: 1 };
      }
      if (sql.includes("UPDATE sessions")) {
        return { rows: [{ id: "session-1" }], rowCount: 1 };
      }
      if (sql.includes("FROM organization_members m")) {
        return { rows: [{ organization_id: "org-1", role: "workspace_admin" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    CaptureEmailSender.clear();

  });

  it("attaches a user-only session to the invited Workspace in the same transaction", async () => {
    const invitation = {
      id: "invitation-1",
      organizationId: "invited-workspace",
      email: "alice@example.com",
      role: "viewer",
      expiresAt: new Date(Date.now() + 60_000),
    };
    mockDirectWhere.mockReturnValueOnce({
      limit: vi.fn().mockResolvedValue([invitation]),
    });

    const result = await acceptInvitationAction("invite-token");

    expect(result).toEqual({ success: true, workspaceId: "invited-workspace" });
    const attachCall = queryMock.mock.calls.find(([sql]) => String(sql).includes("UPDATE sessions"));
    expect(attachCall?.[0]).toContain("workspace_id = $1");
    expect(attachCall?.[0]).toContain("role_snapshot = $2");
    expect(attachCall?.[1]).toEqual([
      "invited-workspace",
      "viewer",
      createHash("sha256").update("raw-session-token").digest("hex"),
      "user-1",
    ]);
  });


  it("updates tenant cookie only after a user-only invitation transaction succeeds", async () => {
    mockDirectWhere.mockReturnValueOnce({ limit: vi.fn().mockResolvedValue([{
      id: "invitation-1", organizationId: "invited-workspace", email: "alice@example.com",
      role: "viewer", expiresAt: new Date(Date.now() + 60_000),
    }]) });

    await acceptInvitationAction("invite-token");

    expect(setTenantCookieMock).toHaveBeenCalledWith("invited-workspace", expect.any(Date));
  });

  it("does not update tenant cookie when invitation session attachment fails", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users") && sql.includes("FOR UPDATE")) return { rows: [{ id: "user-1" }], rowCount: 1 };
      if (sql.includes("FROM organizations") && sql.includes("FOR UPDATE")) return { rows: [{ id: "invited-workspace" }], rowCount: 1 };
      if (sql.includes("UPDATE sessions")) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 1 };
    });
    mockDirectWhere.mockReturnValueOnce({ limit: vi.fn().mockResolvedValue([{
      id: "invitation-1", organizationId: "invited-workspace", email: "alice@example.com",
      role: "viewer", expiresAt: new Date(Date.now() + 60_000),
    }]) });

    await expect(acceptInvitationAction("invite-token")).rejects.toThrow("session could not be attached");
    expect(setTenantCookieMock).not.toHaveBeenCalled();
  });

  it("rejects invalid workspace roles before creating an invitation", async () => {
    await expect(inviteUserAction("org-1", "test@test.com", "owner")).rejects.toThrow("Invalid workspace role");
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("does not expose the raw token in the response", async () => {
    const res = await inviteUserAction("org-1", "test@test.com", "viewer");
    expect(res).toEqual({ success: true });
    // Token is completely absent
    expect(res).not.toHaveProperty("token");
    expect(res).not.toHaveProperty("rawToken");
  });

  it("delivers the raw token via EmailSender adapter", async () => {
    await inviteUserAction("org-1", "test@test.com", "viewer");

    // Wait for unhandled promise of email to settle (microtasks)
    await new Promise(process.nextTick);

    const emails = CaptureEmailSender.capturedEmails;
    expect(emails).toHaveLength(1);
    expect(emails[0].to).toBe("test@test.com");
    expect(emails[0].templateId).toBe("workspace_invitation");
    expect(emails[0].params.url).toContain("token=");
    expect(emails[0].params.url).toMatch(/token=[a-f0-9-]{36}$/); // It's a randomUUID string
  });
});
