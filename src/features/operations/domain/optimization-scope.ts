import { createHash } from "node:crypto";
export const OPTIMIZATION_SCOPE_VERSION = 1 as const;
export interface WholeWebsiteScope { readonly kind: "whole_website"; readonly websiteId: string; readonly version: 1; }
export interface SinglePageScope { readonly kind: "single_page"; readonly websiteId: string; readonly pageId: string; readonly version: 1; }
export interface SelectedPagesScope { readonly kind: "selected_pages"; readonly websiteId: string; readonly pageIds: readonly string[]; readonly version: 1; }
export type OptimizationScope = WholeWebsiteScope | SinglePageScope | SelectedPagesScope;
export type OptimizationScopeKind = OptimizationScope["kind"];
export class ScopeValidationError extends Error {
  constructor(public readonly code: "INVALID_SCOPE" | "INVALID_IDENTIFIER" | "INVALID_PAGE_SELECTION" | "DUPLICATE_PAGE_ID" | "PAGE_SELECTION_TOO_SMALL", message: string) { super(message); this.name = "ScopeValidationError"; }
}
export interface NormalizeOptimizationScopeOptions { readonly allowSinglePageNormalization?: boolean; }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) throw new ScopeValidationError("INVALID_SCOPE", "Optimization scope must be a plain object.");
  return value as Record<string, unknown>;
}
function assertKeys(value: Record<string, unknown>, expected: string[]): void {
  if (Object.keys(value).some((key) => !expected.includes(key))) throw new ScopeValidationError("INVALID_SCOPE", "Unexpected optimization scope field.");
}
function uuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new ScopeValidationError("INVALID_IDENTIFIER", field + " must be a valid UUID.");
  return value.toLowerCase();
}
export function normalizeOptimizationScope(value: unknown, options: NormalizeOptimizationScopeOptions = {}): OptimizationScope {
  const input = asRecord(value); const websiteId = uuid(input.websiteId, "websiteId");
  if (input.version !== 1) throw new ScopeValidationError("INVALID_SCOPE", "Only optimization scope version 1 is supported.");
  switch (input.kind) {
    case "whole_website":
      assertKeys(input, ["kind", "websiteId", "version"]);
      return Object.freeze({ kind: "whole_website", websiteId, version: 1 });
    case "single_page":
      assertKeys(input, ["kind", "websiteId", "pageId", "version"]);
      return Object.freeze({ kind: "single_page", websiteId, pageId: uuid(input.pageId, "pageId"), version: 1 });
    case "selected_pages": {
      assertKeys(input, ["kind", "websiteId", "pageIds", "version"]);
      if (!Array.isArray(input.pageIds) || input.pageIds.some((id) => typeof id !== "string")) throw new ScopeValidationError("INVALID_PAGE_SELECTION", "selected_pages requires UUID pageIds.");
      const pageIds = input.pageIds.map((id) => uuid(id, "pageIds entry"));
      if (!pageIds.length) throw new ScopeValidationError("INVALID_PAGE_SELECTION", "selected_pages requires at least one Page ID.");
      if (new Set(pageIds).size !== pageIds.length) throw new ScopeValidationError("DUPLICATE_PAGE_ID", "selected_pages must not contain duplicate Page IDs.");
      if (pageIds.length === 1) {
        if (!options.allowSinglePageNormalization) throw new ScopeValidationError("PAGE_SELECTION_TOO_SMALL", "One-Page selection must be explicitly normalized to single_page.");
        return Object.freeze({ kind: "single_page", websiteId, pageId: pageIds[0], version: 1 });
      }
      return Object.freeze({ kind: "selected_pages", websiteId, pageIds: Object.freeze([...pageIds].sort()), version: 1 });
    }
    default: throw new ScopeValidationError("INVALID_SCOPE", "Optimization scope kind is not supported.");
  }
}
export function createOptimizationScopeFingerprint(organizationId: string, scope: OptimizationScope): string {
  const tenantId = uuid(organizationId, "organizationId");
  const payload = scope.kind === "whole_website" ? { version: 1, organizationId: tenantId, websiteId: scope.websiteId, kind: scope.kind }
    : scope.kind === "single_page" ? { version: 1, organizationId: tenantId, websiteId: scope.websiteId, kind: scope.kind, pageId: scope.pageId }
    : { version: 1, organizationId: tenantId, websiteId: scope.websiteId, kind: scope.kind, pageIds: [...scope.pageIds].sort() };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
