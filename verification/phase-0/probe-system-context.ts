import { TenantContextManager } from "../../src/core/database/tenant-context";
import { requireWorkspaceMembership, requireRole, authorizeApiRequest } from "../../src/services/auth/authorization";
import { createWorkspaceAction, listWorkspacesAction } from "../../src/app/actions/workspace";
import { completeBrandOnboardingAction } from "../../src/app/actions/brand-onboarding";
import { createSession, getSession, setCookiesMock } from "../../src/services/auth/session";
import { NextRequest } from "next/server";

function createMockCookieStore() {
  const store = new Map<string, string>();
  return () => Promise.resolve({
    get: (name: string) => store.has(name) ? { name, value: store.get(name)! } : undefined,
    set: (name: string, value: string) => { store.set(name, value); },
    delete: (name: string) => { store.delete(name); },
  });
}

async function expectRejected(name: string, work: () => Promise<unknown>, expectedStatusCode: number) {
  try {
    await work();
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === expectedStatusCode) {
      console.log(`PASS: ${name}`);
      return;
    }
    throw error;
  }
  throw new Error(`Expected ${name} to reject with status ${expectedStatusCode}.`);
}

async function runProbe() {
  if (process.env.NODE_ENV === "production") throw new Error("The Phase 0 probe must never run in production.");
  if (process.env.VERIFICATION_PROBE_ACTIVE !== "1") {
    throw new Error("Set VERIFICATION_PROBE_ACTIVE=1 to enable the verification-only system purpose.");
  }

  process.env.DATABASE_URL ||= "postgres://postgres:postgres@localhost:5432/oxenn_test";
  if (!/(test|localhost|127\.0\.0\.1)/i.test(process.env.DATABASE_URL)) {
    throw new Error("The Phase 0 probe requires a dedicated test or local DATABASE_URL.");
  }

  const userId = process.env.PHASE0_PROBE_USER_ID;
  const email = process.env.PHASE0_PROBE_EMAIL;
  const name = process.env.PHASE0_PROBE_NAME || "Phase 0 Probe";
  const country = process.env.PHASE0_PROBE_COUNTRY || "Ireland";
  if (!userId || !email) {
    throw new Error("Set PHASE0_PROBE_USER_ID and PHASE0_PROBE_EMAIL to an active, unassigned test account.");
  }

  console.log("=== PHASE 0 USER-ONLY SESSION AND BRAND ONBOARDING PROBE ===");
  setCookiesMock(createMockCookieStore());

  await TenantContextManager.runWithSystemContext(userId, "test-req", async () => {
    if (!TenantContextManager.getDbClient()) throw new Error("System context did not expose a database client.");
  });

  // createSession writes a database-backed user-only session and sets oxenn_session.
  await createSession({ id: userId, name, email, role: null, workspaceId: null });
  const before = await getSession();
  if (!before?.user || before.user.id !== userId || before.user.workspaceId !== null || before.user.role !== null) {
    throw new Error("Expected an authenticated user-only session before onboarding.");
  }

  const request = new NextRequest("http://localhost:3000/api/workspace", {
    headers: { "x-user-id": "forged-user", "x-tenant-id": "ws-default" },
  });
  await expectRejected("Workspace API rejects user-only session and ignores identity headers", () =>
    authorizeApiRequest(request), 409);
  await expectRejected("legacy createWorkspaceAction cannot provision the first Workspace", () =>
    createWorkspaceAction("Probe Workspace", "https://phase0-probe.example.com"), 409);

  const safeHost = userId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-12) || "account";
  const onboarding = await completeBrandOnboardingAction({
    organizationType: "brand",
    websiteUrl: `https://phase0-${safeHost}.example.com/about`,
    brandName: `Phase 0 Probe ${safeHost}`,
    aliases: [],
    marketScope: "global",
    country,
    primaryLanguage: "en",
  });
  if (!onboarding.success || !onboarding.workspaceId) {
    throw new Error("Guided Brand onboarding did not return a Workspace.");
  }

  const after = await getSession();
  if (!after?.user || after.user.workspaceId !== onboarding.workspaceId || after.user.role !== "workspace_admin") {
    throw new Error("Onboarding did not attach the database-backed session to its Workspace.");
  }

  await requireWorkspaceMembership(userId, onboarding.workspaceId);
  const role = await requireRole("workspace_admin", onboarding.workspaceId);
  if (role !== "workspace_admin") throw new Error("Expected workspace_admin after onboarding.");

  const apiIdentity = await authorizeApiRequest(request);
  if (apiIdentity.userId !== userId || apiIdentity.tenantId !== onboarding.workspaceId) {
    throw new Error("API identity did not resolve from the verified session after onboarding.");
  }

  const workspaces = await listWorkspacesAction();
  if (!workspaces.some((workspace) => workspace.id === onboarding.workspaceId)) {
    throw new Error("The newly provisioned Workspace was not returned by listWorkspacesAction.");
  }

  console.log("PASS: user-only session boundary and guided onboarding flow");
  console.log(`Workspace: ${onboarding.workspaceId}`);
}

runProbe().catch((error: unknown) => {
  console.error("Phase 0 verification probe failed.", error);
  process.exitCode = 1;
});
