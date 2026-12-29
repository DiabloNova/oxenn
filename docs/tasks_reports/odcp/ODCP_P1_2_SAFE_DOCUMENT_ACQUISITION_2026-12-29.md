# ODCP P1.2 — Safe Document Acquisition

**Date:** 2026-12-29  
**Stele task:** TASK-333  
**Roadmap:** DOC-314 v1.0, P1.2  
**Repository:** DiabloNova/oxenn  
**Branch:** feat/odcp-p1-2-safe-document-acquisition-2026-12-29  
**Base:** main at 5fb743efb3e6ded4eafcc6d14ad4558102414c8e

## Status

**INCOMPLETE — VERIFICATION PENDING**

The implementation and focused tests have been prepared on the task branch. This report must be updated with observed test and CI results before the task is marked complete.

## Preconditions and dependency evidence

- P1.1 source catalog was merged through PR #249.
- The current main commit is merge commit 5fb743efb3e6ded4eafcc6d14ad4558102414c8e.
- PR #249's merge-commit checks reported success for Build and Test, Unit Tests, and ODCP PR Analyzer Tests.
- The Stele record for P1.1 remains in progress; this execution relies on the merged catalog artifact and its successful merge-commit checks, not on changing that prior task's status.
- The source catalog contains 39 entries: 32 repository documents and 7 ODCP Stele documents. Its three internal-only investor drafts are explicitly excluded.

## Invariant

Only explicitly catalogued, version-bound documents may be acquired. Acquisition must be read-only, bounded, text-only, non-executing, and ephemeral. Internal-only investor drafts and unregistered sources must remain inaccessible through this acquisition API.

## Implementation

- Repository documents are read from exact Git blobs at the catalogued commit and blob SHA. The catalog itself is read from the committed HEAD tree, not from the working tree.
- Git path lookups use literal pathspecs. Unsafe paths, missing entries, mismatched blob identities, symbolic links, submodules, trees, and non-regular entries fail closed.
- Stele documents require caller-supplied snapshots with exact catalogued document ID, node version, and canonical location. No network calls or automatic Stele synchronization are performed.
- Repository formats are limited to UTF-8 Markdown and JSON. Stele snapshots are UTF-8 Markdown. A leading UTF-8 BOM is accepted; malformed UTF-8, unpaired Unicode surrogates, and NUL characters are rejected.
- Content remains inert text. JSON and Markdown parsing, embedded code execution, macro handling, archives, and binary formats are outside P1.2.
- Limits: 50 sources, 2 MiB per document, 50 MiB total content, and 2 MiB for the committed source catalog.
- Bodies are returned in memory only. The module does not write, log, print, or commit document bodies.

**Stele limitation:** the implementation can check the caller-supplied snapshot's ID, version, and canonical location against the catalog. It cannot cryptographically authenticate the snapshot body or independently prove that it was fetched from Stele. The returned acquisition metadata labels this as a metadata-only version match.

## Files changed

- scripts/odcp/document-acquisition.mjs
- scripts/odcp/document-acquisition.test.mjs
- package.json
- docs/architecture/ODCP_DOCUMENT_ACQUISITION.md
- docs/architecture/README.md
- docs/REPOSITORY_CONTEXT.md
- docs/tasks_reports/odcp/ODCP_P1_2_SAFE_DOCUMENT_ACQUISITION_2026-12-29.md

No files are deleted. No dependencies, application runtime behavior, database objects, migrations, CI workflows, or production settings are changed.

## Tests and verification

- 18 focused Node tests are authored for pinned Git acquisition, working-tree/catalog tampering, explicit Stele snapshots, version/location mismatch, symlinks, traversal, unsupported formats, malformed UTF-8, NUL bytes, internal-only exclusions, inert content, source-count limits, per-document limits, aggregate limits, blob mismatch, and missing source paths.
- The package script test:odcp includes the new test file.
- NOT RUN at initial report creation: the focused Node tests and pnpm test:odcp.
- NOT RUN at initial report creation: branch-specific lint and typecheck.
- The checked-in CI workflow does not currently invoke pnpm test:odcp. Its ODCP PR Analyzer Tests command omits the source-catalog and document-acquisition tests. This workflow was not modified because CI configuration is outside the authorized file set.
- No claim of a passing test or branch CI is made in this report until the exact branch commit is tested.

## Git and publication boundary

The task branch was created from the exact main SHA recorded above. No PR is opened, no merge is performed, and no deployment or external integration is triggered. The final branch head, parent, changed-path allowlist, blob identities, and check results must be independently verified.

## Remaining work

1. Execute the focused Node tests in a real repository checkout.
2. Execute pnpm test:odcp and relevant lint/type checks where the environment permits.
3. Inspect the final commit and ensure its changed paths equal the authorized allowlist.
4. Update this report with exact observed results.
5. Close TASK-333 only if all required verification succeeds; otherwise retain INCOMPLETE or BLOCKED with the precise limitation.
