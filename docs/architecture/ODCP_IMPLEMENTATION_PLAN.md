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
| 1. Repository Reality & Evidence | Commit-bound file inventory, static declaration hints, source hashes, bounded JSON artifact, CI provenance | Phase 0 contracts and current post-PR-222 main baseline | Inventory schema and tests pass; CI artifact identifies checked-out SHA and PR head SHA; truncated/unbound output is rejected as complete evidence |
| 2. Reconciliation & Drift | Deterministic comparison of approved requirement/capability mappings, Stele task references, repository inventory, and CI evidence | Stable inventory schema and reviewed requirement-to-code mappings | Typed gap/conflict/staleness findings with evidence pointers; no AI-only completion claims |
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
- Repository Reality & Evidence inventory.
- File-level SHA-256 and commit binding.
- Static hints for Route Handler methods, Server Actions, Inngest declarations, and Drizzle schema objects.
- Bounded, read-only scanning with sensitive-name exclusions, symlink avoidance, and explicit truncation.
- Versioned inventory schema, focused tests, CI execution, and artifact retention.

The implementation is not considered complete until GitHub Actions runs against the resulting PR head and the inventory artifact is inspected for scope, commit binding, and accidental disclosure.

## First usable ODCP release boundary

The first usable release is a deterministic, read-only control plane that can:
- validate delivery graph contracts;
- inventory repository structure and static declarations at a specific commit;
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

## Immediate next implementation after PR #240 inventory

Develop Phase 2, Reconciliation & Drift Engine, only after Phase 1 passes CI and its output schema is stable. Start with explicit, reviewed requirement-to-capability mappings; compare those mappings to repository declarations and exact-commit verification evidence. Unmapped requirements remain UNKNOWN. Conflicts require owner or specialist resolution. AI may suggest candidate links but cannot accept or close them.
