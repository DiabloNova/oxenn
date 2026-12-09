import { beforeEach, describe, expect, it, vi } from "vitest";

const dnsState = vi.hoisted(() => ({ resolveTxt: vi.fn(), records: [] as string[] }));

vi.mock("node:dns/promises", () => ({
  resolveTxt: dnsState.resolveTxt,
}));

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

const validInput = {
  organizationType: "brand" as const,
  websiteUrl: "https://www.example.com/about",
  brandName: "Example",
  aliases: ["Example Inc.", "EXAMPLE"],
  marketScope: "countrywide" as const,
  country: "United States",
  primaryLanguage: "en",
};

async function completeWithDomainProof(input = validInput) {
  const challengeResult = await completeBrandOnboardingAction(input);
  if (challengeResult.success || challengeResult.errorCode !== "DOMAIN_VERIFICATION_REQUIRED") {
    throw new Error("Expected the server to issue a domain verification challenge.");
  }
  dnsState.records.push(challengeResult.verification.recordValue);
  return completeBrandOnboardingAction({
    ...input,
    domainVerificationToken: challengeResult.verification.token,
  });
}

describe("completeBrandOnboardingAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dnsState.records.length = 0;
    dnsState.resolveTxt.mockImplementation(async () => dnsState.records.map((value) => [value]));
    state.requireSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "user@example.com", role: null, workspaceId: null },
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "authenticated",
    });
    state.lockActiveUser.mockResolvedValue(true);
    state.lockActiveWorkspace.mockResolvedValue(true);
    state.runWithSystemContext.mockImplementation(async (_userId, _purpose, work) => work());
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("FROM websites w")) return { rows: [] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      if (sql.includes("UPDATE sessions")) return { rows: [{ id: "session-1" }] };
      return { rows: [] };
    });
  });

  it("requires a session-bound DNS TXT proof before creating an exclusive Website claim", async () => {
    const result = await completeBrandOnboardingAction(validInput);

    expect(result).toMatchObject({
      success: false,
      errorCode: "DOMAIN_VERIFICATION_REQUIRED",
      verification: {
        domain: "example.com",
        recordName: "_oxenn-verification.example.com",
        recordType: "TXT",
        recordValue: expect.stringContaining("oxenn-domain-verification="),
      },
    });
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO organizations"))).toBe(false);
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO websites"))).toBe(false);
    expect(dnsState.resolveTxt).not.toHaveBeenCalled();
  });

  it("does not provision while the DNS verification record is absent", async () => {
    const challenge = await completeBrandOnboardingAction(validInput);
    if (challenge.success || challenge.errorCode !== "DOMAIN_VERIFICATION_REQUIRED") {
      throw new Error("Expected a domain verification challenge.");
    }

    const result = await completeBrandOnboardingAction({
      ...validInput,
      domainVerificationToken: challenge.verification.token,
    });

    expect(result).toMatchObject({ success: false, errorCode: "DOMAIN_VERIFICATION_PENDING" });
    expect(dnsState.resolveTxt).toHaveBeenCalledWith("_oxenn-verification.example.com");
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO websites"))).toBe(false);
  });

  it("rejects a domain verification token issued for a different session", async () => {
    const challenge = await completeBrandOnboardingAction(validInput);
    if (challenge.success || challenge.errorCode !== "DOMAIN_VERIFICATION_REQUIRED") {
      throw new Error("Expected a domain verification challenge.");
    }
    state.cookieStore.get.mockReturnValue({ value: "different-session-token" });

    const result = await completeBrandOnboardingAction({
      ...validInput,
      domainVerificationToken: challenge.verification.token,
    });

    expect(result).toMatchObject({ success: false, errorCode: "DOMAIN_VERIFICATION_REQUIRED" });
    expect(dnsState.resolveTxt).not.toHaveBeenCalled();
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO websites"))).toBe(false);
  });

  it("atomically provisions Workspace, Website, Brand, membership and attaches the user session", async () => {
    const result = await completeWithDomainProof(validInput);

    expect(result).toMatchObject({
      success: true,
      alreadyCompleted: false,
      workspaceId: expect.any(String),
      websiteId: expect.any(String),
      brandId: expect.any(String),
    });
    expect(state.runWithSystemContext).toHaveBeenCalledWith("user-1", "sys-create-workspace", expect.any(Function));
    expect(state.lockActiveUser).toHaveBeenCalledWith(state.client, "user-1");

    const queries = state.client.query.mock.calls.map(([sql]) => String(sql));
    expect(queries.findIndex((sql) => sql.includes("INSERT INTO organizations"))).toBeLessThan(queries.findIndex((sql) => sql.includes("INSERT INTO websites")));
    expect(queries.findIndex((sql) => sql.includes("INSERT INTO websites"))).toBeLessThan(queries.findIndex((sql) => sql.includes("INSERT INTO brands")));
    expect(queries.findIndex((sql) => sql.includes("INSERT INTO brands"))).toBeLessThan(queries.findIndex((sql) => sql.includes("INSERT INTO organization_members")));
    expect(queries.some((sql) => sql.includes("UPDATE sessions"))).toBe(true);

    const websiteInsert = state.client.query.mock.calls.find(([sql]) => String(sql).includes("INSERT INTO websites"));
    expect(websiteInsert?.[1]).toEqual([
      result.websiteId,
      result.workspaceId,
      "example.com",
      "https://www.example.com",
      "user-1",
    ]);
    const brandInsert = state.client.query.mock.calls.find(([sql]) => String(sql).includes("INSERT INTO brands"));
    expect(brandInsert?.[1]?.[5]).toEqual([]); // Establishment country is not automatically a target market.
    expect(brandInsert?.[1]?.[6]).toContain('"marketScope":"countrywide"');
    expect(state.cookieStore.set).toHaveBeenCalledWith(
      "tenant_id",
      result.workspaceId,
      expect.objectContaining({ httpOnly: true, sameSite: "strict", path: "/" }),
    );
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

  it("returns a non-disclosing conflict when the canonical Website domain is already claimed", async () => {
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("FROM websites w")) return { rows: [] };
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      if (sql.includes("INSERT INTO websites")) {
        throw Object.assign(new Error("duplicate key value violates unique constraint"), {
          code: "23505",
          constraint: "idx_websites_domain",
        });
      }
      return { rows: [] };
    });

    const result = await completeWithDomainProof(validInput);

    expect(result).toEqual({ success: false, errorCode: "DOMAIN_ALREADY_CLAIMED" });
    expect(state.cookieStore.set).not.toHaveBeenCalled();
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO brands"))).toBe(false);
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO organization_members"))).toBe(false);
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
      if (sql.includes("SELECT om.organization_id")) return { rows: [] };
      if (sql.includes("UPDATE sessions")) return { rows: [] };
      return { rows: [] };
    });

    await expect(completeWithDomainProof(validInput)).rejects.toMatchObject({ statusCode: 409 });
    const statements = state.client.query.mock.calls.map(([sql]) => String(sql));
    expect(statements.some((sql) => sql.includes("INSERT INTO organizations"))).toBe(true);
    expect(statements.some((sql) => sql.includes("INSERT INTO websites"))).toBe(true);
    expect(statements.some((sql) => sql.includes("INSERT INTO brands"))).toBe(true);
    expect(statements.some((sql) => sql.includes("INSERT INTO organization_members"))).toBe(true);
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

  it("serializes simultaneous onboarding requests so both devices converge on one Workspace", async () => {
    state.cookieStore.get.mockImplementation(() => ({ value: "shared-concurrent-session-token" }));
    let queue = Promise.resolve();
    state.runWithSystemContext.mockImplementation(async (_userId, _purpose, work) => {
      const previous = queue;
      let release!: () => void;
      queue = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try {
        // Model the per-user SELECT ... FOR UPDATE lock held by the real system-context transaction.
        return await work();
      } finally {
        release();
      }
    });

    let workspaceId: string | null = null;
    let membershipCreated = false;
    state.client.query.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (sql.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }] };
      if (sql.includes("SELECT om.organization_id")) {
        return { rows: membershipCreated ? [{ organization_id: workspaceId, role: "workspace_admin" }] : [] };
      }
      if (sql.includes("INSERT INTO organizations")) {
        workspaceId = String(params[0]);
        return { rows: [] };
      }
      if (sql.includes("INSERT INTO organization_members")) {
        membershipCreated = true;
        return { rows: [] };
      }
      if (sql.includes("UPDATE sessions")) return { rows: [{ id: "session-1" }] };
      return { rows: [] };
    });

    const [first, second] = await Promise.all([
      completeWithDomainProof(validInput),
      completeWithDomainProof(validInput),
    ]);

    expect(first.workspaceId).toBe(second.workspaceId);
    expect(first.workspaceId).toBe(workspaceId);
    expect(state.client.query.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO organizations"))).toHaveLength(1);
    expect(state.client.query.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO websites"))).toHaveLength(1);
    expect(state.client.query.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO brands"))).toHaveLength(1);
    expect(state.client.query.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO organization_members"))).toHaveLength(1);
    expect(state.lockActiveUser).toHaveBeenCalledTimes(6);
    expect(state.cookieStore.get).toHaveBeenCalled();
  });

  it("does not create a Workspace for the Agency path before its domain model is approved", async () => {
    await expect(completeBrandOnboardingAction({ ...validInput, organizationType: "agency" as never }))
      .rejects.toBeInstanceOf(AuthorizationError);
    expect(state.runWithSystemContext).not.toHaveBeenCalled();
  });
});
