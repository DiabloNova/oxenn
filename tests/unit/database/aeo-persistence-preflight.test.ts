import { describe, expect, it, vi } from "vitest";
import { assertAeoPersistenceMigrationPreconditions } from "../../../src/core/database/aeo-persistence-preflight";

type Rows = Array<Record<string, unknown>>;

function createQuery(responseRows: Rows[]) {
  return vi.fn(async (statement: string) => {
    const response = responseRows.shift();
    if (!response) throw new Error("Unexpected preflight SQL query: " + statement);
    return { rows: response };
  });
}

const existingTables = {
  hasAnalyses: true,
  hasFaqOpportunities: true,
  hasKgAlignments: true,
};

describe("AEO persistence migration preflight", () => {
  it("skips safely on a fresh database with no AEO tables", async () => {
    const query = createQuery([
      [{ hasAnalyses: false, hasFaqOpportunities: false, hasKgAlignments: false }],
    ]);

    await expect(assertAeoPersistenceMigrationPreconditions(query)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls.some(([statement]) => /\b(DELETE|INSERT|UPDATE)\b/i.test(statement))).toBe(false);
  });

  it("passes when legacy FAQ keys and tenant references are valid", async () => {
    const query = createQuery([
      [existingTables],
      [],
      [],
      [],
    ]);

    await expect(assertAeoPersistenceMigrationPreconditions(query)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(4);
  });

  it("blocks migration on duplicate FAQ keys and cross-tenant or orphaned child references", async () => {
    const query = createQuery([
      [existingTables],
      [{ tenantId: "tenant-a", analysisId: "analysis-a", duplicateCount: 2, sampleIds: ["faq-1", "faq-2"] }],
      [{ childId: "faq-3", childTenantId: "tenant-a", parentTenantId: "tenant-b" }],
      [{ childId: "kg-4", childTenantId: "tenant-a", parentTenantId: null }],
    ]);

    await expect(assertAeoPersistenceMigrationPreconditions(query)).rejects.toThrow(
      /duplicateFaqNaturalKeys.*tenant-a.*faq-1/i,
    );
    expect(query).toHaveBeenCalledTimes(4);
    expect(query.mock.calls.some(([statement]) => /\b(DELETE|INSERT|UPDATE)\b/i.test(statement))).toBe(false);
  });
});
