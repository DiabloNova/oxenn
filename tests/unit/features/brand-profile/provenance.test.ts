import { describe, expect, it } from "vitest";
import { buildSectionReviewMetadata } from "@/features/brand-profile/provenance";

describe("Brand Profile section review provenance", () => {
  const previous = {
    source: "user-provided",
    status: "user-confirmed",
    confirmedAt: "2026-11-30T12:00:00.000Z",
    confirmedBy: "administrator-a",
  };

  it("preserves the original reviewer and timestamp when an unrelated section is saved", () => {
    expect(buildSectionReviewMetadata(
      previous, "user-provided", true, false, "administrator-b", "2026-12-02T12:00:00.000Z",
    )).toEqual({
      source: "user-provided",
      status: "user-confirmed",
      confirmedAt: previous.confirmedAt,
      confirmedBy: previous.confirmedBy,
    });
  });

  it("records the current reviewer when a modified section is explicitly reviewed again", () => {
    expect(buildSectionReviewMetadata(
      previous, "user-provided", true, true, "administrator-b", "2026-12-02T12:00:00.000Z",
    )).toEqual({
      source: "user-provided",
      status: "user-confirmed",
      confirmedAt: "2026-12-02T12:00:00.000Z",
      confirmedBy: "administrator-b",
    });
  });

  it("clears confirmation attribution when a section is no longer reviewed", () => {
    expect(buildSectionReviewMetadata(
      previous, "user-provided", false, false, "administrator-b", "2026-12-02T12:00:00.000Z",
    )).toEqual({
      source: "user-provided",
      status: "pending-review",
      confirmedAt: null,
      confirmedBy: null,
    });
  });

  it("stamps a reviewed section when legacy metadata has no valid attribution", () => {
    expect(buildSectionReviewMetadata(
      { status: "user-confirmed", confirmedAt: null, confirmedBy: null },
      "legacy-unknown", true, false, "administrator-b", "2026-12-02T12:00:00.000Z",
    )).toMatchObject({
      status: "user-confirmed",
      confirmedAt: "2026-12-02T12:00:00.000Z",
      confirmedBy: "administrator-b",
    });
  });
});
