# PR #191 review findings remediation

Status: SUCCESS for the code and documentation changes; database-backed checks NOT RUN.

## Findings and changes

| Finding | Result |
| --- | --- |
| Website upsert targets the dropped `(organization_id, domain)` index | Already resolved on the PR head: `WebsiteRepository.save` uses `ON CONFLICT (organization_id)`, only updates a live row with the same domain, and the dashboard actions no longer create websites. No change. |
| Citation failure aborts the shared execution transaction | `PromptIntelligenceService.executePrompt` runs citation discovery through `TenantContextManager.runWithTenantContext(..., { requireNewSavepoint: true })` when a tenant transaction is active. A failed citation statement rolls back to the savepoint, so the execution and position writes can still commit. |
| Simulated responses persisted as citation evidence | `MockAIVisibilityProvider` results carry `simulated: true`. Executions record the provider, model and version that actually answered, including Google requests that fall back to the simulator. `saveExecution` now updates those columns on conflict. Citation discovery is skipped for simulated responses. |
| Custom preflight in a generated migration | `AGENTS.md` §13 and `docs/REPOSITORY_CONTEXT.md` §5.1 now define a bounded "Workspace Migration Preflight Exception": read-only checks, `LOCK TABLE`, and temporary RLS disabling restored before the generated DDL; the generated DDL, snapshot and journal stay unchanged. |
| `findExecutionsByPromptId` memory fallback | Removed; the list read now returns only database rows, matching `findExecutionById`. |

## Verification

- PASS: `pnpm exec vitest run --project unit tests/unit/features/ai-intelligence` (78 tests). New tests cover recording the simulated provider and skipping discovery, releasing the savepoint on success, and rolling back to the savepoint on a discovery failure.
- PASS: `pnpm exec tsc --noEmit`.
- PASS: `eslint` on the changed source and test files (warnings only, all present before this change).
- `pnpm exec vitest run --project unit`: 1050 passed and 19 failed. All 19 failures are in `tests/unit/scripts/database/verify-rls-migrations.test.ts`, which fails the same way without these changes because the test environment cannot open the `tsx` IPC pipe.
- NOT RUN: database-backed tests (`test:db`, `test:isolation`), because no PostgreSQL instance was available. The savepoint behavior against a real aborted transaction was checked only with a mocked client.

## Known limitations

- `saveExecution` and other repository writes in the same service still catch their own database errors without recovering the transaction. That is outside these findings.
