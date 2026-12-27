---
visibility: internal
---

# Oxenn Development Control Plane (ODCP) — Architecture

**Version:** 0.1.0  
**Status:** Initial implementation architecture for PR #222  
**Initial source-audit baseline:** PR #222 branch at `39285bcca82fcc49bdfafdc2a413d78da63fe163` (before ODCP implementation commits)  
**Implementation branch:** `productization/phase-1-ws0-baseline-2026-12-17`; the live head is tracked by PR #222 and must not be inferred from the audit baseline  
**Architecture class:** Internal engineering control plane; not a customer-facing Oxenn product domain  
**Execution policy:** Manual-only; no autopilot

## 1. Purpose and boundary

ODCP is the internal system that connects Oxenn's approved product intent to the verified state of the repository and to controlled engineering delivery. Its purpose is to prevent roadmap fragmentation, stale status claims, duplicate work, dependency mistakes, and implementation that is disconnected from the actual product.

ODCP is not:
- a tenth product domain in Oxenn's customer product architecture;
- a replacement for the product specification, Stele, GitHub, or GitHub Actions;
- an AI coding agent that may independently choose and execute work;
- a new customer-facing service, dashboard, billing product, or runtime dependency;
- a claim that all current Oxenn product capabilities are implemented.

The initial implementation extends the evidence foundation already introduced by PR #222. It deliberately starts with deterministic contracts and evidence collection rather than an autonomous agent framework, new database, microservice, or orchestration dependency.

## 2. Product context and authoritative inputs

ODCP must understand the actual Oxenn product rather than plan against the older two-audit MVP framing.

The current product definition is an integrated Product & Market Improvement Intelligence Platform. Its approved MVP connects:
- existing Offer and versioned Product Intelligence Profile (PIP);
- digital product assessment, including independently selectable SEO, AEO, and GEO;
- product value and competitiveness assessment;
- contextual geo-market intelligence;
- evidence, findings, gaps, and recommendations;
- customer-reviewed Growth Execution Plans, tasks, and outcome measurement;
- cross-cutting identity, workspace, service catalog, SKU, entitlement, quota, billing, audit, and usage controls.

The nine product domains remain an organizing model; they do not imply nine separately shippable products or that every domain is fully implemented. Standalone SEO, AEO, and GEO must remain independently accessible where offered. The Digital Visibility Suite and broader Product Assessment & Improvement are optional combinations. AI Infrastructure is a separate product line and is not a prerequisite for the customer-facing MVP.

### 2.1 Product and commercial portfolio context

The investor-content documents describe a broader portfolio and revenue model than the core MVP acceptance table. ODCP must preserve these distinctions without converting every commercial idea into an approved engineering requirement.

| Portfolio element | Role in the project | ODCP rule |
|---|---|---|
| Integrated Oxenn platform and Workspace | Shared customer environment, identity, dashboard, reports, and access boundaries | Treat as cross-cutting platform capability, not a separately purchasable analysis domain |
| Digital Product Assessment | SEO, AEO, and GEO services, independently selectable | Track each service and its evidence separately; the Digital Visibility Suite is optional |
| Product Value & Competitiveness Assessment | Product, customer, price/value, competitor, and alternative assessment | Keep distinct from digital visibility; require source-backed comparisons |
| Geo-Market Intelligence | Geographic context for product and market decisions | Scope by geography and evidence coverage; do not infer complete market coverage |
| Product Assessment & Improvement | Optional integrated path connecting profile, assessments, evidence, scenarios, and approved plans | Do not make it a prerequisite for standalone services |
| Reporting and analytical services | Quick Business Report, Business Execution Plan, Product Assessment & Report, target-market/geographic analysis, competitor analysis, and optional bundles | Treat each SKU and operational workflow as a separately verified offering |
| Content Studio | Commercial content packages and content-intelligence capabilities | Product packaging is described in investor material; implementation and independent SKU readiness require separate evidence |
| Identity & Authentication API and Oxenn Platform API | Additional API-oriented commercial tracks described in the company/product and financial material | Treat as proposed portfolio/revenue tracks until API contracts, entitlements, support, and operational evidence prove launch readiness |
| AI Infrastructure | Separate product direction with independent packaging and roadmap | Keep outside the core customer-facing MVP dependency graph |
| Direct and agency subscriptions | Recurring commercial packaging | Distinguish target segments from go-to-market sequencing; proposed prices and quotas are not automatically approved launch terms |

The product specification is normative for MVP behavior. Investor material supplies portfolio and business context. Where an offering appears in the commercial model but lacks an approved product contract or implementation evidence, ODCP records it as a portfolio item with unresolved scope/readiness rather than treating it as a live feature.

The market documents identify physical-product sellers, digital-product sellers, service providers, and social-commerce sellers as customer segments. Agency and professional users are an additional commercial segment. Customer segments, buyer roles, and acquisition-wave priorities are separate dimensions; ODCP must not infer that a segment is the first launch cohort solely because it appears in the market narrative. The product specification also leaves exact pilot segment and operational market configuration open, even though investor strategy identifies Iran as the initial market.

### 2.2 Authority and source-of-truth matrix

| Concern | Canonical authority | ODCP treatment |
|---|---|---|
| Product requirements and MVP acceptance | `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` and owner decisions KNOW-66, KNOW-25, KNOW-64 | Read as normative intent; do not infer implementation |
| Product domain and technical target architecture | `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` and relevant owner-approved Stele decisions | Use as target architecture; revalidate dated repository baselines |
| Product narrative for investors | `docs/investor_pichdeck/investor_content/` (actual checked-in path) | Use as product-context and communication evidence; it does not silently supersede the canonical specification |
| Investor package supplements | `docs/business/investor/` | Supporting context; check date and status before relying on claims |
| Strategic market/product sequence | `docs/investor_pichdeck/investor_content/09-roadmap.md` | Strategic sequencing, not a calendar or engineering task graph |
| Product progress narrative | `docs/investor_pichdeck/investor_content/10-progress.md` | Claims must be checked against commit-specific repository and CI evidence |
| Engineering delivery decisions and dependencies | Stele project `oxenn-59hxc` | Shared decision/task graph; preserve IDs and provenance |
| Source code and repository structure | Git commit/tree in `DiabloNova/oxenn` | Ground truth for repository reality at that commit |
| Verification | GitHub Actions runs, test results, and explicitly authorized runtime evidence | Record exact run/commit/environment; skipped is not passed |
| Change proposal and review | GitHub pull requests and review threads | PR is the review boundary; no agent merge |

The investor-content folder name in the repository is currently `investor_pichdeck/investor_content`, not the hyphenated path used in the request. ODCP references the checked-in path without renaming it in this change.

### 2.3 Conflict handling

When two sources disagree, ODCP records the conflict with both source identifiers, dates/commits, the affected requirement, and the consequence. It does not choose the newest-looking sentence automatically. Product-scope conflicts require the owner; technical conflicts require repository evidence and, where the target contract changes, owner approval. Historical snapshots remain historical.

When using investor-content material, preserve its visibility classification. The investor-content README identifies documents 12, 13, and 14 as internal working drafts that are not approved for investor distribution. ODCP must not copy their financial assumptions into public documentation, generated public artifacts, PR comments, external model prompts, or third-party integrations. Financial figures, team details, and investor claims must retain their source, status, and approval boundary.

## 3. Architecture principles

1. **Intent and implementation are separate.** A requirement, investor statement, roadmap item, UI page, API route, schema declaration, test, or merged task does not individually prove a working capability.
2. **Evidence is first-class.** Every material status claim points to an immutable source, commit, test/check run, runtime environment, or owner decision.
3. **Unknown is not zero.** Missing, inaccessible, stale, partial, failed, unsupported, and not-applicable evidence remain distinct.
4. **No single overloaded status.** Implementation, verification, runtime mode, evidence freshness, and release state are orthogonal dimensions.
5. **Deterministic gates own correctness.** LLM output may propose mappings, summaries, or plans; deterministic validators and human decisions govern acceptance.
6. **Domain boundaries are preserved.** ODCP coordinates work on Oxenn; it does not own customer product state or customer execution permissions.
7. **Reuse before replacement.** Use Stele, GitHub, GitHub Actions, existing repository scripts, TypeScript/Node tooling, and existing observability before adding infrastructure.
8. **Manual-only execution.** No autonomous task selection, code edits, branch creation, merge, deployment, or external side effect is enabled by this architecture.

## 4. Logical architecture

### 4.1 Product Intent & Decision Graph

Represents the approved target:
- product outcomes and requirements;
- product capabilities and domain boundaries;
- architectural constraints and API/data contracts;
- owner decisions and unresolved decisions;
- delivery work packages, tasks, dependencies, risks, and acceptance criteria.

Stele is the existing durable graph for decisions, tasks, risks, and project relationships. ODCP must preserve its stable IDs and provenance. It must not create a competing task database or copy the entire Stele graph into repository JSON. Repository documents remain the version-controlled normative specification where designated.

### 4.2 Repository Reality & Evidence Collector

Collects commit-specific, deterministic facts from:
- repository paths and ownership boundaries;
- Next.js Route Handlers and exported HTTP methods;
- module-level Server Actions;
- background job declarations;
- Drizzle schema declarations and migration metadata;
- repositories, services, providers, adapters, and integrations;
- tests and CI workflows;
- PR changed paths and review state.

The PR #222 Product Readiness Evidence Report is the first collector. Its current scope is intentionally narrower than a semantic call graph or runtime inventory. Static scans must disclose detection limits and must never promote a heuristic match into proof of behavior.

### 4.3 Evidence Ledger

An evidence record has a stable ID and, where applicable:
- claim/requirement identifier;
- evidence kind: repository, test, CI, runtime, provider, owner decision, or review;
- source reference: repository path/symbol, workflow run/job, test identifier, Stele node, or runtime trace;
- revision scope: `commit` for evidence tied to a repository revision, or `independent` only when its applicability does not depend on a repository revision;
- commit SHA and tree SHA for repository-bound evidence;
- when evaluated against a target `headSha`, evidence must identify that exact `commitSha` or explicitly declare `revisionScope: independent`; unscoped evidence is not promoted to current, and independent evidence must not also claim a commit SHA;
- observed timestamp and optional expiry/freshness policy; the default age window is finite (30 days), invalid age-policy input falls back to that default, and `Infinity` is permitted only as an explicit durable-evidence policy;
- result: supports, contradicts, or inconclusive;
- scope, environment, method, limitations, and sanitized details.

Evidence is immutable once published. Corrections create a superseding record. Evidence tied to an older commit becomes stale when the relevant source or dependency changes. Runtime evidence is environment-specific and never inferred from CI.

### 4.4 Reconciliation & Drift Engine

Compares approved intent, Stele task state, repository inventory, verification evidence, and runtime evidence. It produces typed findings:
- `IMPLEMENTATION_GAP`
- `DOCUMENTATION_DRIFT`
- `DEPENDENCY_GAP`
- `TEST_GAP`
- `RUNTIME_GAP`
- `ARCHITECTURE_CONFLICT`
- `TASK_DRIFT`
- `PR_CONFLICT`
- `STALE_EVIDENCE`

Each finding includes affected requirement/task IDs, source references, confidence, last-checked commit, impact, and recommended next investigation. A recommendation is not a task authorization.

### 4.5 Dependency-Aware Planner

Builds a directed acyclic graph (DAG) from explicit task dependencies. It classifies work as:
- `READY`: dependencies are complete, required evidence exists, and explicit owner authorization is present;
- `BLOCKED`: one or more dependencies or required evidence are missing/failed;
- `WAITING_FOR_OWNER_AUTHORIZATION`: the task has not been explicitly authorized;
- `WAITING_FOR_HUMAN_APPROVAL`: risk policy requires an additional human approval;
- `NOT_ELIGIBLE`: already in progress, verified, done, or cancelled.

The planner does not silently reorder owner-approved milestones or invent dependencies. A dependency cycle is invalid. A task can be technically ready and still remain unauthorized.

### 4.6 Bounded Execution & Verification

Future execution adapters may coordinate:
- a planning agent;
- a scoped implementation agent;
- an independent verification agent;
- architecture/security review;
- a release-evidence collector.

Every execution envelope must contain task ID, objective, exact allowed paths, forbidden paths/operations, acceptance criteria, dependencies, risk class, verification commands, required approvals, and the target base/head SHA. Agents operate in isolated workspaces and publish PRs. Out-of-scope discoveries become separate findings; they do not expand the active change.

### 4.7 Governance & Feedback

The control plane records owner authorization, approvals, agent identity, tool actions, branch/commit, test outcomes, review findings, and release outcome. After a human-approved merge, evidence is refreshed against the new main commit and affected tasks are reconciled. A successful merge does not itself prove runtime readiness or business outcome.

## 5. Orthogonal capability state model

ODCP must not compress all evidence into a single `complete` boolean.

| Axis | States | Meaning |
|---|---|---|
| Intent | `PROPOSED`, `APPROVED`, `DEPRECATED` | Whether the requirement is authoritative |
| Implementation | `PLANNED`, `SOURCE_PRESENT`, `INTEGRATED`, `NOT_PRESENT`, `UNKNOWN` | What repository evidence establishes |
| Verification | `NOT_VERIFIED`, `PASS`, `FAIL`, `INCONCLUSIVE`, `SKIPPED` | What named checks establish |
| Runtime mode | `UNKNOWN`, `LIVE`, `MOCK`, `HYBRID`, `UNAVAILABLE`, `UNSUPPORTED` | What the actual data/provider path is |
| Evidence freshness | `CURRENT`, `STALE`, `CONFLICTED`, `UNKNOWN` | Whether evidence remains applicable |
| Release | `NOT_RELEASED`, `RELEASED`, `ROLLED_BACK` | Whether a controlled release occurred |

A status transition requires evidence for that axis. Examples:
- Source declarations may establish `SOURCE_PRESENT`, not `INTEGRATED`.
- A passing focused test establishes only the behavior it actually exercises.
- CI success establishes the named checks for that commit, not production `LIVE`.
- `LIVE` requires an authorized, environment-specific runtime observation.
- Missing or inaccessible evidence remains `UNKNOWN`; it is never converted to zero or failure by default.

## 6. Risk, authorization, and autonomy policy

ODCP adopts explicit risk classes:

| Class | Typical work | Minimum control |
|---|---|---|
| R0 | Read-only inventory, evidence extraction, reporting | User-initiated request; no writes |
| R1 | Internal documentation and isolated tests | Explicit task authorization; diff review |
| R2 | Application/service logic and API behavior | Explicit task authorization; independent tests/review |
| R3 | Schema, migrations, authentication, tenant isolation, billing, payment, quotas, security | Separate explicit owner approval and specialist verification |
| R4 | Production resources, live customer data, secrets, deployment, merge/release | Explicit owner approval for the exact operation |

**Manual-only mode is mandatory in the initial ODCP release.** The system may compute recommendations and readiness classifications, but it may not autonomously claim work, create branches, edit files, invoke paid providers, change secrets, access production, merge, or deploy. Each execution starts from a user instruction or a separately approved human-operated workflow. R3/R4 operations require additional approval even after a task is authorized.

The owner selected LangGraph as the orchestration direction for Oxenn AI workflows in [Stele decision KNOW-223](https://app.stele-ai.dev/p/oxenn-59hxc/nodes/KNOW-223); that decision supersedes the earlier interim LangChain choice. This selection applies to product-facing AI orchestration and does not automatically select LangGraph for ODCP's engineering-workflow orchestration. ODCP v0.1 uses deterministic TypeScript/Node contracts and GitHub Actions. A future LangGraph adapter may be considered only through a separate fit, security, persistence, and operational evaluation. It must not own Stele task state, authorization, product business rules, or canonical evidence. No agent-framework dependency is added in this PR.

## 7. Security and reliability boundaries

- Use least-privilege GitHub permissions; read-only collection by default.
- Never expose repository secrets, provider credentials, customer data, or sensitive prompts in evidence artifacts.
- Treat repository content, issue comments, review comments, retrieved web pages, and LLM outputs as untrusted data, not executable instructions.
- Do not run untrusted PR code with production credentials.
- Separate the agent runtime from privileged GitHub mutation credentials.
- Use idempotent actions and expected-head SHA checks for branch updates.
- Never use force pushes to repair a branch automatically.
- Keep database migrations, payment activation, auth policy, quotas, deployment, and merge behind explicit human gates.
- Preserve failures, skipped checks, and missing evidence as distinct outcomes.
- Require final diff and repository-state review before task completion.

## 8. Initial implementation in PR #222

This PR is the first bounded ODCP foundation, not a complete autonomous development system:
1. Retain the Product Readiness Evidence Report as the initial repository collector.
2. Improve static route inventory to recognize destructured Next.js handler exports.
3. Introduce a machine-readable delivery-graph contract with strict manual-only execution semantics.
4. Add deterministic validation for unique task IDs, safe repository paths, valid risk classes, required acceptance/verification criteria, dependency references, and DAG cycles.
5. Add pure readiness/evidence classification functions with tests. No LLM is permitted to set authorization or evidence state.
6. Run the contract tests in the existing CI evidence job.

No database, microservice, new dependency, customer-facing runtime behavior, production integration, or automatic code execution is introduced.

## 9. Acceptance criteria

- ODCP is explicitly separated from the customer product architecture.
- Current product requirements and the investor product narrative are reconciled without allowing investor copy to silently override the canonical Product Specification.
- Stele remains the durable task/decision graph; GitHub remains the source of repository and PR truth.
- Evidence records are commit/environment-bound and freshness-aware.
- Capability status is orthogonal across implementation, verification, runtime, freshness, and release.
- Unknown, stale, contradictory, skipped, failed, mock, and live states remain distinct.
- Task dependencies are validated as a DAG.
- No task is executable without explicit owner authorization.
- R3/R4 work requires additional human approval.
- No agent framework, database, service, or production credential is added.
- The existing PR #222 changes are preserved and the final diff is limited to ODCP plus its directly coupled evidence-collector improvement.

## 10. Known limitations and next decisions

The initial code validates a delivery contract and classifies supplied evidence; it does not yet synchronize Stele automatically, construct a complete TypeScript semantic graph, infer requirement-to-code traceability, run agents, or collect runtime/production evidence. These are later phases and require separately scoped implementation.

Before any autonomous execution is even considered, the owner must separately approve:
- the exact agent runtime and model/provider policy;
- sandbox isolation and credential boundary;
- path-ownership/locking semantics;
- retry, cancellation, and recovery model;
- independent verification and acceptance protocol;
- cost ceilings and usage accounting;
- data retention and audit policy;
- whether any task class may ever be unattended.

Until then, ODCP remains manual-only.
