import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DOCS_CATEGORY_LABELS_FA, DOCS_LOCALIZATION } from "../../../scripts/docs-index-locales";
import { createReferenceMatrixSnippet, generateDocsIndex } from "../../../scripts/docs-index-generator";

describe("reference matrix docs search snippet", () => {
  it("retains ownership, policy, migration, and runtime verification as independent metadata", () => {
    const matrix = [
      "# Database Reference Matrix",
      "**Ownership rule:** Ownership is not inferred from RLS.",
      "## Table: `pages_keywords`",
      "- **Ownership Scope:** Tenant-Owned",
      "- **RLS Policies Declared:** 4 policy objects",
      "- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)",
      "- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)",
      "- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite",
      "- **Status:** `WIRED`",
      "### Columns",
      "- `organization_id`: uuid",
      "## Summary",
      "- Total Tables: 70",
    ].join("\n");

    const snippet = createReferenceMatrixSnippet(matrix);

    expect(snippet).toContain("**Ownership Scope:** Tenant-Owned");
    expect(snippet).toContain("**RLS Policies Declared:** 4 policy objects");
    expect(snippet).toContain("**Tenant RLS Policy Coverage:** Complete");
    expect(snippet).toContain("**Migration Coverage:** Complete");
    expect(snippet).toContain("**Runtime Enforcement Verification:** Not verified by static generation");
    expect(snippet).not.toContain("### Columns");
    expect(snippet).not.toContain("Ownership rule:");
  });
});


describe("documentation localization source", () => {
  it("keeps English and Persian preview metadata after repeated official generation", () => {
    const root = mkdtempSync(join(tmpdir(), "oxenn-docs-index-"));
    const docsDirectory = join(root, "docs");
    const categoryDirectory = join(docsDirectory, "tasks_reports");
    const outputFile = join(root, "docsIndex.ts");

    try {
      mkdirSync(categoryDirectory, { recursive: true });
      writeFileSync(
        join(categoryDirectory, "oxenn-brand-identity-about-copy-2026-12-24.md"),
        "# گزارش اصلاح هویت برند، صفحه معرفی و دسترسی خزنده‌ها\n\nمتن آزمایشی.\n",
      );

      generateDocsIndex({ docsDirectory, outputFile });
      const firstGeneration = readFileSync(outputFile, "utf8");
      generateDocsIndex({ docsDirectory, outputFile });
      const secondGeneration = readFileSync(outputFile, "utf8");

      expect(firstGeneration).toContain('titleEn: "oxenn Brand Identity, About Page, and Crawler Access Remediation Report"');
      expect(firstGeneration).toContain('titleFa: "گزارش اصلاح هویت برند، صفحه معرفی و دسترسی خزنده‌ها"');
      expect(firstGeneration).toContain('categoryFa: "گزارش‌های کار"');
      expect(secondGeneration).toBe(firstGeneration);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("retains the existing localized documentation catalog as an explicit source", () => {
    expect(Object.keys(DOCS_LOCALIZATION)).toHaveLength(111);
    expect(DOCS_LOCALIZATION["docs-home"]).toEqual({ titleEn: "oxenn Documentation", titleFa: "مستندات اوژن" });
    expect(DOCS_LOCALIZATION["site-map-information-architecture-audit"]).toEqual({
      titleEn: "Site Map and Product Information Architecture Review — oxenn",
      titleFa: "بررسی معماری اطلاعات و نقشه سایت اوژن",
    });
    expect(DOCS_CATEGORY_LABELS_FA.architecture).toBe("معماری");
    expect(DOCS_CATEGORY_LABELS_FA.tasks_reports).toBe("گزارش‌های کار");
  });
});
