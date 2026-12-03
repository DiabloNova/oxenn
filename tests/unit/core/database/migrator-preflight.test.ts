import { describe, expect, it, vi } from "vitest";
import type { Client } from "pg";
import { assertCitationOccurrencesMigrationSafe } from "@/core/database/migrator";

function mockClient(...results: Array<{ rows: Array<Record<string, unknown>> }>) {
  const query = vi.fn();
  for (const result of results) query.mockResolvedValueOnce(result);
  return { client: { query } as unknown as Client, query };
}

describe("citation execution migration preflight", () => {
  it("skips safely when citation_occurrences does not exist yet", async () => {
    const { client, query } = mockClient({ rows: [{ table_name: null }] });
    await expect(assertCitationOccurrencesMigrationSafe(client)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("fails before migration when legacy rows have no execution_id column", async () => {
    const { client } = mockClient(
      { rows: [{ table_name: "citation_occurrences" }] },
      { rows: [{ has_execution_id: false }] },
      { rows: [{ has_rows: true }] },
    );
    await expect(assertCitationOccurrencesMigrationSafe(client)).rejects.toThrow(
      /legacy rows but has no execution_id.*no rows were modified/i,
    );
  });

  it("allows an empty legacy table to receive the required execution_id column", async () => {
    const { client } = mockClient(
      { rows: [{ table_name: "citation_occurrences" }] },
      { rows: [{ has_execution_id: false }] },
      { rows: [{ has_rows: false }] },
    );
    await expect(assertCitationOccurrencesMigrationSafe(client)).resolves.toBeUndefined();
  });

  it("fails closed when execution_id exists while migration 0021 is still pending", async () => {
    const { client } = mockClient(
      { rows: [{ table_name: "citation_occurrences" }] },
      { rows: [{ has_execution_id: true }] },
    );
    await expect(assertCitationOccurrencesMigrationSafe(client)).rejects.toThrow(
      /execution_id already exists although migration 0021 is still pending/i,
    );
  });
});
