---
visibility: internal
---

# Oxenn Development Control Plane (ODCP)

**Version:** 0.2.0  
**Status:** Initial implementation foundation  
**Base commit:** `e467d3d0da35f7eb95cdedd4d019f93fb06af4af`  
**Implementation branch:** `feat/odcp-architecture-foundation`  
**Execution policy:** Manual-only; no autopilot

## 1. Purpose

ODCP is Oxenn's internal engineering control plane. It connects the owner-approved project intent to repository reality, delivery dependencies, and verifiable engineering outcomes. It is intended to reduce fragmented planning, stale status claims, duplicate work, hidden dependencies, and implementation drift.

ODCP is not a customer-facing Oxenn product, a replacement for GitHub, an autonomous coding agent, or a claim that product capabilities are implemented or production-ready.

## 2. Source authority

The primary approved product, market, commercial, roadmap, progress, and team content is stored in:

`docs/investor_pitchdeck/investor_content/`

This folder is the primary content reference for ODCP. Its README defines the document set and marks documents 12–14 as internal working drafts that are not approved for investor distribution. Those three documents must not be copied into public artifacts, PR descriptions, external prompts, or third-party services.

Only documents created specifically in Stele for ODCP architecture and development may be consulted from Stele for this work. Other Stele documents, decisions, product summaries, investor summaries, and roadmap records are not product-authority sources and must not override the approved investor-content directory.

Repository files and Git commit/tree data establish what exists in code. GitHub Actions and test runs establish only the named checks executed for the exact commit. Historical progress narratives are not current implementation evidence.

When repository specifications or technical proposals conflict with the owner-approved investor-content source set, ODCP records the conflict and asks for owner direction rather than silently selecting a winner.

## 3. Logical architecture

### 3.1 Product Intent and Source Registry

Maintains the approved content source list, document status, source location, revision identity, and any owner-confirmed interpretation. It records provenance; it does not rewrite approved source documents.

### 3.2 Repository Reality and Evidence Collector

Collects deterministic, commit-bound repository facts:
- repository paths and file ownership boundaries;
- Next.js route handlers and exported HTTP methods;
- module-level Server Actions;
- background job declarations;
- database schema and migration metadata;
- services, repositories, providers, and adapters;
- tests, workflows, commits, branches, and pull requests.

Static inventory is not proof of end-to-end behavior. Heuristic matches must be labeled as navigation hints, not verification.

### 3.3 Evidence Ledger

Stores evidence references with source, commit SHA, observation time, environment, method, scope, limitations, and result. Evidence is immutable once published; corrections supersede earlier records. Repository evidence becomes stale when its relevant source changes. Runtime evidence is environment-specific and cannot be inferred from CI.

### 3.4 Reconciliation and Drift Detection

Compares approved source intent with repository inventory and named verification evidence. It reports implementation gaps, documentation drift, dependency gaps, test gaps, runtime gaps, architecture conflicts, PR conflicts, and stale evidence. A recommendation is not an authorization.

### 3.5 Dependency-aware Planner

Builds a directed acyclic graph from explicit task dependencies. It classifies work as ready, blocked, waiting for owner authorization, waiting for human approval, or not eligible. It must not invent dependencies, silently reorder owner-approved priorities, or treat technical readiness as authorization.

### 3.6 Bounded Execution and Governance

Future execution may use isolated workspaces and exact task contracts, but execution remains manually initiated and bounded. Every task must identify allowed paths, forbidden operations, acceptance criteria, verification commands, risk class, dependencies, and required approvals. Human review remains mandatory before merge or release.

## 4. State model

Implementation, verification, runtime mode, evidence freshness, and release are independent dimensions.

| Dimension | Example states |
|---|---|
| Intent | `PROPOSED`, `APPROVED`, `DEPRECATED` |
| Implementation | `PLANNED`, `SOURCE_PRESENT`, `INTEGRATED`, `NOT_PRESENT`, `UNKNOWN` |
| Verification | `NOT_VERIFIED`, `PASS`, `FAIL`, `INCONCLUSIVE`, `SKIPPED` |
| Runtime | `UNKNOWN`, `LIVE`, `MOCK`, `HYBRID`, `UNAVAILABLE` |
| Evidence | `CURRENT`, `STALE`, `CONFLICTED`, `UNKNOWN` |
| Release | `NOT_RELEASED`, `RELEASED`, `ROLLED_BACK` |

A source declaration proves only that a declaration exists. A passing test proves only the behavior it exercises. CI success does not prove production readiness. Missing evidence remains `UNKNOWN`, never zero or pass.

## 5. Risk and authorization

| Risk | Typical scope | Required control |
|---|---|---|
| R0 | Read-only inventory and reporting | User-initiated request |
| R1 | Internal documentation and isolated tests | Explicit task scope and diff review |
| R2 | Application/service logic and API behavior | Explicit authorization and independent tests |
| R3 | Schema, migrations, auth, tenant isolation, billing, quotas, security | Separate owner approval and specialist verification |
| R4 | Production, live customer data, secrets, merge, deployment, release | Explicit approval for the exact operation |

Manual-only mode is mandatory. ODCP must not autonomously select or claim tasks, authorize changes, edit files, access production, use secrets, invoke paid providers, merge, or deploy. A user request to develop a specific branch does not authorize unrelated operations.

## 6. Initial implementation boundary

This branch introduces:
- a strict JSON Schema and deterministic delivery-graph validator;
- dependency and risk-aware readiness classification;
- evidence freshness and conflict classification;
- a metadata-only inventory of owner-approved investor-content documents;
- focused Node.js tests and a dedicated CI job;
- the corrected investor pitch-deck directory spelling.

It does not introduce an agent framework, database, microservice, product runtime behavior, automatic Stele synchronization, production probes, or autonomous execution.

## 7. Acceptance criteria

- The owner-approved investor-content directory is the primary approved product/business content source.
- Only ODCP-specific Stele documents may inform ODCP design.
- Internal-only financial drafts are not copied into public artifacts or external services.
- Repository and CI claims are tied to exact commits and named evidence.
- Unknown, stale, conflicted, skipped, failed, mock, and live states remain distinct.
- Delivery contracts reject unsafe paths, duplicate IDs, missing dependencies, cycles, and unauthorized high-risk work.
- No autonomous selection, authorization, merge, or deployment is enabled.
- Focused ODCP tests pass in CI.
