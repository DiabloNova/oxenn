---
visibility: internal
---

# ODCP Implementation Plan

**Status:** Initial plan aligned with ODCP Architecture v0.1.0  
**Execution mode:** Manual-only  
**Scope baseline:** PR #222; no merge or deployment

## Objective

Build a reliable, evidence-driven development control plane around the existing Oxenn repository, Stele project graph, GitHub pull requests, and GitHub Actions. The control plane must expose the actual state of product delivery and help humans select safe next work without inventing completion or executing unauthorized changes.

## Delivery phases

| Phase | Deliverable | Entry condition | Exit evidence |
|---|---|---|---|
| 0. Authority reconciliation | Canonical source-of-truth map, conflict register, product/engineering boundary | Current product spec, architecture, investor-content and Stele decisions inspected | Owner-approved authority map; unresolved conflicts remain explicit |
| 1. Repository evidence | Deterministic inventory and CI evidence tied to commit | Existing PR #222 collector retained | Collector tests, per-commit report, CI result provenance |
| 2. Delivery contracts | Typed task/evidence/approval contracts and dependency validation | Phase 1 evidence boundaries documented | Contract tests; duplicate/missing IDs and cycles rejected |
| 3. Intent-to-repository reconciliation | Requirement → capability → source/test/evidence links | Stable product requirement IDs and reviewed mapping | Every mapping carries evidence; unmapped requirements remain UNKNOWN |
| 4. Dependency-aware planning | Ready/blocked/authorization queue and critical-path view | Stele task graph and repository evidence can be read consistently | Deterministic planner output; no implicit task authorization |
| 5. Bounded execution | Isolated task workspaces, exact path scope, PR creation, independent verification | Owner-approved sandbox, credential, and recovery design | Reproducible task envelope and reviewed PR; merge remains human-controlled |
| 6. Feedback loop | Reconcile after merge and update evidence/task links | Verified merge and CI/runtime evidence | New main commit evidence; stale dependencies re-evaluated |

## First release boundary

The first ODCP release includes only:
- the current Product Readiness Evidence Report as a repository collector;
- explicit delivery/evidence contracts;
- deterministic dependency and authorization validation;
- evidence freshness/conflict classification;
- CI tests for those deterministic contracts;
- architecture and implementation documentation.

It does not include:
- automatic Stele synchronization;
- automatic task claiming or task creation;
- AI-driven source-of-truth edits;
- automatic branch creation or code modification;
- automatic PR approval, merge, or deployment;
- production/runtime probes;
- new database, microservice, vector store, or paid provider integration.

## Engineering and rollout constraints

1. Use the existing TypeScript/Node repository environment and Node's built-in test runner for the first contract module.
2. Do not add dependencies until a concrete capability requires them and compatibility is verified.
3. Keep the evidence collector read-only and ephemeral.
4. Store long-lived decisions/tasks in Stele and source specifications in Git; do not create a duplicate task ledger.
5. Add only deterministic tests to CI. CI success must not be promoted to product runtime readiness.
6. Keep the initial execution policy manual-only. The user starts every implementation task.
7. Never merge or deploy from an agent workflow.
8. If the current repository state differs from the inspected baseline, stop and reconcile before updating the branch.

## Current PR #222 implementation slice

- Add this architecture and implementation plan.
- Add a JSON Schema for the delivery graph contract.
- Add pure contract validation, dependency readiness, and evidence-state helpers with focused tests.
- Improve the existing route-method inventory for destructured exports.
- Add the focused ODCP test to the existing CI evidence job.
- Preserve all pre-existing PR files and review history.
