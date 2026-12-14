# Automated Remediation Recorder Pull Request Boundary

## Status

Implementation prepared on `chore/repository-change-control-pr-workflow-2026-12-10`. Validation is pending until the exact published commit is checked by repository CI.

## Baseline

- Repository: `DiabloNova/oxenn`
- Base branch: `main`
- Recorded base commit: `c294863761fd5d1c49e3783728f88df2a9a24f3b`
- Related PR #200: inspected and left unchanged.
- Active PR overlap check: no open PR modifies the files in this task's allowlist.

## Authorized objective

Replace the remediation event recorder's direct write to `main` with a deterministic, event-scoped branch and a reviewable pull request. Verify the actual GitHub commit, parent, complete changed-path set, and exact changed blob bytes before opening that pull request. Prevent the recorder from ingesting its own generated pull requests or CI runs.

## Exact file allowlist

- `AGENTS.md`
- `BLUEPRINT.md`
- `SKILL.md`
- `.github/workflows/remediation-event-recorder.yml`
- `scripts/git/github-commit-integrity.cjs`
- `scripts/remediation/github-event-recorder.cjs`
- `tests/unit/scripts/git/github-commit-integrity.test.ts`
- `tests/unit/scripts/remediation/github-event-recorder.test.ts`
- `docs/tasks_reports/repository_hygiene/github-event-recorder-pull-request-boundary.md`
- `src/lib/docsIndex.ts`

No dependency, lockfile, database, application feature, PR #200, or `main` changes are authorized by this task.

## Implementation

- The recorder derives a deterministic branch suffix from the event IDs and creates `automation/remediation-events-<hash>` from the recorded `main` SHA.
- The recorder commits only to that branch with a single recorded-base parent and a non-force ref update.
- A dedicated verifier re-fetches the candidate and parent commits, reads complete recursive trees, requires the changed path set to match the exact expected files, and re-fetches each blob to compare Git SHA and UTF-8 bytes.
- The recorder opens or reuses the matching pull request; it never merges automatically.
- The recorder job receives only `contents: write` and `pull-requests: write`; a separate dispatch job receives `actions: write` and `contents: read` solely to verify the commit-specific immutable CI tag and dispatch trusted `ci.yml` on that exact commit.
- The recorder ignores its own generated branch and PR events to prevent recursive PR generation.
- After opening a PR, the recorder rechecks both the PR head SHA and branch ref; it closes the PR if either differs from the independently verified commit.
- Existing governance documents are extended in place; no parallel protocol document or dependency is introduced.

## Validation

- Live source and workflow inspection: completed.
- Open pull request overlap check: completed; no target-file overlap found.
- JavaScript syntax checks for both changed CommonJS files: completed.
- Standalone integrity-verifier checks (valid commit and rejection of an unexpected changed path): completed.
- Recorder-published commit re-fetch, single-parent check, complete recursive tree diff, exact allowlist, and blob/compare/tree SHA plus UTF-8 byte verification: completed for the previously published recorder commit.
- Full unit, UI, and database-guard test suites plus the isolation suite: passed on PR head `5af9498b7617ef72ed86bf5c8692e0cc01eb75a9`.
- Typecheck, lint, schema/RLS checks, documentation checks, migration validation, build, and generated-file drift check: passed on that same PR head.
- The subsequent report-only follow-up commit is subject to the repository's normal CI and branch-protection checks.

## Remaining limitations

Do not mark this task complete until the exact published commit has passed the repository's applicable CI and the published content has been independently re-fetched and compared. No automatic merge is permitted.
