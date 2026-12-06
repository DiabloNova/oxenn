import { describe, expect, it } from "vitest";
import { createOptimizationScopeFingerprint, normalizeOptimizationScope, ScopeValidationError } from "@/features/operations/domain/optimization-scope";
const ORG = "11111111-1111-4111-8111-111111111111", OTHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W = "22222222-2222-4222-8222-222222222222", W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const A = "33333333-3333-4333-8333-333333333333", B = "44444444-4444-4444-8444-444444444444";
describe("OptimizationScope v1", () => {
  it("accepts whole website and rejects Page identifiers on it", () => {
    expect(normalizeOptimizationScope({ kind: "whole_website", websiteId: W, version: 1 })).toMatchObject({ kind: "whole_website", websiteId: W });
    expect(() => normalizeOptimizationScope({ kind: "whole_website", websiteId: W, pageId: A, version: 1 })).toThrow(ScopeValidationError);
  });
  it("accepts single Page and sorts selected Page IDs", () => {
    expect(normalizeOptimizationScope({ kind: "single_page", websiteId: W, pageId: A, version: 1 })).toMatchObject({ kind: "single_page", pageId: A });
    expect(normalizeOptimizationScope({ kind: "selected_pages", websiteId: W, pageIds: [B, A], version: 1 })).toMatchObject({ pageIds: [A, B] });
  });
  it("normalizes a one-Page selection only when explicitly permitted", () => {
    const input = { kind: "selected_pages", websiteId: W, pageIds: [A], version: 1 };
    expect(() => normalizeOptimizationScope(input)).toThrow("explicitly normalized");
    expect(normalizeOptimizationScope(input, { allowSinglePageNormalization: true })).toMatchObject({ kind: "single_page", pageId: A });
  });
  it.each([
    { kind: "selected_pages", websiteId: W, pageIds: [], version: 1 },
    { kind: "selected_pages", websiteId: W, pageIds: [A, A], version: 1 },
    { kind: "selected_pages", websiteId: W, pageIds: [A, "bad"], version: 1 },
    { kind: "whole_website", websiteId: "bad", version: 1 },
    { kind: "whole_website", websiteId: W, version: 2 },
    { kind: "project", websiteId: W, version: 1 },
    { kind: "whole_website", websiteId: W, organizationId: ORG, version: 1 }
  ])("rejects malformed or out-of-contract scope", (value) => expect(() => normalizeOptimizationScope(value)).toThrow(ScopeValidationError));
  it("freezes normalized scopes and selected IDs", () => {
    const value = normalizeOptimizationScope({ kind: "selected_pages", websiteId: W, pageIds: [B, A], version: 1 });
    expect(Object.isFrozen(value)).toBe(true);
    if (value.kind === "selected_pages") expect(Object.isFrozen(value.pageIds)).toBe(true);
  });
});
describe("OptimizationScope fingerprint", () => {
  it("is stable across Page order and changes across tenant and target", () => {
    const x = normalizeOptimizationScope({ kind: "selected_pages", websiteId: W, pageIds: [B, A], version: 1 });
    const y = normalizeOptimizationScope({ kind: "selected_pages", websiteId: W, pageIds: [A, B], version: 1 });
    const fp = createOptimizationScopeFingerprint(ORG, x);
    expect(fp).toBe(createOptimizationScopeFingerprint(ORG, y));
    expect(fp).not.toBe(createOptimizationScopeFingerprint(OTHER, y));
    expect(fp).not.toBe(createOptimizationScopeFingerprint(ORG, normalizeOptimizationScope({ kind: "whole_website", websiteId: W2, version: 1 })));
    expect(fp).toMatch(/^[a-f0-9]{64}$/);
  });
});
