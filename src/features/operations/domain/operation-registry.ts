import type { OptimizationScopeKind } from "./optimization-scope";
export interface WebsiteOperationContract {
  readonly allowedScopeKinds: readonly OptimizationScopeKind[];
  readonly allowSinglePageNormalization: boolean;
}
/** Scope compatibility registry only; it does not assert OperationRun runtime integration. */
export const WEBSITE_OPERATION_REGISTRY: Readonly<Record<string, WebsiteOperationContract>> = Object.freeze({
  website_discovery: { allowedScopeKinds: ["whole_website"], allowSinglePageNormalization: false },
  site_architecture_analysis: { allowedScopeKinds: ["whole_website"], allowSinglePageNormalization: false },
  aeo_page_analysis: { allowedScopeKinds: ["single_page"], allowSinglePageNormalization: true },
  technical_audit: { allowedScopeKinds: ["whole_website"], allowSinglePageNormalization: false },
  premium_audit: { allowedScopeKinds: ["whole_website"], allowSinglePageNormalization: false },
  competitive_analysis: { allowedScopeKinds: ["whole_website"], allowSinglePageNormalization: false }
});
