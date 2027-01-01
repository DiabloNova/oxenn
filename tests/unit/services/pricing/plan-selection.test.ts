import { describe, expect, it } from "vitest";
import { getValidatedPricingPlanId } from "@/services/pricing/plan-selection";

const pricingPlans = [
  { id: "free" },
  { id: "personal" },
  { id: "growth" },
  { id: "business" },
  { id: "professional" },
  { id: "agency" },
];

describe("getValidatedPricingPlanId", () => {
  it("normalizes the case of a valid plan identifier", () => {
    expect(getValidatedPricingPlanId("PERSONAL", pricingPlans)).toBe("personal");
    expect(getValidatedPricingPlanId("Professional", pricingPlans)).toBe("professional");
  });

  it("accepts valid identifiers from the current pricing plan catalog", () => {
    for (const plan of pricingPlans) {
      expect(getValidatedPricingPlanId(plan.id, pricingPlans)).toBe(plan.id);
    }
  });

  it.each(["Enterprise", "unknown", "professional-plus", ""])(
    "rejects a plan identifier that is not in the current catalog: %s",
    (candidate) => {
      expect(getValidatedPricingPlanId(candidate, pricingPlans)).toBeNull();
    },
  );

  it("rejects a missing plan query value", () => {
    expect(getValidatedPricingPlanId(null, pricingPlans)).toBeNull();
    expect(getValidatedPricingPlanId(undefined, pricingPlans)).toBeNull();
  });
});
