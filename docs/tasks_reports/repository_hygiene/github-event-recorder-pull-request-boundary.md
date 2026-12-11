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

No dependency, lockfile, database, application feature, PR #200, or `main` changes are authorized by this task.

## Implementation

- The recorder derives a deterministic branch suffix from the event IDs and creates `automation/remediation-events-<hash>` from the recorded `main` SHA.
- The recorder commits only to that branch with a single recorded-base parent and a non-force ref update.
- A dedicated verifier re-fetches the candidate and parent commits, reads complete recursive trees, requires the changed path set to match the exact expected files, and re-fetches each blob to compare Git SHA and UTF-8 bytes.
- The recorder opens or reuses the matching pull request; it never merges automatically.
- The workflow receives `pull-requests: write` for PR creation.
- The recorder ignores its own generated branch and PR events to prevent recursive PR generation.
- Existing governance documents are extended in place; no parallel protocol document or dependency is introduced.

## Validation

- Live source and workflow inspection: completed.
- Open pull request overlap check: completed; no target-file overlap found.
- Unit tests and static checks: pending.
- Exact published commit/tree/blob verification: pending.
- CI for the exact published SHA: pending.

## Remaining limitations

Do not mark this task complete until the exact published commit has passed the repository's applicable CI and the published content has been independently re-fetched and compared. No automatic merge is permitted.
