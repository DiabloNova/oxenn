import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  requireMembership: vi.fn(),
  runWithTenantContext: vi.fn(),
  findSources: vi.fn(),
  findOccurrences: vi.fn(),
  saveSource: vi.fn(),
  saveOccurrence: vi.fn(),
  detectCitationGaps: vi.fn(),
}));

vi.mock("@/services/auth/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/services/auth/authorization", () => ({
  AuthorizationError: class extends Error {
    constructor(_status: number, message: string) { super(message); }
  },
  requireWorkspaceMembership: mocks.requireMembership,
}));
vi.mock("@/services/auth/error-mapping", () => ({
  mapErrorToResult: (error: unknown) => ({
    success: false,
    error: error instanceof Error ? error.message : "Unexpected error",
  }),
}));
vi.mock("@/core/database/tenant-context", () => ({
  TenantContextManager: { runWithTenantContext: mocks.runWithTenantContext },
}));
vi.mock("@/features/ai-intelligence/repositories", () => ({
  CitationIntelligenceRepository: class {
    findSources = mocks.findSources;
    findAllOccurrences = mocks.findOccurrences;
    saveSource = mocks.saveSource;
    saveOccurrence = mocks.saveOccurrence;
  },
}));
vi.mock("@/features/ai-intelligence/services/citation-intelligence-service", () => ({
  CitationIntelligenceService: class {
    detectCitationGaps = mocks.detectCitationGaps;
  },
}));

import { getCitationsDashboardDataAction } from "@/app/actions/citation-intelligence";

describe("Citation dashboard empty-state integrity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSession.mockResolvedValue({ user: { id: "user-1", workspaceId: "workspace-1" } });
    mocks.requireMembership.mockResolvedValue(undefined);
    mocks.runWithTenantContext.mockImplementation(async (...args: unknown[]) => {
      const callback = args[args.length - 1] as () => Promise<unknown>;
      return callback();
    });
    mocks.findSources.mockResolvedValue({ data: [] });
    mocks.findOccurrences.mockResolvedValue([]);
    mocks.detectCitationGaps.mockResolvedValue([]);
    mocks.saveSource.mockResolvedValue(undefined);
    mocks.saveOccurrence.mockResolvedValue(undefined);
  });

  it("returns an empty evidence state without inserting synthetic citation sources or occurrences", async () => {
    const response = await getCitationsDashboardDataAction();
    const result = (response as { result: {
      sources: unknown[];
      occurrences: unknown[];
      share: { brandShare: number; competitorShare: number; otherShare: number };
      gaps: unknown[];
      trends: Array<{ owned: number; competitor: number; total: number }>;
    } }).result;

    expect(result.sources).toEqual([]);
    expect(result.occurrences).toEqual([]);
    expect(result.share).toEqual({ brandShare: 0, competitorShare: 0, otherShare: 100 });
    expect(result.gaps).toEqual([]);
    expect(result.trends).toHaveLength(7);
    expect(result.trends.every((trend) => trend.owned === 0 && trend.competitor === 0 && trend.total === 0)).toBe(true);
    expect(mocks.saveSource).not.toHaveBeenCalled();
    expect(mocks.saveOccurrence).not.toHaveBeenCalled();
  });
});
