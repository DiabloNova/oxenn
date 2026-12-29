import fs from "fs";
import path from "path";
import { createContentSnippet } from "./docs-snippet";
import { isPublicDocumentation } from "../src/lib/docs-visibility";

export interface DocMeta {
  slug: string;
  title: string;
  category: string;
  path: string;
  contentSnippet: string;
}

export interface GenerateDocsIndexOptions {
  docsDirectory?: string;
  outputFile?: string;
}

const CATEGORY_MAP: Record<string, string> = {
  "product": "Product",
  "user-guides": "User Guides",
  "services": "Services",
  "api": "API",
  "architecture": "Architecture",
  "security": "Security",
  "project": "Project",
  "features": "Features",
  "database": "Database",
  "investor_pitchdeck": "Investor Pitch Deck"
};

// Explicit locale labels for documents whose source heading is not bilingual.
const DOC_TITLE_OVERRIDES: Record<string, { titleEn?: string; titleFa?: string }> = {
  "site-map-information-architecture-audit": {
    titleEn: "Site Map and Product Information Architecture Audit — Oxenn / Seorchable"
  }
};

const REFERENCE_MATRIX_SNIPPET_PREFIXES = [
  "## Table: ",
  "- **Ownership Scope:** ",
  "- **RLS Policies Declared:** ",
  "- **Tenant RLS Policy Coverage:** ",
  "- **Migration Coverage:** ",
  "- **Runtime Enforcement Verification:** ",
  "- **Status:** ",
  "## Summary",
  "- Total Tables: ",
  "- WIRED Tables: ",
  "- ORPHAN-TABLE"
];

export function createReferenceMatrixSnippet(content: string): string {
  return content
    .split("\n")
    .filter(line =>
      line === "# Database Reference Matrix" ||
      REFERENCE_MATRIX_SNIPPET_PREFIXES.some(prefix => line.startsWith(prefix))
    )
    .join(" ");
}

function getAllDocs(docsRoot: string, currentDirectory = docsRoot): DocMeta[] {
  let docs: DocMeta[] = [];

  if (!fs.existsSync(currentDirectory)) {
    return docs;
  }

  const entries = fs.readdirSync(currentDirectory, { withFileTypes: true }).sort((left, right) => {
    if (left.name < right.name) return -1;
    if (left.name > right.name) return 1;
    return 0;
  });

  for (const entry of entries) {
    const res = path.resolve(currentDirectory, entry.name);
    if (entry.isDirectory()) {
      const isTopLevelPublicDocs = path.resolve(currentDirectory) === path.resolve(docsRoot) && entry.name === "public";
      if (!isTopLevelPublicDocs && entry.name !== "project" && entry.name !== "images") {
        docs = docs.concat(getAllDocs(docsRoot, res));
      }
    } else if (entry.name.endsWith(".md")) {
      const relativeDirectory = path.relative(docsRoot, currentDirectory);
      const categoryParts = relativeDirectory.split(path.sep);
      const category = categoryParts[0] || "product";

      let slug = entry.name.replace(/\.md$/, "");

      // README routes must identify the complete directory, not only its top-level category.
      // The docs root README receives a stable home slug separate from docs/product/README.md.
      if (slug === "README") {
        slug = relativeDirectory
          ? relativeDirectory.split(path.sep).join("-")
          : "docs-home";
      }

      let title = slug.replace(/-/g, " ");
      title = title.charAt(0).toUpperCase() + title.slice(1);
      let contentSnippet = "";

      try {
        const content = fs.readFileSync(res, "utf-8");
        const docsRelativePath = path.relative(docsRoot, res).split(path.sep).join("/");
        if (!isPublicDocumentation(content, docsRelativePath)) {
          continue;
        }

        const firstLine = content.split("\n").find(line => line.startsWith("# "));
        if (firstLine) {
          title = firstLine.replace("# ", "").trim();
        }

        if (slug === "reference-matrix") {
          contentSnippet = createReferenceMatrixSnippet(content);
        } else {
          contentSnippet = createContentSnippet(content);
        }
      } catch {
        // Fail closed: unreadable documents cannot be verified as public.
        continue;
      }

      docs.push({
        slug,
        title,
        category,
        path: path.relative(docsRoot, res).split(path.sep).join("/"),
        contentSnippet
      });
    }
  }

  return docs;
}

export function generateDocsIndex(options: GenerateDocsIndexOptions = {}): void {
  const docsDirectory = options.docsDirectory ?? path.join(process.cwd(), "docs");
  const outputFile = options.outputFile ?? path.join(process.cwd(), "src/lib/docsIndex.ts");
  const docs = getAllDocs(docsDirectory);
  const slugOwners = new Map<string, string>();

  for (const doc of docs) {
    const previousPath = slugOwners.get(doc.slug);
    if (previousPath) {
      throw new Error(
        'Duplicate documentation slug "' + doc.slug + '" for "' + previousPath + '" and "' + doc.path + '".',
      );
    }
    slugOwners.set(doc.slug, doc.path);
  }

  let indexOutput = `// Auto-generated metadata index for navigation and search
export interface DocMeta {
  slug: string;
  path: string;
  titleEn: string;
  titleFa: string;
  category: string;
  categoryFa?: string;
  snippet: string;
}

export const DOCS_INDEX: DocMeta[] = [\n`;

  for (const doc of docs) {
    const titleOverride = DOC_TITLE_OVERRIDES[doc.slug];
    const titleEn = (titleOverride?.titleEn ?? doc.title).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const titleFa = (titleOverride?.titleFa ?? doc.title).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const snippet = doc.contentSnippet.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\$');
    indexOutput += `  {
    slug: "${doc.slug}",
    path: ${JSON.stringify(doc.path)},
    titleEn: "${titleEn}",
    titleFa: "${titleFa}",
    category: "${doc.category}",
    categoryFa: "${CATEGORY_MAP[doc.category] || doc.category}",
    snippet: \`${snippet}\`
  },\n`;
  }
  indexOutput += "];\n";
  fs.writeFileSync(outputFile, indexOutput);

  console.log("Generated docs index metadata with content snippets.");
}
