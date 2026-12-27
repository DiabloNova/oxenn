---
visibility: internal
---

# ODCP Source Authority and Evidence Policy

## Primary approved content source

The primary approved product, market, commercial, roadmap, progress, and team content is:

`docs/investor_pitchdeck/investor_content/`

The directory README is the document index and distribution-status reference. Documents 12, 13, and 14 are internal working drafts and are not approved for investor distribution. Their contents and financial figures must not be copied into public documentation, PR descriptions, generated public reports, external prompts, or third-party services.

| File | Permitted ODCP use |
|---|---|
| `01-problem.md` | Problem context |
| `02-solution.md` | Solution and value proposition |
| `03-why-now.md` | Market timing context |
| `04-product.md` | Primary product definition and service portfolio |
| `05-market.md` | Target segments and market context |
| `06-business-model.md` | Commercial model |
| `07-competition.md` | Competitive context |
| `08-go-to-market.md` | Market-entry strategy |
| `09-roadmap.md` | Strategic sequence, not a delivery schedule |
| `10-progress.md` | Historical claims requiring commit-specific revalidation |
| `11-team.md` | Team context |
| `12-financials-funding.md` | Internal-only draft; do not publish or export |
| `13-funding-request-calculation.md` | Internal-only draft; do not publish or export |
| `14-investment-and-funding-request.md` | Internal-only draft; do not publish or export |

## Stele boundary

Only documents created specifically in Stele for ODCP architecture and development may be consulted for this work. Other Stele documents, product decisions, summaries, roadmaps, and investor material are not accepted as product-authority sources. Do not use a Stele item to override or reinterpret the primary approved content source.

This policy does not authorize automatic Stele synchronization. Any future connector must be separately scoped, read-only by default, provenance-preserving, and explicitly approved.

## Repository and verification sources

- Git commit/tree: repository file and code reality at the inspected commit.
- GitHub Actions: outcome of named jobs/checks, exact commit SHA, and workflow run.
- Tests: evidence only for the behavior they assert.
- Functional MVP acceptance: `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` remains normative for functional acceptance criteria; it does not prove implementation.
- Product technical target: `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` is a target architecture to reconcile against repository evidence, not proof of implementation.
- Investor content remains the primary approved source for product/business narrative, market, commercial, roadmap, progress, and team context. Conflicts between the functional specification and investor content must be recorded and escalated rather than silently resolved.
- PR descriptions and review comments: review context, not proof of runtime behavior.

## Conflict handling

When sources conflict, preserve both references and versions, describe the affected statement and consequence, and mark owner-level product or commercial conflicts as requiring owner direction. Do not resolve such conflicts by recency, inference, or AI output.

## Evidence language

`SOURCE_PRESENT` means a declaration exists; `INTEGRATED` requires evidence of a connected implementation path. `PASS`, `FAIL`, and `SKIPPED` describe named checks. `UNKNOWN` means insufficient evidence; `STALE` means evidence no longer applies; `CONFLICTED` means current evidence is incompatible; `LIVE` requires authorized environment-specific runtime verification.
