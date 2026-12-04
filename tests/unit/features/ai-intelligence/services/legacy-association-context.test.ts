import { describe, expect, it } from "vitest";
import { isLegacySeededAssociationContext } from "@/features/ai-intelligence/domain/legacy-association-context";

describe("legacy seeded Brand association filtering", () => {
  it("identifies only the known onboarding placeholder contexts", () => {
    expect(isLegacySeededAssociationContext("رشا گستر راهکارهای جامعی در سئو معنایی ارائه می‌دهد.")).toBe(true);
    expect(isLegacySeededAssociationContext("Acme is cited in a verified observation.")).toBe(false);
  });
});
