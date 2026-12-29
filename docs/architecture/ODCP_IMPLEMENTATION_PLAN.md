---
visibility: internal
---

# ODCP Implementation Plan

**Version:** 0.2.0  
**Status:** Phased implementation plan; PR #222 merged, PR #240 in progress  
**Execution mode:** Manual-only / no-autopilot  
**Active implementation branch:** feat/odcp-architecture-foundation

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

### Completed foundation from merged PR #222
- ODCP architecture and phased implementation baseline.
- Strict delivery graph contract and JSON Schema.
- Deterministic task/dependency/readiness/evidence-freshness helpers.
- Focused contract tests and CI integration.
- Improved static route method recognition for destructured handler exports.

### Existing PR #240 foundation
- Source authority policy and corrected investor-content directory name.
- Metadata-only inventory of approved investor-content document paths.
- Documentation index updates and source-folder rename.
- Delivery contract and source inventory tests.
- Branch reconciled with the current main branch; PR remains open and Draft.

### Active work in PR #240
- Version-2 Repository Reality & Evidence inventory, file-level SHA-256 and explicit source-snapshot/analyzer/tested-commit/base revision binding.
- Static hints for Route Handler methods, Server Actions, Inngest declarations, and Drizzle schema objects.
- Bounded, read-only scanning with sensitive-name exclusions, symlink avoidance, and explicit truncation.
- Deterministic Reconciliation & Drift implementation for the normative FR-01 through FR-11 acceptance rows.
- Strict mapping-registry and reconciliation-report schemas; initial mappings remain deliberately unmapped pending human review.
- Exact-head repository-path checks, reviewed evidence freshness/conflict classification, and separate workflow-level CI provenance.
- Focused tests, independently generated ODCP artifacts, and a SHA-256 evidence manifest with 14-day retention.
- TypeScript compiler API-based static module graph for imports, exports, import types, literal dynamic imports, and literal require calls.
- Local alias/relative resolution using the checked-in tsconfig; external package references classified against package.json declarations.
- Reverse direct/transitive dependency impact for changed paths from the exact base/head comparison.
- A strict report schema, bounded graph limits, focused tests, and a 14-day repository-understanding CI artifact.

Phase 1, Phase 1.5, and Phase 2 now use distinct revision identities. ODCP and Product Readiness run as independent jobs. The initial implementation uses a restricted PR-branch bootstrap analyzer because the analyzer does not yet exist on base; later PRs automatically select the base analyzer once the foundation is merged. The new workflow and contract changes remain subject to CI on the resulting head. The graph is explicitly not a runtime call graph or proof of behavioral impact. Requirement mappings are not considered complete until a human reviews and records them.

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
