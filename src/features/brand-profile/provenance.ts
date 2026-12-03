export interface SectionReviewMetadata {
  source: string;
  status: "user-confirmed" | "pending-review";
  confirmedAt: string | null;
  confirmedBy: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Preserve an existing human review's attribution unless that section's content
 * changed. A modified section is re-attributed only when it is explicitly
 * reviewed again in the same save.
 */
export function buildSectionReviewMetadata(
  previous: unknown,
  source: string,
  isReviewed: boolean,
  wasModified: boolean,
  userId: string,
  timestamp: string,
): SectionReviewMetadata {
  if (!isReviewed) {
    return { source, status: "pending-review", confirmedAt: null, confirmedBy: null };
  }

  if (
    !wasModified &&
    isRecord(previous) &&
    previous.status === "user-confirmed" &&
    typeof previous.confirmedAt === "string" &&
    previous.confirmedAt.length > 0 &&
    typeof previous.confirmedBy === "string" &&
    previous.confirmedBy.length > 0
  ) {
    return {
      source,
      status: "user-confirmed",
      confirmedAt: previous.confirmedAt,
      confirmedBy: previous.confirmedBy,
    };
  }

  return { source, status: "user-confirmed", confirmedAt: timestamp, confirmedBy: userId };
}
