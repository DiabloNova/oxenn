import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dnsState = vi.hoisted(() => ({ resolveTxt: vi.fn(), recordValues: [] as string[] }));

vi.mock("node:dns/promises", () => ({
  resolveTxt: dnsState.resolveTxt,
}));

const sessionState = vi.hoisted(() => ({
  cookieStore: { get: vi.fn(() => ({ value: "phase5-token" })), set: vi.fn(), delete: vi.fn() },
  session: { user: { id: "phase5-user", name: "Phase Five", email: "phase5@example.com", role: null, workspaceId: null }, expiresAt: "2027-01-01T00:00:00.000Z", status: "authenticated" as const },
  setTenantCookie: vi.fn(),
}));

vi.mock("@/services/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/auth/session")>();
  return { ...actual, requireSession: vi.fn(async () => sessionState.session), getCookieStore: vi.fn(async () => sessionState.cookieStore), setTenantCookie: sessionState.setTenantCookie };
});

import { TenantContextManager } from "@/core/database/tenant-context";
import { PostgresClient } from "@/features/admin/infrastructure/persistence/postgres";
import { completeBrandOnboardingAction } from "@/app/actions/brand-onboarding";

type FailurePoint = "organizations" | "websites" | "brands" | "session" | null;

function createTransactionalClient(failurePoint: FailurePoint) {
  const transaction = { statements: [] as string[], pending: [] as string[], committedEntities: [] as string[], rolledBack: false, committed: false };
  const client = {
    query: vi.fn(async (sql: string) => {
      const statement = sql.replace(/\s+/g, " ").trim();
      transaction.statements.push(statement);
      if (statement === "BEGIN") {
        transaction.pending = [];
        transaction.committedEntities = [];
        transaction.rolledBack = false;
        transaction.committed = false;
        return { rows: [], rowCount: 0 };
      }
      if (statement === "COMMIT") { transaction.committed = true; transaction.committedEntities = [...transaction.pending]; return { rows: [], rowCount: 0 }; }
      if (statement === "ROLLBACK") { transaction.rolledBack = true; transaction.pending = []; return { rows: [], rowCount: 0 }; }
      if (statement.includes("FROM users") && statement.includes("FOR UPDATE")) return { rows: [{ id: "phase5-user" }], rowCount: 1 };
      if (statement.includes("SELECT workspace_id AS")) return { rows: [{ workspaceId: null }], rowCount: 1 };
      if (statement.includes("SELECT om.organization_id")) return { rows: [], rowCount: 0 };
      if (statement.startsWith("INSERT INTO organizations")) { if (failurePoint === "organizations") throw new Error("simulated Workspace insert failure"); transaction.pending.push("organizations"); return { rows: [], rowCount: 1 }; }
      if (statement.startsWith("INSERT INTO websites")) { if (failurePoint === "websites") throw new Error("simulated Website failure"); transaction.pending.push("websites"); return { rows: [], rowCount: 1 }; }
      if (statement.startsWith("INSERT INTO brands")) { if (failurePoint === "brands") throw new Error("simulated Brand failure"); transaction.pending.push("brands"); return { rows: [], rowCount: 1 }; }
      if (statement.startsWith("INSERT INTO organization_members")) { transaction.pending.push("organization_members"); return { rows: [], rowCount: 1 }; }
      if (statement.startsWith("UPDATE sessions")) return failurePoint === "session" ? { rows: [], rowCount: 0 } : { rows: [{ id: "phase5-session" }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    }),
    release: vi.fn(),
  };
  return { client, transaction };
}

const input = { organizationType: "brand" as const, websiteUrl: "https://phase5.example.com", brandName: "Phase Five", aliases: [], marketScope: "global" as const, country: "Ireland", primaryLanguage: "en" as const };

async function completeWithDomainProof() {
  const challenge = await completeBrandOnboardingAction(input);
  if (challenge.success || challenge.errorCode !== "DOMAIN_VERIFICATION_REQUIRED") {
    throw new Error("Expected the server to issue a domain verification challenge.");
  }
  dnsState.recordValues.push(challenge.verification.recordValue);
  return completeBrandOnboardingAction({
    ...input,
    domainVerificationToken: challenge.verification.token,
  });
}

describe("first-run onboarding PostgreSQL transaction boundary", () => {
  let transaction: ReturnType<typeof createTransactionalClient>["transaction"];
  beforeEach(() => {
    process.env.DATABASE_URL ||= "postgres://postgres:postgres@localhost:5432/oxenn_test";
    vi.clearAllMocks();
    sessionState.cookieStore.get.mockReturnValue({ value: "phase5-token" });
    dnsState.recordValues.length = 0;
    dnsState.resolveTxt.mockImplementation(async () => dnsState.recordValues.map((value) => [value]));
    const configured = createTransactionalClient(null);
    transaction = configured.transaction;
    vi.spyOn(PostgresClient.getInstance(), "connectSystemClient").mockResolvedValue(configured.client as unknown as import("pg").PoolClient);
  });
  afterEach(() => vi.restoreAllMocks());

  it("commits all four entities and attaches the user-only Session in one transaction", async () => {
    const result = await completeWithDomainProof();
    expect(result.success).toBe(true);
    expect(transaction.statements[0]).toBe("BEGIN");
    expect(transaction.statements).toContain("COMMIT");
    expect(transaction.committed).toBe(true);
    expect(transaction.rolledBack).toBe(false);
    expect(transaction.committedEntities).toEqual(["organizations", "websites", "brands", "organization_members"]);
    expect(transaction.statements.some((sql) => sql.startsWith("UPDATE sessions"))).toBe(true);
    expect(TenantContextManager.getContext()).toBeNull();
    expect(sessionState.setTenantCookie).toHaveBeenCalledWith(result.workspaceId, expect.any(Date));
  });

  it.each(["organizations", "websites", "brands"] as const)("rolls back all writes when the %s insert fails", async (failurePoint) => {
    const configured = createTransactionalClient(failurePoint);
    transaction = configured.transaction;
    vi.spyOn(PostgresClient.getInstance(), "connectSystemClient").mockResolvedValue(configured.client as unknown as import("pg").PoolClient);
    await expect(completeWithDomainProof()).rejects.toMatchObject({ statusCode: 500 });
    expect(transaction.rolledBack).toBe(true);
    expect(transaction.committed).toBe(false);
    expect(transaction.pending).toEqual([]);
    expect(transaction.committedEntities).toEqual([]);
    expect(transaction.statements).toContain("ROLLBACK");
    expect(sessionState.setTenantCookie).not.toHaveBeenCalled();
  });

  it("rolls back all entities when the user-only Session cannot be attached", async () => {
    const configured = createTransactionalClient("session");
    transaction = configured.transaction;
    vi.spyOn(PostgresClient.getInstance(), "connectSystemClient").mockResolvedValue(configured.client as unknown as import("pg").PoolClient);
    await expect(completeWithDomainProof()).rejects.toMatchObject({ statusCode: 409 });
    expect(transaction.rolledBack).toBe(true);
    expect(transaction.committed).toBe(false);
    expect(transaction.pending).toEqual([]);
    expect(transaction.committedEntities).toEqual([]);
    expect(transaction.statements).toContain("ROLLBACK");
    expect(sessionState.setTenantCookie).not.toHaveBeenCalled();
  });
});
