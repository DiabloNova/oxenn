---
visibility: internal
---

# Oxenn Development Control Plane (ODCP) — Architecture

**Version:** 0.2.0  
**Status:** Phase 0 governance and baseline foundation completed; initial ODCP implementation remains manual-only  
**Initial source-audit baseline:** `39285bcca82fcc49bdfafdc2a413d78da63fe163` (pre-implementation repository snapshot)  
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

The initial implementation builds on the repository's delivery-contract and evidence-classification foundation. It deliberately starts with deterministic contracts and evidence collection rather than an autonomous agent framework, new database, microservice, or orchestration dependency.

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
| Functional MVP requirements and acceptance | `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` | Normative for functional MVP acceptance; its contents are not evidence of implementation |
| Product domain and technical target architecture | `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` | Target architecture to reconcile against current repository evidence; not proof of implementation |
| Product narrative for investors | `docs/investor_pitchdeck/investor_content/` (actual checked-in path) | Use as product-context and communication evidence; it does not silently supersede the canonical specification |
| Investor package supplements | `docs/business/investor/` | Supporting context; check date and status before relying on claims |
| Strategic market/product sequence | `docs/investor_pitchdeck/investor_content/09-roadmap.md` | Strategic sequencing, not a calendar or engineering task graph |
| Product progress narrative | `docs/investor_pitchdeck/investor_content/10-progress.md` | Claims must be checked against commit-specific repository and CI evidence |
| ODCP engineering architecture and development decisions | Only Stele documents created specifically for ODCP in project `oxenn-59hxc` | Preserve ODCP document IDs and provenance; do not consult unrelated Stele product/task records or synchronize automatically |
| Source code and repository structure | Git commit/tree in `DiabloNova/oxenn` | Ground truth for repository reality at that commit |
| Verification | GitHub Actions runs, test results, and explicitly authorized runtime evidence | Record exact run/commit/environment; skipped is not passed |
| Change proposal and review | GitHub pull requests and review threads | PR is the review boundary; no agent merge |

The canonical investor-content directory is `docs/investor_pitchdeck/investor_content/`; ODCP references this exact checked-in path.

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

Collects deterministic, commit-bound repository facts through two complementary collectors:

- the Product Readiness Evidence Report for changed paths and CI evidence;
- `scripts/odcp/repository-inventory.mjs` for a bounded static inventory of repository files and declarations.

The repository inventory traverses the exact source snapshot and covers project configuration, documentation, App Router route handlers and exported HTTP methods, module-level Server Actions, exported Inngest function declarations, Drizzle tables/enums, migrations, services, repositories, provider adapters, UI/application code, tests, scripts, and CI workflows. Each file record includes a repository-relative path, category, byte size, SHA-256 hash, scan status, and limited declaration hints. Its revision contract separately records the verified source snapshot, trusted analyzer revision, tested CI commit (which may be GitHub's synthetic merge commit in PR CI), and comparison base. The source checkout is verified with `git rev-parse HEAD` before inventory generation.

The collector emits metadata only; it does not emit source bodies, follow symlinks, read excluded sensitive filenames or the three internal-only investor financial drafts, execute application code, invoke providers, or access runtime systems. It enforces a 2 MiB per-file limit, a 50,000-file limit, and a 50 MiB total-byte budget. Truncated or unbound snapshots are not complete evidence.

Static declaration matching is navigation evidence, not proof of behavior. It does not prove route reachability, authorization, persistence, tenant isolation, scheduler registration, migration application, test success, or production readiness. Requirement mappings are maintained separately and must be explicitly human-reviewed.

### 4.2.1 Repository Understanding & Dependency Impact

The initial Repository Understanding Engine consumes the commit-bound inventory and parses inspected JavaScript/TypeScript modules with the repository's installed TypeScript compiler API. It builds a metadata-only graph of source-file nodes and statically resolved edges for imports, type imports, re-exports, import types, literal dynamic imports, and literal require calls. Resolution uses the checked-in `tsconfig.json`, including the `@/*` alias, and classifies local files, external packages, Node built-ins, unresolved references, and non-literal loads separately.

The Dependency & Impact stage obtains changed paths from an exact base/head Git comparison and traverses reverse local import edges to report direct and transitive dependents. Project-wide configuration changes are signaled separately. The report is bound to the same source head as the inventory and records inventory/configuration/manifest hashes. It emits paths, line numbers, hashes, module specifiers, and diagnostic metadata only; source bodies are not included and source code is never executed.

The initial graph is a **static module dependency graph**, not a function call graph, runtime execution graph, or complete domain dependency model. It does not yet infer Drizzle/SQL table relationships, API request/response contracts, event payload producer/consumer relationships, framework-generated wiring, dependency injection, reflection, or test-to-capability coverage. An impacted dependent is a candidate for review, not proof of behavioral regression. Unresolved and non-literal references remain visible and prevent an overconfident completeness claim.

The implementation is read-only, bounded (20,000 source nodes and 200,000 edges), uses the TypeScript dependency already present in the project, and adds no runtime dependency or privileged operation. Its machine-readable contract is `ODCP_REPOSITORY_UNDERSTANDING.schema.json`.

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

`recordedAtCommitSha` is deliberately not part of the source evidence record or its schema. It is derived by the Reconciliation Engine from the trusted, complete Git history of the evidence source. For every non-empty evidence set, the engine requires a full trusted source commit and non-shallow history; it identifies the unique commit that introduced each exact record, verifies that commit is an ancestor of the trusted source commit, and checks that the historical evidence document contains exactly one matching record. Commit-scoped evidence must have a recording commit distinct from its `subjectCommitSha`. The derived SHA is emitted only in the matching `ODCP_RECONCILIATION.json` report record as `recordedAtCommitSha`. Although the report schema allows `null` structurally, a non-empty record without valid derived provenance fails evidence validation; `null` is not a successful provenance state. Never copy this output-only field back into `ODCP_VERIFIED_EVIDENCE.json`.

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

The first deterministic implementation compares the Product Specification's functional acceptance rows (FR-XX) with a strict, human-reviewed mapping registry, the exact-PR-head repository inventory, and workflow-level CI provenance. It reports unmapped requirements, explicitly reviewed requirements with no implementation found, invalid mappings, missing mapped paths, incomplete/stale inventory, stale or contradictory evidence, and supported evidence. A `reviewed_no_implementation` result is emitted only when the human review is bound to the exact target commit and a complete inventory for that commit is validated; stale reviews, skipped paths, and size-limited files cannot support a no-implementation conclusion. It is distinct from `unmapped` and never creates Verified Evidence. Workflow-level CI success is never treated as requirement-level proof. The initial registry intentionally leaves all FR-01 through FR-11 unmapped until each mapping is reviewed; this is an explicit unknown state, not a claim that no implementation exists. The Repository Understanding artifact adds a separate, commit-bound static module graph and reverse import-impact report; these edges are structural evidence only and do not automatically satisfy a requirement or establish behavior.

Each finding includes affected requirement IDs and evidence references. The initial slice does not yet reconcile Stele task records, documentation claims, dependency graph edges, architecture conflicts, or runtime traces. These remain subsequent integrations. A recommendation is not a task authorization.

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

## 8. Implemented foundation and Phase 0 closeout

The initial ODCP delivery-contract and evidence-classification foundation is present in the repository. The implemented baseline includes:

1. The owner-source authority boundary and the canonical `docs/investor_pitchdeck/investor_content/` path.
2. Strict delivery-graph, task-dependency, readiness, and evidence-freshness contracts.
3. A deterministic repository inventory with commit binding, file hashes, categories, declaration hints, bounded scanning, and a machine-readable schema.
4. Focused tests for route-method exports, Server Actions, Inngest declarations, Drizzle objects, deterministic output, sensitive-name exclusions, symlink handling, size/file limits, and unbound evidence.
5. Independent CI collection of repository inventory, repository understanding, reconciliation, and a revision-bound evidence manifest.
6. Deterministic FR-XX reconciliation, strict mapping/report schemas, human-reviewed mapping records, and commit-bound reconciliation output.
7. Explicit handling of `unmapped` and `reviewed_no_implementation`; no acceptance is inferred from paths, declarations, or workflow-level CI.
8. A bounded TypeScript AST module graph, package-reference classification, and reverse dependency-impact report.
9. Read-only collectors and reconciliation, separate from task selection, authorization, code execution, and release operations.

### Phase 0 exit assessment

**Phase 0 — Governance, authority, and baseline stabilization: COMPLETE.** The owner approved the Phase 0 exit on 2026-12-29 after the final external dependencies recorded in the P0.6 approval packet were resolved or clarified.

| Exit item | Final disposition |
|---|---|
| P0.1 — Roadmap and governance registration | Satisfied by owner-approved ODCP-MASTER-ROADMAP-001 v1.0 (Stele DOC-314/DOC-315; KNOW-316). |
| P0.2 — Source authority registry | Satisfied for ODCP scope. The owner clarified that approved ODCP reference documents govern ODCP development; unrelated Stele product records are not implicitly authoritative. |
| P0.3 — Commit-bound repository baseline | Completed and recorded in DOC-318, with workstation/runtime/production inspection limits retained as explicit unknowns. |
| P0.4 — Existing capability inventory | Completed as a commit-bound snapshot in DOC-322. |
| P0.5 — Governance threat model | Completed at policy/source level in DOC-321 v3; technical enforcement surfaces not inspected remain unknown. |
| P0.6 — Baseline approval gate | Reconciliation and exit packet recorded in DOC-325 v3; the owner subsequently approved the Phase 0 exit. |

The three previously tracked exit blockers are dispositioned as follows:

- **C-01 — Source-authority boundary:** resolved by the owner's clarification recorded in DOC-326; ODCP-specific approved reference documents are the operative development authority.
- **C-02 — Evidence-recording contract mismatch:** resolved in the merged repository change. The source evidence record omits `recordedAtCommitSha`; reconciliation derives and reports that provenance from trusted Git history.
- **C-03 — PR #245 review disposition:** resolved by merge. The merged change adds commit-bound `reviewed_no_implementation` attestations and preserves fail-closed inventory completeness checks.

The merged implementation is on `main` at `f583f0233de73b0afcf82879e74ae845f6a4faac` (2026-12-29). The merge-commit checks for Build and Test, Unit Tests, ODCP PR Analyzer Tests, Isolation Suite, Product Readiness Evidence Report, and ODCP Source Evidence completed successfully. Separate Vercel deployment status failures were observed and are not represented as successful deployments or runtime-readiness evidence.

Phase 0 completion closes the governance and baseline gate only. It does not establish that FR-01 through FR-11 are implemented or verified, does not remove the recorded inspection limitations, does not change the manual-only execution policy, and does not authorize Phase 1 work or a particular P1.1 scope.

## 9. Acceptance criteria

- ODCP is explicitly separated from the customer product architecture.
- The product/business portfolio source hierarchy is explicit; the Product Specification remains normative for functional MVP acceptance.
- Stele is consulted for ODCP only through documents created specifically for ODCP architecture and development.
- Repository inventory is deterministic for a fixed tree and bounded by explicit scan limits.
- Every inventory records and verifies the exact source snapshot, trusted analyzer revision, tested CI commit, and base SHA as separate identities.
- File observations include SHA-256 hashes when files are within the configured inspection limit.
- Source bodies, sensitive filename patterns, the three internal-only investor financial drafts, dependency/build directories, and symlink targets are excluded.
- Route methods, Server Actions, Inngest declarations, and Drizzle objects are labeled as static hints, never runtime proof.
- Missing roots, skipped files, oversized files, unbound revisions, and truncated scans remain explicit.
- The inventory conforms to the versioned JSON Schema and focused Node tests pass.
- Repository Understanding validates the inventory's source-head binding and emits no source bodies.
- The module graph uses the checked-in TypeScript configuration and identifies imports, re-exports, import types, literal dynamic imports, and literal require references.
- Local, external, built-in, unresolved, and non-literal module references remain distinct.
- Dependency impact is derived from an exact base/head change set and reports direct and transitive reverse import dependents.
- Missing change evidence, parse diagnostics, unresolved references, skipped source files, and analysis limits are represented as partial/incomplete evidence, not success.
- ODCP Evidence and Product Readiness run in independent jobs. CI uses the trusted base-revision analyzer when it is available and retains the bounded no-secrets bootstrap path only for a baseline where the analyzer is not yet present. Artifacts identify source, tested, analyzer, and base revisions.
- The reconciliation report parses every functional acceptance row in the normative Product Specification and validates a one-to-one mapping registry.
- Requirement-to-code mappings require a recorded human review, rationale, exact repository paths, and revision-aware evidence.
- Workflow-level CI evidence is bound to the exact tested commit (the synthetic merge commit for PR CI) and never upgrades a requirement to supported.
- Missing mappings, missing paths, incomplete/truncated/stale inventory, stale evidence, contradictions, and unknown states remain distinct.
- Unknown, stale, contradictory, skipped, failed, mock, and live states remain distinct.
- Task dependencies are validated as a DAG.
- No task is executable without explicit owner authorization.
- R3/R4 work requires additional human approval.
- No agent framework, database, service, or production credential is added.
## 10. Known limitations and next decisions

The initial code validates delivery contracts, inventories the repository, builds a bounded TypeScript AST module-import graph, computes reverse import impact for changed paths, and reconciles explicit Product Specification mappings against repository and evidence snapshots. It does not yet construct a complete semantic/call/data-flow graph, infer database/API/event/business relationships, synchronize Stele, automatically discover or approve requirement-to-code traceability, reconcile all roadmap and architecture claims, run agents, or collect runtime/production evidence. Domain-specific extractors and independent behavioral verification remain later, separately scoped phases.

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
