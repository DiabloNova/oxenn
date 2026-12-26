# Oxenn Productization — WS0 Reconciliation and Conflict Register

**Status:** Evidence-backed reconciliation register — WS0 remains IN PROGRESS.  
**As of:** 2026-12-17  
**Execution authority:** Stele `DOC-262` — *Oxenn Productization Master Plan — Iran-First, Evidence-to-Outcome v1.0*  
**Tracking task:** Stele `TASK-263`  
**Repository:** `DiabloNova/oxenn`  
**Branch:** `productization/phase-1-ws0-baseline-2026-12-17`  
**Main baseline:** `8517bae5e5cd2a67ace3109a388b2204d64120c7`

## 1. Purpose and decision rules

This register expands the initial WS0 snapshot with source-of-truth reconciliation, branch/PR/task inventory, deployment and migration evidence, and code-level trust-boundary observations.

DOC-262 is the sole productization execution authority. Existing product decisions and architecture remain constraints, not independent authorization to continue old implementation sequences.

Disposition vocabulary:

- **Retain and map:** preserve the artifact and link it to a current DOC-262 workstream.
- **Completed with evidence:** only when current, relevant acceptance evidence exists.
- **Revalidate:** inspect against the current main/code/runtime before deciding.
- **Redesign:** current behavior or architecture conflicts with an approved product/trust invariant.
- **Defer:** keep as future work, not part of current execution.
- **Hold:** preserve the artifact and its status; do not continue until mapped and explicitly authorized.
- **Retire after owner approval:** never delete or close historical state automatically.

No historical task, branch, PR, migration, or deployment is modified by this register.

## 2. Source-of-truth register

| Source | Authority and current use | Limitation |
|---|---|---|
| Stele `DOC-262` | Sole execution sequence, workstream definitions, supersession rules, and exit gates. | Does not itself authorize code, DB, PR, provider, or deployment changes. |
| Stele `KNOW-66` | Owner-approved MVP audience: physical-product sellers, digital-product sellers, service providers, and social-commerce sellers; existing offers only; Oxenn assesses, plans, tracks, and manages execution but does not autonomously perform external actions. | Product approval is not proof of implementation. |
| Stele `DOC-18` | Strategic product model: Digital Product Assessment and Product Value & Competitiveness Assessment, connected by shared planning, approval, and outcome measurement. | Strategic context, not an implementation baseline. |
| Stele `DOC-243` / `DOC-220` | Integrated platform, independently selectable SEO/AEO/GEO services, optional bundles, Iran-first validation, then staged expansion. | Roadmap stages are strategic sequence, not completed milestones or dated commitments. |
| Stele `KNOW-25` | SEO, AEO, and GEO must be independently selectable/usable; shared Workspace with separate entitlements and quotas. | Explicitly does not claim routes, checkout, billing, or entitlements are already enforcing this. |
| Stele `KNOW-64` | Registration and server-authenticated session required for every service, including free access. | Existing evidence is route-specific and dated; not platform-wide runtime proof. |
| `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` | Owner-approved product scope, version 1.0, effective 2026-11-12. | Explicitly separates product scope from implementation/release status. |
| `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` | Nine-domain target architecture and technical/product boundaries. | Revision 2026-11-07; target architecture, not proof of implementation. |
| `docs/project/MVP_ENGINEERING_BASELINE.md` | Historical engineering mapping and gap vocabulary. | Code observations are tied to older baselines, including `main@7bd17ac5d6ff1621fdc00ca2882a12268fbc9bf4`; not a current full audit. |
| `docs/REPOSITORY_CONTEXT.md` | Repository orientation and engineering constraints. | Snapshot is 2026-11-02 at `1517034c5820fb2215567ad3dff2bf04da30c800`; revalidate all current claims. |
| `AGENTS.md` | Mandatory repository safety, evidence, minimality, verification, and stop rules. | Must be followed alongside DOC-262; it does not supersede product decisions. |

### Reconciliation conclusions

1. The approved product is broader than a collection of SEO/AEO/GEO dashboards. It connects product understanding, evidence, assessment, market/competitor intelligence, recommendations, approved planning, execution tracking, and outcome measurement.
2. The four customer groups in KNOW-66 are in scope from the outset. Social commerce is a seller/channel dimension, not a fourth Offer type.
3. SEO, AEO, and GEO remain independently selectable. Product integration must not become mandatory bundling.
4. A product page, route, schema, seeded record, mock provider, or deterministic score does not prove a real end-to-end capability.
5. Evidence must distinguish observed facts, customer-provided data, third-party claims, inference, estimates, hypotheses, and simulation. Provenance, freshness, confidence, and permission are part of the product contract.
6. External actions and provider egress require the appropriate user authorization and approval. A recommendation or draft must not be represented as an executed action.

## 3. Repository and branch inventory

### 3.1 Repository baseline

- Current `main`: `8517bae5e5cd2a67ace3109a388b2204d64120c7`, dated 2026-12-14.
- Recursive repository tree: 1,722 entries; GitHub reported `truncated=false`.
- Branch inventory: 75 branches.
- Open PR inventory: 7.
- The dedicated WS0 branch was created from the exact main SHA and has the initial baseline snapshot commit `27a0fd29425572218dcbfa5bbfb56827a57ac960`.

### 3.2 Branch inventory by naming family

| Family | Count | Default disposition |
|---|---:|---|
| Dependabot | 11 | Retain; review through normal dependency/CI gates. |
| Audit | 5 | Historical evidence; revalidate only if a current risk maps to DOC-262. |
| Docs | 14 | Retain as source/history; compare with current source of truth before reuse. |
| Feature | 8 | Hold/revalidate; no automatic merge or continuation. |
| Fix | 11 | Hold/revalidate against current main and DOC-262. |
| Review | 8 | Historical review evidence; retain. |
| Agent foundation | 1 | Hold/revalidate if it is needed for the current operating model. |
| Chore | 1 | Repository governance; preserve and revalidate. |
| Infrastructure | 1 | High-risk database workflow; preserve and hold. |
| Investigation | 1 | Historical security evidence; retain. |
| HeyDeer | 2 | Review/remediation artifacts; preserve and map findings before reuse. |
| Test | 1 | Revalidate test scope and freshness. |
| Wave 0 | 1 | Historical baseline evidence; not a current baseline. |
| Redesign | 1 | Historical frontend inventory; revalidate before reuse. |
| v0 | 2 | Historical design prototypes; not release evidence. |
| Other/root | 7 | Individually preserve; includes main and the WS0 branch. |

The inventory is a preservation and classification pass, not a branch-cleanup authorization. GitHub reported `protected=true` for the listed refs; the effective branch-protection/ruleset policy has not been independently audited here.

### 3.3 Full branch-name inventory

**Dependabot (11):**
- `dependabot/github_actions/actions/github-script-9`
- `dependabot/github_actions/actions/upload-artifact-7`
- `dependabot/npm_and_yarn/development-minor-patch-22afab3487`
- `dependabot/npm_and_yarn/development-minor-patch-73eb1f208d`
- `dependabot/npm_and_yarn/development-minor-patch-97ec578b5a`
- `dependabot/npm_and_yarn/production-minor-patch-1730678407`
- `dependabot/npm_and_yarn/production-minor-patch-a99105dab1`
- `dependabot/npm_and_yarn/production-minor-patch-dce6621273`
- `dependabot/npm_and_yarn/types/node-26.6.11`
- `dependabot/npm_and_yarn/types/node-26.6.12`
- `dependabot/npm_and_yarn/xyflow/react-13.1.0`

**Audit (5):**
- `audit/post-merge-stage3-stage4-2026-12-06`
- `audit/wave0-remediation-lock-2026-11-11`
- `audit/048-src-002-privileged-db-path-registry`
- `audit/064-src-018-email-verification-2026-11-14`
- `audit/075-tst-003-validation-2026-11-13`

**Docs (14):**
- `docs/ai-evolution-architecture-assessment`
- `docs/architecture-issue-matrix-2026-11`
- `docs/brand-color-palette-rationale`
- `docs/business-preseed-phase-0`
- `docs/database-workspace-table-count-71-2026-11-19`
- `docs/documentation-registry-contract-2026-11-15`
- `docs/new-excec-plan-2026-11-29`
- `docs/oxenn-brand-personality`
- `docs/product-roadmap-baseline-2026-11`
- `docs/public-documentation-fa-en`
- `docs/repository-baseline-audit-2026-11`
- `docs/shared-brand-product-context-contract-2026-11-21`
- `docs/wave-0-revalidation-report-2026-11-08`
- `docs/workspace-single-website-contract-2026-12-01`

**Feature (8):**
- `feat/architecture-driven-dashboard`
- `feat/brand-user-identity-form-2026-11-22`
- `feat/claimtrace-technical-rfc`
- `feat/dashboard-integration-and-production-readiness`
- `feat/my-brand-page-ux-2026-11-30`
- `feat/search-intelligence-platform`
- `feat/search-intelligence-platform-2026-12-17`
- `feat/workspace-ownership-lifecycle-2026-11-30`

**Fix (11):**
- `fix/aeo-backend-stage-a-recovery-2026-11-15`
- `fix/auth-recovery-timing-outbox-2026-11-14`
- `fix/doc-144-stage3-gates-2026-12-06`
- `fix/kg-migration-rls-safe-auditor-backfill-2026-11-27`
- `fix/pr-200-reviewed-remediations`
- `fix/registration-validation-verification-2026-11-15`
- `fix/rehearsal-git-identity-2026-11-28`
- `fix/stage3-workspace-website-gate-2026-11-30`
- `fix/stage-3-website-page-ownership-2026-11-29`
- `fix/task-160-aeo-persistence-2026-12-12`
- `fix/website-identity-immutability-2026-12-16`

**Review (8):**
- `review/stage-3-entity-integrity-2026-11-25`
- `review/tmp-src-017-rebase-20261113`
- `review/005-rf-005-2026-11-13`
- `review/074-tst-002-validation-2026-11-13-1718`
- `review/074-tst-002-2026-11-13`
- `review/083-ver-002-2026-11-13`
- `review/085-ver-004-verification-2026-11-13`
- `review/085-ver-004`

**Other named families:**
- `agents/oxenn-dev-agent-foundation-20261116`
- `chore/repository-change-control-pr-workflow-2026-12-10`
- `infra/production-database-migrations-2026-11-19`
- `investigation/048-src-002-2026-11-10`
- `heydeer/types-node-22-baseline`
- `heydeer/website-restore-and-domain-guard`
- `test/langgraph-ai-visibility-baseline`
- `wave0/revalidate-current-main-20261113`
- `redesign/frontend-inventory-2026-11-16`
- `v0/oxenn-homepage`
- `v0/oxenn-homepage-redesign`

**Root/other (7):**
- `Doc/readme_changes`
- `MVP_00`
- `PR_agent`
- `first_docs`
- `main`
- `product-development-status-matrix`
- `productization/phase-1-ws0-baseline-2026-12-17`

### 3.4 High-priority branch comparisons

Comparisons below are against current `main`; commit counts are Git ancestry, not a measure of feature completeness.

| Branch | Ahead | Behind | Changed files | Changes | Disposition |
|---|---:|---:|---:|---:|---|
| `feat/search-intelligence-platform-2026-12-17` | 107 | 0 | 36 | 5,238 | Hold; separate owner/review decision required. |
| `feat/search-intelligence-platform` | 7 | 0 | 36 | 5,245 | Hold; separate owner/review decision required. |
| `fix/task-160-aeo-persistence-2026-12-12` | 52 | 19 | 29 | 42,151 | Hold; former TASK-160 sequence is superseded. |
| `fix/website-identity-immutability-2026-12-16` | 55 | 19 | 34 | 55,074 | Hold; depends on PR #213 migration chain. |
| `audit/post-merge-stage3-stage4-2026-12-06` | 1 | 78 | 1 | 256 | Historical evidence; not current main baseline. |
| `docs/new-excec-plan-2026-11-29` | 1 | 494 | 1 | 765 | Superseded execution plan; retain as history only. |
| `feat/workspace-ownership-lifecycle-2026-11-30` | 1 | 477 | 2 | 303 | Revalidate against current product/domain contracts. |
| `infra/production-database-migrations-2026-11-19` | 5 | 575 | 1 | 384 | High-risk; preserve and hold. |
| `chore/repository-change-control-pr-workflow-2026-12-10` | 27 | 14 | 10 | 1,551 | Governance change; revalidate review findings before any merge. |
| `product-development-status-matrix` | 0 | 1,049 | 0 | 0 | Stale pointer; do not use as current baseline. |
| `fix/pr-200-reviewed-remediations` | 0 | 31 | 0 | 0 | Already contained in current main ancestry; preserve. |
| `docs/repository-baseline-audit-2026-11` | 2 | 1,317 | 2 | 2 | Historical documentation only. |

The two Search Intelligence branches are divergent from each other: comparing `feat/search-intelligence-platform` to `feat/search-intelligence-platform-2026-12-17` reports 107 commits ahead and 7 behind. Both compare as 36 changed files against main. Do not assume one is a safe replacement for the other; inspect their exact tree/content differences and intended ownership before any consolidation.

The PR #213 and #218 branches are substantially behind main and contain a shared migration sequence. Do not merge either branch directly into main or rebase it as an incidental cleanup.

## 4. Open pull-request inventory

GitHub returned seven open PRs:

| PR | Purpose | Head → base | State and disposition |
|---|---|---|---|
| #218 | Website identity immutability; migration 0028 | `fix/website-identity-immutability-2026-12-16` → PR #213 branch | Open; preserve; migration dependency and rehearsal gates unresolved. |
| #217 | Dependabot: `@xyflow/react` | Dependabot → `main` | Open; normal dependency review. |
| #216 | Dependabot: `@types/node` | Dependabot → `main` | Open; normal dependency review. |
| #215 | Dependabot: `jsdom` | Dependabot → `main` | Open; normal dependency review. |
| #214 | Production dependency updates | Dependabot → `main` | Open; normal dependency review. |
| #213 | AEO persistence and former TASK-160 implementation | `fix/task-160-aeo-persistence-2026-12-12` → `main` | Open; preserve; do not resume under old authority. |
| #208 | Remediation recorder PR boundary | `chore/repository-change-control-pr-workflow-2026-12-10` → `main` | Open; preserve; governance review findings need current-head revalidation. |

### PR #213 / #218 migration dependency

- PR #213 changes 29 files and its head is `967e5f4da5f77dac3b6cf514777dd3d15decb358`.
- PR #213 adds migrations 0025–0027 and associated Drizzle snapshots, schema changes, AEO persistence/preflight code, tests, and workflow changes.
- PR #218 changes 7 files of its own and is based on PR #213's branch. It adds migration 0028 and an immutable Website identity trigger.
- Comparing PR #218's head against main includes both PRs' combined change set (34 files), not just PR #218's own seven files.
- PR #218's description explicitly says it depends on PR #213 because migrations 0025–0027 precede migration 0028.
- PR #213 CI, database performance smoke, and database lifecycle audit runs returned success on the PR head. PR #218's corresponding CI, database performance smoke, and database lifecycle audit runs also returned success on its PR head.
- These checks do not authorize production migration or prove the live production schema matches the branch.
- PR review history contains multiple automated review cycles; some earlier reviews explicitly say their findings refer to an earlier diff. Use only reviews tied to the exact current head when making a merge decision. PR #218's latest available automated summaries reported no code findings, but the migration/rehearsal and dependency gates remain.
- Both branches are 19 commits behind current main and have diverged histories. This increases integration risk and makes a controlled revalidation/rebase plan necessary before any merge decision.

### PR #208

PR #208 changes 10 files and is 27 commits ahead / 14 behind main. Its review history contains repeated Cubic and HeyDeer cycles, including later findings about preserving human control over PR closure, dispatch deduplication, overlapping publication, and reserved branch namespace handling. The comments are not all tied to the same diff. Treat the PR as a repository-governance change that requires a single review against its exact current head. Do not auto-close or mutate it as part of WS0.

## 5. Stele task and objective inventory

The current Stele task listing returned 93 records: 6 `in_progress`, 17 `open`, 66 `done`, and 4 `cancelled`. These are lifecycle states, not proof of current authorization or acceptance.

### 5.1 In-progress records

| ID | Current title (shortened) | DOC-262 disposition |
|---|---|---|
| TASK-263 | Execute DOC-262 Phase 1 — WS0 | **Active current task.** |
| TASK-229 | Financial model / investor funding inputs | Hold outside productization until mapped; DOC-262 says it does not independently define productization priorities. |
| TASK-160 | AEO persistence and knowledge alignment | **Superseded execution authority.** Preserve history; revalidate any reusable work. |
| TASK-106 | Former DOC-99 Stage 3 domain foundation | **Superseded execution authority.** Preserve history; do not continue by status. |
| TASK-108 | Former DOC-99 Stage 4 onboarding/subscription recommendation | **Superseded execution authority.** Preserve history; do not continue by status. |
| TASK-143 | Documentation-index regeneration | Hold; DOC-262 says it does not independently define productization priorities. |

### 5.2 Open records

| ID | Current title (shortened) | DOC-262 disposition |
|---|---|---|
| TASK-189 | Track PR #200 review remediations | Hold and revalidate current security/reliability relevance. |
| TASK-207 | Expert simulator | Retain outside current productization until explicitly mapped. |
| TASK-204 | Opportunity hunter | Retain outside current productization until explicitly mapped. |
| TASK-203 | Learning accelerator | Retain outside current productization until explicitly mapped. |
| TASK-202 | Systems builder | Retain outside current productization until explicitly mapped. |
| TASK-201 | Knowledge extractor | Retain outside current productization until explicitly mapped. |
| OBJ-188 | PR #200 consolidated issue register | Hold; revalidate relevant findings. |
| TASK-170 | Post-merge PR #200 migration/documentation integrity | Hold; revalidate against current main and DOC-262. |
| TASK-152 | Remove hidden fallback / PostgreSQL behavior | Hold; revalidate against current provider and persistence architecture. |
| TASK-156 | Remove dual PostgreSQL/Map repository sources | Hold; revalidate against current repository implementation. |
| TASK-163 | Competitor schema and finding alignment | Hold; map to current evidence/assessment requirements if still relevant. |
| TASK-162 | Brand relationships and recommendation evidence | Hold; map to PIP/evidence graph if still relevant. |
| TASK-161 | AI visibility audit and prompt persistence | Hold; map to Digital Product Assessment if still relevant. |
| TASK-157 | Memory-only repositories and defaults | Hold; revalidate before any architecture change. |
| TASK-20 | Older repository-wide audit/baseline plan | Historical baseline; superseded as the current WS0 audit authority. |
| OBJ-136 | Dashboard tools/functions/KPI audit | Hold; map only if needed by DOC-262. |
| EPIC-130 | Seven repository reliability/AI visibility improvements | Hold; map each child item independently before resuming. |

No task status was changed. In particular, TASK-106, TASK-108, TASK-160, TASK-143, and TASK-229 remain in their recorded lifecycle states; DOC-262 changes their execution authority, not their historical status.

## 6. CI, Vercel deployment, and operational evidence

### 6.1 GitHub status for current main

The combined status for `main@8517bae5e5cd2a67ace3109a388b2204d64120c7` contains four Vercel contexts:

| Context | Status | Deployment evidence |
|---|---|---|
| Vercel — oxenn | success | Production deployment `dpl_Gx1TP9tVDB592ivAebEFkLKGkgQR` is READY. |
| Vercel — oxenn-7338 | failure | Production deployment `dpl_bGFmVnwZS7Xxh1ZjauXckAQU3frM` is ERROR. |
| Vercel — oxenn-q9bo | failure | Production deployment `dpl_8sVfTf27NAxdQq4ViFkbzCyb1pZB` is ERROR. |
| Vercel — oxenn-5987 | failure | Production deployment `dpl_Eu4Sgvno4vUkCCdLVNsk3p3v9zKV` is ERROR. |

This explains why the aggregate GitHub commit status is `failure` while the `oxenn` project's latest Production deployment on the same main SHA is READY.

### 6.2 Vercel project inventory

Four Vercel projects are linked to the same Git repository:

- `oxenn` — has custom domains `oxenn.ir`, `www.oxenn.ir`, and Vercel aliases. It is the apparent primary project, but the owner must confirm its intended role.
- `oxenn-7338`
- `oxenn-q9bo`
- `oxenn-5987`

The project metadata currently reports `live=false` for all four. Do not infer active public traffic or a fully operational production service from a READY deployment alone. The `oxenn` project has the newest READY production deployment on main; a later docs-only WS0 branch commit also generated a READY non-production deployment. That preview does not prove product capability readiness.

### 6.3 Verified Vercel build failures

- `oxenn-7338` build log: missing `DATABASE_URL`, `SESSION_SECRET`, `DOMAIN_VERIFICATION_SECRET`, and `MAILEROO_API_KEY`; `EMAIL_FROM_ADDRESS` also fails the verified-sending-domain format validation.
- `oxenn-q9bo` build log: the same missing variables and invalid `EMAIL_FROM_ADDRESS`.
- `oxenn` has an earlier failed Production deployment on the same main SHA due to missing `DOMAIN_VERIFICATION_SECRET`, followed by a newer READY Production deployment.
- The specific build cause for the latest `oxenn-5987` error was not inspected in this pass.

These are environment/configuration failures, not evidence that application code is defective. The safe next step is to confirm which project owns production domains, then compare required environment-variable names and formats across environments without reading, copying, or exposing secret values. Do not copy secrets across projects blindly.

### 6.4 Production migration workflow

Workflow run `49732715692` on current main failed in the step **Audit global Website-domain collisions before Workspace migrations**.

The job log shows:
- `OXENN_WORKSPACE_DOMAIN_AUDIT_DATABASE_URL` was empty.
- `WORKSPACE_MIGRATION_URL` was present but redacted.
- The preflight stopped because it requires both the dedicated read-only auditor and migrator connection URLs.
- The subsequent **Apply Workspace migrations** step was skipped.
- The workflow's partial-failure warning was recorded.

Therefore this run did **not** apply Workspace migrations. It also did not prove that duplicate Website domains exist; the collision query did not run. The exact blocker is missing preflight connection configuration, not a confirmed domain collision.

### 6.5 Database boundary

- Current main's Drizzle journal contains 25 entries, indices 0–24, ending at migration `0024_domain_verification_challenges`.
- PR #213 adds migrations 0025–0027; PR #218 adds 0028 on top of PR #213.
- The repository contains schema declarations, RLS policies, migration scripts, tenant context code, isolation tests, and database verification workflows.
- No production database, staging database, secret, or live provider account was accessed for this WS0 pass.
- The actual deployed schema, applied migration set, data quality, effective RLS, and current domain-collision state remain **NOT VERIFIED**.

## 7. Provider and mock/live boundary register

### 7.1 Google Gemini / AI Visibility

**Files inspected:** `src/services/ai/ai-visibility-provider.ts`, `src/features/ai-intelligence/services/ai-visibility-audit-engine.ts`, `src/app/actions/ai-visibility-audit.ts`, and the AEO audit dashboard page.

**Confirmed behavior:**
- `AIVisibilityProviderRegistry.getProvider()` returns the Mock provider unless the caller explicitly passes `"gemini"` and `GOOGLE_AI_API_KEY` is configured.
- The customer-facing `createAndRunAuditAction` calls `engine.executeAudit(...)` without a provider type.
- The dashboard page invokes this action.
- Consequently this action path selects the Mock provider by default, even if a Gemini key exists.
- The Mock provider returns `responseOrigin: "simulated"` and `simulated: true`; the engine records successful prompt responses and analyses.

**Disposition:** confirmed product-trust defect in the current execution path. The route's authentication and tenant context are separate positive controls; they do not make simulated evidence real.

**Recommended remediation design (not implemented in WS0):**
1. Make provider mode explicit and policy-controlled. Production customer execution must select an enabled real provider or return a clear unavailable/configuration error.
2. Permit Mock only through an explicit test/development dependency injection path; fail closed in production.
3. Persist and expose response origin, provider/model, prompt, timestamp, latency, and source evidence through the entire result contract.
4. Ensure UI, exports, reports, and APIs cannot present simulated responses as measured AI visibility.
5. Add tests proving the production action cannot reach Mock, including when a provider key is present but the mode is omitted.

### 7.2 Firecrawl / Technical SEO API

**Files inspected:** `src/app/api/v1/optimization/technical/route.ts`, `src/app/actions/technical-seo.ts`, `src/app/[locale]/dashboard/seo/technical/page.tsx`, and `src/services/technical-seo-analyzer.ts`.

**Confirmed behavior:**
- The API route is authenticated and executes inside tenant context.
- If `FIRECRAWL_API_KEY` is missing or placeholder-like, the route enters Mock mode.
- If scraping fails, it logs a warning and continues with simulation heuristics.
- The route uses fixed component scores and creates performance metrics with `Math.random()`, then returns the result. It attempts persistence but continues returning the response if persistence fails.
- The current Technical SEO dashboard page inspected uses `getTechnicalSeoDashboardAction`, which deliberately returns `unavailable` until real-crawl evidence exists. It does not call the legacy API route in the inspected page.

**Disposition:** confirmed legacy API trust-boundary risk; current dashboard action is the safer behavior. A complete caller inventory for the API route is still required before any deprecation or removal.

**Recommended remediation design (not implemented in WS0):**
1. Unify the dashboard and API on one real-crawl evidence contract.
2. If no real crawl evidence exists, return `unavailable` with a reason; do not synthesize performance metrics.
3. Remove random and hard-coded customer-facing metrics from production paths.
4. If simulation remains useful for demos/tests, mark it explicitly as simulation and isolate it from customer evidence and persistence.
5. Do not silently downgrade a failed real crawl to synthetic results.
6. Add contract tests for missing key, provider failure, partial crawl, database failure, and real measured values.

### 7.3 AEO Content Intelligence

**Files inspected:** `src/app/actions/aeo-content-intelligence.ts`, `src/features/ai-intelligence/services/aeo-content-intelligence-service.ts`, and the AEO Content dashboard page.

**Confirmed behavior:**
- The dashboard invokes `getAeoContentDashboardDataAction`.
- When a Workspace has no stored Pages, the action creates sample homepage and pricing Page records with fixed Rasha Gostar identity/content.
- The action then runs analysis and persists records as part of the dashboard data-loading action.
- The analysis service appends fixed sample text to page title/description, computes deterministic scores from this mixed text, and labels provenance `Google Gemini via Mock` with a fixed latency.
- This can create customer-tenant records from fabricated sample content when the action is invoked.

**Disposition:** confirmed synthetic-data and read-path side-effect risk. This code inspection does not prove that any existing production tenant has been polluted; production data was not accessed.

**Recommended remediation design (not implemented in WS0):**
1. Make dashboard reads read-only: no Page seeding, analysis execution, or persistence on page load.
2. Only persist Page records from an authorized, provenance-bearing real crawl or explicit customer input.
3. Make analysis execution an explicit command with authorization, status, retry/idempotency, and evidence lineage.
4. Remove fixed sample identity/text from production execution paths.
5. Separate test fixtures and demo datasets from customer workspaces at storage and API boundaries.
6. Display unavailable/insufficient-evidence states rather than invented scores.

### 7.4 AEO Insight API

**File inspected:** `src/app/api/v1/audit/aeo-insight/route.ts`.

**Confirmed behavior:**
- The route authorizes the API request and runs under tenant context.
- On database query errors it falls back to fixed baseline metrics (65/50/82).
- On LLM errors it returns canned recommendations.
- The response does not visibly include a source-origin or simulation-state field in the inspected return shape.

**Disposition:** confirmed silent fallback risk in a separate API path. Its current UI callers and usage frequency remain to be inventoried.

**Recommended remediation design (not implemented in WS0):**
- Return explicit partial/unavailable status with per-metric provenance; do not convert database/provider failures into plausible customer metrics.
- Label any demo-only canned recommendations as simulated and keep them out of persisted customer assessments.
- Audit all callers before changing response contracts.

### 7.5 Other provider observations

- `src/services/ai/llm-client.ts` uses Google Gemini when configured; in production it throws if `GOOGLE_AI_API_KEY` is absent. Its Mock client is available for tests/development.
- `src/lib/firecrawl.ts` constructs Firecrawl using `FIRECRAWL_API_KEY` or an empty string.
- `src/services/email/adapters.ts` supports Maileroo or Resend in production and requires the corresponding API key and sender address. Development/test email senders are separate.
- `src/features/acquisition/application/provider-router.ts` implements retries and eligible provider fallback across configured crawl providers. This is an infrastructure capability, not proof that a real provider is configured or enabled in production.
- Installed dependencies and environment-variable names do not prove provider credentials, account access, live reachability, consent, or successful customer use.

### 7.6 Randomness and scoring interpretation

- `src/app/api/v1/optimization/technical/route.ts` uses `Math.random()` to produce customer-facing performance metrics.
- `src/features/ai-intelligence/services/visibility-service.ts` uses `Math.random()` for a generated score-record ID, not for the calculated score itself.
- `src/features/ai-intelligence/domain/services/aeo-score-engine.ts` and the inspected AI visibility aggregate score logic are deterministic formulas.
- Deterministic calculation does not establish that the underlying observations are real, complete, authorized, or sufficiently fresh.
- A repository-wide search for every possible random/synthetic path is not complete; no global claim is made.

## 8. Conflict register and decisions required

| ID | Conflict / risk | Evidence | Recommended safe disposition |
|---|---|---|---|
| C-01 | Multiple Search Intelligence branches diverged from each other and are not represented by an open PR. | 107-ahead/7-behind comparison; same 36-file footprint against main. | Hold both; compare exact trees and map requirements/tests before selecting any candidate. |
| C-02 | PR #213 and #218 carry a diverged migration chain based on superseded TASK-160. | 19 commits behind main; PR #218 base is PR #213; migrations 0025–0028. | Preserve; perform a new migration/schema/tenant-safety review against current main before any merge authorization. |
| C-03 | Current main exposes mock/synthetic AI Visibility results through its customer action path, while the repository's audit/prompt PostgreSQL adapter cannot durably persist its current domain shape. | Server Action omits providerType; registry defaults to Mock. `AIVisibilityAuditRepository` writes columns absent from the checked-in `ai_visibility_audits` and `audit_prompts` definitions, catches the SQL errors, and falls back to process-local Maps. | Redesign provider selection and provenance; production must fail closed or use a configured real provider; align repository SQL/schema and surface persistence failures instead of treating process-local fallback as durable completion. |
| C-04 | Technical SEO legacy API can return fixed/random synthetic values. | API route uses Mock fallback, fixed scores, random performance metrics. | Keep current dashboard's unavailable behavior; audit callers and align API to real-evidence contract before deprecation/fix. |
| C-05 | AEO Content dashboard data loading attempts to seed fixed sample pages and synthetic analysis in the customer tenant; actual durable commit outcome is not established by this source-only review. | Server action seeds fixed Rasha Gostar content and invokes analysis when pages are empty; the analysis service appends fixed sample body text. The current `findAnalysisByPageId` query uses `tenant_id`, matching the schema; the reported `organization_id` mismatch is not present at this head. | Separate read from command; remove customer-tenant seeding; require real crawl/customer input provenance; verify transaction outcomes in an isolated runtime test before asserting persistence or rollback. |
| C-06 | AEO Insight API converts DB/LLM failures into plausible default values/recommendations. | Fixed fallback metrics and canned recommendations. | Explicit partial/unavailable result contract with provenance. |
| C-07 | Vercel projects linked to the same repository have inconsistent environment configuration. | Four linked projects; three failed main production deployment contexts, one successful primary project; logs show missing variables. | Owner confirms canonical project/domains; compare variable names/formats without copying secret values; no cleanup until approved. |
| C-08 | Production migration workflow cannot run domain preflight. | Missing `OXENN_WORKSPACE_DOMAIN_AUDIT_DATABASE_URL`; apply step skipped. | Provision and verify a dedicated least-privilege read-only auditor URL securely; rerun only through approved workflow after review. |
| C-09 | Existing Stele task statuses imply old execution remains active. | TASK-106/108/160 remain In Progress; DOC-262 explicitly supersedes their authority. | Preserve lifecycle status; add explicit hold/mapping records; do not silently complete/cancel. |
| C-10 | Repository baseline and architecture documents are older than current main. | Document snapshots from Nov 2/7/12. | Update only after fresh code inspection; distinguish approved target from implementation proof. |
| C-11 | PR #208 governance branch has review findings from multiple historical diffs. | 27 ahead/14 behind; review cycles differ. | One current-head review before merge; preserve human control over PR closure. |
| C-12 | Current production database/runtime state is not established by repository/CI artifacts. | No live DB/runtime access in WS0. | Keep unknown; request a separately scoped read-only verification when authorized. |

## 9. Required source-to-implementation traceability

The following requirements need explicit implementation and acceptance links before WS0 can exit:

| Requirement | Required evidence |
|---|---|
| Independent SEO/AEO/GEO access | Server-side entitlement tests for each standalone SKU and no cross-service blocking. |
| Shared Workspace and Offer model | Canonical domain contracts, migrations, tenant isolation tests, and real journey evidence. |
| Product Intelligence Profile | Versioned schema, provenance/confidence/freshness, user review/correction, and persistence tests. |
| Digital Performance Baseline | Real permitted evidence, source/method/time/scope, reproducible measurement, and unavailable state. |
| Digital Presence Benchmark | Contextual benchmark population, sample sufficiency, methodology, and confidence. |
| Product Value & Competitiveness Assessment | Evidence sources, geography, product attributes, competitor alternatives, uncertainty, and permission. |
| Recommendation and Growth Execution Plan | Traceable findings, impact/effort/risk, dependencies, customer approval, and outcome measures. |
| External execution boundary | Server-enforced approval, audit trail, idempotency, and no unapproved side effects. |
| Iran-first delivery | Persian/RTL/local data and source validation, local operational/payment constraints, and pilot evidence. |
| Provider truthfulness | Explicit provider mode, no silent mock fallback, provenance, freshness, error and insufficient-evidence handling. |

No acceptance claim is made for any row without current evidence.

## 10. WS0 work remaining

1. Complete a current-head diff and purpose review for the remaining non-Dependabot branches most likely to contain reusable product/security work.
2. Reconcile every open/in-progress task to a DOC-262 workstream or explicit hold; preserve lifecycle statuses.
3. Complete the open-PR review register against exact current heads, including current review-thread resolution and CI evidence.
4. Inventory all runtime callers of the legacy Technical SEO and AEO Insight API routes.
5. Inspect the complete provider/crawler registry, provider configuration and consent/egress boundaries without reading secret values.
6. Complete a repository-wide audit of synthetic/mock/sample paths and label each by environment, call path, persistence behavior, and customer visibility.
7. Reconcile database schema/migration declarations and test coverage against current main. Live production state remains a separate authorized read-only task.
8. Confirm the canonical Vercel project and deployment roles with the owner; do not delete or mutate duplicate projects.
9. Create the final source-of-truth matrix, conflict register, decision log, and requirement-to-acceptance traceability.
10. Stop at the WS0 exit gate for owner review.

**WS0 status: IN PROGRESS.** The repository, branch, PR, task, deployment, and several code-level trust boundaries have been inventoried. The final owner-reviewed baseline, complete active-work mapping, full mock/live inventory, and runtime/database evidence gates are not yet complete.

## 11. Change and safety record

- Work performed only on `productization/phase-1-ws0-baseline-2026-12-17`.
- No application code, schema, migration, secrets, provider configuration, production database, PR, pre-existing branch, or deployment was modified.
- No historical task was completed, cancelled, archived, or resumed.
- No migration or production workflow was dispatched by this WS0 pass.
- The only repository changes are WS0 documentation artifacts on the dedicated branch.


### 3.5 Additional high-priority legacy branch comparisons

A second comparison pass covered branches containing older database, authorization, workspace, dashboard, and AI work. These results reinforce the hold/revalidate rule.

| Branch | Ahead | Behind | Changed files | Changes | Disposition |
|---|---:|---:|---:|---:|---|
| `fix/kg-migration-rls-safe-auditor-backfill-2026-11-27` | 69 | 537 | 9 | 2,767 | High-risk migration/backfill workflow; preserve and hold. |
| `fix/doc-144-stage3-gates-2026-12-06` | 5 | 78 | 8 | 347 | Revalidate operation-scope registry and repository changes against current main. |
| `fix/aeo-backend-stage-a-recovery-2026-11-15` | 0 | 793 | 0 | 0 | Fully behind main; no unique diff to continue. |
| `fix/auth-recovery-timing-outbox-2026-11-14` | 0 | 863 | 0 | 0 | Fully behind main; no unique diff to continue. |
| `fix/stage3-workspace-website-gate-2026-11-30` | 14 | 477 | 11 | 304 | Revalidate against current Workspace/Website contract; do not merge old history. |
| `fix/stage-3-website-page-ownership-2026-11-29` | 0 | 477 | 0 | 0 | Fully behind main; no unique diff to continue. |
| `fix/registration-validation-verification-2026-11-15` | 0 | 576 | 0 | 0 | Fully behind main; no unique diff to continue. |
| `feat/dashboard-integration-and-production-readiness` | 0 | 572 | 0 | 0 | Fully behind main; no unique diff to continue. |
| `feat/architecture-driven-dashboard` | 19 | 1,317 | 16 | 1,815 | Historical UI architecture; retain docs, revalidate before reuse. |
| `feat/my-brand-page-ux-2026-11-30` | 55 | 340 | 32 | 5,451 | Large divergent UI/brand implementation; hold for requirement and regression review. |
| `feat/brand-user-identity-form-2026-11-22` | 7 | 555 | 35 | 13,397 | Includes old migration 0017 and a large schema snapshot; do not replay or merge. |
| `feat/claimtrace-technical-rfc` | 5 | 197 | 3 | 1,325 | Architecture RFC; retain as research input, not an implementation branch. |
| `audit/wave0-remediation-lock-2026-11-11` | 0 | 1,084 | 0 | 0 | Fully behind main; historical evidence only. |
| `audit/048-src-002-privileged-db-path-registry` | 1 | 1,084 | 1 | 11 | Historical remediation note; revalidate only if current privileged-path audit needs it. |
| `review/stage-3-entity-integrity-2026-11-25` | 30 | 537 | 22 | 25,701 | Historical migrations 0018–0019 and schema snapshots; do not replay. |
| `test/langgraph-ai-visibility-baseline` | 1 | 0 | 1 | 269 | Test-only candidate; inspect test intent and fixtures before selectively reusing. |

Branches reported as fully behind current main have no unique diff in the compare result. They should not be cherry-picked or merged merely to "finish" them. Diverged branches retain unique work but also carry stale ancestry; any reuse must be file- and requirement-specific, not branch-level.



### 3.6 Commercial model and service-entitlement gap

The owner-approved KNOW-25 requires SEO, AEO, and GEO to be independently selectable and independently governed by server-enforced entitlements and quotas. It also requires the shared Workspace to remain separate from Offer, service SKU, plan/subscription, entitlement, quota/usage, optional bundle, and service-run concepts. KNOW-25 explicitly leaves the entitlement subject and accounting model (Workspace-wide, Offer-scoped, or a deliberate combination) as an owner/architecture decision before implementation.

Current main evidence:
- `database/schema/index.ts` contains 69 direct `pgTable` declarations. It imports `organizations` and `users`, and re-exports `user-profile`; 69 is therefore the declaration count in this file, not a total schema table count.
- The commercial tables visible in this schema index are `tenant_subscriptions`, `tenant_quotas`, and `credit_transactions`. No Offer or Service SKU table is declared in this index.
- `src/features/billing/domain/types.ts` defines generic tenant-plan feature flags such as `canRunPremiumAudit`, `canAddUsers`, `canUseCustomPrompts`, `canExportReports`, and `canAccessApi`.
- `src/features/billing/domain/plans.ts` stores Free, Professional, Business, and Enterprise entitlements/quotas as static plan definitions.
- `SubscriptionService.getEffectiveSubscription()` resolves one effective tenant subscription and falls back to the Free plan when no subscription exists. `checkEntitlement()` checks a generic plan feature, not an independent SEO/AEO/GEO service SKU entitlement.
- `tenant_quotas` records Workspace/tenant-level counts and limits, including brands, prompts, observations, crawl jobs, tokens, and credits.

**Confirmed design gap:** the current billing type/model is tenant-plan-centric and does not express the independent service-catalog and per-service entitlement model required by KNOW-25. This is not a claim that every endpoint currently lacks all authorization checks; a route-by-route entitlement enforcement audit remains necessary.

**Safe resolution:** do not add a quick `service` flag to the existing plan enum or force standalone services into one bundle. First resolve the owner decision in KNOW-25. Then design the normalized service catalog, Service SKU, plan/subscription, entitlement, quota/usage ledger, optional bundle/bundle items, and service-run boundaries. Define how an Offer is distinct from an Oxenn Service SKU and whether entitlement attaches to Workspace, Offer, or both. Only after the decision should schema/migration and server-side enforcement be designed.

A further structural question requires review: `tenant_subscriptions` has a non-unique tenant index in the inspected schema, while `getEffectiveSubscription()` reads one row with `limit(1)` and no explicit ordering. Do not add a uniqueness constraint until the owner has selected the subscription/entitlement cardinality; multiple independently purchased services may require more than one subscription or entitlement record.

## 8A. Additional conflict — service catalog and commercial entitlement model

| ID | Conflict / risk | Evidence | Recommended safe disposition |
|---|---|---|---|
| C-13 | Current billing model is Workspace-plan-centric, while KNOW-25 requires independently selectable SEO/AEO/GEO services with separate server-enforced entitlements and quotas. | `PLANS` static generic feature flags; `tenant_subscriptions` and `tenant_quotas` are tenant-scoped; no Service SKU or Offer table in the inspected Drizzle schema index. | Owner resolves entitlement subject and cardinality first; then design the normalized commercial model before any migration or billing changes. |



### 4.3 PR #208 current-head review validation

PR #208 current head is `8e0e47b2741d592879f1567377baefc63deadf48`. The review-thread inventory contains 39 threads: 34 resolved and 5 unresolved. Of the five unresolved threads, two are current (not outdated) Cubic findings on this exact head; three are outdated HeyDeer findings.

**Finding A — valid current reliability issue (Cubic P2, line 107):**
- `assertNoOverlappingRecorderPullRequests` lists open PRs targeting main, then treats any head branch beginning with `automation/remediation-events-` as reserved.
- It calls `isRecorderOwnedPullRequest` and throws when that predicate is false.
- This check does not first require `pullRequest.head.repo.full_name === owner + "/" + repo`.
- An external fork PR can therefore use the reserved branch prefix and block all remediation publication until that PR is closed or renamed.
- No test for this external-fork case was found in the inspected test file.

**Disposition:** valid P2 reliability/availability issue. Safest correction is to apply reserved-namespace collision checks only to same-repository heads, while retaining explicit ownership checks for same-repository automation branches. Add a regression test with a fork PR using the reserved prefix and prove it does not block a legitimate recorder run. Do not weaken ownership checks for same-repository branches.

**Finding B — review/documentation inconsistency, not a reason to restore automatic PR closure (Cubic P2, line 1102):**
- Current code warns that an unverified PR/branch is being left open for human review and withholds CI dispatch.
- The inline review says a review reply still describes automatic closure.
- `AGENTS.md` reserves PR closure for human review; the current leave-open behavior is the safer policy.

**Disposition:** keep the current leave-open behavior. Correct the stale review reply/documentation and resolve the thread after confirming the policy. Do not reintroduce automated PR closure.

**Earlier HeyDeer concerns rechecked against current code:**
- Same-monthly-shard concurrent PR conflict: current code has a publication lock and `assertNoOverlappingRecorderPullRequests`; test `does not publish a second recorder PR while an open recorder PR changes the same evidence files` asserts the second publication is rejected. The older thread is outdated for the current implementation.
- CI dispatch deduplication: current workflow passes `head_sha: expectedSha` to `listWorkflowRuns`; a unit test asserts this exact-SHA filter. The older finding is addressed.
- Preserve human control over closing evidence PRs: current mismatch path leaves the PR open and withholds CI dispatch. The old thread is outdated.
- Replay original event input: current `persistRecords` clones each `inputRecord` before deriving fields. The old finding is addressed in the inspected code.
- Interrupted publication recovery: current code attempts branch recovery before current-main eligibility filters. The remaining edge cases still need tests, but the earlier comment is outdated.

**PR #208 decision:** retain the PR and its branch. Do not merge while Finding A remains unresolved and while the repository owner has not explicitly approved the workflow's expanded `pull-requests: write` authority. The current leave-open behavior in Finding B should remain.



### 4.4 PR #213 current-head security findings

PR #213 current head is `967e5f4da5f77dac3b6cf514777dd3d15decb358`. The review-thread inventory contains 40 threads: 38 resolved and 2 unresolved. Both unresolved threads are current (not outdated) and point to this exact head.

**Finding A — valid P2 security issue (HeyDeer, `docs/security/kg-migration-auditor-and-backfill.md` and `scripts/database/aeo-persistence-preflight.ts`):**
- The auditor inventory uses patterns `NOT LIKE 'pg_toast%'` and `NOT LIKE 'pg_temp_%'`.
- In PostgreSQL LIKE patterns, underscore is a single-character wildcard, not a literal underscore.
- These patterns can therefore exclude non-system application schema names such as `pgxtoast_archive` from the inventory.
- The same broad exclusion appears in the preflight query for SECURITY DEFINER routines and unrelated schema privileges.
- This can make the auditor readiness check undercount accessible routines or schemas.

**Disposition:** valid security finding. Use literal-prefix checks or correctly escaped LIKE patterns for system-schema exclusions, apply the same helper/logic in the provisioning documentation and executable preflight, and add tests with near-match application schema names (for example, `pgxtoast_archive` and `pgXtemp_archive`). Do not broaden the auditor's access.

**Finding B — valid P2 security hardening issue (Cubic, `docs/security/kg-migration-auditor-and-backfill.md`):**
- The preflight inventories existing executable non-system SECURITY DEFINER routines.
- PostgreSQL grants EXECUTE on newly created functions/procedures to PUBLIC by default unless default privileges are changed.
- A later SECURITY DEFINER routine created by a role with the relevant schema privileges could therefore become executable by the auditor after the one-time inventory passed.
- The current checklist describes revoking existing PUBLIC grants but does not define a default-privilege safeguard for future routine creation.

**Disposition:** valid security hardening issue. For each role that can create routines in schemas where the auditor has USAGE, explicitly revoke default EXECUTE on future functions from PUBLIC, then grant only required functions to the appropriate application roles. Extend the preflight to verify the relevant default-privilege configuration and add a test/provisioning check proving a newly created SECURITY DEFINER function is not executable by the auditor. Apply changes through an authorized DBA provisioning/rehearsal path, not an unreviewed production migration.

**PR #213 decision:** do not merge or apply migrations 0025–0027 until both current-head findings are addressed and independently reviewed, the auditor role's effective grants/default privileges are verified, the owner approves the BYPASSRLS/read-only auditor design, and the full migration chain is rehearsed against the intended database using dedicated least-privilege credentials. Passing unit/CI checks is insufficient for this security boundary.



### 3.7 Workspace, Website, Brand, Offer, and sales-channel boundary

The current Drizzle model includes `organizations` (Workspace/tenant), `organization_members`, `brands`, `entities`, `entity_relationships`, `brand_entity_associations`, `websites`, `pages`, and the SEO/AEO/knowledge-graph tables. The inspected schema index does not declare explicit `offers`, `social_profiles`, or `marketplace_stores` tables.

The current `websites` definition has a unique index on `organization_id`, enforcing at most one Website per Workspace in this schema. The authorization helper `assertWorkspaceUser` rejects a user without `workspaceId` and returns HTTP 409 with the message "Complete Website onboarding before accessing Workspace data."

These are concrete current-code constraints. They do not by themselves prove every social-commerce seller is blocked, because the full onboarding flow and possible non-Website sales-channel representations have not been audited. They do establish a direct conflict that DOC-262 already lists for owner resolution: the MVP includes social-commerce sellers and existing offers, while the current schema/onboarding contract is Website-centered and enforces one Website per Workspace.

**Safe disposition:** do not remove the single-Website constraint or add a nullable Website shortcut as an isolated patch. First decide the customer path and canonical relationships among Workspace, Brand, Website, Social Profile, Marketplace Store, Offer, seller, and sales channel. Then model Website as one possible presence/channel rather than assuming every seller's offer must be hosted on a Website. Preserve the existing uniqueness constraint until a reviewed migration and data/backfill strategy are approved.

## 8B. Additional conflict — social-commerce and offer domain model

| ID | Conflict / risk | Evidence | Recommended safe disposition |
|---|---|---|---|
| C-14 | The approved MVP includes social-commerce sellers and existing offers, but current onboarding/schema are Website-centered and enforce one Website per Workspace. | `websites.organization_id` unique index; `assertWorkspaceUser` requires `workspaceId` and directs incomplete users to Website onboarding; no explicit Offer/Social Profile/Marketplace Store table in inspected schema index. | Resolve the owner decision in DOC-262 first; define Workspace/Brand/Website/Social Profile/Marketplace Store/Offer relationships and onboarding paths before changing schema or auth guards. |



### 7.7 Positive provider-boundary controls and remaining audit scope

The acquisition crawler path is materially different from the legacy Technical SEO API fallback:
- `ProviderRouter` retries and falls back only across the explicitly injected `CrawlProvider[]`; it reports a configuration error when no provider is configured.
- `FirecrawlCrawlProvider` exposes `isConfigured` and throws a configuration error when `FIRECRAWL_API_KEY` is absent. Its inspected path does not silently synthesize a crawl result.
- `HttpCrawlProvider` uses the internal safe-fetch/SSRF guard, crawl policy, byte budgets, and rate limiter; no mock result provider was found in the inspected production provider list.

The admin feature contains `AdminMockDatabase` with seeded simulated tenants/providers and exports it from `src/features/admin/index.ts`. The inspected `ApplicationAdminCommandHandler` and `ApplicationAdminQueryHandler` instantiate PostgreSQL repositories through `PostgresClient`. The exact full-repository usage/caller inventory for `AdminMockDatabase` remains incomplete; do not assume it is the active production admin data path or delete it without a caller/test audit.

`src/services/ai/llm-client.ts` fails closed in production when `GOOGLE_AI_API_KEY` is missing, and uses MockLLMClient only in test/development. This control does not protect the separate AI Visibility registry path described in 7.1, which currently defaults to its Mock provider because its Server Action omits providerType.

The remaining mock/live audit must search all call sites and data persistence paths, not just files named `mock`. Classify each path by environment guard, caller, persistence, user-visible label, and whether synthetic values can enter customer assessments.



### 3.6.1 Route-level entitlement enforcement spot check

A targeted spot check of the current customer-facing entrypoints found:
- `src/app/actions/ai-visibility-audit.ts` calls `requireWorkspaceSession` but does not call `subscriptionService.checkEntitlement`, `getEffectiveSubscription`, or a quota/credit service in the inspected action file.
- `src/app/actions/aeo-content-intelligence.ts` calls `requireWorkspaceSession` but does not call a subscription/entitlement/quota service in the inspected action file.
- `src/app/actions/technical-seo.ts` calls `requireWorkspaceSession` but does not call a subscription/entitlement/quota service in the inspected action file.
- `src/app/api/v1/optimization/technical/route.ts` calls `authorizeApiRequest` but does not call a subscription/entitlement/quota service in the inspected route file.
- `src/app/api/v1/audit/aeo-insight/route.ts` calls `authorizeApiRequest` but does not call a subscription/entitlement/quota service in the inspected route file.
- `requireWorkspaceSession` and `authorizeApiRequest` establish authenticated Workspace membership/context; they are not service-SKU entitlement checks.

This confirms that the inspected execution entrypoints enforce authentication/tenant access but do not visibly enforce the independent service entitlements and quotas required by KNOW-25. Other middleware or callers may exist, so this is a targeted entrypoint finding, not a claim that every route in the repository is unguarded.

**Recommended next audit:** trace all SEO/AEO/GEO entrypoints, middleware, job handlers, exports, and API versions. Build a matrix of service SKU × action × required entitlement × quota/usage reservation × tenant/Offer scope. Enforce the decision server-side in a shared policy layer, with fail-closed behavior and tests for direct API invocation. Do not assume that hiding a UI button is an authorization boundary.



## 9. WS0 follow-up — evidence provenance and service entitlement audit (2026-12-17)

A further source-level audit has been completed and recorded in the dedicated [Evidence Provenance and Service Entitlement Matrix](PRODUCTIZATION_WS0_EVIDENCE_AND_ENTITLEMENT_MATRIX_2026-12-17.md).

### 9.1 Scope and verification boundary

The pass reviewed all 18 `src/app/api/v1/**/route.ts` handlers, 13 relevant product Server Action modules, core AI Visibility/AEO/billing/quota/acquisition services, selected job abstractions, the Inngest registry, and tests covering Prompt Intelligence/Citation Intelligence origin handling. Current `main` remains `8517bae5e5cd2a67ace3109a388b2204d64120c7`; the WS0 branch was `9683596d09cde03efa57f618e43fde41e888a247` before this documentation update.

No tests were executed, no live database/runtime was queried, and no provider credentials were used. These are source-level findings, not proof that production customers have already received or stored synthetic data.

### 9.2 Additional confirmed evidence-integrity findings

- **AI Visibility:** the Server Action omits `providerType`; the registry therefore selects Mock. The engine can mark prompt/audit objects completed without durable origin metadata. Separately, `AIVisibilityAuditRepository.save()` and `savePrompt()` issue INSERTs whose columns do not match the checked-in `ai_visibility_audits` and `audit_prompts` schema definitions. Both methods catch the SQL errors, store the objects in process-local Maps, and return them; this does not establish durable PostgreSQL persistence.
- **AEO Content:** dashboard loading invokes an action that attempts to seed fixed Rasha Gostar sample Pages when none exist. The analysis service appends fixed Rasha Gostar sample body text and attempts to persist the analysis, FAQ opportunities, and KG alignments. The current `findAnalysisByPageId()` query filters by `page_id` and `tenant_id`, matching the checked-in `aeo_analyses` schema. The HeyDeer comment's asserted `organization_id` mismatch and resulting deterministic rollback are therefore not supported by the inspected current-head code. Runtime commit outcome remains unverified.
- **Legacy Technical SEO API:** absent/failed Firecrawl leads to simulated analysis; performance metrics are generated with `Math.random()`; the resulting values can be written to `technical_audits`.
- **AEO Insight:** database failures substitute fixed metrics; empty sentiment evidence defaults to a non-empty health score; LLM/JSON failures return canned recommendations without a source-origin state.
- **Analytics Summary:** returns hard-coded mention/sentiment/trend data rather than querying customer observations.
- **Analytics LLM:** explicitly asks an LLM to simulate other models' answers. The `simulatedResponse` field is an important signal, but this is not a live ChatGPT/Claude/Gemini/Perplexity measurement.
- **Core Audit Engine:** combines real secure crawl signals with deterministic `simulateAiVisibility()` estimates; the AEO estimate must not be treated as observed engine visibility.
- **Content Studio / Premium Audit:** both can return fixed fallback material when crawl/LLM work fails. Premium Audit has a real crawl but combines it with fallback recommendations and fixed competitor comparison values.

### 9.2.1 PR #222 review-thread adjudication

The four current-head HeyDeer findings were checked against the exact PR head `b9908f73d050781ae7f967ed659c7cd2fa3ac357` and the referenced source/schema files:

- **AI Visibility persistence (medium): confirmed.** The audit and prompt repository INSERT statements reference columns absent from the checked-in table definitions. The catch blocks fall back to process-local Maps and still return the objects. The documentation now distinguishes Mock completion from durable PostgreSQL persistence.
- **AEO dashboard transaction rollback (medium): the stated cause is not confirmed.** `findAnalysisByPageId()` uses `tenant_id`, not `organization_id`, and that column matches `aeo_analyses.tenant_id`. The specific schema mismatch cited by the review is absent at this head, so a deterministic rollback must not be claimed. The dashboard's synthetic seeding/read-side side effect remains a valid finding; actual runtime commit behavior remains unverified.
- **Free-audit quota guarantees (low): confirmed.** User-monthly and global-daily reservations are unconditional; IP-hourly requires trusted valid Vercel `x-real-ip`; idempotency requires a valid caller-supplied key. The matrix now states these conditions explicitly.
- **Competitive Analysis inventory (low): confirmed.** `POST /api/v1/analysis/competitive` was missing from the individual and grouped entitlement matrix entries. It is now listed as authenticated, currently unavailable with HTTP 503 / `REAL_CRAWL_EVIDENCE_REQUIRED`, with no SKU check or usage reservation observed.

The initial-baseline document remains unchanged because it is explicitly an initial historical snapshot. These corrections are recorded in the evidence matrix and this reconciliation register; they do not change application code or claim production data/runtime verification.

### 9.3 Positive controls confirmed

Prompt Intelligence persists `responseOrigin` and actual provider/model, its tests verify Mock fallback remains `simulated`, and Citation Intelligence rejects simulated/unknown executions as citation evidence. The free single-page audit uses a real internal HTTP crawler and labels its mode `LIVE`; user-monthly and global-daily reservations are unconditional, while IP-hourly and idempotency reservations depend on trusted Vercel ingress metadata and a valid caller-supplied key respectively. The newer Technical SEO and Site Architecture dashboard actions, plus Competitive Analysis API, return explicit unavailable/evidence-required states rather than fabricate analysis. The newer acquisition ProviderRouter uses explicitly configured providers and fails with a configuration error when none are configured.

### 9.4 Expanded service-entitlement conclusion

The route/action matrix confirms the earlier targeted gap at a wider entrypoint level:
- Among the inspected product Server Actions, no service-SKU entitlement or service-specific usage reservation is visible at the action boundary.
- Of the 18 inspected v1 routes, Premium Audit applies only the generic `canRunPremiumAudit` plan flag; Crawl and Crawler Start use the effective plan to choose redirect policy, not to enforce a service SKU or usage quota; Free Audit has a separate custom free-tier quota; the remaining inspected routes authenticate or return unavailable but do not enforce independent SEO/AEO/GEO service entitlements.
- The optional Public API quota middleware is not wired into the inspected v1 route set.
- Inngest contains a monitoring placeholder and free-audit cleanup job. Generic JobService/JobExecutionManager enforce Workspace context but do not themselves enforce service entitlements; their full production caller/registration inventory remains open.

This confirms a repository-level design/enforcement gap against KNOW-25, not that every endpoint is unprotected or that all services should be paid. Each entrypoint still needs an explicit classification as free, shared platform infrastructure, or a specific Service SKU.

### 9.5 Required decisions and safe disposition

Do not patch individual routes with ad-hoc booleans, add a generic `isPaid` flag, or introduce schema migrations yet. First resolve whether entitlements attach to Workspace, Offer, or both, and define how independent SEO/AEO/GEO SKUs coexist with subscriptions and optional bundles. Then design a shared server-side policy and atomic usage reservation for Server Actions, APIs, job submission, and workers.

For evidence integrity, the preferred patterns to preserve are Prompt Intelligence's origin tracking/Citation Intelligence's live-only evidence guard and the newer unavailable-until-real-crawl actions. The legacy mock-producing paths should eventually fail closed in production, keep demo output explicitly simulated, and prevent synthetic results from entering customer observations/baselines. Dashboard reads should not create or persist sample customer data.

**WS0 remains IN PROGRESS.** Runtime/production-data verification, complete job caller inventory, owner commercial decisions, legacy API caller audit, and final owner review remain open. This pass authorizes no code, schema, migration, provider, PR, or deployment changes.
