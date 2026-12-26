---
visibility: internal
---

# ODCP Implementation Plan

**Version:** 0.2.0  
**Branch:** `feat/odcp-architecture-foundation`  
**Base:** `main` at `e467d3d0da35f7eb95cdedd4d019f93fb06af4af`  
**Execution policy:** Manual-only

## Objective

Reconcile owner-approved Oxenn intent with repository reality, explicit delivery dependencies, and named verification evidence. ODCP must expose uncertainty and conflicts rather than invent completion or execute unauthorized work.

## Delivery phases

| Phase | Deliverable | Exit evidence |
|---|---|---|
| 0. Source authority | Corrected investor-content path and source policy | Directory rename, source rules, internal-draft handling |
| 1. Repository evidence | Deterministic inventory tied to commit SHA | Collector tests and workflow provenance |
| 2. Delivery contracts | Task, path, risk, approval, and dependency contracts | Schema and validation tests |
| 3. Reconciliation | Approved content → repository → CI evidence | Traceable mappings; unknowns remain unknown |
| 4. Dependency planning | Ready/blocked/approval-aware task graph | Deterministic DAG and readiness output |
| 5. Bounded execution | Exact-path task envelope and isolated workspace | Independent verification and reviewable PR |
| 6. Feedback | Reconcile after human-approved merge | Evidence refreshed against new main SHA |

## First implementation slice

- ODCP architecture and source-authority policy.
- JSON Schema and pure delivery-contract validation.
- Readiness, dependency, and evidence freshness helpers.
- Metadata-only inventory of the approved investor-content directory.
- Focused Node.js tests and CI job.
- Correction of `docs/investor_pichdeck/` to `docs/investor_pitchdeck/`.

## Explicitly out of scope

- Reading unrelated Stele documents or automatic Stele synchronization.
- Autonomous task selection, claiming, authorization, or code edits.
- Automatic approval, merge, release, or deployment.
- Production access, secrets, customer data, or paid provider calls.
- New database, microservice, vector store, or agent framework.
- Treating repository inventory or CI success as production readiness.

## Engineering constraints

1. Use the existing Node.js 22 toolchain and built-in test runner.
2. Add no dependencies for this slice.
3. Keep source inventory read-only and metadata-only; never copy investor document bodies.
4. Preserve internal-only classification for investor documents 12–14.
5. Tie repository evidence to commit SHAs and CI evidence to exact workflow runs.
6. Keep `UNKNOWN`, `STALE`, `CONFLICTED`, `SKIPPED`, and `FAILED` distinct.
7. Do not merge or deploy. Higher-risk operations require separate explicit approval.
