import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { GET } from "@/app/api/v1/docs/route";
import { resolveDocsViewerHref, rewriteRelativeMarkdownLinks } from "@/lib/docs-viewer-links";

const { docsIndexFixture } = vi.hoisted(() => ({
  docsIndexFixture: [] as Array<{ slug: string; path: string }>,
}));

vi.mock("@/lib/docsIndex", () => ({
  DOCS_INDEX: docsIndexFixture,
}));

describe("GET /api/v1/docs visibility and path enforcement", () => {
  let fixtureRoot: string;
  let docsDirectory: string;

  beforeEach(() => {
    docsIndexFixture.length = 0;
    fixtureRoot = mkdtempSync(path.join(tmpdir(), "oxenn-docs-api-"));
    docsDirectory = path.join(fixtureRoot, "docs");
    mkdirSync(docsDirectory, { recursive: true });
    vi.spyOn(process, "cwd").mockReturnValue(fixtureRoot);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(fixtureRoot, { recursive: true, force: true });
  });

  it.each([
    ["quoted YAML visibility key", '---\n"visibility": internal\n---\n# Private'],
    ["multiline YAML visibility value", "---\nvisibility:\n  internal\n---\n# Private"],
    ["UTF-8 BOM", '\uFEFF--- \r\nvisibility: internal\r\n--- \r\n# Private'],
    ["unclosed front matter", "--- \nvisibility: internal\n# Private"],
  ])("returns 404 for internal documentation with %s", async (slugCase, content) => {
    const slug = slugCase.replaceAll(" ", "-");
    const documentPath = slug + ".md";
    writeFileSync(path.join(docsDirectory, documentPath), content);
    docsIndexFixture.push({ slug, path: documentPath });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=" + slug));

    expect(response.status).toBe(404);
  });

  it("continues to serve public documentation registered in the index", async () => {
    const content = "# Public guide\n\nThe phrase visibility: internal appears here as ordinary body text.";
    writeFileSync(path.join(docsDirectory, "public-guide.md"), content);
    docsIndexFixture.push({ slug: "public-guide", path: "public-guide.md" });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=public-guide"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      content,
      path: "public-guide.md",
    });
  });

  it("denies business documents by default even when registered", async () => {
    const businessDirectory = path.join(docsDirectory, "business");
    mkdirSync(businessDirectory, { recursive: true });
    writeFileSync(path.join(businessDirectory, "prospects.md"), "# Internal prospects");
    docsIndexFixture.push({ slug: "business-prospects", path: "business/prospects.md" });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=business-prospects"));

    expect(response.status).toBe(404);
  });

  it("serves a business document only with explicit public front matter", async () => {
    const businessDirectory = path.join(docsDirectory, "business");
    mkdirSync(businessDirectory, { recursive: true });
    const content = "---\nvisibility: public\n---\n# Approved public brief";
    writeFileSync(path.join(businessDirectory, "approved.md"), content);
    docsIndexFixture.push({ slug: "business-approved", path: "business/approved.md" });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=business-approved"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      content,
      path: "business/approved.md",
    });
  });

  it("serves nested README documents by their unique full-directory slug", async () => {
    const nestedDirectory = path.join(docsDirectory, "architecture", "database");
    mkdirSync(nestedDirectory, { recursive: true });
    writeFileSync(path.join(nestedDirectory, "README.md"), "# Database architecture");
    docsIndexFixture.push({
      slug: "architecture-database",
      path: "architecture/database/README.md",
    });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=architecture-database"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      content: "# Database architecture",
      path: "architecture/database/README.md",
    });
  });

  it("rejects unknown slugs", async () => {
    const response = await GET(new Request("http://localhost/api/v1/docs?slug=not-indexed"));

    expect(response.status).toBe(404);
  });

  it("rejects registry paths that escape the docs root", async () => {
    writeFileSync(path.join(fixtureRoot, "secret.md"), "# Must not be served");
    docsIndexFixture.push({ slug: "escaped", path: "../secret.md" });

    const response = await GET(new Request("http://localhost/api/v1/docs?slug=escaped"));

    expect(response.status).toBe(404);
  });

  it("rewrites nested README links using their full directory route", () => {
    expect(resolveDocsViewerHref("./database/README.md", "en", "architecture/README.md"))
      .toBe("/en/docs/architecture-database");
    expect(resolveDocsViewerHref("./README.md", "en", "business/strategy/README.md"))
      .toBe("/en/docs/business-strategy");
    expect(resolveDocsViewerHref("../database/reference-matrix.md", "fa", "architecture/README.md"))
      .toBe("/fa/docs/reference-matrix");
    expect(resolveDocsViewerHref("../database/canonical-data-contract.md#ownership", "en", "architecture/README.md"))
      .toBe("/en/docs/canonical-data-contract#ownership");
    expect(resolveDocsViewerHref("./api/README.md", "en", "README.md"))
      .toBe("/en/docs/api");
    expect(resolveDocsViewerHref("https://example.com/guide.md", "en", "architecture/README.md"))
      .toBe("https://example.com/guide.md");
    expect(resolveDocsViewerHref("#local-heading", "en", "architecture/README.md"))
      .toBe("#local-heading");
    expect(
      rewriteRelativeMarkdownLinks(
        "[Database](./database/README.md) [Matrix](../database/reference-matrix.md)",
        "en",
        "architecture/README.md",
      ),
    ).toBe("[Database](/en/docs/architecture-database) [Matrix](/en/docs/reference-matrix)");
  });
});
