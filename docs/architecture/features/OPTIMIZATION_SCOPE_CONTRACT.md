# Optimization Scope and Operation Run Contract

**Status:** Stage 3 domain contract — owner-aligned revision, 2026-12-05  
**Canonical domain:** [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)  
**Applies to:** Website-scoped operations in the Workspace database  
**Tenant root:** `organizations` (Workspace)  
**Implementation note:** This is a contract, not evidence that OperationRun persistence or every database invariant is already implemented.

**Workspace–Website enforcement status (verified against `main`):** migration `0020_majestic_stark_industries.sql` and the canonical Drizzle schema already declare the unconditional unique index `idx_websites_organization` on `websites(organization_id)`, covering active and soft-deleted rows, plus the composite Website reference key and the `pages` / `monitoring_configs` → `websites(id, organization_id)` foreign keys. Migration 0020 also contains read-only preflight queries for duplicate Website rows (including soft-deleted rows) and mismatched Page/monitoring ownership. They are not globally fail-closed under the supported migrator: migration 0005 forces RLS, the production workflow rejects `rolbypassrls`, and the migration runner sets no tenant context. The unique-index build and composite-FK creation/validation are the actual database enforcement and reject invalid rows. The detailed visibility limitation and correct disposable-PostgreSQL verification are documented in [the Workspace–Website contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md#rls-qualification-for-the-migration-0020-preflight). Do not reintroduce existing indexes/FKs as missing schema work or generate a duplicate migration. This verifies repository schema/migration state, not that a live operational database has been migrated or that disposable-PostgreSQL regression tests have passed. Still open in the current repository: `domain` and `normalized_url` are not protected against updates by a mandatory PostgreSQL guard, and the Website repository/API has no tenant-scoped Restore operation. The product lifecycle remains **zero or one Website per Workspace**: Workspace is created during registration, while Website connection is deferred until registration completion, email verification, dashboard entry, Workspace-information completion, and the user's first entry into **My Brand**. The first Website creation and its required initialization must be atomic against the already-existing Workspace, and a failure must leave that Workspace intact. PostgreSQL must reject direct updates to `domain` and `normalized_url` unconditionally; this is not conditional on whether direct SQL writers are considered an in-scope caller.

## 1. Decisions

1. OXENN has no Project entity. The existing `websites` model is the direct Website identity; do not call it a Project.
2. A Workspace may own zero or one Website. A Workspace without a Website is valid, including during signup and onboarding. Once a Website is created, it is the Workspace's sole Website identity for its lifetime; soft deletion does not free the slot for a replacement.
3. Pages are children of the Website and must have the same Workspace owner.
4. An Operation is a registered capability. An **OperationRun** is one concrete invocation of that capability.
5. A Website-scoped OperationRun belongs to exactly one Workspace and exactly its one Website.
6. Every Website-scoped OperationRun has exactly one immutable Optimization Scope. The scope belongs to the run, not permanently to the Website.
7. Brand-only operations remain Brand/Workspace-scoped unless their verified contract explicitly targets the managed Website or a Page. Do not fabricate Website or Page identifiers.
8. Product, Service, and Offer context is optional. It is not required for initial Website registration, website discovery, or a website-level operation.
9. Existing capability-specific records remain in place. This shared contract connects them where evidence supports it; it does not replace their specialized payloads, worker lifecycle, or provenance.

## 2. Domain vocabulary and cardinality

```
User
  1 ───── 0..N Workspace membership (organization_members)

Workspace (organizations)
  1 ───── 0..1 Website (websites)
                    1 ───── 0..N Page (pages)

Website
  1 ───── 0..N Website-scoped OperationRun
                    1 ───── 1 OptimizationScope (immutable run value)

Brand-only capabilities and records remain inside the same Workspace boundary.
```

- **Workspace:** the tenant, authorization, and data-isolation boundary; it may exist before any Website is connected.
- **Website:** when present, the sole managed website identity owned by that Workspace.
- **Page:** an existing `pages.id` owned by the same Website and Workspace as the run.
- **OperationRun:** the durable record of one invocation, its lifecycle, and attribution. Do not assume it exists in persistence until schema/runtime evidence proves it.
- **OptimizationScope:** an immutable value object inside one OperationRun. It states which part of that run's Website is in scope.
- **Target manifest:** the reproducible set of Website/Page targets actually resolved at execution time. Crawl limits and partial processing do not silently redefine the authorized scope.

## 3. OptimizationScope contract

Version 1 supports exactly three modes.

### 3.1 Whole website

```ts
type WholeWebsiteScope = {
  kind: "whole_website";
  websiteId: string;
  version: 1;
};
```

- Targets the Workspace's canonical Website as a whole.
- Caller-supplied Page IDs are not accepted in this mode.
- Used for initial Website discovery/crawl and operations whose contract explicitly covers the full Website.
- The resolved target manifest records which Pages were discovered or processed; it does not retroactively narrow the authorized scope.

### 3.2 Single page

```ts
type SinglePageScope = {
  kind: "single_page";
  websiteId: string;
  pageId: string;
  version: 1;
};
```

- Targets exactly one existing Page.
- The Page must be active and belong to the same `websiteId` and `organizationId` as the OperationRun.
- A raw URL is not a substitute for `pageId`. Resolve/register the URL through the Website's discovery flow first.

### 3.3 Selected pages

```ts
type SelectedPagesScope = {
  kind: "selected_pages";
  websiteId: string;
  pageIds: readonly string[];
  version: 1;
};
```

- Targets an explicit set of at least two distinct existing Pages.
- Every Page must belong to the same Website and Workspace as the OperationRun.
- Duplicate IDs are rejected; canonical fingerprints use sorted unique IDs.
- If the caller selects exactly one Page, normalize to `single_page`, not an ambiguous one-element selected set.

The discriminated union is:

```ts
type OptimizationScope =
  | WholeWebsiteScope
  | SinglePageScope
  | SelectedPagesScope;
```

The server derives `organizationId` from trusted authenticated tenant context. The caller must not provide authoritative tenant identity.

## 4. OperationRun contract

A Website-scoped invocation creates one OperationRun with, at minimum, these logical fields:

| Field | Meaning / invariant |
|---|---|
| `id` | Stable UUID for this invocation |
| `organizationId` | Derived from trusted Workspace context |
| `websiteId` | Required reference to the Workspace's active canonical Website for a Website-scoped run; the Workspace itself may validly have no Website before connection |
| `operationType` | Stable registered capability key |
| `scope` | Exactly one OptimizationScope validated against the Website and run |
| `status` | `queued`, `running`, `succeeded`, `partial`, `failed`, or `cancelled`; reconcile with child state machines before implementation |
| `triggerType` | `user`, `schedule`, or `system` |
| `requestedBy` | Authenticated user ID for user-triggered work |
| `idempotencyKey` | Stable key for deduplicating the same accepted invocation |
| `correlationId`, `requestId`, `traceId` | Optional observability identifiers |
| `createdAt`, `startedAt`, `completedAt` | Lifecycle timestamps |
| `attemptCount`, `version` | Retry and optimistic-concurrency tracking |

Do not add an `operation_runs` table or migration solely because this logical contract exists. First reconcile the operation registry, existing job/result records, ownership constraints, lifecycle vocabulary, and retention requirements.

### Retry semantics

- A retry of the same accepted invocation remains the same OperationRun; worker attempts are tracked beneath it.
- An explicit user-requested re-run creates a new OperationRun, even when operation type and scope are identical.
- A scheduled MonitoringConfig is a recurring definition, not an OperationRun. Each actual scheduled check creates a distinct run.
- A multi-capability workflow must not silently change the scope of one run. Parent/child workflow orchestration is a separate future contract.

## 5. Persistence shape and relational integrity

The logical minimum for a future tenant-owned `operation_runs` record is `id`, `organization_id`, `website_id`, `operation_type`, `scope_kind`, scope version/fingerprint, lifecycle fields, and observability fields.

For explicit Page targets, a tenant-owned `operation_run_scope_pages` relation may contain:

- `operation_run_id`
- `organization_id`
- `website_id`
- `page_id`

The table contains rows only for `single_page` and `selected_pages`; `whole_website` has no explicit Page rows. A single-page scope has exactly one row; selected-pages has at least two.

The canonical schema already declares the unconditional `websites(organization_id)` unique index, the composite Website reference key, and the composite Page→Website and monitoring_configs→Website foreign keys introduced by migration 0020. Stage 3 must verify those declarations and exercise their positive/negative behavior in a disposable PostgreSQL database; the remaining new database guard in this contract is immutability of `domain` and `normalized_url`.

Migration 0020 already replaces the former single-column Page/monitoring Website references with composite tenant-aware foreign keys. Any future change must preserve or strengthen those guarantees and must not weaken ownership while altering constraints. Preserve specialized result and history retention; do not cascade-delete historical OperationRuns merely because a Website or Workspace is deactivated.

## 6. Existing capability records

| Existing record family | Relationship to this contract |
|---|---|
| `crawl_jobs`, `crawl_results` | Existing crawl execution/result lifecycle. The first Website-scoped integration candidate must resolve canonical Website ownership and preserve its durable job semantics. |
| `monitoring_configs` | Recurring Website monitoring definition; not a run. |
| `crawl_snapshots`, `monitoring_alerts` | Outputs attributable to a Website and the run/config that produced them. |
| Technical, premium, AEO, and site-architecture records | Preserve their specialized payloads and lifecycle; reconcile their Website/Page ownership before linking them to a shared run. |
| Reports | Reference the source runs and evidence from which they were produced. Never infer scope from current Website state. |
| Documents and embeddings | Preserve `documentId` as stable source-document identity. It is not a run, Website, or Page ID. Link ingestion to a run only when it is actually part of that invocation. |
| Worker attempts, retries, provider fallbacks, leases, heartbeats | Execution details under the accepted job/run; they are not independent user-requested runs. |

## 7. Validation and failure behavior

Before queueing a Website-scoped run:

1. Resolve the authenticated Workspace on the server.
2. Resolve exactly one non-deleted canonical Website for that Workspace.
3. Validate the operation type and its allowed scope modes.
4. For Page modes, load every Page by both Page ID and the resolved Website/Workspace ownership.
5. Normalize and freeze the scope and target manifest.
6. Persist the run and its scope atomically, when durable persistence is implemented.

Fail closed: do not queue if Workspace, Website, or Page validation fails; do not persist a partial scope; reject cross-Workspace or cross-Website Page IDs without disclosing whether foreign records exist.

## 8. Explicit exclusions

This contract does not:

- create a Project entity or `projects` table;
- permit multiple Websites inside one Workspace;
- make a permanent Optimization Scope property on Website;
- merge Brand-only intelligence into Website/Page scope by adding fake identifiers;
- define a generic workflow, approval, billing, or cross-Workspace portfolio engine;
- authorize schema changes, migrations, production operations, or provider egress.

## 9. Stage 3 verification sequence

1. Inventory all Website/Page writers and existing operation/result records.
2. In disposable PostgreSQL, execute migration 0020 under the supported non-`BYPASSRLS` migration identity with FORCE RLS enabled. Assert that duplicate active/soft-deleted Website rows cause the unconditional unique-index DDL to fail and mismatched Page/monitoring ownership causes composite-FK creation/validation to fail; confirm that a valid zero-Website Workspace remains accepted. Do not rely on the migration's RLS-filterable preflight SELECTs as the failure oracle.
3. Design and test first-Website creation and required initialization in a transaction against the already-existing Workspace; this remains a separate application workflow from signup Workspace creation.
4. Verify the unconditional unique Website index and composite Page/monitoring_configs→Website foreign keys already declared by migration 0020 with positive/negative disposable PostgreSQL tests. Do not author duplicate uniqueness or ownership migrations.
5. Reconcile operation registry and Brand-versus-Website classification.
6. Add disposable PostgreSQL positive/negative tests for first Website, second Website, soft-deleted Website, same-Workspace Page, cross-Workspace Page, and scope cardinality.
7. Verify repositories, actions, API routes, workers, RLS, and result attribution.
8. Obtain separate approval before authoring migrations or touching any operational database.


## 10. Website lifecycle and deletion

- A Workspace may remain without a Website until the user connects one through **My Brand**; this is a valid lifecycle state, not incomplete or corrupt data. Once created, soft-deleting a Website does not release the Workspace's unique Website slot and must not permit a replacement Website. Its soft-deleted row continues to be the sole Website identity for that Workspace.
- Recovery from a Website soft delete is a restore of that same Website identity: clear `deleted_at` on the existing row while keeping its `id`, `organization_id`, `domain` and `normalized_url` unchanged. Restore is the only path back to Website-scoped runs for that Workspace. Until a tenant-scoped restore operation exists in the repository/API, user-facing Website soft deletion must not be exposed.
- A Website's `domain` and `normalized_url` are immutable after creation. Repository/API update operations and PostgreSQL must both reject changes, including direct SQL updates. Permitted non-domain Website metadata updates remain valid.
- Restoring a Website must be tenant-scoped and idempotent, must reject cross-Workspace restore attempts, and must not implicitly restore independently soft-deleted Pages.
- Soft-deleting a Website or Page must not rewrite historical runs or their target manifests.
