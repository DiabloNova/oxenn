# PR #174 — cross-spawn audit-gate remediation

**Date:** 2026-12-01
**Branch:** `fix/stage3-workspace-website-gate-2026-11-30`
**Status:** INCOMPLETE — the dependency audit blocker is resolved in this slice; the wider Stage 3 database-ownership gate remains pending its required approval and disposable-PostgreSQL evidence.

## Invariant

Every resolved `cross-spawn` 7.x dependency in the repository must use a release containing the Windows batch-file argument-parsing fixes, and the dependency audit gate must fail on fixed critical/high advisories rather than accept a vulnerable lockfile.

## Implementation

- Added a pnpm override scoped to `cross-spawn@7` (`^7.1.0`), avoiding a broad override across unrelated major versions.
- Regenerated the lockfile with the repository-pinned pnpm 10.30.3. The selected resolution is `cross-spawn@7.1.2`; the lockfile updates both production and development dependency paths.
- No application source, registration behavior, database schema, migration, snapshot, journal, or CI configuration was changed.

## Verification

- `pnpm install --lockfile-only --ignore-scripts --no-frozen-lockfile`: PASS; lockfile resolution completed with pnpm 10.30.3.
- `pnpm why cross-spawn`: PASS; all resolved paths converge on `7.1.2`, including the Inngest production path and ESLint development path.
- `pnpm run audit:gate`: PASS; no critical/high fixed advisory remains. Five moderate advisories are reported as non-blocking warnings.
- `pnpm run test:audit-gate`: PASS; 15 tests passed, 0 failed.
- `git diff --check`: PASS.
- Full `pnpm install --frozen-lockfile` was attempted twice but the constrained execution environment killed the installer while materializing dependencies (OS process termination); therefore a complete install is **NOT VERIFIED**. Typecheck, lint, full unit tests, and build were **NOT RUN**.

## Scope review and remaining gates

- `createWorkspaceAction` has no production call site in the inspected TypeScript tree; the only non-definition call is the phase-0 probe. Its current `(name, websiteUrl)` signature is therefore not missing a production caller migration.
- Registration intentionally creates a Workspace without a Website URL. The current domain plan explicitly allows multiple Websites per Workspace and treats Website as the Project identity; creating a synthetic Website during registration would invent a domain and contradict that contract. No registration change was made.
- The confirmed database gap remains: Page→Website ownership is checked in application queries but not enforced by a composite PostgreSQL FK. The correct planned design is a Website `(id, organization_id)` key, a Page `(id, organization_id, website_id)` key, and a Page→Website FK `(website_id, organization_id)`. Do **not** impose one Website per Workspace.
- Repository task documents require separate authorization for the exact schema migration and a disposable PostgreSQL rehearsal. No such database environment is available in this execution context. No schema/migration generation, database connection, live/staging operation, or DB test was performed.

## Negative-path / safety evidence

- The audit gate's existing fail-closed regression suite passed all 15 tests, including unknown patch status and patched-version handling.
- The lockfile shows no remaining `cross-spawn@7.0.6` resolution; both dependency paths resolve to `7.1.2`.
- No branch was created; no change was made to `main`; no merge, deployment, or database operation was performed.

## Known limitations

The PR is not ready for final acceptance until the complete frozen install and changed-area CI checks pass, and the Website/Page composite ownership migration is separately authorized, generated through Drizzle, and verified with positive/negative tests on disposable PostgreSQL.
