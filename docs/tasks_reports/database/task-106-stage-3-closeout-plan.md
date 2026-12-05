> **Owner decision correction — 2026-12-05:** OXENN has no Project domain entity. The canonical ownership model is User membership → Workspace → zero or one Website → Pages (Pages belong to an existing Website). Workspace creation during signup is independent of later Website connection through **My Brand**. This correction supersedes earlier Website-as-Project, multiple-Websites-per-Workspace, and Website-first Workspace provisioning wording. Operation targets and Optimization Scope reference a Website only after one exists. Main was rechecked at `54cafdc7813b2581130764e9c739091e1cd1923e`. This is a documentation/domain correction only; no operational database was changed.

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

### 2.2 Existing migration-backed ownership constraints and remaining validation

Current canonical Drizzle declarations in `database/schema/index.ts` show:

- Migration `0020_majestic_stark_industries.sql` creates the unconditional unique index `idx_websites_organization` on `websites(organization_id)`, covering active and soft-deleted rows. It contains read-only preflight queries, but they are not a globally reliable fail-closed check under the supported non-`BYPASSRLS` migrator because migration 0005 forces RLS and the migration runner establishes no tenant context. The unique-index DDL itself rejects duplicate Website rows; see the RLS qualification in `WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md`.
- The same migration creates the composite reference key on `websites(id, organization_id)` and the composite Page→Website and `monitoring_configs`→Website foreign keys. The current canonical Drizzle schema declares those indexes/foreign keys.
- The migration journal on main contains migrations `0020_majestic_stark_industries`, `0021_nasty_taskmaster`, and `0022_lazy_darkhawk`. Do not plan or generate a duplicate `0020` migration.

This confirms that the uniqueness and composite ownership schema/migration work is already present in the repository. Disposable-PostgreSQL execution and positive/negative regression tests are still required; this does not assert that a live operational database has been migrated or that those tests have passed.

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
- Any new Drizzle-generated migration for the remaining immutable-domain guard must follow the latest checked-in journal at implementation time. Migrations `0020`–`0022` already exist on main; do not hardcode a migration number or recreate their uniqueness/composite-FK work.
- `database/drizzle/meta/_journal.json`
- New Drizzle snapshot under `database/drizzle/meta/` generated by the repository's pinned Drizzle toolchain; do not hand-author snapshot JSON.
- `src/core/database/tenant-tables.generated.ts` only if the generator reports a real inventory change; `websites` and `pages` are already listed.
- `tests/isolation/suite.ts` and/or a focused PostgreSQL integration test under the existing DB test project.
- Focused schema/repository contract tests under `tests/unit/features/ai-intelligence/` only where they assert application-level behavior, not as a substitute for PostgreSQL FK tests.
- `docs/tasks_reports/database/website-page-repository-alignment.md`
- `docs/architecture/features/OPTIMIZATION_SCOPE_CONTRACT.md` and `OPERATION_SCOPE_MAPPING.md` for verified status updates only.

**Migration design and remaining work**
1. Migration 0020 contains read-only preflight queries for duplicate Website rows (including soft-deleted rows) and mismatched Page/monitoring ownership, but FORCE RLS can filter those queries under the supported non-`BYPASSRLS` migrator because no tenant context is established. Do not treat them as a globally fail-closed preflight or as the test failure oracle. In disposable PostgreSQL, run the migration with the supported migrator identity and FORCE RLS enabled; verify that duplicate Website rows are rejected by unique-index creation and cross-Workspace Page/monitoring references are rejected by composite-FK creation/validation. Confirm a valid zero-Website Workspace passes, and do not auto-repair records.
2. Migration 0020 and the current schema already declare the composite Website reference key and the unconditional unique index on `websites(organization_id)`. Do not regenerate or duplicate these objects. Verify that direct SQL cannot add a second Website row for the same Workspace, including when its first row is soft-deleted.
3. Migration 0020 and the current schema already declare composite Page→Website and `monitoring_configs`→Website foreign keys. Verify matching references succeed and cross-Workspace references fail at PostgreSQL level. Preserve the existing RLS behavior.
4. Implement Website `domain` and `normalized_url` immutability through both a narrow repository/API update contract and a mandatory PostgreSQL guard (for example, a narrowly scoped trigger). Reject attempts to change either field after creation; permitted non-domain metadata updates must remain valid. Do not invent a domain migration or Website replacement workaround.
5. Implement a tenant-scoped, idempotent Website Restore operation that clears `deleted_at` on the same soft-deleted row without changing its `id`, `organization_id`, `domain`, or `normalized_url`. Until this repository/API operation exists, do not expose user-facing Website soft deletion. Restore must not implicitly restore independently soft-deleted Pages.
6. Generate any migration required for the remaining guard only with the repository's pinned Drizzle workflow, after re-reading the latest journal and confirming the exact SQL design. Review generated SQL and metadata; do not hand-author snapshots or journals.
7. Evaluate lock impact and table size before choosing a blocking index build or a staged concurrent-index strategy. The remaining immutability guard should not needlessly rebuild or lock the already-existing unique/composite indexes.

**Dependencies**
- Gate A domain boundary frozen.
- Current migration journal and snapshots re-read at implementation time.
- Confirm the production migrator's transaction and lock behavior from its checked-in implementation.
- Separate explicit approval of this exact schema/migration change.
- Disposable PostgreSQL environment available; never substitute Platform Admin DB or any live tenant DB.

**Acceptance**
- Under the supported non-`BYPASSRLS` migrator with FORCE RLS enabled, duplicate Website fixtures cause the unconditional unique-index DDL to fail, and cross-Workspace Page/monitoring fixtures cause composite-FK creation/validation to fail. The RLS-filterable preflight SELECTs are not the expected failure signal. A valid zero-Website Workspace and valid same-Workspace references are accepted; no data is auto-repaired.
- A Workspace may be committed and remain valid with zero Website rows, including when created directly in PostgreSQL.
- First Website creation is performed in a transaction against the already-existing Workspace; if Website creation or required initial Website setup fails, Website-related writes roll back and the Workspace remains intact.
- A Workspace may have zero or one Website row across active and soft-deleted states; direct SQL attempts to insert a second Website for the same Workspace are rejected.
- Soft-deleting the Website does not permit creating a replacement Website; a Workspace with no Website because it has not yet been connected remains valid.
- Direct SQL UPDATE attempts to change Website `domain` or `normalized_url` are rejected by PostgreSQL; the same changes are rejected through repository/API paths.
- Permitted non-domain Website metadata updates remain valid.
- Restore of a soft-deleted Website revives the same row for the same Workspace, preserves its immutable identity/domain/normalized URL, is idempotent, and does not implicitly restore Pages. A cross-Workspace restore is rejected.
- User-facing Website soft deletion is not available until the tenant-scoped restore operation is implemented.
- Website-scoped operations reject a soft-deleted Website and accept it again after successful restore.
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
- Migration 0020's RLS-limited preflight visibility, unique-index/FK DDL enforcement, generated snapshot/journal and disposable-DB failure-path rehearsal are reviewed.
- No live DB was connected to or changed.
- Scope contract and operation map accurately distinguish documented contracts from implemented runtime behavior.
- Remaining unrelated/cross-cutting work is split into explicit follow-up tasks and not hidden under TASK-106.
- TASK-106 may be completed in Stele only after the evidence bundle is reviewed and every mandatory Stage 3 acceptance criterion is satisfied. Do not mark it done from PR merge status alone.

## 4. Immediate next action

The immediate implementation slice is **Gate B design validation and disposable PostgreSQL test preparation**, preceded by a final re-read of current main and migration history. Do not start Gate C/D/E in parallel with a failing or unresolved ownership foundation.

Before authoring any future migration for the remaining immutability guard:
1. Re-read `main`, `database/schema/index.ts`, migrations `0020`–`0022`, the latest snapshot, and `_journal.json`.
2. Confirm that `idx_websites_organization` and the composite Page/monitoring_configs→Website FKs are already declared; do not duplicate them.
3. Inspect the current repository/API implementations and tests for Website updates and Restore before defining any new behavior.
4. Confirm the latest migration number from `_journal.json` at implementation time; do not assume a specific next number.
5. Obtain separate approval for the exact trigger/API changes and their non-production rehearsal scope.
6. Generate the migration with Drizzle and test it only against a disposable PostgreSQL database; never use a live tenant or Platform Admin database.

## 5. Evidence boundary for this branch

This plan was prepared from read-only GitHub and Stele inspection at the stated baseline. The new branch was created from `main`. This document does not assert that any tests were executed, that any live database was inspected, or that any migration/runtime behavior was exercised. The only repository change in this planning step is this document.


## Owner decision correction and current Stage 3 status — 2026-12-05

The owner has confirmed that OXENN has no Project domain entity. The target model is User membership → Workspace → zero or one Website → Pages. Workspace is the strict tenant/data boundary; no data may be exposed or transferred to another Workspace. A Workspace is valid before Website connection. The Website is first connected after signup completion, email verification, dashboard entry, and Workspace-information completion, when the user enters **My Brand**. Website-scoped operations and Optimization Scope reference that Website only after it exists.

The current main baseline was re-inspected. The following blockers are now explicitly part of the Stage 3 closeout gate:

1. The current main schema and migration 0020 enforce at most one Website identity per Workspace across active and soft-deleted rows. Migration 0020 contains read-only duplicate/mismatch preflight queries, but they are RLS-filterable under the supported non-`BYPASSRLS` migrator and are not a globally fail-closed guarantee. The unconditional unique-index and composite-FK DDL provide the database integrity enforcement; positive/negative verification of those DDL failure paths under FORCE RLS remains part of Gate B.
2. The current createWorkspaceAction(name) creates an Organization and membership without a Website. This is consistent with the accepted lifecycle: signup creates the Workspace first, and the Website is connected later through **My Brand**. The first Website and its required initial setup must be created atomically against the already-existing Workspace; a failure must leave the Workspace intact.
3. Migration 0020 and the current schema now declare composite Page→Website and monitoring_configs→Website foreign keys that enforce same-Workspace ownership. Their positive/negative PostgreSQL test evidence remains required; do not plan a duplicate constraint migration.
4. Brand and Website both carry organization_id, but the schema does not define a direct Brand→Website foreign key. The URL-based Brand association must be specified without claiming an unimplemented relationship.
5. Every tenant-owned writer, background worker, cache, report, evidence record, and API must enforce the originating Workspace boundary. No cross-Workspace transfer is permitted, even for the same User.

Stage 3 is **not accepted** until these contracts are implemented and verified with positive and negative tests in a disposable PostgreSQL environment. The repository documentation branch does not change main and does not authorize an operational migration, backfill, DDL/DML, deployment, or Production action.
