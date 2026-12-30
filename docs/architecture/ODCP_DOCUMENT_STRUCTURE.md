# ODCP Document Structure

**Roadmap:** DOC-314 v1.0, P1.3 — Structural Parsing  
**Implementation:** scripts/odcp/document-structure.mjs  
**Mode:** Pure, deterministic, in-memory parsing

## Purpose and boundary

The structural parser converts inert acquired document text into a deterministic structural representation. It supports Markdown (md / markdown) and JSON. It does not acquire documents, contact Stele, write source bodies, execute embedded content, translate text, determine source authority, create a provenance graph, compare document revisions, or generate ingestion reports.

P1.2's acquireDocuments() output is the input contract. P1.2 currently exists on PR #250 and is not merged into main; this module therefore exposes a pure adapter boundary and does not import the unmerged module. End-to-end acquisition-to-parser wiring remains deferred until P1.2 is merged and the PR's metadata-authenticity boundary is accepted.

## API

- parseDocumentStructure(document) parses one acquired-document record.
- parseAcquiredDocuments({ documents }) parses a complete acquisition result and returns no partial result if any record fails.
- DOCUMENT_STRUCTURE_LIMITS exports the enforced resource bounds.

The acquired-document record must include sourceId, kind, stableId, sourceLocation, version, format, and content. If byteLength is present, it must equal the UTF-8 byte length of content.

## Markdown representation

The parser emits ordered blocks, headings, nested lists, and tables. Each structural item includes source offsets (JavaScript UTF-16 code-unit offsets, end-exclusive) and one-based source line numbers. Original text and line endings are retained in sourceText; no whitespace or language normalization is performed.

Fenced code blocks are represented as inert blocks and are excluded from semantic marker extraction. An unterminated fence, inconsistent table width, or malformed table shape fails closed. The parser intentionally implements the structural subset needed by ODCP rather than claiming full CommonMark conformance.

## JSON representation

JSON is syntax-validated before structural traversal. Object keys are checked after JSON string decoding, so escaped-equivalent duplicate keys are rejected. The output contains deterministic JSON-pointer paths, node types, source offsets, and line spans. No object-key sorting or source rewriting occurs.

## Typed markers

The parser extracts explicit requirement identifiers (REQ-*, FR-*, NFR-*, AC-*), acceptance-criteria sections/fields, dependencies, constraints, risks, decision references (KNOW-*, DEC-*, ADR-*), and change-history sections/fields. Marker records retain their source location. Repeated references to the same ID are grouped with occurrence spans; duplicate definitions fail closed.

Markdown section classification uses explicit English heading labels. Persian and English source strings are preserved exactly, but semantic translation or bilingual label normalization belongs to P1.4 and is not performed here.

Markdown requirement definitions are recognized only when an explicit requirement ID appears at the beginning of a physical source line, followed by a definition separator. Self-references elsewhere on that line remain references. In Markdown tables, definitions are read only from a header cell named exactly `ID` or `Requirement ID`, independent of column position.

## Bounds and failure behavior

| Bound | Maximum |
|---|---:|
| Documents per batch | 50 |
| One document | 2 MiB UTF-8 |
| Total batch content | 50 MiB UTF-8 |

Malformed acquired records, unsupported formats, malformed Unicode, NUL characters, inconsistent byte metadata, malformed JSON/Markdown structures, duplicate JSON keys, duplicate requirement definitions, duplicate source identities, and size-limit violations throw an error. Batch parsing is all-or-nothing. Error messages do not include document bodies.

## Verification boundary

Focused tests cover Markdown/JSON structure, source spans, mixed line endings, Persian text preservation, marker extraction, code-fence exclusion, malformed input, duplicate/conflicting records, deterministic output, and resource limits. A passing parser test proves the tested parser behavior only; it does not prove Stele snapshot authenticity, source authority, acquisition, persistence, runtime operation, or end-to-end integration.
