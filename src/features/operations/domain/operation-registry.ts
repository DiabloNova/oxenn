import type { OptimizationScopeKind } from "./optimization-scope";

export type WebsiteOperationReadiness = "candidate" | "active";

export interface WebsiteOperationContract {
  readonly readiness: WebsiteOperationReadiness;
  readonly allowedScopeKinds: readonly OptimizationScopeKind[];
  readonly allowSinglePageNormalization: boolean;
}

/**
 * Owner-aligned candidate mapping only.
 *
 * Every operation remains blocked until its own Website binding, persistence,
 * target-manifest, and lifecycle prerequisites are proven. Do not change
 * readiness to "active" as a side effect of adding this registry.
 */
export const WEBSITE_OPERATION_REGISTRY: Readonly<Record<string, WebsiteOperationContract>> = Object.freeze({
  website_discovery: {
    readiness: "candidate",
    allowedScopeKinds: ["whole_website"],
    allowSinglePageNormalization: false
  },
  site_architecture_analysis: {
    readiness: "candidate",
    allowedScopeKinds: ["whole_website"],
    allowSinglePageNormalization: false
  },
  aeo_page_analysis: {
    readiness: "candidate",
    allowedScopeKinds: ["single_page"],
    allowSinglePageNormalization: true
  },
  technical_audit: {
    readiness: "candidate",
    allowedScopeKinds: ["whole_website"],
    allowSinglePageNormalization: false
  },
  premium_audit: {
    readiness: "candidate",
    allowedScopeKinds: ["whole_website"],
    allowSinglePageNormalization: false
  },
  competitive_analysis: {
    readiness: "candidate",
    allowedScopeKinds: ["whole_website"],
    allowSinglePageNormalization: false
  }
});
