import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateDocsIndex } from "../../scripts/docs-index-generator";

describe("generateDocsIndex", () => {
  let fixtureRoot: string;
  let docsDirectory: string;
  let outputFile: string;

  beforeEach(() => {
    fixtureRoot = mkdtempSync(path.join(tmpdir(), "oxenn-docs-index-"));
    docsDirectory = path.join(fixtureRoot, "docs");
    outputFile = path.join(fixtureRoot, "docsIndex.ts");
    mkdirSync(docsDirectory, { recursive: true });
  });

  afterEach(() => {
    rmSync(fixtureRoot, { recursive: true, force: true });
  });

  it("generates unique, path-resolvable README slugs and hides business drafts by default", () => {
    const directories = [
      "product",
      "architecture",
      "architecture/database",
      "business",
      "business/strategy",
    ];
    for (const directory of directories) {
      mkdirSync(path.join(docsDirectory, directory), { recursive: true });
    }

    writeFileSync(path.join(docsDirectory, "README.md"), "# Documentation home");
    writeFileSync(path.join(docsDirectory, "product", "README.md"), "# Product docs");
    writeFileSync(path.join(docsDirectory, "architecture", "README.md"), "# Architecture docs");
    writeFileSync(path.join(docsDirectory, "architecture", "database", "README.md"), "# Database docs");
    writeFileSync(path.join(docsDirectory, "business", "README.md"), "# Private business overview");
    writeFileSync(path.join(docsDirectory, "business", "draft.md"), "# Private draft");
    writeFileSync(
      path.join(docsDirectory, "business", "strategy", "README.md"),
      "---\nvisibility: public\n---\n# Explicitly approved public strategy",
    );

    generateDocsIndex({ docsDirectory, outputFile });

    const generated = readFileSync(outputFile, "utf-8");
    const entries = [...generated.matchAll(/slug: "([^"]+)",\n    path: "([^"]+)"/g)]
      .map((match) => ({ slug: match[1], path: match[2] }));
    const slugs = entries.map((entry) => entry.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(entries).toEqual(expect.arrayContaining([
      { slug: "docs-home", path: "README.md" },
      { slug: "product", path: "product/README.md" },
      { slug: "architecture", path: "architecture/README.md" },
      { slug: "architecture-database", path: "architecture/database/README.md" },
      { slug: "business-strategy", path: "business/strategy/README.md" },
    ]));
    expect(slugs).not.toContain("business");
    expect(slugs).not.toContain("draft");
  });

  it("excludes internal task reports outside business docs from the public index", () => {
    const reportDirectory = path.join(docsDirectory, "tasks_reports", "business");
    mkdirSync(reportDirectory, { recursive: true });
    writeFileSync(
      path.join(reportDirectory, "pr-187-business-preseed-phase-0.md"),
      "---\nvisibility: internal\n---\n# Internal task report",
    );

    generateDocsIndex({ docsDirectory, outputFile });

    const generated = readFileSync(outputFile, "utf-8");
    expect(generated).not.toContain('slug: "pr-187-business-preseed-phase-0"');
    expect(generated).not.toContain("Internal task report");
  });

  it("fails generation rather than emitting ambiguous duplicate slugs", () => {
    mkdirSync(path.join(docsDirectory, "guide"), { recursive: true });
    writeFileSync(path.join(docsDirectory, "guide.md"), "# Guide file");
    writeFileSync(path.join(docsDirectory, "guide", "README.md"), "# Guide README");

    expect(() => generateDocsIndex({ docsDirectory, outputFile })).toThrow(/Duplicate documentation slug/);
  });
});
