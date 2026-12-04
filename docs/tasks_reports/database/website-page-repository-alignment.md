# Website and Page Repository Alignment — Stage 3

Branch: feat/stage-3-domain-model-foundation-2026-11-23

## Changes
- Website and Page reads use PostgreSQL rows, not process-local Maps after discarding the query result.
- Website upsert targets the actual partial unique index on organization_id + domain when deleted_at IS NULL and returns the persisted row.
- Page SQL now uses canonical http_status, meta_description, canonical_url, robots_directives and the other declared pages columns. It no longer references non-existent status_code, indexability or description columns.
- Page reads join Website on both id and organization_id. Page insertion selects only a live Website owned by the same Workspace.
- Page upsert cannot move a normalized URL to another Website within the same Workspace.
- Soft delete now returns the actual database result, updates timestamps and increments version.
- The Page domain shape exposes canonical persisted crawl metadata while keeping statusCode and description compatibility aliases.

## Indexability evidence boundary
The canonical pages table has no standalone indexability column. Values are derived from persisted evidence: non-2xx HTTP status -> non_200_status; explicit noindex/none robots meta directive -> noindex; a differing canonical URL -> canonical_mismatch; otherwise -> undetermined. The table does not persist robots.txt allow/deny decisions, so blocked_by_robots cannot be represented faithfully and is rejected on save.

## Validation
- Static comparison with canonical Drizzle schema and relevant callers: PASS.
- Focused regression tests added in tests/unit/features/ai-intelligence/repositories.test.ts: NOT RUN locally.
- Initial Vercel preview builds for commit 83df6e69 exposed one TypeScript TS2345 mismatch (nullable canonicalUrl); the helper signature was corrected in commit 6c18cc1d.
- Vercel Preview deployments for both oxenn and oxenn-7338 on commit 6c18cc1d reached READY. Both Next.js production builds completed and TypeScript checks passed.
- Vitest, lint and the full unit-test suite have not been run separately in this session; no local repository checkout/terminal or connected Super runner was available.
- No database, schema, migration, snapshot or journal modified. No branch or PR created.

## Remaining Stage 3 gate
The application layer now checks same-Workspace Website/Page relationships, but direct SQL writers are not yet protected: the active schema has a single-column pages.website_id -> websites.id foreign key and does not enforce pages.organization_id = websites.organization_id. The composite database invariant requires a separately authorized, generated Drizzle migration, a clean preflight of existing data and positive/negative disposable PostgreSQL isolation tests. It is not claimed implemented here.

The PageRepository keyword/topic/entity association helpers remain outside this repair and still require independent domain/persistence reconciliation.


## Owner decision correction — Workspace and Website cardinality (2026-11-30)

The product owner has confirmed that OXENN has no Project entity and that every persisted Workspace must be connected to exactly one Website. The current `websites` partial unique index on `(organization_id, domain)` where `deleted_at IS NULL` does **not** enforce this invariant: it permits two different active domains in one Workspace and permits a replacement after a soft delete. The current `createWorkspaceAction(name)` creates an Organization and membership without a Website, so the onboarding/provisioning path must be redesigned to create the Workspace and its one Website atomically after the URL is provided. A pending user-level onboarding draft must not be treated as a completed Workspace.

The existing PageRepository same-Workspace checks remain application-level only. A composite Page→Website foreign key is still required to make same-tenant ownership database-authoritative. These are Stage 3 acceptance gaps; this note does not authorize migrations or live database changes.
