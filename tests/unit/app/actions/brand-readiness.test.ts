import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  runWithSystemContext: vi.fn(),
  getDbClient: vi.fn(),
  lockActiveUser: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: {
    runWithSystemContext: mocks.runWithSystemContext,
    getDbClient: mocks.getDbClient,
  },
}));
vi.mock("@/services/auth/workspace-locks", () => ({ lockActiveUser: mocks.lockActiveUser }));

import { confirmBrandReadinessAction, getConfirmedBrandReadinessAction } from "@/app/actions/brand-readiness";

const payload = {
  organizationType: "brand" as const,
  websiteUrl: "https://brand.com",
  brandName: "Example Brand",
  businessSector: "technology_software",
  aliases: ["Example"],
  marketScope: "global" as const,
  country: "Germany",
  marketCity: "",
  marketRegion: "",
  primaryLanguage: "en" as const,
  competitors: ["Alpha", "Bravo", "Charlie"].map((name, index) => ({
    domain: null, name, url: null, title: name, description: "", provider: "manual" as const,
    rank: 0, evidenceQuery: "Manually added by the user", manuallyAdded: true, selected: true as const,
  })),
};

describe("brand readiness confirmation action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSession.mockResolvedValue({ user: { id: "user-1" } });
    mocks.runWithSystemContext.mockImplementation(async (_userId: string, _reason: string, callback: () => Promise<unknown>) => callback());
    mocks.getDbClient.mockReturnValue({ query: mocks.query });
    mocks.lockActiveUser.mockResolvedValue(true);
    mocks.query.mockResolvedValue({ rows: [{ version: 1, confirmed_at: new Date("2027-01-01T09:00:00.000Z") }] });
  });

  afterEach(() => vi.restoreAllMocks());

  it("rejects incomplete competitor selections before opening a database context", async () => {
    const result = await confirmBrandReadinessAction({ confirmationAcknowledged: true, data: { ...payload, competitors: payload.competitors.slice(0, 2) } });
    expect(result).toEqual({ success: false, errorCode: "INVALID_BRAND_READINESS" });
    expect(mocks.runWithSystemContext).not.toHaveBeenCalled();
  });

  it("rejects requests without the explicit review acknowledgement", async () => {
    const result = await confirmBrandReadinessAction({ data: payload });
    expect(result).toEqual({ success: false, errorCode: "INVALID_BRAND_READINESS" });
    expect(mocks.runWithSystemContext).not.toHaveBeenCalled();
  });

  it("persists only the authenticated user's confirmed snapshot with idempotent versioning", async () => {
    const result = await confirmBrandReadinessAction({ confirmationAcknowledged: true, data: payload });
    expect(result).toMatchObject({ success: true, version: 1, data: { brandName: payload.brandName, competitors: payload.competitors } });
    expect(mocks.runWithSystemContext).toHaveBeenCalledWith("user-1", "sys-brand-readiness", expect.any(Function));
    expect(mocks.lockActiveUser).toHaveBeenCalledWith(expect.any(Object), "user-1");
    const [sql, params] = mocks.query.mock.calls[0];
    expect(sql).toContain("INSERT INTO user_brand_readiness");
    expect(sql).toContain("ON CONFLICT (user_id) DO UPDATE");
    expect(sql).toContain("IS DISTINCT FROM EXCLUDED.data");
    expect(params[0]).toBe("user-1");
    expect(JSON.parse(params[1])).toMatchObject({ brandName: "Example Brand", competitors: expect.arrayContaining([expect.objectContaining({ selected: true })]) });
  });

  it("reads only the confirmed snapshot belonging to the current account", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ data: payload, version: 3, confirmed_at: new Date("2027-01-01T09:00:00.000Z") }] });
    const result = await getConfirmedBrandReadinessAction();
    expect(result).toMatchObject({ data: payload, version: 3, confirmedAt: "2027-01-01T09:00:00.000Z" });
    expect(mocks.query.mock.calls[0][0]).toContain("WHERE user_id = $1");
    expect(mocks.query.mock.calls[0][1]).toEqual(["user-1"]);
  });
});
