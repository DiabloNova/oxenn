import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requireSession: vi.fn(),
  isConfigured: vi.fn(),
  discover: vi.fn(),
  consume: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({ requireSession: state.requireSession }));
vi.mock("@/features/ai-intelligence/services/competitor-search-service", () => ({
  CompetitorSearchService: class {
    public isConfigured() { return state.isConfigured(); }
    public discover(input: unknown) { return state.discover(input); }
  },
}));
vi.mock("@/features/ai-intelligence/services/competitor-search-rate-limiter", () => ({
  CompetitorSearchRateLimiter: class {
    public consume(userId: string) { return state.consume(userId); }
  },
}));

import { discoverCompetitorsAction } from "@/app/actions/competitor-discovery";

const validInput = {
  brandName: "Example",
  businessSector: "technology_software",
  aliases: [],
  websiteUrl: "https://example.com",
  country: "Germany",
  marketCity: "",
  marketRegion: "",
  primaryLanguage: "de",
  marketScope: "countrywide",
};

describe("discoverCompetitorsAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.requireSession.mockResolvedValue({ user: { id: "user-1" } });
    state.isConfigured.mockReturnValue(true);
    state.consume.mockResolvedValue({ allowed: true, remaining: 4, retryAfterSeconds: 0 });
    state.discover.mockResolvedValue({ candidates: [], provider: "brave", expandedGeography: false, expansionMode: "none", searchedAt: "2026-12-26T00:00:00.000Z" });
  });

  it("runs with an authenticated user-only session and never requires a Workspace", async () => {
    const result = await discoverCompetitorsAction(validInput);

    expect(result).toMatchObject({ success: true, result: { candidates: [], provider: "brave" } });
    expect(state.consume).toHaveBeenCalledWith("user-1");
    expect(state.discover).toHaveBeenCalledWith(validInput);
  });

  it("does not call a search provider when the shared rate limit is reached", async () => {
    state.consume.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 30 });

    await expect(discoverCompetitorsAction(validInput)).resolves.toEqual({
      success: false,
      code: "RATE_LIMITED",
      retryAfterSeconds: 30,
    });
    expect(state.discover).not.toHaveBeenCalled();
  });

  it("fails closed when the distributed rate-limit service is unavailable", async () => {
    state.consume.mockRejectedValue(new Error("COMPETITOR_SEARCH_RATE_LIMIT_UNAVAILABLE"));

    await expect(discoverCompetitorsAction(validInput)).resolves.toEqual({
      success: false,
      code: "SEARCH_UNAVAILABLE",
    });
    expect(state.discover).not.toHaveBeenCalled();
  });

  it("rejects invalid input before consuming a user's search allowance", async () => {
    await expect(discoverCompetitorsAction({ ...validInput, marketScope: "unsupported" })).resolves.toEqual({
      success: false,
      code: "INVALID_INPUT",
    });
    expect(state.consume).not.toHaveBeenCalled();
    expect(state.discover).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...validInput, marketScope: "local", marketCity: "", marketRegion: "Bavaria" }, "local scope without a city"],
    [{ ...validInput, marketScope: "local", marketCity: "Munich", marketRegion: "" }, "local scope without a region"],
    [{ ...validInput, marketScope: "regional", marketRegion: "" }, "regional scope without a region"],
  ])("rejects geographically incomplete input (%s)", async (input) => {
    await expect(discoverCompetitorsAction(input)).resolves.toEqual({
      success: false,
      code: "INVALID_INPUT",
    });
    expect(state.consume).not.toHaveBeenCalled();
    expect(state.discover).not.toHaveBeenCalled();
  });

  it("rejects an invalid public Website before consuming a user's search allowance", async () => {
    await expect(discoverCompetitorsAction({ ...validInput, websiteUrl: "localhost" })).resolves.toEqual({
      success: false,
      code: "INVALID_WEBSITE",
    });
    expect(state.consume).not.toHaveBeenCalled();
    expect(state.discover).not.toHaveBeenCalled();
  });

  it("does not consume allowance when no search provider is configured", async () => {
    state.isConfigured.mockReturnValue(false);

    await expect(discoverCompetitorsAction(validInput)).resolves.toEqual({
      success: false,
      code: "SEARCH_NOT_CONFIGURED",
    });
    expect(state.consume).not.toHaveBeenCalled();
    expect(state.discover).not.toHaveBeenCalled();
  });
});
