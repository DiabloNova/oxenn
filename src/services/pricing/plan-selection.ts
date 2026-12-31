export type PricingPlanIdentifier = {
  id: string;
};

/**
 * Normalize a pricing plan query value and accept it only when it matches
 * one of the currently published plan identifiers.
 */
export function getValidatedPricingPlanId(
  candidate: string | null | undefined,
  plans: readonly PricingPlanIdentifier[],
): string | null {
  const normalizedPlanId = candidate?.toLowerCase();

  if (
    !normalizedPlanId ||
    !plans.some((plan) => plan.id === normalizedPlanId)
  ) {
    return null;
  }

  return normalizedPlanId;
}
