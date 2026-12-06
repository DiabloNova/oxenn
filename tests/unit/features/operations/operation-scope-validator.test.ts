import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ connectClient: vi.fn() }));
vi.mock("@/features/admin/infrastructure/persistence/postgres", () => ({ PostgresClient: { getInstance: () => ({ connectClient: db.connectClient }) } }));
import { TenantContextManager } from "@/core/database/tenant-context";
import type { Page, Website } from "@/features/ai-intelligence/domain/types";
import { OperationScopeValidator } from "@/features/operations/application/operation-scope-validator";
import type { WebsiteOperationContract } from "@/features/operations/domain/operation-registry";
const ORG = "11111111-1111-4111-8111-111111111111", OTHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "99999999-9999-4999-8999-999999999999";
const W = "22222222-2222-4222-8222-222222222222", W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P = "33333333-3333-4333-8333-333333333333";
const website = { id: W, organizationId: ORG } as Website;
const page = (o: Partial<Page> = {}) => ({ id: P, organizationId: ORG, websiteId: W, ...o }) as Page;
const tenant = <T>(fn: () => Promise<T>) => TenantContextManager.runWithTenantContext(ORG, USER, "scope-test", fn);
describe("OperationScopeValidator", () => {
  const websites = { findByOrganizationId: vi.fn() }, pages = { findById: vi.fn() };
  let validator: OperationScopeValidator;
  beforeEach(() => {
    vi.clearAllMocks();
    db.connectClient.mockResolvedValue({ query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }), release: vi.fn() });
    websites.findByOrganizationId.mockResolvedValue(website); pages.findById.mockResolvedValue(page());
    const testRegistry: Readonly<Record<string, WebsiteOperationContract>> = Object.freeze({
      website_discovery: {
        readiness: "active",
        allowedScopeKinds: ["whole_website"],
        allowSinglePageNormalization: false
      },
      aeo_page_analysis: {
        readiness: "active",
        allowedScopeKinds: ["single_page"],
        allowSinglePageNormalization: true
      },
      site_architecture_analysis: {
        readiness: "active",
        allowedScopeKinds: ["whole_website"],
        allowSinglePageNormalization: false
      }
    });
    validator = new OperationScopeValidator(websites, pages, testRegistry);
  });
  it("resolves whole Website from trusted tenant context", async () => {
    const result = await tenant(() => validator.validate("website_discovery", { kind: "whole_website", websiteId: W, version: 1 }));
    expect(result).toMatchObject({ organizationId: ORG, websiteId: W, scope: { kind: "whole_website" } });
    expect(websites.findByOrganizationId).toHaveBeenCalledWith(ORG); expect(pages.findById).not.toHaveBeenCalled();
  });
  it("checks Page ownership against Workspace and canonical Website", async () => {
    await tenant(() => validator.validate("aeo_page_analysis", { kind: "single_page", websiteId: W, pageId: P, version: 1 }));
    expect(pages.findById).toHaveBeenCalledWith(ORG, P);
  });
  it("normalizes a permitted single-Page selection", async () => {
    const result = await tenant(() => validator.validate("aeo_page_analysis", { kind: "selected_pages", websiteId: W, pageIds: [P], version: 1 }));
    expect(result.scope).toMatchObject({ kind: "single_page", pageId: P });
  });
  it("blocks mapped operations until their readiness gates are active", async () => {
    const defaultValidator = new OperationScopeValidator(websites, pages);
    await expect(tenant(() => defaultValidator.validate("website_discovery", {
      kind: "whole_website", websiteId: W, version: 1
    }))).rejects.toMatchObject({ code: "OPERATION_NOT_READY" });
    expect(websites.findByOrganizationId).not.toHaveBeenCalled();
  });
  it.each(["unknown", "toString", "constructor", "__proto__"])(
    "rejects unregistered operation key %s before repository access",
    async (operationType) => {
      await expect(tenant(() => validator.validate(operationType, {
        kind: "whole_website", websiteId: W, version: 1
      }))).rejects.toMatchObject({ code: "UNKNOWN_OPERATION_TYPE" });
      expect(websites.findByOrganizationId).not.toHaveBeenCalled();
    }
  );
  it("rejects incompatible scope before repository access", async () => {
    await expect(tenant(() => validator.validate("site_architecture_analysis", { kind: "selected_pages", websiteId: W, pageIds: [P, "44444444-4444-4444-8444-444444444444"], version: 1 }))).rejects.toMatchObject({ code: "INCOMPATIBLE_SCOPE" });
    expect(websites.findByOrganizationId).not.toHaveBeenCalled();
  });
  it("rejects missing Website and missing or foreign Page", async () => {
    websites.findByOrganizationId.mockResolvedValueOnce(null);
    await expect(tenant(() => validator.validate("website_discovery", { kind: "whole_website", websiteId: W, version: 1 }))).rejects.toMatchObject({ code: "WEBSITE_NOT_AVAILABLE" });
    pages.findById.mockResolvedValueOnce(null);
    await expect(tenant(() => validator.validate("aeo_page_analysis", { kind: "single_page", websiteId: W, pageId: P, version: 1 }))).rejects.toMatchObject({ code: "PAGE_NOT_AVAILABLE" });
    pages.findById.mockResolvedValueOnce(page({ organizationId: OTHER }));
    await expect(tenant(() => validator.validate("aeo_page_analysis", { kind: "single_page", websiteId: W, pageId: P, version: 1 }))).rejects.toMatchObject({ code: "PAGE_OWNERSHIP_MISMATCH" });
    pages.findById.mockResolvedValueOnce(page({ websiteId: W2 }));
    await expect(tenant(() => validator.validate("aeo_page_analysis", { kind: "single_page", websiteId: W, pageId: P, version: 1 }))).rejects.toMatchObject({ code: "PAGE_OWNERSHIP_MISMATCH" });
  });
  it("rejects caller-supplied tenant identity", async () => {
    await expect(tenant(() => validator.validate("website_discovery", { kind: "whole_website", websiteId: W, organizationId: OTHER, version: 1 }))).rejects.toMatchObject({ code: "INVALID_SCOPE" });
    expect(websites.findByOrganizationId).not.toHaveBeenCalled();
  });
});
