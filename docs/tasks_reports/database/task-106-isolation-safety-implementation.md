# TASK-106 — Disposable PostgreSQL Test Harness Safety Remediation

**Date:** 2026-11-29  
**Branch:** `feat/task-106-stage-3-closeout-2026-11-29`  
**Base:** `main@d55cdf453d98f38aacf041fd1de72f6fe04ec3b1`  
**Status:** IMPLEMENTED — VERIFICATION NOT RUN  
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

- `tests/isolation/disposable-database.ts`
- `tests/isolation/suite.ts`
- `.github/workflows/ci.yml`

Implemented behavior:

1. The workflow's PostgreSQL service now starts with the ordinary `postgres` database, not a pre-created fixed test database.
2. A CI step creates a marker table and inserts the exact value `github-actions-ephemeral-postgres-v1` into that job-local service.
3. The isolation suite requires `CI=true`, `GITHUB_ACTIONS=true`, a valid repository slug, numeric `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT`, and an explicit `OXENN_ISOLATION_ADMIN_DATABASE_URL`.
4. The admin URL must be PostgreSQL on `localhost:5432/postgres`, using the `postgres` role and a non-empty password. Remote hosts, other databases, alternate roles, URL query parameters and fragments are rejected.
5. Before creating the test database, the suite verifies the connected server reports `current_database() = postgres`, `current_user = postgres`, and a superuser role; it then verifies the server-side disposable marker.
6. The test database name is unique to the GitHub Actions run and attempt: `oxenn_isolation_<run_id>_<run_attempt>`.
7. If that database name already exists, the suite fails closed. It never drops, replaces, or reuses an existing database. The created database lives only inside the ephemeral service container for that job.
8. The suite sets `DATABASE_URL` and `MIGRATION_DATABASE_URL` to the generated job-local test URL only after the target has passed validation.

This removes the hard-coded database target and removes all `DROP DATABASE` behavior from the isolation suite.

## 3. Safety prerequisite 2 — an empty DB test project must fail

Changed files:

- `vitest.config.ts`
- `tests/db/disposable-database.test.ts`
- `.github/workflows/ci.yml`

Implemented behavior:

- The DB Vitest project now has `passWithNoTests: false`.
- Added six focused tests for the disposable-target configuration helper, covering unique per-run database naming, non-GitHub/local rejection, remote-host rejection, wrong database/role rejection, malformed/missing run metadata and connection configuration, and the marker constant.
- Added an explicit `pnpm test:db` CI step. The step must discover and run at least one test; an empty test project is no longer accepted as a successful result.

These six tests validate the target-selection guard; they are not substitutes for PostgreSQL integration tests. The existing `test:isolation` job remains the actual PostgreSQL/RLS integration suite.

## 4. Verification and evidence boundary

### Static source checks performed

- Confirmed the isolation suite no longer contains `DROP DATABASE`.
- Confirmed the fixed `localhost:5432/isolation_test_db` connection string is removed.
- Confirmed database creation occurs only after the GitHub Actions context, URL shape, live PostgreSQL identity, server-side marker, and nonexistence checks.
- Confirmed the DB Vitest project has `passWithNoTests: false`.
- Confirmed CI runs `pnpm test:db` and provisions its own PostgreSQL service.

### Not run / not verified

- `pnpm test:db`
- `pnpm test:isolation`
- `pnpm typecheck`
- `pnpm lint`
- GitHub Actions workflow execution on this branch
- Actual creation of a job-local test database by the modified suite

A container shell was available, but it had no repository checkout, no pnpm or Docker executable, and outbound DNS/network access could not resolve github.com when a clone was attempted. No workflow-dispatch action was available through the connected GitHub tools, and no PR was opened. Therefore the implementation is committed but runtime verification remains pending.

### Database and production safety

- No Neon connection string was retrieved.
- Neon branch inspection was read-only metadata/catalog inspection only.
- No SQL DDL/DML was executed against either Neon branch.
- No Workspace or Platform Admin database was migrated, modified, seeded, or backfilled.
- No migration file, schema, snapshot, or journal was changed.
- No deployment, PR, merge, or Production action was performed.

## 5. Required next gate

Before Gate B migration authoring or any PostgreSQL acceptance migration test:

1. Run `pnpm test:db` and verify a non-zero test count.
2. Run `pnpm test:isolation` in the GitHub Actions `isolation-suite` job and verify the job-scoped service marker, generated database name, bootstrap, migrations and isolation assertions all pass.
3. Run typecheck and lint.
4. Inspect the workflow logs to verify the target database name only; credentials must never be logged.
5. Keep all Neon branches and both databases untouched.

Until those checks pass, the safety implementation is **INCOMPLETE**, not an authorization to proceed with schema migrations.
