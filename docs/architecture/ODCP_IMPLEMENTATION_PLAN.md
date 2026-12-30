---
visibility: internal
---

# ODCP Implementation Plan

**Version:** 0.2.0  
**Status:** Initial implementation foundation merged; ODCP Phase 0 exit approved on 2026-12-29  
**Execution mode:** Manual-only / no-autopilot

## Objective

Complete the Oxenn Development Control Plane (ODCP) as an internal, evidence-driven engineering control plane that connects approved product intent, repository reality, verification evidence, delivery dependencies, and human-governed engineering work. ODCP must reduce fragmented planning and stale status claims without replacing Stele, GitHub, GitHub Actions, or the product's canonical specifications.

## Delivery sequence

| Phase | Deliverable | Entry condition | Exit evidence |
|---|---|---|---|
| 0. Authority and contract foundation | Source authority policy, delivery graph schema, task/dependency/readiness/evidence contracts | Owner-approved source boundaries and manual-only policy | Strict contract tests; unresolved authority conflicts remain explicit |
| 1. Repository Reality & Evidence | Commit-bound file inventory, static declaration hints, source hashes, bounded JSON artifact, CI provenance | Phase 0 contracts and current post-PR-222 main baseline | Inventory schema and tests pass; artifact identifies source snapshot, trusted analyzer, tested CI commit, and base SHA; truncated/unbound output is rejected as complete evidence |
| 1.5 Repository Understanding & Dependency Impact | TypeScript AST module graph, local/external import resolution, package declaration evidence, reverse dependency impact from exact base/head diff | Stable, complete repository inventory and installed TypeScript compiler API | Graph and schema tests pass; report is commit-bound; unresolved, non-literal, skipped, and incomplete edges remain explicit; no source bodies are emitted |
| 2. Reconciliation & Drift | Deterministic FR-XX parser, strict human-reviewed mapping registry, repository-path drift checks, revision-aware evidence classification, workflow-level CI provenance, JSON report and schema | Stable inventory schema; Product Specification is normative for functional MVP acceptance | Every FR is represented exactly once; unmapped stays explicit; stale/conflicting/missing-path findings are typed; repository inventory is bound to the PR-head source snapshot; workflow CI evidence is bound to the separately tested commit; no AI-only completion claims |
| 3. Dependency-aware planning | DAG-based Ready/Blocked/Future classification, critical path and risk-aware work proposals | Reconciliation findings and task dependency graph are available | Deterministic plan; no implicit authorization or automatic task claiming |
| 4. Bounded execution design | Human-triggered task envelope, exact paths, risk gates, branch/PR contract, independent verification protocol | Separately approved sandbox, credential, and recovery design | Reproducible task envelope; execution remains manual and R3/R4 require separate approval |
| 5. Verification feedback loop | Reconcile after reviewed merge; refresh commit-bound repository and CI evidence | Human-approved merge and matching CI/runtime evidence | New main snapshot; dependent evidence is re-evaluated and stale records remain visible |

## Current implementation status

### Completed foundation

- ODCP architecture, phased implementation baseline, and source-authority policy.
- Strict delivery-graph contract and JSON Schema.
- Deterministic task/dependency/readiness/evidence-freshness helpers and focused CI tests.
- Commit-bound repository inventory with SHA-256 hashes, bounded scanning, explicit skip impacts, and strict schema validation.
- Static declaration hints for Route Handlers, Server Actions, Inngest functions, and Drizzle objects.
- Deterministic reconciliation for the normative FR-01 through FR-11 acceptance rows, including explicit `unmapped` and commit-attested `reviewed_no_implementation` states.
- Revision-aware verified-evidence provenance derived from trusted Git history.
- TypeScript compiler API-based static module graph, package-reference classification, and reverse dependency-impact report.
- Independent CI artifacts for repository inventory, repository understanding, reconciliation, Product Readiness, and the revision-bound evidence manifest.

### Phase 0 closeout — 2026-12-29

**ODCP Phase 0 (Governance, authority, and baseline stabilization) is COMPLETE and its exit gate is approved by the project owner.**

- P0.1–P0.6 work products are recorded in Stele: DOC-314/DOC-315/KNOW-316, DOC-318, DOC-322, DOC-321 v3, and DOC-325 v3; the closeout record is DOC-326.
- The owner clarified the ODCP source-authority boundary: approved ODCP reference documents govern ODCP development; unrelated Stele product/task records are not automatically ingested as authoritative.
- The evidence-recording documentation mismatch was corrected: `recordedAtCommitSha` is derived from trusted Git history and appears in reconciliation output, not in source evidence records.
- Commit-bound negative-review attestations and strict inventory-completeness handling are implemented and merged.
- The merged baseline is `main@f583f0233de73b0afcf82879e74ae845f6a4faac` (2026-12-29).
- Merge-commit checks for Build and Test, Unit Tests, ODCP PR Analyzer Tests, Isolation Suite, Product Readiness Evidence Report, and ODCP Source Evidence completed successfully. Separate Vercel deployment failures are not treated as successful deployment or runtime evidence.

The closeout does not claim that FR-01 through FR-11 are implemented or verified. Repository mappings remain subject to human review, and the workstation/runtime/production inspection limitations recorded in the baseline remain explicit.

### Execution boundary after Phase 0

- The manual-only / no-autopilot policy remains in force.
- Phase 0 approval does not itself authorize Phase 1 implementation or approve the proposed P1.1 source-catalog scope. Those require a separate explicit owner instruction.
- The existing reconciliation and inventory capabilities remain read-only and fail closed on stale, skipped, truncated, unbound, or otherwise incomplete evidence.

## First usable ODCP release boundary

The first usable release is a deterministic, read-only control plane that can:
- validate delivery graph contracts;
- inventory repository structure and static declarations at a specific commit;
- map statically resolvable TypeScript/JavaScript module dependencies and estimate reverse import impact for a commit-bound change set;
- preserve verification provenance and freshness;
- produce machine-readable evidence artifacts;
- support human-led reconciliation and planning.

It does not include:
- automatic Stele synchronization or task mutation;
- autonomous task selection, claiming, or code modification;
- automatic branch creation, PR approval, merge, or deployment;
- production/runtime probes or secret access;
- new database, microservice, vector store, or paid provider integration.

## Engineering constraints

1. Use the existing Node.js 22 environment and built-in test runner for deterministic ODCP modules.
2. Do not add dependencies until a concrete requirement and compatibility case are demonstrated.
3. Keep collectors read-only, bounded, ephemeral, and metadata-only by default.
4. Bind repository evidence to the exact checked-out commit; in PR workflows record the source head separately from GitHub's synthetic merge SHA.
5. Store long-lived decisions and tasks in Stele and canonical specifications in Git; do not create a competing task database.
6. A source declaration, file path, test file, or CI workflow definition is not proof of runtime behavior.
7. Keep missing, skipped, stale, failed, partial, conflicted, unbound, and truncated evidence distinct.
8. Keep the initial execution policy manual-only. The user starts every implementation task.
9. Never merge or deploy from an agent workflow.
10. Any future implementation that changes auth, tenant isolation, schema/migrations, billing, payment, quota, security, production, or external systems requires a separately scoped approval and specialist verification.

## Immediate next work after the initial reconciliation slice

Continue the manually governed FR-01 through FR-11 mapping review; do not infer acceptance from filenames, module edges, or static declarations. Extend repository understanding in separately scoped increments: (1) Drizzle schema/migration and SQL table relationships, (2) Next.js route-to-service/repository relationships, (3) Inngest event producer/consumer contracts, and (4) test-to-capability traceability. Each extractor must identify its evidence type and limitations. Then reconcile these signals with ODCP-specific Stele task references and architecture/documentation drift. AI may propose candidate links but cannot accept or close them.
