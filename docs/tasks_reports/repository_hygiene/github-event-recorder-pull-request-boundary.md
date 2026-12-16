# Automated Remediation Recorder Pull Request Boundary

## Status

Corrective implementation is committed on `chore/repository-change-control-pr-workflow-2026-12-10`. The latest validated head at the time of this report is `a2d34bfc98c5c2275e21f0145c77773df7b78741`; PR #208 remains open and has not been merged.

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
- The recorder opens or reuses the matching pull request; it never merges or closes a pull request automatically.
- A temporary atomic publication-lock tag serializes the short commit-and-PR publication window. The lock is released after the attempt; if a run is forcibly terminated before cleanup, the next run fails closed until the stale lock is inspected and cleared by an operator.
- Before publishing, the recorder checks every open recorder-owned PR's changed paths and refuses any overlapping file set. The failed event workflow must be re-run after the conflicting PR is merged or closed; it does not create a second conflicting PR.
- The recorder re-fetches `main` immediately before publication and refuses to publish from a stale base if `main` advanced during preparation.
- The recorder job receives only `contents: write` and `pull-requests: write`; a separate dispatch job receives `actions: write` and `contents: read` solely to verify the commit-specific immutable CI tag and dispatch trusted `ci.yml` on that exact commit.
- Trusted CI dispatch is filtered by the exact verified `head_sha`, paginated, serialized per SHA, and deduplicated only by a successful or still-active run. Failed, cancelled, or timed-out runs can be retried.
- The recorder ignores its own generated branch and PR events to prevent recursive PR generation.
- After opening a PR, the recorder rechecks both the PR head SHA and branch ref; on mismatch it leaves the PR open for human disposition, emits a warning, and withholds CI dispatch.
- Existing governance documents are extended in place; no parallel protocol document or dependency is introduced.

## Validation

- Live source and workflow inspection: completed.
- Open pull request overlap check: completed; no target-file overlap found.
- JavaScript syntax checks for both changed CommonJS files: completed.
- Standalone integrity-verifier checks (valid commit and rejection of an unexpected changed path): completed.
- Recorder-published commit re-fetch, single-parent check, complete recursive tree diff, exact allowlist, and blob/compare/tree SHA plus UTF-8 byte verification: completed for the previously published recorder commit.
- Regression tests were first added independently; the initial red run exposed the expected unsafe behaviors. After implementation, the complete unit, UI, and database-guard suites plus the isolation suite passed on PR head `a2d34bfc98c5c2275e21f0145c77773df7b78741`.
- Typecheck, lint, tenant schema alignment, RLS coverage, documentation consistency, migration-chain validation, production-safe build, reference-matrix generation, and generated-file drift checks all passed on that head.
- Database Performance Smoke and Database Lifecycle Audit both passed on that head.
- Vercel Preview Comments passed with zero unresolved feedback.
- GitHub Actions CI run `49815275255` completed successfully. The PR remains open; no merge was attempted.
- HeyDeer did not automatically review this revision because the repository is configured for one automatic review per PR; Cubic's revision review was still running at the time of this report. DeepSource skipped analysis because the account quota was exhausted. These are review-tool limitations, not passing results.
- The repository-level prerequisite for allowing GitHub Actions to create and approve pull requests remains unverified through the available connection; an administrator must confirm it before relying on automated PR creation.

## Remaining limitations

Repository-level prerequisite: the Actions setting **Allow GitHub Actions to create and approve pull requests** must be enabled for the recorder's `GITHUB_TOKEN` to open its evidence PR. This setting is separate from `pull-requests: write` and could not be verified through the available repository connection; a repository administrator must confirm it before relying on automated PR creation.

Do not mark this task complete until the exact published commit has passed the repository's applicable CI and the published content has been independently re-fetched and compared. No automatic merge is permitted.
