---
visibility: internal
---

# ODCP Reconciliation & Drift Engine

**Version:** 0.1.0  
**Status:** Initial deterministic implementation in PR #240  
**Execution policy:** Manual-only; no autonomous mapping, task claiming, or repository mutation

## Purpose

The reconciliation engine compares the normative functional acceptance criteria in \`docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md\` with a separately reviewed requirement-to-capability/repository mapping, a commit-bound repository inventory, and workflow-level CI provenance.

It emits a machine-readable report. It does not change product specifications, create mappings, close gaps, mutate Stele, or authorize implementation.

## Source authority

- \`docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md\` is normative for functional MVP acceptance.
- \`docs/investor_pitchdeck/investor_content/\` remains the primary approved source for product/business narrative, market, commercial and roadmap context. It is not parsed as a second functional-acceptance catalog.
- Only ODCP-specific Stele architecture/development documents may inform ODCP design. This collector does not read or synchronize Stele.
- If authoritative sources conflict, record the conflict for owner resolution; do not silently choose one.

## Inputs

1. Product Specification functional acceptance rows (\`FR-XX\`).
2. \`ODCP_REQUIREMENT_MAPPINGS.json\`, a manually curated registry. Each mapping must record capability ID, exact repository-relative paths, rationale, reviewer and timestamp. No mapping is inferred from file names, category labels, or static declarations.
3. The versioned repository inventory. The inventory must be complete, commit-bound, and its \`sourceCommitSha\` must equal the expected PR head. A synthetic merge SHA is retained separately as the checked-out revision.
5. Workflow-level CI results for Build and Test, Unit Tests, and the PostgreSQL Isolation Suite. These are bound to the same PR head and explicitly are not requirement-level proof.

## Requirement states

| State | Meaning |
|---|---|
| \`UNMAPPED\` | No human-reviewed requirement mapping exists. |
| \`MAPPED_NOT_VERIFIED\` | Mapping and paths are present, but no current reviewed criterion-level evidence supports the requirement. |
| \`SUPPORTED_BY_REVIEWED_EVIDENCE\` | Current, explicitly reviewed evidence supports the criterion within its recorded scope. Not production-readiness proof. |
| \`PARTIALLY_SUPPORTED\` | Supporting evidence exists alongside inconclusive evidence. |
| \`CONFLICTED\` | Current evidence both supports and contradicts the criterion. |
| \`CONTRADICTED\` | Current reviewed evidence contradicts the criterion. |
| \`STALE_EVIDENCE\` | Evidence is expired, too old, or tied to another commit. |
| \`REPOSITORY_DRIFT\` | A reviewed mapping points to a path absent from the complete inventory. |
| \`INVENTORY_INCOMPLETE\` | A mapped path exists but could not be fully inspected. |
| \`INVENTORY_UNBOUND\` / \`STALE_INVENTORY\` / \`INVENTORY_TRUNCATED\` | Repository snapshot cannot safely support the comparison. |
| \`INVALID_MAPPING_REGISTRY\` | Mapping data violates the registry contract. |

Missing information remains unknown. A CI pass, source file, route declaration, database table, or test filename does not by itself satisfy a functional acceptance criterion.

## Evidence rules

Evidence records must live in `ODCP_VERIFIED_EVIDENCE.json`, separate from the mapping registry. A source record contains only the fields defined by `ODCP_VERIFIED_EVIDENCE.schema.json`: identity and requirement, result and revision scope, the applicable `subjectCommitSha`, observation/source details, reviewer/review time, and approver/approval time. **`recordedAtCommitSha` is not an input-record field**: it is intentionally absent from the source schema and is rejected as an unknown property by the reconciler. Do not add it to evidence records or populate it manually.

The required chronology is `observedAt <= reviewedAt <= approvedAt <= reference clock`. The reference clock is injectable in tests. Commit-scoped evidence must identify the exact commit being assessed through `subjectCommitSha`; revision-independent evidence must explicitly declare `revisionScope: independent` and omit `subjectCommitSha`.

### Evidence-recording provenance (derived by Reconciliation)

For every non-empty verified-evidence source, the reconciler requires an explicitly supplied trusted source commit (`--verified-evidence-source-sha`) and a complete, non-shallow Git history for the trusted evidence-source checkout. It derives the recording commit from that history; the source record does not declare it. The derivation identifies the unique commit in which the exact record was introduced (by comparing the historical evidence document with its parent commit or commits). The derived commit must be a full SHA, be a unique introduction in the available history, and be an ancestor of the declared trusted evidence-source commit. At that commit, the reconciler checks the historical document envelope only: it must be an object with `schemaVersion: 1`, `source.authority: INDEPENDENT_HUMAN_VERIFIED_EVIDENCE`, and a `records` array. It then requires exactly one historical record with the same `id` and a deep parsed-object match to the current record. **These checks do not perform full validation of the historical document against `ODCP_VERIFIED_EVIDENCE.schema.json`**; in particular, unrelated historical fields and source-schema requirements not covered by the envelope checks are not independently validated. The exact-record comparison establishes that the current record matches the record found at the derived commit, not that every field in the historical document satisfies the source schema. For commit-scoped evidence, the recording commit must also differ from `subjectCommitSha`.

The derived value is written to the corresponding report record as `recordedAtCommitSha` in `ODCP_RECONCILIATION.json`. The reconciliation report schema permits the field to be `null` structurally, but `null` is not acceptable provenance for a non-empty record to pass validation: inability to derive and validate the unique recording commit makes the verified evidence invalid. Thus, the source schema and report schema intentionally describe different shapes: source evidence is authored independently; recording provenance is computed from trusted Git history and reported as output. The existing ODCP freshness contract is reused; stale or malformed evidence is not promoted.

The engine preserves contradictory observations. It does not average evidence, infer confidence, or convert absence into failure.

## CI integration and artifacts

The independent ODCP evidence job selects the base analyzer when the implementation is available there. For this first ODCP implementation PR, it uses a one-time PR-branch bootstrap analyzer in a read-only, no-secrets job; after the foundation is merged, later PRs select the trusted base analyzer. In both modes the source snapshot is checked out separately as data. It reconciles workflow-level results against the tested synthetic-merge commit, then publishes inventory, repository-understanding, reconciliation, and a revision-bound evidence manifest as separate 14-day artifacts. Product Readiness runs in a separate job with its own trusted analyzer checkout and analyzes the exact tested revision.

The initial registry intentionally leaves every MVP criterion unmapped. This is not a claim that no implementation exists; it means requirement-to-code links have not yet been explicitly reviewed. The next human-led step is to review the product criteria and repository evidence, then populate mappings with precise paths and criterion-level verification references.

## Limits and governance

- Static inventory is navigation evidence, not proof of runtime behavior, tenant isolation, authorization, persistence, successful migrations, or production operation.
- Workflow CI success is run-level evidence only; it does not prove each FR passed.
- Runtime and production-live remain \`UNKNOWN\` unless separately established by controlled evidence.
- The engine is deterministic and read-only. It does not select or claim tasks, write Stele, create branches, approve PRs, merge, deploy, or invoke paid providers.
- Mapping reviewer fields are provenance metadata, not an authentication or authorization mechanism. Evidence reviewer and approver fields are likewise declarations; they do not cryptographically authenticate a person or signature.


## Trusted negative-review attestations and inventory completeness

A `reviewed_no_implementation` mapping is not self-authorizing. The matching approval must be stored in the `negativeReviews` array of `ODCP_VERIFIED_EVIDENCE.json` from the trusted base checkout selected by CI. The attestation binds the exact requirement, PR-head commit SHA, reviewer, review timestamp, and rationale. The PR-controlled mapping cannot supply or override that approval. A trusted source commit must be present; when the base evidence document is absent during bootstrap, CI supplies an empty trusted document and no negative conclusion can pass.

Repository inventory skipped entries carry an explicit `impact`: `OUT_OF_SCOPE` for documented exclusions and `IN_SCOPE_UNINSPECTED` for paths that could conceal relevant source. Only `OUT_OF_SCOPE` entries are compatible with a negative conclusion. Every file record must be `HASHED_AND_SCANNED` and carry a valid SHA-256. Size-limited, binary, unknown, or otherwise uninspected files block `REVIEWED_NO_IMPLEMENTATION`.
