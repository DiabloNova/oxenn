const FRONT_MATTER_OPENING_PATTERN = /^---[ \t]*(?:\r?\n|$)/;
const FRONT_MATTER_CLOSING_PATTERN = /^---[ \t]*\r?$/m;
const INTERNAL_VISIBILITY_PATTERN =
  /^[ \t]*(?:visibility|"visibility"|'visibility')[ \t]*:\s*(?:"internal"|'internal'|internal)[ \t]*(?:#.*)?$/im;
const PUBLIC_VISIBILITY_PATTERN =
  /^[ \t]*(?:visibility|"visibility"|'visibility')[ \t]*:\s*(?:"public"|'public'|public)[ \t]*(?:#.*)?$/im;

/**
 * Business documents are private by default. A document under docs/business/
 * is public only when its closed YAML front matter explicitly declares
 * visibility: public. Other documentation retains the existing public-by-
 * default behavior, while visibility: internal always denies publication.
 *
 * docsRelativePath must be relative to the repository's docs/ directory.
 */
export function isPublicDocumentation(content: string, docsRelativePath: string): boolean {
  const normalizedContent = content.startsWith("\uFEFF") ? content.slice(1) : content;
  const openingDelimiter = FRONT_MATTER_OPENING_PATTERN.exec(normalizedContent);

  let frontMatter = "";
  let hasClosedFrontMatter = false;
  if (openingDelimiter) {
    const afterOpeningDelimiter = normalizedContent.slice(openingDelimiter[0].length);
    const closingDelimiter = FRONT_MATTER_CLOSING_PATTERN.exec(afterOpeningDelimiter);
    if (closingDelimiter) {
      frontMatter = afterOpeningDelimiter.slice(0, closingDelimiter.index);
      hasClosedFrontMatter = true;
    } else {
      frontMatter = afterOpeningDelimiter;
    }
  }

  if (INTERNAL_VISIBILITY_PATTERN.test(frontMatter)) {
    return false;
  }

  const normalizedPath = docsRelativePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
  const isBusinessDocumentation =
    normalizedPath === "business" || normalizedPath.startsWith("business/");

  if (isBusinessDocumentation) {
    return hasClosedFrontMatter && PUBLIC_VISIBILITY_PATTERN.test(frontMatter);
  }

  return true;
}
