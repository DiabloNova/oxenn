# OXENN Workspace–Website Domain Contract

**Status:** Owner-approved domain direction; documentation baseline updated 2026-12-05  
**Repository baseline reviewed:** `main@54cafdc7813b2581130764e9c739091e1cd1923e`  
**Related records:** Stele `KNOW-139`, `DOC-99`, `TASK-106`, `DOC-140`  
**Implementation status:** Contract only. This document does not assert that every invariant is already enforced by the current schema or runtime.

## 1. Canonical decision

OXENN has no Project domain entity. Do not introduce a `projects` table, model, API resource, selector, scope identifier, quota dimension, or separate purchase unit called Project.

The canonical website ownership chain is:

```
User
  └── Workspace (organizations; tenant and data-isolation boundary)
        └── zero or one Website
              └── Pages
```

A user may participate in more than one Workspace through `organization_members`. That does not merge their data. Each Workspace remains an independent tenant and data silo.

## 2. Onboarding and entity meaning

1. A user registers; OXENN creates the Workspace and its membership. A Workspace without a Website is a valid state.
2. After signup is completed and email verification succeeds, the user enters the dashboard.
3. The user completes the Workspace information.
4. When the user first enters **My Brand**, they connect the Website address to the already-existing Workspace. This creates that Workspace's first Website.
5. The Website URL is normalized and resolved to the canonical Website identity before Website-scoped work is queued.

Workspace creation and Website connection are separate lifecycle steps. Signup must not require a Website URL, and a persisted Workspace must not be treated as incomplete merely because it has no Website yet. The first Website row and any required initial Website setup must be atomic against the existing Workspace. If Website creation or initialization fails, all Website-related writes roll back and the Workspace remains intact.

### Brand relationship — implementation boundary

Brand remains a business-identity and intelligence context. The current schema stores `brands.organization_id` and `brands.canonical_domain`; Website stores `websites.organization_id`, `domain`, and `normalized_url`. Both are tenant-owned, but the reviewed schema does not define a direct Brand-to-Website foreign key.

The onboarding flow selects or establishes the primary Brand context from the entered Website URL. The exact relational enforcement of that association (for example, an explicit Website reference versus a validated canonical-domain association) remains a Stage 3 design item. Do not claim a database relationship that the current schema does not implement, and do not invent additional Brand/Website cardinalities without an owner-approved decision.

## 3. Cardinality and ownership invariants

| Relationship | Required invariant |
|---|---|
| User ↔ Workspace | Membership is explicit and role-authorized through `organization_members`. |
| Workspace ↔ Website | Zero-to-one. A Workspace may validly have no Website; once connected, it owns at most one Website across active and soft-deleted states. A Website belongs to exactly one Workspace. |
| Website → Pages | One Website may have many Pages. Every Page belongs to that Website and the same Workspace. |
| Workspace → Brand context | Brand records are tenant-owned by the Workspace. The active onboarding path resolves one primary Brand context for its Website; direct FK/cardinality enforcement remains a Stage 3 design item. |

The at-most-one rule includes soft-deleted Website identities. Soft deletion does not free the Workspace to acquire a second Website. Recovery is possible only by explicitly restoring the same Website row for the owning Workspace, preserving `id`, `organization_id`, `domain`, and `normalized_url`; the operation must be idempotent and must not implicitly restore independently deleted Pages. Until a tenant-scoped restore operation exists in the repository/API, user-facing Website soft deletion must not be exposed. The `domain` and `normalized_url` values are immutable after creation: repository/API updates and direct PostgreSQL updates must both reject changes. Domain changes and Website replacement are unsupported.

## 4. Workspace as a strict data silo

The Workspace is the operational, informational, authorization, and storage boundary for all OXENN data associated with its Website.

This includes, where applicable:

- Website and Page inventory, crawl jobs, crawl results, snapshots, and monitoring state;
- SEO, AEO, GEO, technical-audit, and site-architecture inputs and outputs;
- Brand context, prompts, AI observations, citations, entities, and competitor-analysis records;
- evidence, ingested documents, embeddings, recommendations, reports, execution history, and derived metrics;
- subscription entitlements, usage records, and audit/provenance metadata belonging to that Workspace.

Required behavior:

1. Every tenant-owned read/write path derives Workspace identity from authenticated server context. Client-supplied tenant identifiers are not authoritative.
2. Repositories, Server Actions, API routes, workers, scheduled jobs, caches, exports, and downstream consumers must enforce the same Workspace boundary.
3. Data from one Workspace must not be read, exposed, copied, moved, or made available in another Workspace—even when the same user is a member of both.
4. A cross-Workspace lookup or mutation fails closed and must not reveal whether the foreign record exists.
5. Derived outputs retain their source Workspace and Website attribution. Evidence also retains source type, provenance, creation time, and the target record/run where applicable.
6. External competitor URLs are comparison inputs. They do not become Pages or additional managed Websites in the customer's Workspace.
7. Sending Workspace data to an external AI, crawl, analytics, or other provider is an external data-processing boundary, not an implied exception to isolation. It requires a separately approved provider, purpose, payload, retention, and privacy policy. This contract does not authorize provider egress.

## 5. Operations and Optimization Scope

An Operation is a capability. An OperationRun is one concrete invocation, if and when durable run persistence is implemented. An Optimization Scope is an immutable value attached to one run; it is not a separate entity or permanent property of a Website.

Each Website-scoped run belongs to exactly one Workspace and targets exactly that Workspace's active canonical Website. A Workspace may validly have no Website before the user connects one through My Brand; Website-scoped runs cannot be accepted until that connection exists. Supported scope forms remain:

- `whole_website`: targets the canonical Website; caller-supplied Page IDs are not accepted as a substitute for the Website target.
- `single_page`: targets exactly one existing Page belonging to the run's Website and Workspace.
- `selected_pages`: targets an explicit, normalized set of existing Pages, all belonging to the same Website and Workspace. A one-Page set normalizes to `single_page`.

The server resolves the Workspace and Website from trusted context. A raw URL is not a Page identity. A scope is immutable once a run is accepted/queued; changing the target creates a new run. Retries of the same accepted invocation remain attempts of that run.

Brand-only intelligence remains Brand/Workspace-scoped and must not receive a fabricated Page or Website target merely to fit a Website-scoped run. It is still subject to the same strict Workspace data boundary.

## 6. Current repository facts and Stage 3 gaps

The following were re-verified against `main@54cafdc7813b2581130764e9c739091e1cd1923e`:

1. No Project domain model or Project-named path exists under `src/`, `database/`, or `tests/`. `database/schema/index.ts` contains no Project definition or reference.
2. `organizations` is the current Workspace/tenant root. `organization_members` links users to Workspaces.
3. `brands` and `websites` both carry `organization_id`; the current schema has no direct Brand-to-Website FK.
4. Migration `0020_majestic_stark_industries.sql` drops the former partial domain/organization index and creates the unconditional unique index `idx_websites_organization` on `websites(organization_id)`. The current Drizzle schema declares this index without a soft-delete predicate, so it covers active and soft-deleted Website rows. The migration also contains read-only preflight queries for existing violations, but their RLS visibility is limited as explained below; they are not a globally reliable fail-closed guard. A Workspace with zero Website rows remains valid.
5. Migration 0020 also adds the composite `pages(website_id, organization_id) → websites(id, organization_id)` foreign key and the equivalent composite ownership FK for `monitoring_configs`. These constraints are declared in the current schema and protect direct SQL writers from cross-Workspace Website references. They still require positive/negative disposable-PostgreSQL test evidence before being treated as validated operational behavior.
6. `createWorkspaceAction(name)` currently creates an `organizations` row and membership without a Website URL or Website row. This is consistent with the accepted lifecycle: signup creates the Workspace first, and Website connection occurs later through My Brand. The first Website and its required initial setup must be created atomically against that existing Workspace.


### RLS qualification for the Migration 0020 preflight

Migration `0005_force_rls.sql` enables and forces row-level security on `websites`, `pages`, and `monitoring_configs`; their tenant policies filter rows by `app.current_tenant_id`. The production migration workflow requires the dedicated Workspace migrator to have no elevated role flags, including `rolbypassrls`, and `src/core/database/migrator.ts` does not establish a tenant context. Migration 0020 neither sets `app.current_tenant_id` nor temporarily disables RLS before its read-only `EXISTS` queries. Under that supported non-`BYPASSRLS` execution identity, those preflight queries can be filtered by FORCE RLS and cannot establish that all Workspaces were checked. They must not be described as a globally visible or fail-closed preflight, and a clean preflight result is not proof that no legacy violations exist.

This visibility limitation does **not** remove the database constraints. The unconditional unique-index build on `websites(organization_id)` rejects duplicate Website rows, and creation/validation of the composite Page and monitoring foreign keys rejects cross-Workspace references. Those DDL integrity checks—not the RLS-filterable preflight queries—are the enforcement boundary. Disposable-PostgreSQL verification must seed invalid fixtures outside the migrator identity, then execute the migration using the supported non-`BYPASSRLS` role with FORCE RLS enabled and assert that the unique-index or foreign-key DDL fails. Also prove that a valid Workspace with zero Websites and valid same-Workspace references are accepted. Do not use the preflight query result as the failure oracle. Do not rewrite historical migration 0020 in this documentation-only PR; any future RLS-safe diagnostic preflight requires a separately designed, lock-aware approach and explicit approval.

These are repository/schema observations, not statements about the live operational database.

## 7. Stage 3 acceptance gates

Stage 3 is not accepted until all of the following are evidenced:

- Signup can create a valid Workspace with zero Website rows; this remains a supported state before Website connection.
- The first Website is connected later through **My Brand** and its creation plus required initial setup is atomic against the pre-existing Workspace; a failure leaves the Workspace intact.
- The unconditional unique index `idx_websites_organization` is already present in migration 0020 and the canonical schema. Verify that its DDL rejects duplicate active or soft-deleted Website rows under the supported non-`BYPASSRLS` migration identity in disposable PostgreSQL. Migration 0020's read-only preflight queries exist but are not globally fail-closed under FORCE RLS; follow the RLS qualification above and do not treat their result as the test oracle. Do not create a duplicate migration.
- Brand-to-Website association semantics are explicitly resolved and enforced consistently; documentation does not overstate the current schema.
- The composite Page→Website and monitoring_configs→Website foreign keys from migration 0020 are present in the canonical schema; verify valid inserts and cross-Workspace rejection in disposable PostgreSQL tests.
- Page ownership cannot be reassigned across Websites or Workspaces through repository, API, worker, or direct SQL paths.
- Repository/API updates and direct PostgreSQL updates both reject changes to `domain` and `normalized_url`; permitted non-domain metadata updates remain valid.
- A soft-deleted Website is restored by reviving the same row for the owning Workspace, preserving its identity and immutable URL fields; cross-Workspace restore is rejected and independent Page deletions are not implicitly undone.
- User-facing Website deletion remains unavailable until that restore operation is implemented.
- Tenant ownership inventory, RLS policies, background jobs, caches, evidence, and downstream records are verified against the Workspace boundary.
- Positive and negative disposable-PostgreSQL tests prove that the migration-0020 unique-index DDL rejects duplicate Website rows and composite-FK DDL rejects cross-Workspace Page/monitoring references when run with the supported non-`BYPASSRLS` migration role and FORCE RLS. The read-only preflight queries are not a reliable all-tenant failure oracle. The same disposable suite verifies the valid zero-Website Workspace case, the new immutability guard, and tenant-scoped Restore behavior. Tests must not silently pass with zero discovered tests.
- Scope contracts validate the Website and Page targets described above. No Project identifier or Project abstraction is introduced.

Any required schema change must be preceded by a read-only data inventory and disposable-database rehearsal. Production or operational database migrations, backfills, and DDL/DML require a separate explicit authorization. This documentation update does not authorize them.

## 8. Stage 4 dependency

Stage 4 may complete planning and non-mutating design preparation against this contract. Its implementation Gate remains blocked until Stage 3 acceptance evidence is recorded. Stage 4 must not create a Project selector, Project quota, Project purchase scope, or multi-Website Workspace flow.
