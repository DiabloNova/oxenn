---
visibility: internal
---

# OXENN Product Readiness Evidence System

**Status:** Initial repository-level implementation contract  
**Scope:** Pull-request inventory and CI evidence reporting  
**Canonical product authority:** [OXENN MVP Product Specification](../product/OXENN_MVP_PRODUCT_SPECIFICATION.md)  
**Related execution contract:** `MVP/roadmap_plan/MVP/roadmap/14-integrated-pilot-validation-and-release-readiness.md`

## 1. Purpose

Provide a repeatable, per-commit view of repository surfaces changed by a pull request and the verification results already produced by CI. The system replaces manually refreshed implementation-status snapshots as the operational view. It does not redefine product scope and does not declare launch readiness.

The Product Specification remains the source of truth for what OXENN is required to do. Source code, tests, CI results and separately approved runtime evidence determine what can be claimed about implementation. Historical baseline and reconciliation documents remain dated evidence records; they are not live status files and must not be updated for every pull request.

## 2. Evidence layers and permitted claims

| Layer | Automatically collected evidence | Permitted claim | Not permitted |
|---|---|---|---|
| Product contract | FR-01–FR-11 identifiers from the canonical Product Specification | The approved requirement identifiers exist in the source document | That a requirement is implemented |
| Repository inventory | API route files and exported HTTP methods, module-level Server Actions, detected Inngest `createFunction` files, literal `pgTable` declarations, test files | The corresponding source declarations/files were found at this commit | That a complete customer journey works or that a DB table exists in production |
| Change impact | PR diff paths, path classification and candidate related test paths | Which repository areas changed and where a reviewer may look for tests | That a heuristic test candidate exercises the changed behavior |
| CI verification | Build-and-test, unit-test and PostgreSQL isolation job results | The named CI jobs passed or failed for this commit | That production/runtime behavior is verified |
| Controlled runtime | Not part of this initial implementation | `UNKNOWN` until an approved runtime check supplies traceable evidence | `LIVE` or production-ready based on static inspection or CI alone |

The report deliberately uses `INVENTORY_ONLY`, `UNKNOWN` runtime and `UNKNOWN` production-live status. It does not calculate a readiness percentage or infer that an entire feature is ready from a route, type, schema declaration, test filename or successful build.

## 3. Pull-request workflow

1. Existing CI continues to run the repository's build, type, lint, unit, UI, database and PostgreSQL isolation checks.
2. A separate report job runs even if one of those checks fails, so the PR still receives an evidence report with the actual check outcomes.
3. The collector inventories the current repository snapshot, reads the changed-file diff, classifies affected paths and lists heuristic test candidates for relevant source changes.
4. The job publishes Markdown to the GitHub Actions step summary and JSON/Markdown as a workflow artifact.
5. The report is not committed to the branch, does not update documentation, does not write PR comments, and does not require repository write permissions or production secrets.

A missing heuristic test match on a high-risk source change is surfaced as `REVIEW_REQUIRED_NO_HEURISTIC_TEST_MATCH`; it is not an automatic failure in the initial rollout because the repository's test naming and ownership conventions have not yet been proven complete. The existing CI suites remain the actual automated gates.

## 4. Source discovery boundaries

The initial collector discovers:

- Next.js API Route Handler files under `src/app/api/**/route.ts(x)` and statically exported HTTP method names.
- Module-level Server Action modules under `src/app/actions/` and statically exported action names.
- Source files containing an Inngest `.createFunction(...)` declaration.
- Literal table names passed directly to `pgTable(...)` under `database/schema/`.
- Test files under `tests/` matching the repository's `.test` / `.spec` conventions.

This is a repository inventory, not a complete semantic call graph. Dynamic declarations, aliases, indirect exports, runtime registrations and external systems may not be discoverable by this scan. The report describes these results as detected declarations and preserves this limitation.

## 5. Historical baselines and documentation policy

- `MVP_ENGINEERING_BASELINE.md` is a dated repository snapshot. Its recorded counts are historical facts for its stated commit, not a current-state counter that must be edited after every schema or migration change.
- `PRODUCTIZATION_WS0_INITIAL_BASELINE_2026-12-17.md`, `PRODUCTIZATION_WS0_EVIDENCE_AND_ENTITLEMENT_MATRIX_2026-12-17.md` and `PRODUCTIZATION_WS0_RECONCILIATION_REGISTER_2026-12-17.md` are point-in-time evidence records for WS0. They are retained for traceability, not treated as a live dashboard.
- The baseline verifier may continue to validate current schema/snapshot/migration/RLS consistency and historical document links. It must not fail merely because current repository counts differ from the counts recorded in the historical snapshot.
- The generated Product Readiness Evidence Report is the per-PR operational view. It is an ephemeral artifact, not a hand-maintained Markdown file in the repository.
- Update product requirements only when the owner-approved product scope changes. Update this architecture contract only when the evidence model or workflow itself changes. Ordinary feature PRs do not require manual edits to historical status documents.

## 6. Runtime evidence is a separate phase

A future runtime layer may add controlled smoke/integration checks for specific critical journeys and provider/database paths. Such checks must:

- Use an explicitly designated disposable or staging environment, never infer production readiness from a local test.
- Require environment-scoped credentials and least privilege; no production write credentials are introduced by this initial system.
- Record commit, environment, test identity, timestamp, outcome, and sanitized evidence references.
- Distinguish provider unavailable, partial, simulated, failed and live outcomes.
- Avoid logging customer content, credentials, prompts, completions or other sensitive payloads.
- Require separate authorization before any production-connected check or consequential action.

The full MVP-14 pilot validation and release decision remains a separate stage. This PR supplies repository-level evidence collection only; it does not claim to complete MVP-14.

## 7. Safety and non-goals

This initial implementation does not change application behavior, product entitlements, database schema, migrations, provider configuration, deployment behavior or customer data. It adds no dependency, does not call external providers, does not access production systems, and does not merge or deploy the PR. It does not create an in-product dashboard; the GitHub Actions summary and artifact are the appropriate first interface for per-PR engineering evidence.


## 8. Relationship to the Oxenn Development Control Plane

This collector is the first repository-evidence adapter for the **Oxenn Development Control Plane (ODCP)**. It is not the complete control plane and does not own product intent, task state, authorization, dependency planning, or release decisions.

ODCP's governing architecture is documented in [ODCP Architecture](./ODCP_ARCHITECTURE.md). The boundary is deliberate:

- The Product Specification and owner-approved product decisions define intent.
- Git and the checked-out repository define source reality at a specific commit.
- This report records static repository inventory, changed paths, and CI results without inferring end-to-end completion.
- Stele remains the shared decision and delivery-task graph; GitHub remains the code, branch, pull-request, and review system.
- Runtime evidence is a separate, explicitly authorized input. This collector does not access production systems.
- The ODCP delivery contract is manual-only. A planner may classify dependencies and evidence, but it cannot authorize or start work.

The report's existing evidence limits remain in force. In particular, file presence, heuristic test candidates, and green CI are not interchangeable with verified customer journeys or production operation.
