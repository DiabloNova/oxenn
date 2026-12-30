import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  const client = { query: vi.fn() };
  const cookieStore = { get: vi.fn(() => ({ value: "seo-session-token" })) };
  return {
    client,
    cookieStore,
    resolveTxt: vi.fn(),
    findWebsite: vi.fn(),
    requireWorkspaceSession: vi.fn(),
    requireRole: vi.fn(),
    runWithTenantContext: vi.fn(),
    getDbClient: vi.fn(() => client),
  };
});

vi.mock("node:dns/promises", () => ({ resolveTxt: state.resolveTxt }));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithTenantContext: state.runWithTenantContext,
    getDbClient: state.getDbClient,
  },
}));
vi.mock("@/features/ai-intelligence/repositories", () => ({
  WebsiteRepository: class {
    findByOrganizationId = state.findWebsite;
  },
}));
vi.mock("@/services/auth/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/services/auth/authorization")>("@/services/auth/authorization");
  return {
    ...actual,
    requireWorkspaceSession: state.requireWorkspaceSession,
    requireRole: state.requireRole,
  };
});
vi.mock("@/services/auth/session", () => ({
  getCookieStore: vi.fn(async () => state.cookieStore),
}));

import { hashDomainVerificationSessionToken } from "@/features/seo/domain/domain-verification-challenge";
import {
  confirmSeoDomainVerificationAction,
  getSeoDomainVerificationStatusAction,
  startSeoDomainVerificationAction,
} from "@/app/actions/seo-domain-verification";

const website = {
  id: "website-1",
  organizationId: "workspace-1",
  domain: "example.com",
  audit: { deletedAt: null },
};

describe("SEO domain verification actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DOMAIN_VERIFICATION_SECRET", "valid-domain-verification-secret-for-seo-tests");
    state.cookieStore.get.mockReturnValue({ value: "seo-session-token" });
    state.requireWorkspaceSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "user@example.com", role: "workspace_admin", workspaceId: "workspace-1" },
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "authenticated",
    });
    state.requireRole.mockResolvedValue("workspace_admin");
    state.runWithTenantContext.mockImplementation(async (_workspaceId, _userId, _requestId, work) => work());
    state.findWebsite.mockResolvedValue(website);
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("LEFT JOIN LATERAL")) {
        return { rows: [{ domain: "example.com", status: "unverified", method: null, verifiedAt: null }] };
      }
      if (sql.includes("WITH active_organization")) {
        return { rows: [{ domain: "example.com", status: "verified", method: "dns_txt", verifiedAt: new Date("2026-12-23T00:00:00.000Z") }] };
      }
      return { rows: [] };
    });
    state.resolveTxt.mockResolvedValue([]);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("reads verification status only for the active Workspace Website", async () => {
    const result = await getSeoDomainVerificationStatusAction();

    expect(result).toEqual({
      success: true,
      result: { domain: "example.com", status: "unverified", method: null, verifiedAt: null },
    });
    expect(state.runWithTenantContext).toHaveBeenCalledWith(
      "workspace-1",
      "user-1",
      expect.stringContaining("req-seo-domain-verification-"),
      expect.any(Function),
    );
  });

  it("creates a DNS TXT challenge bound to the current user, session, and Website domain", async () => {
    const result = await startSeoDomainVerificationAction();

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.result).toMatchObject({
      alreadyVerified: false,
      verification: {
        domain: "example.com",
        recordName: "_oxenn-verification.example.com",
        recordType: "TXT",
      },
    });
    expect(state.requireRole).toHaveBeenCalledWith("workspace_admin", "workspace-1");
    const insert = state.client.query.mock.calls.find(([sql]) => String(sql).includes("INSERT INTO domain_verification_challenges"));
    expect(insert?.[1]).toEqual([
      expect.any(String),
      "user-1",
      expect.any(String),
      "example.com",
      expect.any(String),
      expect.any(Date),
    ]);
  });

  it("persists verified evidence only after the DNS TXT record is observed and consumes the challenge atomically", async () => {
    const started = await startSeoDomainVerificationAction();
    if (!started.success || !("verification" in started.result)) throw new Error("Expected a DNS challenge.");
    const verification = started.result.verification;
    state.resolveTxt.mockResolvedValue([[verification.recordValue]]);

    const result = await confirmSeoDomainVerificationAction({ token: verification.token });

    expect(result.success).toBe(true);
    expect(state.resolveTxt).toHaveBeenCalledWith("_oxenn-verification.example.com");
    const confirmation = state.client.query.mock.calls.find(([sql]) => String(sql).includes("WITH active_organization"));
    expect(String(confirmation?.[0])).toContain("consumed_at = statement_timestamp()");
    expect(String(confirmation?.[0])).toContain("challenge.expires_at > statement_timestamp()");
    expect(String(confirmation?.[0])).toContain("challenge.consumed_at IS NULL");
    expect(String(confirmation?.[0])).toContain("challenge.session_token_hash = $6");
    expect(String(confirmation?.[0])).toContain("FOR SHARE");
    expect(String(confirmation?.[0])).toContain("FOR UPDATE OF website");
    const confirmationCallOrder = state.client.query.mock.invocationCallOrder.find((order, index) =>
      String(state.client.query.mock.calls[index]?.[0]).includes("WITH active_organization"),
    );
    expect(state.resolveTxt.mock.invocationCallOrder[0]).toBeLessThan(confirmationCallOrder ?? Number.POSITIVE_INFINITY);
    expect(String(confirmation?.[0])).toContain("UPDATE domain_verification_challenges");
    expect(String(confirmation?.[0])).toContain("active_session.token_hash = challenge.session_token_hash");
    expect(String(confirmation?.[0])).toContain("membership.role IN");
    const membershipCte = String(confirmation?.[0]).match(
      /active_membership AS MATERIALIZED \\(([\\s\\S]*?)\\),\\s*consumed_challenge AS/,
    );
    expect(membershipCte?.[1]).toContain("FOR SHARE OF membership");
    expect(String(confirmation?.[0])).not.toContain("UPDATE websites");
    expect(confirmation?.[1]).toEqual([
      "website-1",
      "workspace-1",
      "example.com",
      expect.any(String),
      "user-1",
      expect.any(String),
      expect.any(String),
      expect.any(Date),
    ]);
  });

  it("rejects a challenge when the confirming session differs from the issuing session", async () => {
    const started = await startSeoDomainVerificationAction();
    if (!started.success || !("verification" in started.result)) throw new Error("Expected a DNS challenge.");
    const verification = started.result.verification;
    state.cookieStore.get.mockReturnValue({ value: "different-seo-session-token" });
    state.resolveTxt.mockResolvedValue([[verification.recordValue]]);
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("WITH active_organization")) return { rows: [] };
      return { rows: [] };
    });

    const result = await confirmSeoDomainVerificationAction({ token: verification.token });

    expect(result).toEqual({ success: false, error: "VERIFICATION_CHALLENGE_INVALID" });
    const confirmation = state.client.query.mock.calls.find(([sql]) => String(sql).includes("WITH active_organization"));
    expect(confirmation?.[1]?.[5]).toBe(hashDomainVerificationSessionToken("different-seo-session-token"));
  });

  it("enforces single-use consumption through the conditional database update", async () => {
    let consumed = false;
    state.client.query.mockImplementation(async (sql: string) => {
      if (sql.includes("LEFT JOIN LATERAL")) {
        return { rows: [{ domain: "example.com", status: "unverified", method: null, verifiedAt: null }] };
      }
      if (sql.includes("WITH active_organization")) {
        if (consumed) return { rows: [] };
        consumed = true;
        return { rows: [{ domain: "example.com", status: "verified", method: "dns_txt", verifiedAt: new Date("2026-12-23T00:00:00.000Z") }] };
      }
      return { rows: [] };
    });
    const started = await startSeoDomainVerificationAction();
    if (!started.success || !("verification" in started.result)) throw new Error("Expected a DNS challenge.");
    state.resolveTxt.mockResolvedValue([[started.result.verification.recordValue]]);

    const first = await confirmSeoDomainVerificationAction({ token: started.result.verification.token });
    const replay = await confirmSeoDomainVerificationAction({ token: started.result.verification.token });

    expect(first.success).toBe(true);
    expect(replay).toEqual({ success: false, error: "VERIFICATION_CHALLENGE_INVALID" });
    const confirmationSql = state.client.query.mock.calls
      .map(([sql]) => String(sql))
      .find((sql) => sql.includes("WITH active_organization"));
    expect(confirmationSql).toContain("challenge.consumed_at IS NULL");
    expect(confirmationSql).toContain("challenge.session_token_hash = $6");
  });

  it("does not consume or persist a challenge while the DNS TXT record is absent", async () => {
    const started = await startSeoDomainVerificationAction();
    if (!started.success || !("verification" in started.result)) throw new Error("Expected a DNS challenge.");

    const result = await confirmSeoDomainVerificationAction({ token: started.result.verification.token });

    expect(result).toEqual({ success: false, error: "DNS_RECORD_NOT_FOUND" });
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("WITH active_organization"))).toBe(false);
  });

  it("rejects malformed tokens before DNS lookup", async () => {
    const result = await confirmSeoDomainVerificationAction({ token: "invalid" });

    expect(result).toEqual({ success: false, error: "VERIFICATION_CHALLENGE_INVALID" });
    expect(state.resolveTxt).not.toHaveBeenCalled();
  });

  it("requires a Workspace administrator to start verification", async () => {
    state.requireRole.mockRejectedValue(new Error("Forbidden"));

    const result = await startSeoDomainVerificationAction();

    expect(result.success).toBe(false);
    expect(state.client.query).not.toHaveBeenCalled();
  });

  it("does not issue a challenge when the Website is already verified", async () => {
    state.client.query.mockResolvedValueOnce({
      rows: [{ status: "verified", verifiedAt: new Date("2026-12-23T00:00:00.000Z") }],
    });

    const result = await startSeoDomainVerificationAction();

    expect(result).toMatchObject({ success: true, result: { alreadyVerified: true } });
    expect(state.client.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO domain_verification_challenges"))).toBe(false);
  });
});
