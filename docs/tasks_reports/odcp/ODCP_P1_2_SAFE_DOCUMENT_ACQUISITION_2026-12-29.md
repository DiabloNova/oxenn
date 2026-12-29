# ODCP P1.2 — Safe Document Acquisition

**Date:** 2026-12-29  
**Stele task:** TASK-333  
**Roadmap:** DOC-314 v1.0, P1.2  
**Repository:** DiabloNova/oxenn  
**Branch:** feat/odcp-p1-2-safe-document-acquisition-2026-12-29  
**Base:** main at 5fb743efb3e6ded4eafcc6d14ad4558102414c8e  

## Status

**INCOMPLETE — VERIFICATION PENDING**

The implementation is committed on the task branch and the focused behavior has passed an isolated Node.js fixture run. Full repository verification and branch CI remain outstanding. TASK-333 remains in progress.

## Preconditions and dependency evidence

- P1.1 source catalog was merged through PR #249.
- The current main base commit is merge commit 5fb743efb3e6ded4eafcc6d14ad4558102414c8e.
- PR #249's merge-commit checks reported success for Build and Test, Unit Tests, and ODCP PR Analyzer Tests.
- The Stele record for P1.1 remains in progress; this execution relies on the merged catalog artifact and its merge-commit checks, not on changing that prior task's status.
- The source catalog contains 39 entries: 32 repository documents and 7 ODCP Stele documents. Its three internal-only investor drafts are explicitly excluded.

## Invariant

Only explicitly catalogued, version-bound documents may be acquired. Acquisition must be read-only, bounded, text-only, non-executing, and ephemeral. Internal-only investor drafts and unregistered sources must remain inaccessible through this acquisition API.

## Implementation

- Repository documents are read from exact Git blobs at the catalogued commit and blob SHA. The catalog itself is read from the committed HEAD tree, not from a potentially modified working-tree file.
- The catalog is validated by the existing source-catalog validator. Its pinned source commit must be an ancestor of the acquisition checkout.
- Git path lookups use literal pathspecs. Acquisition Git reads disable replacement refs through `GIT_NO_REPLACE_OBJECTS` and use the documented `--no-lazy-fetch` option on Git 2.44 or newer; the standalone source-catalog validator disables replacement refs. Older Git versions are rejected for partial-clone acquisition while full clones remain supported. Unsafe paths, missing entries, mismatched blob identities, symbolic links, submodules, trees, and non-regular entries fail closed.
- Stele documents require caller-supplied snapshots with exact catalogued document ID, node version, and canonical location. No network calls or automatic Stele synchronization are performed.
- Repository formats are limited to UTF-8 Markdown and JSON. Stele snapshots are UTF-8 Markdown. A leading UTF-8 BOM is accepted; malformed UTF-8, unpaired Unicode surrogates, and NUL characters are rejected.
- Content remains inert text. JSON and Markdown parsing, embedded code execution, macro handling, archives, and binary formats are outside P1.2.
- Limits: 50 catalogued sources, 2 MiB per document, 50 MiB total acquired content, and 2 MiB for the committed source catalog.
- Bodies are returned in memory only. The module does not write, log, print, or commit document bodies.

**Stele limitation:** the implementation can check the caller-supplied snapshot's ID, version, and canonical location against the catalog. It cannot cryptographically authenticate the snapshot body or independently prove that the caller fetched it from Stele. The returned acquisition metadata labels this as a metadata-only version match.

## Files changed

- scripts/odcp/document-acquisition.mjs
- scripts/odcp/document-acquisition.test.mjs
- scripts/odcp/source-catalog.mjs
- scripts/odcp/source-catalog.test.mjs
- package.json
- docs/architecture/ODCP_DOCUMENT_ACQUISITION.md
- docs/architecture/README.md
- docs/REPOSITORY_CONTEXT.md
- docs/tasks_reports/odcp/ODCP_P1_2_SAFE_DOCUMENT_ACQUISITION_2026-12-29.md
- .github/workflows/ci.yml
- src/lib/docsIndex.ts

No files are deleted. No dependencies, application runtime behavior, database objects, migrations, or production settings are changed. The existing PR analyzer test step now runs the complete ODCP Node test suite.

## Tests and verification

- **PASS:** Node syntax checks for the acquisition module and focused tests in an isolated local harness.
- **PASS:** 19/19 focused positive, negative, and adversarial fixture cases in an isolated Node.js v22.16.0 Git-repository harness.
- The isolated harness used a local reconstruction of the source-catalog validator contract. It was not a full Oxenn checkout and is not equivalent to running the repository's actual test script.
- **NOT RUN:** pnpm test:odcp in a full repository checkout.
- **NOT RUN:** pnpm lint and pnpm typecheck in a full repository checkout.
- **Previous-head CI evidence:** On commit d04348747da78ec026df242a3b89fe28dec33969, Typecheck, Lint, Build, Unit Tests, both PostgreSQL isolation jobs, ODCP PR Analyzer Tests, and ODCP Source Evidence passed. Build and Test failed only at generated-file drift verification because the two new documents were absent from `src/lib/docsIndex.ts`.
- The previous CI run did not execute `scripts/odcp/document-acquisition.test.mjs`; the ODCP test step has now been changed to run `pnpm test:odcp`, which includes document acquisition and source-catalog validation tests.
- Final-head `pnpm test:odcp`, lint, typecheck, build, and generated-file consistency verification remain pending the next CI run.
- No full-checkout or branch-CI pass is claimed.

## Git and publication boundary

- Branch was created from main SHA 5fb743efb3e6ded4eafcc6d14ad4558102414c8e.
- Initial implementation commit: 6593b66a8a4a1a61f0ecf2b3d6566df19a905fbc, with the exact main SHA as its sole parent.
- Follow-up test-hardening commit: b164ef9d48f6437b746565f0836d22cbd1ac46fb.
- The branch ref was independently re-read after the report update; the live GitHub branch ref is authoritative for the final report-only commit SHA.
- The initial commit contains exactly the seven allowed paths; the follow-up commit changes only the acquisition module and its test file.
- No PR is opened, no merge is performed, and no deployment or external integration is triggered.

## Remaining work

1. Confirm the complete ODCP suite, including replacement-ref and partial-clone offline behavior, passes in CI.
2. Confirm generated documentation metadata is synchronized and the full CI workflow passes.
3. Re-inspect the final branch tree and report the exact verification results.
4. Close TASK-333 only if all required verification succeeds; otherwise retain INCOMPLETE or BLOCKED with the precise limitation.
