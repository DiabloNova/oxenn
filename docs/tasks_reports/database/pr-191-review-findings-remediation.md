# PR #191 review findings remediation

Status: Stages 1–4 validation performed on PR head 58c782fdce5ad5b926754c4f765863fe1cf6338f. Stage 3's PostgreSQL integration suite passed in GitHub Actions; Stage 4's source, test, database and migration checks passed. The first final no-drift guard identified two generated documentation artifacts that had not yet been refreshed; their official generator outputs are included in the Stage 4 follow-up commit.

## Findings and changes

| Finding | Result |
| --- | --- |
| Website upsert targets the dropped `(organization_id, domain)` index | Already resolved on the PR head: `WebsiteRepository.save` uses `ON CONFLICT (organization_id)`, only updates a live row with the same domain, and the dashboard actions no longer create websites. No change. |
| Citation failure aborts the shared execution transaction | `PromptIntelligenceService.executePrompt` runs citation discovery through `TenantContextManager.runWithTenantContext(..., { requireNewSavepoint: true })` when a tenant transaction is active. A failed citation statement rolls back to the savepoint, so the execution and position writes can still commit. |
| Simulated responses persisted as citation evidence | `MockAIVisibilityProvider` results carry `simulated: true`. Executions record the provider, model and version that actually answered, including Google requests that fall back to the simulator. `saveExecution` now updates those columns on conflict. Citation discovery is skipped for simulated responses. |
| Custom preflight in a generated migration | `AGENTS.md` §13 and `docs/REPOSITORY_CONTEXT.md` §5.1 define the strictly scoped transactional preflight exception. New preflights must capture and restore the actual original RLS flags. Migration `0021` is a documented historical fixed-state exception: the journal applies `0005_force_rls` first, which enables and forces RLS on `citation_occurrences`; `0021` explicitly reapplies those flags but does not dynamically capture catalog state. Its assumption is valid only if that state has not been changed out of band before `0021` runs. The generated DDL, snapshot and journal remain Drizzle-owned and unchanged. |
| `findExecutionsByPromptId` memory fallback | Removed; the list read now returns only database rows, matching `findExecutionById`. |

## Verification

- PASS: `pnpm exec vitest run --project unit tests/unit/features/ai-intelligence` (78 tests). New tests cover recording the simulated provider and skipping discovery, releasing the savepoint on success, and rolling back to the savepoint on a discovery failure.
- PASS: `pnpm exec tsc --noEmit`.
- PASS: `eslint` on the changed source and test files (warnings only, all present before this change).
- `pnpm exec vitest run --project unit`: 1050 passed and 19 failed. All 19 failures are in `tests/unit/scripts/database/verify-rls-migrations.test.ts`, which fails the same way without these changes because the test environment cannot open the `tsx` IPC pipe.
- Stage 3: added `verifyPromptExecutionSavepointIntegrity` to the disposable PostgreSQL isolation suite. It exercises the production `TenantContextManager` path using `app_runtime`, triggers a real PostgreSQL division-by-zero error inside a savepoint, verifies rollback and release recovery, checks tenant read/write isolation for executions and positions, and confirms execution/position rows survive citation failure.
- Manual PostgreSQL 17.12 probe on the isolated Neon validation branch: verified explicit `SAVEPOINT`, `ROLLBACK TO SAVEPOINT`, and `RELEASE SAVEPOINT`; a rolled-back citation write was absent while its execution and position rows remained. Both tenants could read only their own execution/position rows, and a cross-tenant execution insert was denied with SQLSTATE `42501`. All probe fixtures were deleted and checked absent afterward.
- PASS: `pnpm test:isolation` in GitHub Actions job `Isolation Suite`, using the job-local PostgreSQL service. The new `verifyPromptExecutionSavepointIntegrity` helper ran through the production `TenantContextManager` path and passed.

## Known limitations

- `saveExecution` and other repository writes in the same service still catch their own database errors without recovering the transaction. That is outside these findings.


## Stage 4 – final validation

- PASS: Unit Tests job, including `pnpm test:unit`, `pnpm test:ui`, and `pnpm test:db` (database guard tests).
- PASS: Isolation Suite with a disposable PostgreSQL service; the newly added prompt-execution Savepoint integrity test was included in this run.
- PASS: TypeScript (`pnpm typecheck`) and ESLint (`pnpm lint`).
- PASS: tenant-table schema alignment, RLS migration coverage, engineering-baseline/documentation links, RLS documentation consistency, and `drizzle-kit check --config=drizzle.config.ts`.
- PASS: preview build and Reference Matrix generation.
- Initial no-drift check identified only the expected generated-documentation updates: `src/lib/docsIndex.ts` needed the newly added PR remediation report, and `docs/database/reference-matrix.md` needed to include the new Savepoint isolation test as a consumer of the affected tenant tables. The Drizzle journal, SQL migrations, snapshots, and `src/core/database/tenant-tables.generated.ts` did not drift. Both documentation artifacts were regenerated with the repository's official scripts and are committed in the Stage 4 follow-up.
- CI run: [workflow run 47125379498](https://github.com/DiabloNova/oxenn/actions/runs/47125379498). The final generated-file guard is re-run after the follow-up commit.
