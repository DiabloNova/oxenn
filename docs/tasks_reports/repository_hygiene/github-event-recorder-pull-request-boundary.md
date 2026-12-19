# Automated Remediation Recorder Pull Request Boundary

## Status

Corrective implementation is committed on chore/repository-change-control-pr-workflow-2026-12-10. The latest fully validated executable-code head is 44aa58b3cd377e55655a6cf3246643d1101c2362; PR #208 is open, mergeable, and has not been merged. The PR branch was synchronized with current main using a two-parent merge commit and a fast-forward branch update; no force-push or merge into main occurred.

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

No dependency, lockfile, database, application feature, PR #200, or main changes are authorized by the recorder-boundary task itself. The Vite 8.3.7 change in package.json and pnpm-lock.yaml is a separate, owner-authorized Critical security remediation; it is not part of the recorder implementation scope.

## Implementation

- The recorder derives a deterministic branch suffix from the event IDs and creates `automation/remediation-events-<hash>` from the recorded `main` SHA.
- The recorder commits only to that branch with a single recorded-base parent and a non-force ref update.
- A dedicated verifier re-fetches the candidate and parent commits, reads complete recursive trees, requires the changed path set to match the exact expected files, and re-fetches each blob to compare Git SHA and UTF-8 bytes.
- The recorder opens or reuses the matching pull request; it never merges or closes a pull request automatically.
- A temporary atomic publication-lock tag serializes the short commit-and-PR publication window. The lock is released after the attempt; if a run is forcibly terminated before cleanup, the next run fails closed until the stale lock is inspected and cleared by an operator.
- Before publishing, the recorder checks every open recorder-owned PR's changed paths and refuses any overlapping file set. The failed event workflow must be re-run after the conflicting PR is merged or closed; it does not create a second conflicting PR.
- The recorder re-fetches main immediately before publication and refuses to publish from a stale base if main advanced during preparation. If an existing event branch is based on an older main, it compares main's changed paths against the event's expected evidence paths and fails closed on overlap; incomplete comparisons (including GitHub's 300-file limit) are rejected.
- pull_request_target records use the event payload's PR snapshot. On retries, the recorder restores the original persisted event record from the existing evidence branch after validating its stable event identity, repository, schema, timestamp, PR number, workflow-run ID, and required fields. This prevents later edits to PR finding markers from changing the expected bytes for an already-published commit.
- The privileged recorder Job now runs for PR-close events or same-repository CI push runs on main only; CI runs for PRs/Forks and recorder workflow_dispatch runs do not enter the Job with write permissions.
- actions/checkout and actions/github-script are pinned to verified full commit SHAs. The dedicated actions: write dispatch Job remains separate from the content/PR writer.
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
- Regression coverage includes reusing the original event-time snapshot after mutable PR finding markers change and refusing a stale event PR when main has changed the same monthly evidence shard.
- Full PR-triggered CI run 50452579434 passed on synchronized PR head 44aa58b3cd377e55655a6cf3246643d1101c2362: Build and Test, Unit Tests, and Isolation Suite all succeeded. The run includes frozen-lockfile installation, typecheck, lint, audit gate, migrations, build, and generated-file checks.
- On the same code line, the unit/UI/database-guard suite reported 1,142 unit tests, 82 UI tests, and 6 database-guard tests passing (one TODO); the isolation suite reported 725 assertions across 57 tenant tables.
- The merged lockfile was regenerated from the latest main lockfile plus the exact Vite 8.3.7 dependency, using pnpm 10.30.3. Frozen offline lockfile validation passed after regeneration.
- Both Vercel deployments and Vercel Preview Comments passed on the synchronized PR head.
- HeyDeer did not perform another automatic review because the repository is configured for one automatic review per PR; its event-snapshot finding was answered with implementation details and the thread was resolved. Cubic reported exhausted monthly quota, DeepSource skipped analysis due to quota, and Gitar returned no new result. These are review-tool limitations, not passing results.
- Repository Actions settings were read successfully: default GITHUB_TOKEN workflow permissions are read, and can_approve_pull_request_reviews is false. GitHub's REST API field documents the approval capability but does not separately expose the create-PR toggle. The Actions UI has a combined Allow GitHub Actions to create and approve pull requests setting, but its exact current state remains unverified. The recorder's GITHUB_TOKEN PR-creation path is therefore not considered end-to-end verified.
- The active repository ruleset main_rules targets ~ALL, requires PRs but zero approvals, has no required status checks, does not require conversation resolution, and lists multiple repository roles/integrations as always-bypass actors. The classic branch-protection endpoint returned 404; this ruleset is the active policy. No repository settings were changed.

## Remaining limitations

**Automated PR creation remains an unverified configuration dependency.** The repository API reports default workflow permissions read and approval capability false, but the REST API does not separately expose whether GITHUB_TOKEN may create PRs. The GitHub Actions UI's combined create/approve option must be checked in Settings → Actions → General → Workflow permissions. I did not change it. If it is disabled, the least-privilege alternative is a dedicated GitHub App token limited to this repository with only contents: write and pull-requests: write; its installation and private-key secret would need to be configured.

**Branch governance is weaker than the repository's written policy.** The active main_rules ruleset has no required CI checks and no required human approval, and several integrations/roles can bypass it. Recommended next step: scope the ruleset to main, require at least one approval and conversation resolution, require the GitHub Actions checks Build and Test, Unit Tests, and Isolation Suite, and reduce bypass actors to a deliberately small break-glass set. These repository-wide settings were not changed because they can affect every PR and automation.

The recorder code and lockfile changes passed the full PR-triggered CI on the synchronized head. PR #208 remains open and unmerged; no automatic merge is permitted.