import test from "node:test";
import assert from "node:assert/strict";
import { parseAcquiredDocuments, parseDocumentStructure, DOCUMENT_STRUCTURE_LIMITS } from "./document-structure.mjs";

function document(content, overrides = {}) {
  return {
    sourceId: "repo:docs/odcp/roadmap.md",
    kind: "repository_document",
    stableId: "docs/odcp/roadmap.md",
    sourceLocation: "docs/odcp/roadmap.md",
    version: { kind: "git-commit", commitSha: "a".repeat(40), blobSha: "b".repeat(40) },
    language: "en",
    owner: "Oxenn project owner",
    status: "active",
    authorityClass: "odcp-development-plan",
    format: "md",
    byteLength: Buffer.byteLength(content),
    contentSha256: "c".repeat(64),
    acquisition: { mode: "pinned-git-blob" },
    content,
    ...overrides,
  };
}

test("parses Markdown headings, nested lists, tables and typed markers with exact source spans", () => {
  const content = [
    "# Roadmap",
    "",
    "## Acceptance Criteria",
    "- REQ-101: Preserve the original wording.",
    "  - Verify Persian text: متن اصلی حفظ شود.",
    "",
    "## Dependencies",
    "| ID | Depends on |",
    "| --- | --- |",
    "| REQ-102 | REQ-101 |",
    "",
    "## Constraints",
    "- Do not add dependencies.",
    "",
    "## Risks",
    "- Parser ambiguity must fail closed.",
    "",
    "## Decision References",
    "See KNOW-323 and ADR-12.",
    "",
    "## Change History",
    "| Version | Change |",
    "| --- | --- |",
    "| 1.0 | Initial structure |",
    "",
  ].join("\r\n");
  const parsed = parseDocumentStructure(document(content));
  assert.equal(parsed.format, "markdown");
  assert.equal(parsed.sourceText, content);
  assert.deepEqual(parsed.headings.map((item) => item.text), ["Roadmap", "Acceptance Criteria", "Dependencies", "Constraints", "Risks", "Decision References", "Change History"]);
  assert.equal(parsed.lists[0].items[0].children[0].text, "Verify Persian text: متن اصلی حفظ شود.");
  assert.equal(parsed.tables.length, 2);
  assert.deepEqual(parsed.markers.requirementIds.map((item) => item.id), ["REQ-101", "REQ-102"]);
  assert.equal(parsed.markers.acceptanceCriteria.length, 2);
  assert.equal(parsed.markers.dependencies.length, 1);
  assert.equal(parsed.markers.constraints.length, 1);
  assert.equal(parsed.markers.risks.length, 1);
  assert.deepEqual(parsed.markers.decisionReferences.map((item) => item.id), ["KNOW-323", "ADR-12"]);
  assert.equal(parsed.markers.changeHistory.length, 1);
  assert.ok(parsed.headings.every((item) => item.startOffset >= 0 && item.endOffset > item.startOffset));
  assert.equal(parsed.sourceText.slice(parsed.headings[1].startOffset, parsed.headings[1].endOffset), "## Acceptance Criteria");
});

test("does not extract markers from fenced code blocks", () => {
  const content = "# Example\n\x60\x60\x60md\nREQ-999: not a real requirement\nKNOW-999\n\x60\x60\x60\nREQ-100: real requirement\n";
  const parsed = parseDocumentStructure(document(content));
  assert.deepEqual(parsed.markers.requirementIds.map((item) => item.id), ["REQ-100"]);
  assert.deepEqual(parsed.markers.decisionReferences, []);
  assert.equal(parsed.blocks.some((block) => block.type === "code_fence"), true);
});

test("rejects duplicate requirement definitions and conflicting source metadata", () => {
  assert.throws(() => parseDocumentStructure(document("REQ-1: first\nREQ-1: second\n")), /duplicate requirement ID/);
  const first = document("# A");
  const second = document("# B", { sourceId: first.sourceId, stableId: "other.md" });
  assert.throws(() => parseAcquiredDocuments({ documents: [first, second] }), /duplicate source ID/);
});

test("parses JSON structure and explicit typed fields with stable JSON-pointer paths", () => {
  const content = '{\n  "requirements": [{"requirementId":"REQ-201","acceptanceCriteria":["Exact text"]}],\n  "dependencies": ["REQ-200"],\n  "constraints": ["No new dependencies"],\n  "risks": ["Malformed input"],\n  "decisionReferences": ["KNOW-323"],\n  "changeHistory": [{"version":"1.0","change":"Initial"}]\n}';
  const parsed = parseDocumentStructure(document(content, { format: "json", stableId: "docs/odcp/plan.json", sourceId: "repo:docs/odcp/plan.json" }));
  assert.equal(parsed.format, "json");
  assert.ok(parsed.jsonNodes.some((node) => node.path === "/requirements/0/requirementId"));
  assert.deepEqual(parsed.markers.requirementIds.map((item) => item.id), ["REQ-201", "REQ-200"]);
  assert.equal(parsed.markers.acceptanceCriteria.length, 1);
  assert.equal(parsed.markers.dependencies.length, 1);
  assert.equal(parsed.markers.constraints.length, 1);
  assert.equal(parsed.markers.risks.length, 1);
  assert.equal(parsed.markers.decisionReferences.length, 1);
  assert.equal(parsed.markers.changeHistory.length, 1);
});

test("rejects malformed JSON and duplicate object keys", () => {
  assert.throws(() => parseDocumentStructure(document("{\"a\":1,}", { format: "json" })), /invalid JSON/);
  assert.throws(() => parseDocumentStructure(document("{\"a\":1,\"a\":2}", { format: "json" })), /duplicate JSON object key/);
});

test("rejects malformed document records, unsupported formats, NUL and oversized input", () => {
  assert.throws(() => parseDocumentStructure({ content: "# Missing metadata" }), /invalid acquired document/);
  assert.throws(() => parseDocumentStructure(document("x", { format: "pdf" })), /unsupported document format/);
  assert.throws(() => parseDocumentStructure(document("a\0b")), /NUL/);
  const tooLarge = "x".repeat(DOCUMENT_STRUCTURE_LIMITS.maxDocumentBytes + 1);
  assert.throws(() => parseDocumentStructure(document(tooLarge)), /document size limit/);
});

test("batch parsing is all-or-nothing, bounded and deterministic", () => {
  const docs = [document("# A\n"), document("# B\n", { sourceId: "repo:docs/odcp/b.md", stableId: "docs/odcp/b.md" })];
  const input = { documents: docs };
  const first = parseAcquiredDocuments(input);
  const second = parseAcquiredDocuments(input);
  assert.deepEqual(first, second);
  assert.equal(first.documents.length, 2);
  assert.throws(() => parseAcquiredDocuments({ documents: [docs[0], { ...docs[1], content: "x\0" }] }), /NUL/);
  assert.throws(() => parseAcquiredDocuments({ documents: Array(DOCUMENT_STRUCTURE_LIMITS.maxSources + 1).fill(docs[0]) }), /source count limit/);
});

test("rejects duplicate JSON requirement definitions even when values are otherwise valid", () => {
  const content = '{"requirements":[{"requirementId":"REQ-301"},{"requirementId":"REQ-301"}]}';
  assert.throws(() => parseDocumentStructure(document(content, { format: "json" })), /duplicate requirement ID definition/);
});

test("rejects malformed Markdown fences and inconsistent table widths", () => {
  assert.throws(() => parseDocumentStructure(document("\x60\x60\x60md\nREQ-1: hidden\n")), /unterminated Markdown code fence/);
  assert.throws(() => parseDocumentStructure(document("| A | B |\n| --- | --- |\n| only one |\n")), /table row width mismatch/);
});

test("preserves source offsets and line numbers across LF, CRLF and CR line endings", () => {
  const content = "# First\r## Second\nREQ-401: preserve\r\n";
  const parsed = parseDocumentStructure(document(content));
  assert.deepEqual(parsed.headings.map((item) => [item.text, item.lineStart]), [["First", 1], ["Second", 2]]);
  const requirement = parsed.markers.requirementIds[0];
  assert.equal(content.slice(requirement.startOffset, requirement.endOffset), "REQ-401: preserve");
  assert.deepEqual(requirement.occurrences.map((item) => item.lineStart), [3]);
});

test("rejects duplicate stable source IDs and aggregate acquisition size overflow", () => {
  const first = document("# A");
  const second = document("# B", { sourceId: "repo:other.md", stableId: first.stableId });
  assert.throws(() => parseAcquiredDocuments({ documents: [first, second] }), /conflicting duplicate source metadata/);

  const content = "x".repeat(DOCUMENT_STRUCTURE_LIMITS.maxDocumentBytes);
  const many = Array.from({ length: 26 }, (_, index) => document(content, {
    sourceId: "repo:docs/" + index + ".md", stableId: "docs/" + index + ".md", byteLength: Buffer.byteLength(content),
  }));
  assert.throws(() => parseAcquiredDocuments({ documents: many }), /aggregate content size limit/);
});

test("rejects byte-length metadata mismatch and invalid Unicode", () => {
  assert.throws(() => parseDocumentStructure(document("# A", { byteLength: 99 })), /byteLength does not match/);
  assert.throws(() => parseDocumentStructure(document("bad" + String.fromCharCode(0xd800))), /invalid acquired document/);
});

test("detects duplicate JSON keys after escape decoding", () => {
  assert.throws(() => parseDocumentStructure(document('{"a":1,"\\u0061":2}', { format: "json" })), /duplicate JSON object key/);
});


test("keeps requirement self-references separate from definitions", () => {
  const parsed = parseDocumentStructure(document("REQ-501: supersedes REQ-501\n"));
  assert.equal(parsed.markers.requirementIds.length, 1);
  assert.equal(parsed.markers.requirementIds[0].id, "REQ-501");
  assert.equal(parsed.markers.requirementIds[0].occurrences.length, 2);
});

test("detects duplicate definitions on later lines within one Markdown paragraph for every supported newline", () => {
  for (const newline of ["\n", "\r\n", "\r"]) {
    const content = [
      "REQ-502: first definition",
      "REQ-503: second definition",
      "REQ-503: duplicate definition",
    ].join(newline) + newline;
    assert.throws(() => parseDocumentStructure(document(content)), /duplicate requirement ID definition: REQ-503/);
  }
});

test("resolves Markdown table requirement IDs from the declared column regardless of its position", () => {
  for (const headers of [
    ["ID", "Title", "Description"],
    ["Title", "Requirement ID", "Description"],
    ["Title", "Description", "Requirement ID"],
  ]) {
    const row = (id, title) => "|" + headers.map((header) =>
      header === "ID" || header === "Requirement ID" ? id : header === "Title" ? title : "Details"
    ).join("|") + "|";
    const content = [
      "|" + headers.join("|") + "|",
      "|" + headers.map(() => "---").join("|") + "|",
      row("REQ-601", "Login"),
      row("REQ-601", "Signup"),
    ].join("\n");
    assert.throws(() => parseDocumentStructure(document(content)), /duplicate requirement ID definition: REQ-601/);
  }
});

test("does not treat a non-ID table heading that merely contains the word ID as a definition column", () => {
  const content = [
    "| Valid ID | Title |",
    "| --- | --- |",
    "| REQ-602 | Login |",
    "| REQ-602 | Signup |",
  ].join("\n");
  const parsed = parseDocumentStructure(document(content));
  assert.equal(parsed.markers.requirementIds.length, 1);
  assert.equal(parsed.markers.requirementIds[0].id, "REQ-602");
  assert.equal(parsed.markers.requirementIds[0].occurrences.length, 2);
});
