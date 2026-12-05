# Optimization Scope and Operation Run Contract

**Status:** Stage 3 domain contract — owner-aligned revision, 2026-11-30  
**Canonical domain:** [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)  
**Applies to:** Website-scoped operations in the Workspace database  
**Tenant root:** `organizations` (Workspace)  
**Implementation note:** This is a contract, not evidence that OperationRun persistence or every database invariant is already implemented.

**Workspace–Website enforcement gap:** the current `websites` schema has a partial unique index on `(organization_id, domain)` for non-deleted rows. That is not the required unconditional unique constraint on `organization_id`: it permits multiple Website rows for one Workspace and permits creating another after soft delete. The current declaration also does not make `domain` or `normalized_url` immutable. The product lifecycle is **zero or one Website per Workspace**: Workspace is created during registration, while Website connection is deferred until after registration completion and email verification, dashboard entry, Workspace-information completion, and the user's first entry into **My Brand**. An unconditional unique key on `organization_id` across all Website rows enforces the required at-most-one relationship; no minimum-one constraint or Workspace+Website provisioning transaction is appropriate. The first Website creation and its required initialization must instead be atomic against the already-existing Workspace, and a failure must leave that Workspace intact. These cardinality, immutable-domain, and recoverable-lifecycle rules remain target contract only until separately authorized schema, repository/API, migration, and regression-test work proves enforcement. PostgreSQL must reject direct updates to `domain` and `normalized_url` unconditionally; this is not conditional on whether direct SQL writers are considered an in-scope caller.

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

The canonical schema must provide matching composite keys and foreign keys so PostgreSQL proves same-Workspace, same-Website ownership. The current schema does not yet prove all of these relationships. The required Website uniqueness and Page→Website composite ownership constraints are Stage 3 acceptance gates described in the canonical domain contract.

Never weaken existing single-column foreign keys before replacement composite constraints are installed and validated. Preserve specialized result and history retention; do not cascade-delete historical OperationRuns merely because a Website or Workspace is deactivated.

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
2. Complete read-only preflight for Website cardinality, orphan/mismatched Pages, and inbound dependencies.
3. Design and test first-Website creation and required initialization in a transaction against the already-existing Workspace, plus at-most-one Website-per-Workspace enforcement across active and soft-deleted rows.
4. Design and test composite Page→Website ownership constraints.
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
