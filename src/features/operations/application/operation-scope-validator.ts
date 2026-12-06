import { TenantContextManager } from "@/core/database/tenant-context";
import type { IPageRepository, IWebsiteRepository } from "@/features/ai-intelligence/repositories/interfaces";
import { createOptimizationScopeFingerprint, normalizeOptimizationScope, type OptimizationScope } from "../domain/optimization-scope";
import { WEBSITE_OPERATION_REGISTRY, type WebsiteOperationContract } from "../domain/operation-registry";
export class OperationScopeResolutionError extends Error {
  constructor(public readonly code: "UNKNOWN_OPERATION_TYPE" | "OPERATION_NOT_READY" | "INCOMPATIBLE_SCOPE" | "WEBSITE_NOT_AVAILABLE" | "PAGE_NOT_AVAILABLE" | "PAGE_OWNERSHIP_MISMATCH", message: string) { super(message); this.name = "OperationScopeResolutionError"; }
}
export interface ValidatedOperationScope {
  readonly operationType: string; readonly organizationId: string; readonly websiteId: string;
  readonly scope: OptimizationScope; readonly fingerprint: string;
}
/** Uses authenticated tenant context and read-only repositories; creates no run or queue work. */
export class OperationScopeValidator {
  constructor(
    private readonly websites: Pick<IWebsiteRepository, "findByOrganizationId">,
    private readonly pages: Pick<IPageRepository, "findById">,
    private readonly registry: Readonly<Record<string, WebsiteOperationContract>> = WEBSITE_OPERATION_REGISTRY
  ) {}
  public async validate(operationType: string, scopeInput: unknown): Promise<ValidatedOperationScope> {
    if (!Object.prototype.hasOwnProperty.call(this.registry, operationType)) {
      throw new OperationScopeResolutionError("UNKNOWN_OPERATION_TYPE", "Operation type is not registered.");
    }
    const contract = this.registry[operationType];
    if (contract.readiness !== "active") {
      throw new OperationScopeResolutionError(
        "OPERATION_NOT_READY",
        "This operation is mapped but remains blocked until its own Stage 3 readiness gates are proven."
      );
    }
    const organizationId = TenantContextManager.getRequiredTenantId();
    const scope = normalizeOptimizationScope(scopeInput, { allowSinglePageNormalization: contract.allowSinglePageNormalization });
    if (!contract.allowedScopeKinds.includes(scope.kind)) throw new OperationScopeResolutionError("INCOMPATIBLE_SCOPE", "Operation does not allow this scope kind.");
    const website = await this.websites.findByOrganizationId(organizationId);
    if (!website || website.id.toLowerCase() !== scope.websiteId) throw new OperationScopeResolutionError("WEBSITE_NOT_AVAILABLE", "Active canonical Website is unavailable in this Workspace.");
    const ids = scope.kind === "single_page" ? [scope.pageId] : scope.kind === "selected_pages" ? [...scope.pageIds] : [];
    const pages = await Promise.all(ids.map((id) => this.pages.findById(organizationId, id)));
    for (const page of pages) {
      if (!page) throw new OperationScopeResolutionError("PAGE_NOT_AVAILABLE", "Selected Page is missing, deleted, or outside this Workspace.");
      if (page.organizationId.toLowerCase() !== organizationId.toLowerCase() || page.websiteId.toLowerCase() !== website.id.toLowerCase()) {
        throw new OperationScopeResolutionError("PAGE_OWNERSHIP_MISMATCH", "Every Page must belong to this Workspace's canonical Website.");
      }
    }
    return Object.freeze({ operationType, organizationId, websiteId: website.id, scope, fingerprint: createOptimizationScopeFingerprint(organizationId, scope) });
  }
}
