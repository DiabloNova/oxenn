# TASK-106 — Disposable PostgreSQL Test Harness Safety Remediation

**Date:** 2026-11-29  
**Branch:** `feat/task-106-stage-3-closeout-2026-11-29`  
**Base:** `main@d55cdf453d98f38aacf041fd1de72f6fe04ec3b1`  
**Status:** IMPLEMENTED — CI VERIFIED (2026-11-29)  
**Scope:** The two mandatory test-safety prerequisites recorded in the Stage 3 design review. No schema, migration, production, or Neon database changes.

## 1. Environment-independence assessment

### Verified repository/CI facts

- `.github/workflows/ci.yml` provisions a PostgreSQL service container inside the `isolation-suite` GitHub Actions job. The service is job-scoped and is not a connection to either Oxenn Neon database.
- Before this remediation, `tests/isolation/suite.ts` ignored CI configuration and hard-coded `localhost:5432/isolation_test_db`. It connected as the local `postgres` superuser and dropped that fixed database with `DROP DATABASE ... WITH (FORCE)` whenever it existed. Therefore a local invocation could destroy an unrelated local database with that name.
- The DB Vitest project included `tests/db/**/*.test.ts` but had `passWithNoTests: true`; there were no matching `tests/db` test files on the inspected baseline.
- Read-only Neon branch metadata identified project `oxenn-db-foundation` (`crimson-field-27886183`), with default branch `main` (`br-dark-butterfly-bcwoxqv1`) and a copy-on-write rehearsal branch `oxenn-workspace-kg-rehearsal-2026-11-28` (`br-young-credit-bcx1mfkd`). The rehearsal branch is derived from main and contains the Workspace and Platform Admin database names. It is not an empty disposable PostgreSQL service and is not used by this test harness.

### Conclusion

The existing GitHub Actions service is the appropriate isolated execution boundary. The previous local test command was not fail-closed and did not prove that its target was disposable. This remediation makes the destructive isolation suite require the job-local service marker and GitHub Actions context before it can create a database. Local and remote Neon URLs are rejected before any database connection is attempted.

## 2. Safety prerequisite 1 — prove and constrain the destructive test target

Changed files:

- `scripts/database/isolation-database-config.ts` (shared per-run target resolver)
- `tests/isolation/disposable-database.ts` (compatibility re-export)
- `tests/isolation/suite.ts`
- `.github/workflows/ci.yml`
- `.github/workflows/database-performance.yml`
- `.github/workflows/database-lifecycle-audit.yml`
- `.github/workflows/capture-regression-baseline.yml`
- `scripts/database/performance-metrics.ts`
- `scripts/database/performance-smoke.ts`
- `scripts/database/data-lifecycle-metrics.ts`
- `scripts/database/data-lifecycle-audit.ts`
- focused unit tests for both downstream database guards

Implemented behavior:

1. The workflow's PostgreSQL service now starts with the ordinary `postgres` database, not a pre-created fixed test database.
2. A CI step creates a marker table and inserts the exact value `github-actions-ephemeral-postgres-v1` into that job-local service.
3. The isolation suite requires `CI=true`, `GITHUB_ACTIONS=true`, a valid repository slug, numeric `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT`, and an explicit `OXENN_ISOLATION_ADMIN_DATABASE_URL`.
4. The admin URL must be PostgreSQL on `localhost:5432/postgres`, using the `postgres` role and a non-empty password. Remote hosts, other databases, alternate roles, URL query parameters and fragments are rejected.
5. Before creating the test database, the suite verifies the connected server reports `current_database() = postgres`, `current_user = postgres`, and a superuser role; it then verifies the server-side disposable marker.
6. The test database name is unique to the GitHub Actions run and attempt: `oxenn_isolation_<run_id>_<run_attempt>`.
7. If that database name already exists, the suite fails closed. It never drops, replaces, or reuses an existing database. The created database lives only inside the ephemeral service container for that job.
8. The suite sets `DATABASE_URL` and `MIGRATION_DATABASE_URL` to the generated job-local test URL only after the target has passed validation.
9. The performance, lifecycle-audit, and regression-baseline workflows now provision and mark their own job-local PostgreSQL service and pass the validated admin URL to the isolation suite. No workflow uses a pre-created fixed test database.
10. The isolation harness, performance smoke, and read-only lifecycle inventory share `scripts/database/isolation-database-config.ts` as the canonical run/attempt naming contract. The latter two reject any target URL that does not exactly match the generated current-run URL and preserve their local-host, port, role, credential, and connection-override checks.
11. The performance and lifecycle scripts derive their connection database and report metadata from the validated target URL; neither retains a hard-coded `isolation_test_db` reference.

This removes the hard-coded database target and removes all `DROP DATABASE` behavior from the isolation suite.

## 3. Safety prerequisite 2 — an empty DB test project must fail

Changed files:

- `vitest.config.ts`
- `tests/db/disposable-database.test.ts`
- `.github/workflows/ci.yml`

Implemented behavior:

- Vitest v5's `passWithNoTests` option is set to `false` at the root configuration level, where the option is supported. Invalid project-level overrides were removed; empty selected test projects now fail instead of silently passing.
- Added six focused tests for the disposable-target configuration helper, covering unique per-run database naming, non-GitHub/local rejection, remote-host rejection, wrong database/role rejection, malformed/missing run metadata and connection configuration, and the marker constant.
- Added an explicit `pnpm test:db` CI step. The step must discover and run at least one test; an empty test project is no longer accepted as a successful result.

These six tests validate the target-selection guard; they are not substitutes for PostgreSQL integration tests. The existing `test:isolation` job remains the actual PostgreSQL/RLS integration suite.

## 4. Verification and evidence boundary

### Static source checks performed

- Confirmed the isolation suite no longer contains `DROP DATABASE` and does not connect to a fixed test database.
- Confirmed all four CI workflows use a job-local PostgreSQL service, marker, and unique per-run database contract.
- Confirmed the performance and lifecycle scripts share the same target resolver and do not contain a fixed database name.
- Confirmed the root Vitest configuration sets `passWithNoTests: false`.
- Confirmed the docs index contains the three TASK-106 public report entries generated from their source documents.

### Runtime verification performed on final PR head `ecd083cef06a83434bf7c8f843ddbd5ead12f84d`

- [CI workflow #46275257164](https://github.com/DiabloNova/oxenn/actions/runs/46275257164): passed — Unit Tests, UI Tests, DB guard tests, Isolation Suite, typecheck, lint, tenant-table verification, RLS migration verification, MVP baseline/documentation checks, Drizzle migration-chain check, production build, reference-matrix generation, and generated-file drift check.
- [Database Performance Smoke #46275257091](https://github.com/DiabloNova/oxenn/actions/runs/46275257091): passed — job-local marker, isolation suite, report-only performance smoke, and artifact upload.
- [Database Lifecycle Audit #46275257167](https://github.com/DiabloNova/oxenn/actions/runs/46275257167): passed — job-local marker, isolation suite, read-only lifecycle inventory, summary, and artifact upload.
- The final CI generated-file drift check passed after the docs-index update; no generated tracked-file drift remained.

### Not executed in this PR

- The regression-baseline workflow was updated, but not dispatched: its only configured trigger is a push to `fix/audit-remediation`. Its trigger was not broadened solely to validate this PR.
- No Gate B schema-migration acceptance test or production/Neon database operation was performed; those are separate authorization gates.

### Database and production safety

- No Neon connection string was retrieved.
- Neon branch inspection was read-only metadata/catalog inspection only.
- No SQL DDL/DML was executed against either Neon branch.
- No Workspace or Platform Admin database was migrated, modified, seeded, or backfilled.
- No migration file, schema, snapshot, or journal was changed.
- No production deployment, PR merge, or Production action was performed; all code changes were committed only to this existing PR branch.

## 5. Closeout boundary

The runtime checks listed above passed on the final PR head. The TASK-106 test-safety implementation is therefore **CI VERIFIED** for the workflows that were executed.

This verification does not authorize Gate B migration authoring, schema changes, or any Neon/production database operation. Those require their own design review, explicit approval, and separate database acceptance evidence. Keep all Neon branches and both databases untouched until that separate gate is approved.
