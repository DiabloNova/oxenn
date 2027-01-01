import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => {
  const cookieStore = {
    get: vi.fn(() => ({ value: "onboarding-session-token" })),
    set: vi.fn(),
    delete: vi.fn(),
  };
  const client = { query: vi.fn() };
  return {
    cookieStore,
    setTenantCookie: vi.fn(async (workspaceId: string, expiresAt: Date) => cookieStore.set("tenant_id", workspaceId, { httpOnly: true, sameSite: "strict", path: "/", expires: expiresAt })),
    client,
    requireSession: vi.fn(),
    getCookieStore: vi.fn(async () => cookieStore),
    runWithSystemContext: vi.fn(),
    getDbClient: vi.fn(() => client),
    lockActiveUser: vi.fn(),
    lockActiveWorkspace: vi.fn(),
  };
});

vi.mock("@/services/auth/session", () => ({
  requireSession: state.requireSession,
  getCookieStore: state.getCookieStore,
  setTenantCookie: state.setTenantCookie,
}));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithSystemContext: state.runWithSystemContext,
    getDbClient: state.getDbClient,
  },
}));
vi.mock("@/services/auth/workspace-locks", () => ({
  lockActiveUser: state.lockActiveUser,
  lockActiveWorkspace: state.lockActiveWorkspace,
}));

import { AuthorizationError } from "@/services/auth/authorization";
import { completeBrandOnboardingAction } from "@/app/actions/brand-onboarding";

afterEach(() => vi.unstubAllEnvs());

const validInput = {
  organizationType: "brand" as const,
  websiteUrl: "https://www.example.com/about",
  brandName: "Example",
  aliases: ["Example Inc.", "EXAMPLE"],
  marketScope: "countrywide" as const,
  country: "United States",
  primaryLanguage: "en",
};

describe("completeBrandOnboardingAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.requireSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "user@example.com", role: null, workspaceId: null },
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "authenticated",
    });
    state.lockActiveUser.mockResolvedValue(true);
    state.lockActiveWorkspace.mockResolvedValue(true);
    state.runWithSystemContext.mockImplementation(async (_userId, _purpose, work) => work());
    state.client.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT id") && sql.includes("FROM sessions")) return { rows: [{ id: "session-1" }] };
      if (sql.includes("FROM websites w")) return { rows: [] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      if (sql.includes("UPDATE sessions")) return { rows: [{ id: "session-1" }] };
      return { rows: [] };
    });
  });

  it("returns checkout unavailable without requiring domain ownership proof", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({ success: false, errorCode: "CHECKOUT_UNAVAILABLE" });
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("domain_verification_challenges"))).toBe(false);
  });

  it("recognizes a session already attached by a committed onboarding attempt", async () => {
    state.requireSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "user@example.com", role: "workspace_admin", workspaceId: "workspace-committed" },
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "authenticated",
    });
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: "workspace-committed" }] };
      if (sql.includes("FROM websites w")) return { rows: [{ "?column?": 1 }] };
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({
      success: true,
      workspaceId: "workspace-committed",
      websiteId: null,
      brandId: null,
      alreadyCompleted: true,
      outcome: "already_provisioned",
    });
    expect(state.runWithSystemContext).toHaveBeenCalledWith("user-1", "sys-create-workspace", expect.any(Function));
    expect(state.client.query).toHaveBeenCalledWith(expect.stringContaining("FROM websites w"), [
      "workspace-committed",
      "example.com",
      "user-1",
      "Example",
      ["Example Inc.", "EXAMPLE"],
      "countrywide",
      "United States",
      "en",
    ]);
    expect(state.cookieStore.set).toHaveBeenCalledWith(
      "tenant_id",
      "workspace-committed",
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it("returns the already-provisioned Workspace on an idempotent retry", async () => {
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: "workspace-existing" }] };
      if (sql.includes("FROM websites w")) return { rows: [{ "?column?": 1 }] };
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({
      success: true,
      workspaceId: "workspace-existing",
      websiteId: null,
      brandId: null,
      alreadyCompleted: true,
      outcome: "already_provisioned",
    });
    expect(state.client.query).not.toHaveBeenCalledWith(expect.stringContaining("INSERT INTO organizations"), expect.anything());
    expect(state.cookieStore.set).toHaveBeenCalledWith(
      "tenant_id",
      "workspace-existing",
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it("keeps the draft recoverable when an invitation attached the session without provisioning this onboarding", async () => {
    state.requireSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "user@example.com", role: "viewer", workspaceId: "invited-workspace" },
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "authenticated",
    });
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: "invited-workspace" }] };
      if (sql.includes("FROM websites w")) return { rows: [] };
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({
      success: true,
      workspaceId: "invited-workspace",
      websiteId: null,
      brandId: null,
      alreadyCompleted: true,
      outcome: "existing_workspace",
    });
    expect(state.client.query).toHaveBeenCalledWith(expect.stringContaining("FROM websites w"), expect.any(Array));
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO organizations"))).toBe(false);
  });

  it("reattaches a user-only session to the deterministic existing Workspace instead of looping", async () => {
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT om.organization_id")) {
        return { rows: [{ organization_id: "workspace-existing", role: "viewer" }] };
      }
      if (sql.includes("UPDATE sessions s") && sql.includes("FROM organization_members")) {
        return { rows: [{ id: "session-1" }] };
      }
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({
      success: true,
      workspaceId: "workspace-existing",
      websiteId: null,
      brandId: null,
      alreadyCompleted: true,
      outcome: "existing_workspace",
    });
    expect(state.lockActiveWorkspace).toHaveBeenCalledWith(state.client, "workspace-existing");
    const attach = state.client.query.mock.calls.find(([sql]) => String(sql).includes("UPDATE sessions s"));
    expect(attach?.[0]).toContain("role_snapshot = m.role");
    expect(attach?.[0]).toContain("s.workspace_id IS NULL");
    expect(attach?.[1]).toEqual(["workspace-existing", expect.any(String), "user-1"]);
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO organizations"))).toBe(false);
    expect(state.cookieStore.set).toHaveBeenCalledWith("tenant_id", "workspace-existing", expect.anything());
  });

  it.each(["http://127.0.0.1", "http://10.0.0.1", "http://localhost", "http://service.local", "http://192.168.1.20"])("rejects private or internal Website URL %s before creating data", async (websiteUrl) => {
    await expect(completeBrandOnboardingAction({ ...validInput, websiteUrl })).rejects.toBeInstanceOf(AuthorizationError);
    expect(state.runWithSystemContext).not.toHaveBeenCalled();
    expect(state.client.query).not.toHaveBeenCalled();
  });

  it("does not attempt a permanent domain claim before paid checkout exists", async () => {
    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toEqual({ success: false, errorCode: "CHECKOUT_UNAVAILABLE" });
    expect(state.cookieStore.set).not.toHaveBeenCalled();
    expect(state.client.query.mock.calls.some(([sql]) => /INSERT INTO (organizations|websites|brands|organization_members)/.test(String(sql)))).toBe(false);
  });

  it("rejects invalid Website URLs before entering privileged database context", async () => {
    await expect(completeBrandOnboardingAction({ ...validInput, websiteUrl: "javascript:alert(1)" }))
      .rejects.toBeInstanceOf(AuthorizationError);
    expect(state.runWithSystemContext).not.toHaveBeenCalled();
    expect(state.client.query).not.toHaveBeenCalled();
  });


  it.each([
    [null, "null input"],
    ["brand", "primitive input"],
    [{ ...validInput, brandName: " ".repeat(2) }, "empty brand name"],
    [{ ...validInput, brandName: "x".repeat(161) }, "overlong brand name"],
    [{ ...validInput, aliases: ["x".repeat(121)] }, "overlong alias"],
    [{ ...validInput, aliases: Array.from({ length: 21 }, (_, index) => `Alias ${index}`) }, "too many aliases"],
    [{ ...validInput, country: "X" }, "short country"],
    [{ ...validInput, primaryLanguage: "xx" }, "unsupported language"],
    [{ ...validInput, marketScope: "continent" }, "unsupported market scope"],
    [{ ...validInput, marketScope: "local", marketCity: "", marketRegion: "Bavaria" }, "local market without city"],
    [{ ...validInput, marketScope: "local", marketCity: "Munich", marketRegion: "" }, "local market without region"],
    [{ ...validInput, marketScope: "regional", marketRegion: "" }, "regional market without region"],
    [{ ...validInput, websiteUrl: 42 }, "non-string website URL"],
    [{ ...validInput, unexpected: true }, "unknown input property"],
  ])("rejects runtime-invalid onboarding data (%s)", async (input: unknown, _description: string) => {
    await expect(completeBrandOnboardingAction(input)).rejects.toBeInstanceOf(AuthorizationError);
    expect(state.runWithSystemContext).not.toHaveBeenCalled();
    expect(state.client.query).not.toHaveBeenCalled();
  });

  it("does not commit provisioning when the session attachment affects no active row", async () => {
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT id") && sql.includes("FROM sessions")) return { rows: [{ id: "session-1" }] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      if (sql.includes("UPDATE sessions")) return { rows: [] };
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);
    expect(result).toEqual({ success: false, errorCode: "CHECKOUT_UNAVAILABLE" });
    const statements = state.client.query.mock.calls.map(([sql]) => String(sql));
    expect(statements.some((sql) => /INSERT INTO (organizations|websites|brands|organization_members)/.test(sql))).toBe(false);
    expect(state.cookieStore.set).not.toHaveBeenCalled();
  });

  it("reconciles a stale user-only session when another device has already created a membership", async () => {
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [{ organization_id: "workspace-from-other-device", role: "workspace_admin" }] };
      if (sql.includes("UPDATE sessions s")) return { rows: [{ id: "session-1" }] };
      return { rows: [] };
    });

    const result = await completeBrandOnboardingAction(validInput);
    expect(result).toMatchObject({ success: true, workspaceId: "workspace-from-other-device", alreadyCompleted: true, outcome: "existing_workspace" });
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO organizations"))).toBe(false);
  });

  it("does not provision resources for concurrent requests while checkout is unavailable", async () => {
    state.cookieStore.get.mockImplementation(() => ({ value: "shared-concurrent-session-token" }));
    let queue = Promise.resolve();
    state.runWithSystemContext.mockImplementation(async (_userId, _purpose, work) => {
      const previous = queue;
      let release!: () => void;
      queue = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try { return await work(); } finally { release(); }
    });
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT id") && sql.includes("FROM sessions")) return { rows: [{ id: "session-1" }] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      return { rows: [] };
    });
    const results = await Promise.all([
      completeBrandOnboardingAction(validInput),
      completeBrandOnboardingAction(validInput),
    ]);
    expect(results).toEqual([
      { success: false, errorCode: "CHECKOUT_UNAVAILABLE" },
      { success: false, errorCode: "CHECKOUT_UNAVAILABLE" },
    ]);
    expect(state.client.query.mock.calls.some(([sql]) => /INSERT INTO (organizations|websites|brands|organization_members)/.test(String(sql)))).toBe(false);
    expect(state.cookieStore.set).not.toHaveBeenCalled();
  });

  it("does not create a Workspace for the Agency path before its domain model is approved", async () => {
    await expect(completeBrandOnboardingAction({ ...validInput, organizationType: "agency" as never }))
      .rejects.toBeInstanceOf(AuthorizationError);
    expect(state.runWithSystemContext).not.toHaveBeenCalled();
  });
});
