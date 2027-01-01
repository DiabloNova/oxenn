import { describe, expect, it } from "vitest";
import {
  getOnboardingDraftStorageKey,
  isValidCountryName,
  restoreOnboardingDraft,
  restoreOnboardingDraftFromStorage,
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
  marketCity: "",
  marketRegion: "",
  primaryLanguage: "en" as const,
  competitors: [],
  competitorSearchKey: null,
  competitorSearchOutcome: null,
};

describe("guided brand onboarding draft persistence", () => {
  it("restores at most six selected competitors and six suggestions while rejecting malformed URLs", () => {
    const now = 1_800_000_000_000;
    const competitors = Array.from({ length: 14 }, (_, index) => ({
      domain: "rival-" + index + ".example",
      name: "Rival " + index,
      url: "https://www.rival-" + index + ".example/path?tracking=1",
      title: "Rival " + index,
      description: "A competitor",
      provider: "brave",
      rank: index + 1,
      evidenceQuery: "competitors",
      manuallyAdded: false,
      selected: index < 7,
    }));
    competitors.push({
      domain: "invalid.example",
      name: "Invalid URL",
      url: "https://",
      title: "Invalid URL",
      description: "Invalid URL",
      provider: "brave",
      rank: 99,
      evidenceQuery: "competitors",
      manuallyAdded: false,
      selected: true,
    });

    const restored = restoreOnboardingDraft(
      JSON.stringify({ version: 2, expiresAt: now + 10_000, data: { ...fallback, competitors } }),
      fallback,
      now,
    );

    expect(restored?.competitors).toHaveLength(12);
    expect(restored?.competitors.filter((candidate) => candidate.selected)).toHaveLength(6);
    expect(restored?.competitors.filter((candidate) => !candidate.selected)).toHaveLength(6);
    expect(restored?.competitors.every((candidate) => !candidate.url?.includes("tracking"))).toBe(true);
    expect(restored?.competitors.some((candidate) => candidate.name === "Invalid URL")).toBe(false);
  });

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

  it("restores the saved draft even when legacy-key cleanup fails", () => {
    const draftStorageKey = "oxenn:guided-brand-onboarding:v2:user-a";
    const savedDraft = { ...fallback, brandName: "Saved brand" };
    const raw = JSON.stringify({
      version: 2,
      expiresAt: Date.now() + 60_000,
      data: savedDraft,
    });
    const entries = new Map<string, string>([[draftStorageKey, raw]]);
    const storage: Pick<Storage, "length" | "key" | "getItem" | "removeItem"> = {
      get length() { return entries.size; },
      key(index) { return [...entries.keys()][index] ?? null; },
      getItem(key) { return entries.get(key) ?? null; },
      removeItem(key) {
        if (key === "oxenn:guided-brand-onboarding:v1") {
          throw new Error("Legacy storage is unavailable for cleanup");
        }
        entries.delete(key);
      },
    };

    expect(restoreOnboardingDraftFromStorage(storage, draftStorageKey, fallback)).toEqual(savedDraft);
    expect(entries.get(draftStorageKey)).toBe(raw);
  });

  it("does not delete a draft when reading browser storage fails", () => {
    const draftStorageKey = "oxenn:guided-brand-onboarding:v2:user-a";
    let draftRemovalAttempted = false;
    const storage: Pick<Storage, "length" | "key" | "getItem" | "removeItem"> = {
      length: 0,
      key: () => null,
      getItem() { throw new Error("Storage is temporarily unavailable"); },
      removeItem(key) {
        if (key === draftStorageKey) draftRemovalAttempted = true;
      },
    };

    expect(restoreOnboardingDraftFromStorage(storage, draftStorageKey, fallback)).toEqual(fallback);
    expect(draftRemovalAttempted).toBe(false);
  });

  it("removes a draft only after a successful read identifies an invalid envelope", () => {
    const draftStorageKey = "oxenn:guided-brand-onboarding:v2:user-a";
    let draftRemovalAttempted = false;
    const storage: Pick<Storage, "length" | "key" | "getItem" | "removeItem"> = {
      length: 0,
      key: () => null,
      getItem: () => "{invalid-json",
      removeItem(key) {
        if (key === draftStorageKey) draftRemovalAttempted = true;
      },
    };

    expect(restoreOnboardingDraftFromStorage(storage, draftStorageKey, fallback)).toEqual(fallback);
    expect(draftRemovalAttempted).toBe(true);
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
