> **Owner decision correction — 2026-11-30:** OXENN has no Project domain entity. The canonical ownership model is User membership → Workspace → zero or one Website → Pages (Pages belong to an existing Website). This correction supersedes the earlier Website-as-Project and multiple-Websites-per-Workspace wording below. Operation targets and Optimization Scope now reference Website directly. The current repository baseline was rechecked at `main@a6b2a5f7fb23a03e66bfb894d956b9650b9f7bee`. This is a documentation/domain correction only; no operational database was changed.

# TASK-106 Stage 3 — Remaining Work Plan and Closeout Gates

**Date:** 2026-11-29  
**Repository:** `DiabloNova/oxenn`  
**Base:** `main` at `d55cdf453d98f38aacf041fd1de72f6fe04ec3b1`  
**Work branch:** `feat/task-106-stage-3-closeout-2026-11-29`  
**Stele:** `TASK-106` / `DOC-99` v6  
**Status:** Execution plan only; no application code, schema, migration, live database, or deployment changed by this document.

## 1. Decision and scope

TASK-106 is not ready to close solely because Stage 3 PR #153 was merged. The current main branch contains later follow-up PRs #156 and #155, and the current architecture documents still explicitly say that OperationRun persistence/runtime enforcement is not implemented. The remaining work must be split into independently verifiable gates rather than treating all Stage 3 ideas as one large implementation.

This closeout plan keeps the owner-approved domain boundaries:

- `organizations` is the Workspace/tenant root.
- `websites` is the canonical Website identity. Each Workspace may own zero or one Website; signup creates the Workspace first, and the Website is connected later through **My Brand**. Once created, the Website belongs to exactly one Workspace and its soft-deleted row continues to occupy that Workspace's unique Website slot.
- `pages` belong to one Website and the same Workspace.
- Brand is a separate reusable business-context root; Brand-only operations do not receive fabricated Website IDs.
- Offer/Product/Service remains optional and is not a prerequisite for initial website discovery.
- Optimization Scope belongs to a concrete Website-scoped OperationRun, not permanently to the Website.
- The Workspace tenant database and Platform Admin database remain separate.

No Project entity or `projects` table is part of the domain model. No generic workflow engine or premature OperationRun schema is proposed.

## 2. Verified baseline and blockers

### 2.1 Existing evidence

- PR #153 (Stage 3 domain model) is merged.
- PR #156 (read-only RLS-safe KG auditor and tenant-scoped backfill tooling) is merged.
- PR #155 (KG canonical resolution and relationship tenant integrity) is merged.
- Main contains Workspace/Brand/Website/Page domain work, the Entity↔Brand association, and the KG migration safety follow-up.
- `OPTIMIZATION_SCOPE_CONTRACT.md` defines `whole_website`, `single_page`, and `selected_pages`, but explicitly labels persistence/runtime enforcement as not implemented.
- `OPERATION_SCOPE_MAPPING.md` classifies current operations and records schema/repository mismatches that must be reconciled before durable shared-run linkage.

### 2.2 Confirmed relational gap

Current canonical Drizzle declarations in `database/schema/index.ts` show:

- `websites` has primary key `id`, tenant column `organization_id`, and no declared composite unique key `(id, organization_id)`.
- `pages` has primary key `id`, tenant column `organization_id`, and `website_id` referencing only `websites.id`.
- `pages` has a unique key on `(id, organization_id)`, but not the triple `(id, organization_id, website_id)`.
- The PageRepository currently checks same-Workspace Website ownership in application SQL. That does not protect direct SQL writers or a future repository path that bypasses this check.

Therefore the database does not yet prove the invariant `pages.organization_id = websites.organization_id` for every Page↔Website relationship. This is a concrete integrity gap, not a claim about the live database.

### 2.3 Not authorized or not yet safe to implement

The current TASK-106 wording requires schema changes to be evidence-backed and separately authorized. This user request authorizes continuing TASK-106, but does not explicitly approve a particular production-schema migration or any live database operation. Accordingly this branch may contain the plan and non-destructive repository work only until the exact migration scope and its non-production validation are approved.

Do not:
- connect to, inspect, migrate, backfill, or mutate either live database;
- execute production or staging migrations;
- add OperationRun/Scope persistence before prerequisites and operation mapping are reconciled;
- change the Platform Admin database;
- start Stage 4 / TASK-108;
- merge or deploy.

## 3. Ordered implementation sequence

### Gate A — Freeze domain contract and operation map

**Purpose:** prevent a generic run abstraction from absorbing Brand-only work, schedules, transient jobs, or result records incorrectly.

**Primary files**
- `docs/architecture/features/OPTIMIZATION_SCOPE_CONTRACT.md`
- `docs/architecture/features/OPERATION_SCOPE_MAPPING.md`
- `docs/architecture/README.md` (only if the architecture index needs a link)
- `docs/tasks_reports/database/website-page-repository-alignment.md`

**Required decisions**
1. Use the existing `websites` entity directly; do not introduce a Project abstraction or `projects` table.
2. Preserve the three scope variants and immutable-after-acceptance semantics.
3. Keep `selected_pages` in the contract, but do not claim any operation is batch-ready unless a concrete execution path and durable child outputs exist.
4. Keep Brand-only prompt research, visibility audits, Entity/KG insight and document ingestion outside Website-scoped runs unless a verified Website target is part of that operation.
5. Explicitly resolve or defer `monitoring_configs.targetUrl` semantics and distinguish recurring schedule/configuration from each actual check.
6. Preserve retries as attempts of one accepted invocation; an explicit rerun is a new invocation.
7. Define Website soft delete as reversible only through restoring the same Website identity. Restore is explicit, authorized, Workspace-scoped and idempotent; it preserves `id`, `organization_id`, `domain`, and `normalized_url`, does not create a replacement, and does not automatically restore independently soft-deleted Pages. Do not enable a deletion flow that can strand the Workspace before this recovery path exists.

**Acceptance**
- 100% of candidate operation types in the mapping have exactly one classification: Website-scoped, Brand-scoped, schedule/definition, execution detail, result/evidence, infrastructure, or not-yet-durable.
- Every Website-scoped candidate has an explicit allowed-scope set and a documented readiness gate.
- No operation is marked implemented merely because a TypeScript contract or documentation exists.
- No schema/runtime change is included in this gate.

### Gate B — Database-enforced Website/Page ownership

**Purpose:** make the tenant + Website relationship authoritative in PostgreSQL, not merely in application code.

**Proposed target files (confirm exact declarations before editing)**
- `database/schema/index.ts`
- `src/features/ai-intelligence/repositories/interfaces.ts` for the explicit Website restore contract; locate the concrete repository implementation, service and API route from the current source inventory before implementation.
- New generated migration after current `0019`, expected next migration number `0020` only after rechecking the journal at implementation time.
- `database/drizzle/meta/_journal.json`
- New Drizzle snapshot under `database/drizzle/meta/` generated by the repository's pinned Drizzle toolchain; do not hand-author snapshot JSON.
- `src/core/database/tenant-tables.generated.ts` only if the generator reports a real inventory change; `websites` and `pages` are already listed.
- `tests/isolation/suite.ts` and/or a focused PostgreSQL integration test under the existing DB test project.
- Focused schema/repository contract tests under `tests/unit/features/ai-intelligence/` only where they assert application-level behavior, not as a substitute for PostgreSQL FK tests.
- `docs/tasks_reports/database/website-page-repository-alignment.md`
- `docs/architecture/features/OPTIMIZATION_SCOPE_CONTRACT.md` and `OPERATION_SCOPE_MAPPING.md` for verified status updates only.

**Migration design to review**
1. Add a read-only preflight that counts and samples any Page whose referenced Website is absent or whose `organization_id` differs from the Website's `organization_id`, and any Workspace with more than one Website row (including soft-deleted rows). A Workspace with zero Website rows is valid and must not be reported as an inconsistency. The preflight must fail closed and must never auto-reassign, delete, or silently choose a Website.
2. Add the required unique referenced keys: Website `(id, organization_id)`; Page `(id, organization_id, website_id)`. Retain the existing Page `(id, organization_id)` key if other tables still reference it. Separately enforce one Website row per Workspace with an unconditional unique constraint/index on `websites(organization_id)`; do not use a partial predicate on `deleted_at` or include `domain` in place of Workspace cardinality.
3. Add the composite Page→Website FK `(website_id, organization_id) → websites(id, organization_id)` with delete/update behavior reviewed against existing lifecycle semantics.
4. Only after the composite FK is validated, remove the old single-column Page→Website FK if it is redundant. Do not weaken integrity during transition.
5. Keep RLS policy behavior unchanged. A composite FK is relational integrity, not a replacement for RLS.
6. Enforce Website domain and normalized-URL immutability through both a narrow repository/API update contract and a mandatory PostgreSQL guard (for example, a narrowly scoped trigger). Reject attempts to change either field after creation; do not make database enforcement conditional on direct SQL being in scope. Do not invent a domain migration, Website replacement, or delete-and-recreate workaround.
7. Implement a tenant-scoped, idempotent Website restore operation that clears `deleted_at` on the same soft-deleted row without changing its `id`, `organization_id`, `domain`, or `normalized_url`. Until this repository/API operation exists, do not expose user-facing Website soft deletion. Restore must not implicitly restore independently soft-deleted Pages.
8. Generate migration, snapshot, and journal using the repository's pinned Drizzle workflow. Review SQL manually and compare generated schema metadata.
9. Evaluate index/constraint lock impact and table size before choosing a blocking index build or a staged concurrent-index strategy; do not assume a migration is operationally safe from syntax alone.

**Dependencies**
- Gate A domain boundary frozen.
- Current migration journal and snapshots re-read at implementation time.
- Confirm the production migrator's transaction and lock behavior from its checked-in implementation.
- Separate explicit approval of this exact schema/migration change.
- Disposable PostgreSQL environment available; never substitute Platform Admin DB or any live tenant DB.

**Acceptance**
- Preflight reports exactly zero orphan/mismatched Page→Website rows in the disposable fixture dataset; any injected mismatch causes a non-zero/failing preflight and no repair side effect.
- A Workspace may be committed and remain valid with zero Website rows, including when created directly in PostgreSQL.
- First Website creation is performed in a transaction against the already-existing Workspace; if Website creation or required initial Website setup fails, Website-related writes roll back and the Workspace remains intact.
- A Workspace may have zero or one Website row across active and soft-deleted states; direct SQL attempts to insert a second Website for the same Workspace are rejected.
- Soft-deleting the Website does not permit creating a replacement Website; a Workspace with no Website because it has not yet been connected remains valid.
- Direct SQL UPDATE attempts to change Website `domain` or `normalized_url` are rejected by PostgreSQL; the same changes are rejected through repository/API paths.
- Permitted non-domain Website metadata updates remain valid.
- Restore of a soft-deleted Website revives the same row for the same Workspace, preserves its immutable identity/domain/normalized URL, is idempotent, and does not implicitly restore Pages. A cross-Workspace restore is rejected.
- User-facing Website soft deletion is not available until the tenant-scoped restore operation is implemented.
- Project-scoped operations reject a soft-deleted Website and accept it again after successful restore.
- PostgreSQL accepts a Page with matching Website and Workspace.
- PostgreSQL rejects a Page whose Website belongs to a different Workspace, including a direct SQL insert that bypasses repositories.
- PostgreSQL rejects a Page update that changes `organization_id` or `website_id` into a mismatched pair.
- PostgreSQL rejects a missing Website reference.
- The new composite constraints are present and validated in the disposable database.
- Existing single-column and unrelated FK behavior is preserved; no unrelated cascade behavior changes.
- RLS isolation suite remains green; this FK test is separate from and additional to RLS tests.
- Drizzle schema, SQL migration, snapshot, and journal are consistent; migration verification scripts pass.
- No live DB connection or mutation is used as evidence.

### Gate C — Reconcile schema/repository drift before run linkage

**Purpose:** avoid adding foreign keys to persistence contracts that currently disagree.

**Files to inspect and likely reconcile in separate, narrowly scoped changes**
- `database/schema/index.ts`
- `src/features/ai-intelligence/repositories/` (AEO and Brand visibility repositories)
- `src/features/ai-intelligence/` routes/services that write those records
- Diagnostic Findings repository and site-architecture analysis consumers
- Premium Audit route/service and persistence repository
- Related Drizzle migrations/snapshots and focused tests
- `docs/architecture/features/OPERATION_SCOPE_MAPPING.md`

**Known mismatches to resolve individually**
- AEO analysis and child output columns/ownership.
- Diagnostic Findings canonical columns versus repository SQL.
- AI Visibility Audit and Audit Prompt records.
- Premium Audit route writes versus canonical schema.
- Any fallback-to-memory behavior that could make a successful API response look durably persisted when it is not.

**Acceptance**
- For each record family, one canonical schema contract is identified and all repository reads/writes use it.
- Each persistence write has a test that proves a subsequent read returns the stored record.
- Failure to persist is surfaced as a failure/unavailable state; it does not silently report durable success.
- Positive and negative tenant/Workspace ownership tests exist for each tenant-owned record family.
- No OperationRun foreign key is added to an unreconciled table.
- Each family is completed or explicitly split into its own tracked follow-up; do not hide incomplete work in a broad Stage 3 claim.

### Gate D — Operation registry and scope validator (domain/application layer only)

**Purpose:** implement the accepted scope semantics without prematurely creating persistence.

**Files to identify from current source inventory**
- New focused domain module under `src/features/operations/domain/` (proposed; reuse an existing operations module if one exists).
- Unit tests under `tests/unit/features/operations/` (proposed; follow actual test conventions).
- `OPTIMIZATION_SCOPE_CONTRACT.md` and `OPERATION_SCOPE_MAPPING.md`.

**Required behavior**
- Discriminated union for `whole_website`, `single_page`, and `selected_pages`.
- Version 1 scope normalization and deterministic fingerprint over tenant, website, kind, contract version and sorted unique Page IDs.
- `selected_pages` requires at least two distinct IDs; duplicate IDs rejected; one selected ID normalized to `single_page` only when the calling operation contract explicitly permits that normalization.
- `single_page` requires exactly one Page ID.
- `whole_website` carries no caller-provided Page IDs.
- Server tenant context is authoritative; never trust caller-supplied organization ID.
- Registry maps each operation type to explicitly allowed scope kinds; unknown types and incompatible scopes fail closed.
- Scope is immutable after run acceptance; a changed scope is a new invocation.

**Acceptance**
- 100% branch coverage for scope-kind validation and cardinality boundaries.
- Tests include empty, one, two, duplicate, reordered, malformed, nonexistent, deleted, cross-Workspace and cross-Website Page IDs.
- Identical normalized inputs produce identical fingerprints; changing tenant, website, scope kind, version or target set changes the fingerprint.
- Unknown operation type and disallowed scope are rejected before any queue or persistence side effect.
- This gate does not create `operation_runs` or claim runtime enforcement for existing features.

### Gate E — OperationRun persistence and first vertical integration (separate approval gate)

**Purpose:** create durable cross-feature identity only after the previous contracts and persistence are sound.

**Potential files (do not modify until table set and migration are approved)**
- `database/schema/index.ts`
- New migration + generated snapshot/journal
- Tenant ownership registry and RLS migration coverage if new tenant-owned tables are added
- A shared OperationRun repository/service under the established server-only feature boundary
- Existing Crawl Job repository/service and `POST /api/v1/crawl` integration
- PostgreSQL isolation tests and operation repository tests
- `OPTIMIZATION_SCOPE_CONTRACT.md` and `OPERATION_SCOPE_MAPPING.md`

**Design guardrails**
- One run belongs to exactly one Workspace and one Website.
- Exactly one immutable scope per Website-scoped run.
- Use composite keys to prove run→Website and run-scope-page→Page ownership.
- Keep capability-specific records, payloads, attempts, leases and status machines.
- Retry of the same accepted invocation remains the same run; explicit rerun gets a new run.
- Whole-website discovery can start from Website identity without requiring an Offer/Product/Service.
- A run's scope definition and resolved target manifest are separate and reproducible.
- Preserve historical runs when Website/Page is soft-deleted; do not introduce broad cascade deletion of history.
- Start with website discovery/Crawl Job only; do not bulk-convert every candidate operation at once.

**Acceptance**
- Duplicate idempotency submissions return the same run and create no duplicate child job.
- Explicit rerun creates a new run.
- Cross-Workspace Website, cross-Website Page, deleted target, incompatible scope and duplicate target cases fail closed before queueing.
- Retry/lease recovery increments attempt state without changing run identity or scope.
- A whole-website crawl can be submitted without Product/Service/Offer records.
- Run, scope and initial child execution are persisted atomically where applicable.
- A result can be traced to one run and the immutable scope/target manifest that produced it.
- No generic workflow engine or cross-Website run is introduced.

### Gate F — Final TASK-106 verification and closeout

**Required checks (use exact repository scripts; record actual outputs)**
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:unit`
- Focused PostgreSQL tests for Gate B and any approved persistence work.
- `pnpm test:isolation` against the disposable isolated DB only.
- `pnpm db:verify-rls-migrations`
- `pnpm docs:matrix` / generated-file cleanliness check where affected.
- `pnpm build` if application code or generated runtime files change.

**Acceptance**
- Every Stage 3 acceptance item in TASK-106 is linked to one or more exact files and passing tests/evidence.
- All mandatory checks for changed areas pass; no unexplained skipped/neutral/failing required check.
- Positive and negative tenant-ownership behavior is demonstrated at PostgreSQL level, not inferred from mocked repository tests.
- Migration preflight, SQL, generated snapshot/journal and disposable-DB rehearsal are reviewed.
- No live DB was connected to or changed.
- Scope contract and operation map accurately distinguish documented contracts from implemented runtime behavior.
- Remaining unrelated/cross-cutting work is split into explicit follow-up tasks and not hidden under TASK-106.
- TASK-106 may be completed in Stele only after the evidence bundle is reviewed and every mandatory Stage 3 acceptance criterion is satisfied. Do not mark it done from PR merge status alone.

## 4. Immediate next action

The immediate implementation slice is **Gate B design validation and disposable PostgreSQL test preparation**, preceded by a final re-read of current main and migration history. Do not start Gate C/D/E in parallel with a failing or unresolved ownership foundation.

Before authoring migration 0020:
1. Confirm no newer main commit or migration supersedes this plan.
2. Read the full current `database/schema/index.ts`, latest snapshot, `_journal.json`, migrator implementation and DB test harness.
3. Check existing-data mismatch preflight SQL against the canonical physical declarations and current migration order.
4. Confirm exact constraint names and whether other tables depend on the current keys.
5. Obtain approval for the exact migration and its non-production rehearsal scope.
6. Implement and test on a disposable PostgreSQL database only.

## 5. Evidence boundary for this branch

This plan was prepared from read-only GitHub and Stele inspection at the stated baseline. The new branch was created from `main`. This document does not assert that any tests were executed, that any live database was inspected, or that any migration/runtime behavior was exercised. The only repository change in this planning step is this document.


## Owner decision correction and current Stage 3 blockers — 2026-11-30

The owner has confirmed that OXENN has no Project domain entity. The target model is User membership → Workspace → zero or one Website → Pages. Workspace is the strict tenant/data boundary; no data may be exposed or transferred to another Workspace. A Workspace is valid before Website connection. The Website is first connected after signup completion, email verification, dashboard entry, and Workspace-information completion, when the user enters **My Brand**. Website-scoped operations and Optimization Scope reference that Website only after it exists.

The current main baseline was re-inspected. The following blockers are now explicitly part of the Stage 3 closeout gate:

1. The current partial unique index on (organization_id, domain) for active Website rows does not enforce one Website per Workspace. It permits different domains in the same Workspace and permits a replacement after soft deletion.
2. The current createWorkspaceAction(name) creates an Organization and membership without a Website. This is consistent with the accepted lifecycle: signup creates the Workspace first, and the Website is connected later through **My Brand**. The first Website and its required initial setup must be created atomically against the already-existing Workspace; a failure must leave the Workspace intact.
3. The current pages.website_id foreign key references websites.id only. PostgreSQL does not yet prove that the Page and Website have the same organization_id. Add an appropriate composite ownership constraint only after inventory and disposable-database rehearsal.
4. Brand and Website both carry organization_id, but the schema does not define a direct Brand→Website foreign key. The URL-based Brand association must be specified without claiming an unimplemented relationship.
5. Every tenant-owned writer, background worker, cache, report, evidence record, and API must enforce the originating Workspace boundary. No cross-Workspace transfer is permitted, even for the same User.

Stage 3 is **not accepted** until these contracts are implemented and verified with positive and negative tests in a disposable PostgreSQL environment. The repository documentation branch does not change main and does not authorize an operational migration, backfill, DDL/DML, deployment, or Production action.
