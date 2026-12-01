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

## Workspace–Website cardinality contract (follow-up gap)

The partial unique index described above is only a same-domain uniqueness rule for non-deleted rows. It does **not** enforce the product contract that each Workspace may have at most one Website identity: it permits multiple different active Websites for one Workspace and permits another Website row after the existing one is soft-deleted. The intended cardinality is 0..1, not mandatory 1:1; a Workspace with no Website is valid until the user connects one through the My Brand flow. The index must not be treated as proof of Workspace-level at-most-one cardinality.

The target lifecycle contract is **zero or one Website per Workspace**. A Workspace is created during registration and may validly remain without a Website until the user completes registration and email verification, enters the dashboard, completes Workspace information, and first connects the Website through **My Brand**. Once created, the Website row continues to occupy its unique slot after soft delete; a second/replacement Website is forbidden, and both `domain` and `normalized_url` are immutable after creation. PostgreSQL must reject direct SQL changes to either field unconditionally, while repository/API paths must reject the same attempts. The current schema declaration does not enforce those rules. They require a separately authorized migration and narrowly scoped repository/API enforcement, with preflight for existing Workspaces that have multiple Website rows (including soft-deleted rows); zero Website rows are valid and must not be treated as anomalies.

The lifecycle must also remain recoverable: soft delete is reversible only by restoring the **same Website row** for the same Workspace. Restore must be explicit, authorized, Workspace-scoped and idempotent; it preserves the Website ID, Workspace ID, `domain`, and `normalized_url`, does not release the unique slot, and must not automatically restore independently soft-deleted Pages. Until the restore path is implemented, a delete action that could permanently strand the Workspace must remain unavailable or be rejected. Restore behavior and the delete/restore interaction with Project-scoped operations require focused repository/API and integration tests. No runtime enforcement is claimed by this report.

