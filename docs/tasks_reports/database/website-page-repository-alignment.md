# Website and Page Repository Alignment — Stage 3

Branch: feat/stage-3-domain-model-foundation-2026-11-23

## Current canonical correction — 2026-12-05

This report contains historical implementation observations and an earlier owner-decision section. The following is the current authoritative contract and supersedes any conflicting statements below:

- OXENN has no Project domain entity. A Workspace may own **zero or one Website**. Signup creates the Workspace independently; the user connects the Website later through My Brand.
- The first Website and its required initial setup must be atomic against the already-existing Workspace. Website setup failure must not roll back or invalidate the Workspace created during signup.
- Migration 0020 and the current Drizzle schema declare the unconditional unique index on `websites(organization_id)` and composite Page/monitoring→Website ownership foreign keys. The earlier claims below that the partial domain index and single-column Page FK remain the current schema are superseded.
- Migration 0020's read-only preflight is **not** globally fail-closed under the supported non-`BYPASSRLS` migrator: migration 0005 forces RLS, the production workflow rejects `rolbypassrls`, and the migration runner sets no tenant context. The unique-index build and composite-FK creation/validation are the actual database enforcement and reject invalid existing data. See the RLS qualification in [the canonical Workspace–Website contract](../../architecture/features/WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md#rls-qualification-for-the-migration-0020-preflight).
- The historical sections below are retained as evidence of the original implementation/review state; they are not current implementation instructions where they conflict with this correction.

## Changes
- Website and Page reads use PostgreSQL rows, not process-local Maps after discarding the query result.
- Historical state at the time this report was first written: Website upsert targeted the then-current partial unique index on organization_id + domain when deleted_at IS NULL. Migration 0020 later replaced that index with the unconditional unique index on organization_id.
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
Historical assessment at the time this report was first written: the application layer checked same-Workspace Website/Page relationships, but the schema then used a single-column pages.website_id -> websites.id foreign key. Migration 0020 subsequently replaced it with a composite pages(website_id, organization_id) -> websites(id, organization_id) foreign key. The current canonical Drizzle schema declares that constraint; positive/negative disposable-PostgreSQL verification remains required. Migration 0020's preflight SELECTs are subject to the RLS visibility limitation described above, so the composite-FK DDL failure is the appropriate integrity test.

The PageRepository keyword/topic/entity association helpers remain outside this repair and still require independent domain/persistence reconciliation.


## Historical owner decision correction — 2026-11-30 (superseded 2026-12-05)

The following records the decision as it was understood on 2026-11-30; it is retained for audit history only. Its statements that every Workspace must already have exactly one Website, that the partial `(organization_id, domain)` index is the current uniqueness mechanism, that Workspace and Website creation must be atomic together, and that the composite Page→Website FK is missing are all superseded by the current owner-approved 0..1 lifecycle and migration-0020 schema described at the top of this report.

The current Page→Website ownership invariant is declared by the composite foreign key in migration 0020 and the canonical Drizzle schema. Disposable-PostgreSQL positive/negative verification remains required; the migration's read-only preflight queries must not be treated as globally fail-closed under FORCE RLS.
