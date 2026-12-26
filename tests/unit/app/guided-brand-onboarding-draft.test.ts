import { describe, expect, it } from "vitest";
import {
  getOnboardingDraftStorageKey,
  isValidCountryName,
  restoreOnboardingDraft,
  serializeOnboardingDraft,
} from "@/components/features/dashboard/GuidedBrandOnboarding";

const fallback = {
  organizationType: "brand" as const,
  websiteUrl: "",
  brandName: "",
  businessSector: "" as const,
  aliases: [],
  aliasInput: "",
  marketScope: "global" as const,
  country: "",
  primaryLanguage: "en" as const,
  competitors: [],
};

describe("guided brand onboarding draft persistence", () => {
  it("matches the server country length constraints", () => {
    expect(isValidCountryName(" X ")).toBe(false);
    expect(isValidCountryName("US")).toBe(true);
    expect(isValidCountryName(" ".repeat(120))).toBe(false);
    expect(isValidCountryName("A".repeat(120))).toBe(true);
    expect(isValidCountryName("A".repeat(121))).toBe(false);
  });

  it("exports the complete draft, including an alias that has not yet been added", () => {
    const draft = { ...fallback, websiteUrl: "https://example.com", brandName: "Example", aliasInput: "Example Ltd" };
    const exported = JSON.parse(serializeOnboardingDraft(draft));
    expect(exported).toMatchObject({
      format: "oxenn-guided-brand-onboarding",
      version: 1,
      data: draft,
    });
    expect(exported.exportedAt).toEqual(expect.any(String));
  });

  it("uses a distinct storage key for each authenticated user", () => {
    expect(getOnboardingDraftStorageKey("user-a")).not.toBe(
      getOnboardingDraftStorageKey("user-b"),
    );
  });


  it("preserves selected competitor suggestions and their evidence in the account draft", () => {
    const now = 1_800_000_000_000;
    const draft = {
      ...fallback,
      websiteUrl: "https://example.com",
      brandName: "Example",
      businessSector: "technology_software" as const,
      competitors: [{
        domain: "rival.com",
        name: "Rival",
        url: "https://www.rival.com/products?tracking=1#overview",
        title: "Rival products",
        description: "A competing product range.",
        provider: "brave" as const,
        rank: 2,
        evidenceQuery: "brands competing with Example in Germany",
        manuallyAdded: false,
        selected: true,
      }],
    };
    const serialized = JSON.parse(serializeOnboardingDraft(draft));
    const restored = restoreOnboardingDraft(
      JSON.stringify({ version: 2, expiresAt: now + 10_000, data: serialized.data }),
      fallback,
      now,
    );

    expect(restored?.businessSector).toBe("technology_software");
    expect(restored?.competitors).toEqual([{
      ...draft.competitors[0],
      url: "https://www.rival.com/products",
    }]);
  });

  it("drops malformed competitor entries from an untrusted persisted draft", () => {
    const now = 1_800_000_000_000;
    const restored = restoreOnboardingDraft(
      JSON.stringify({
        version: 2,
        expiresAt: now + 10_000,
        data: {
          ...fallback,
          competitors: [{
            domain: "rival.com",
            name: "Rival",
            url: "https://rival.com",
            title: "Rival",
            description: "",
            provider: "unknown-provider",
            rank: 1,
            evidenceQuery: "query",
            manuallyAdded: false,
            selected: true,
          }],
        },
      }),
      fallback,
      now,
    );

    expect(restored?.competitors).toEqual([]);
  });

  it("preserves manually entered competitor names without requiring a Website URL", () => {
    const now = 1_800_000_000_000;
    const manualCompetitor = {
      domain: null,
      name: "Rival Studio",
      url: null,
      title: "Rival Studio",
      description: "",
      provider: "manual" as const,
      rank: 0,
      evidenceQuery: "Manually added by the user",
      manuallyAdded: true,
      selected: true,
    };
    const restored = restoreOnboardingDraft(
      JSON.stringify({
        version: 2,
        expiresAt: now + 10_000,
        data: { ...fallback, competitors: [manualCompetitor] },
      }),
      fallback,
      now,
    );

    expect(restored?.competitors).toEqual([manualCompetitor]);
  });

  it("rejects expired drafts and legacy-version envelopes", () => {
    const now = 1_800_000_000_000;
    expect(
      restoreOnboardingDraft(
        JSON.stringify({ version: 2, expiresAt: now, data: fallback }),
        fallback,
        now,
      ),
    ).toBeNull();
    expect(
      restoreOnboardingDraft(
        JSON.stringify({ version: 1, expiresAt: now + 10_000, data: fallback }),
        fallback,
        now,
      ),
    ).toBeNull();
  });

  it("validates persisted fields independently instead of spreading untrusted data", () => {
    const now = 1_800_000_000_000;
    const restored = restoreOnboardingDraft(
      JSON.stringify({
        version: 2,
        expiresAt: now + 10_000,
        data: {
          organizationType: "unexpected",
          websiteUrl: 42,
          brandName: "Valid brand",
          aliases: ["Valid alias", 7, "x".repeat(121), "  "],
          aliasInput: {},
          marketScope: "unknown",
          country: "x",
          primaryLanguage: "xx",
        },
      }),
      fallback,
      now,
    );

    expect(restored).toEqual({
      ...fallback,
      brandName: "Valid brand",
      aliases: ["Valid alias"],
    });
  });
});
