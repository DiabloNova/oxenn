import { describe, expect, it } from "vitest";
import {
  getOnboardingDraftStorageKey,
  restoreOnboardingDraft,
} from "@/components/features/dashboard/GuidedBrandOnboarding";

const fallback = {
  organizationType: "brand" as const,
  websiteUrl: "",
  brandName: "",
  aliases: [],
  aliasInput: "",
  marketScope: "global" as const,
  country: "",
  primaryLanguage: "en" as const,
};

describe("guided brand onboarding draft persistence", () => {
  it("uses a distinct storage key for each authenticated user", () => {
    expect(getOnboardingDraftStorageKey("user-a")).not.toBe(
      getOnboardingDraftStorageKey("user-b"),
    );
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
