# ODCP P1.2 — Safe Document Acquisition

**Date:** 2026-12-29  
**Stele task:** TASK-333  
**Roadmap:** DOC-314 v1.0, P1.2  
**Repository:** DiabloNova/oxenn  
**Branch:** feat/odcp-p1-2-safe-document-acquisition-2026-12-29  
**Base:** main at 5fb743efb3e6ded4eafcc6d14ad4558102414c8e  

## Status

**INCOMPLETE — OWNER REVIEW PENDING**

The implementation and automated verification are complete on the task branch. The full GitHub Actions CI workflow passed on implementation commit `c62410430511e66f6d873321d9605d3fd6368eab` (CI run 52548091127). TASK-333 remains in progress pending owner review of the documented metadata-only Stele snapshot authenticity boundary. No merge or task closure has been performed.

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
- Git path lookups use literal pathspecs. Acquisition Git reads disable replacement refs through `GIT_NO_REPLACE_OBJECTS` and use the documented `--no-lazy-fetch` option on Git 2.45 or newer; the standalone source-catalog validator disables replacement refs. On older Git versions, the current checkout's effective Git configuration (including `include` and `includeIf` files) is rechecked before each Git invocation for `extensions.partialclone`, `remote.*.promisor`, and the presence of any `remote.*.partialclonefilter` key (including explicitly empty values); detected promisor/partial-clone configurations are rejected before object acquisition, while full clones remain supported. Unsafe paths, missing entries, mismatched blob identities, symbolic links, submodules, trees, and non-regular entries fail closed.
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
- **PASS:** 19/19 focused positive, negative, and adversarial fixture cases in an isolated Node.js v22.16.0 Git-repository harness. This historical harness used a local reconstruction of the source-catalog validator contract and is not counted as a full-repository test.
- **PASS:** `pnpm test:odcp` in GitHub Actions ODCP PR Analyzer Tests job 162582954867: **127 tests passed, 0 failed**. This includes the Blob Replacement Ref regression, partial-clone no-lazy-fetch regression, CRLF configuration regression, valid duplicate-ID case, source-catalog callback error handling, and source-catalog CLI replacement-ref regression.
- **PASS:** Product Readiness collector tests in the same job: 8 passed, 0 failed.
- **PASS:** Unit Tests job: Vitest unit, UI, and database guard suites.
- **PASS:** Build and Test job: dependency audit gate, audit-gate regression tests, Typecheck, Lint, tenant schema alignment, RLS migration coverage, repository baseline documentation, RLS documentation consistency, Drizzle migration chain, production build, Build Reference Matrix, and generated tracked-file verification (no drift).
- **PASS:** PostgreSQL isolation suites for versions 16 and 17, including the aggregate Isolation Suite gate.
- **PASS:** Product Readiness Evidence Report and ODCP Source Evidence jobs, including repository inventory, repository understanding, requirement reconciliation, and revision-bound evidence manifest generation.
- **PASS:** Database Lifecycle Audit and Database Performance Smoke workflows.
- **PASS:** CI workflow run 52548091127 on implementation commit `c62410430511e66f6d873321d9605d3fd6368eab`; final run conclusion: success. The Vercel preview and Stategraph status checks for that commit also reported success.
- **PASS:** Gitar's latest review approved the PR with all four reported findings closed. The Stele snapshot authenticity boundary remains an explicitly documented limitation, not a claim of cryptographic verification.
- No local full-repository checkout run is claimed; the verification above is from GitHub Actions checking out and testing the exact PR revision.

## Git and publication boundary

- Branch was created from main SHA 5fb743efb3e6ded4eafcc6d14ad4558102414c8e.
- Initial implementation commit: 6593b66a8a4a1a61f0ecf2b3d6566df19a905fbc, with the exact main SHA as its sole parent.
- Follow-up test-hardening commit: b164ef9d48f6437b746565f0836d22cbd1ac46fb.
- Provenance, test, CI, and generated-documentation hardening commit: 916634205a067c13c69ce969e7b8d52bd5db0253.
- Documented lazy-fetch control correction commit: c62410430511e66f6d873321d9605d3fd6368eab.
- The verified implementation revision is c62410430511e66f6d873321d9605d3fd6368eab. The branch remains the existing PR #250 branch; no additional branch was created.
- Subsequent commits changed only the code, tests, CI workflow, architecture/task documentation, and generated docs index listed above.
- PR #250 remains open and unmerged. No production deployment or task closure was performed.

## Remaining work

1. Owner review and acceptance of the metadata-only Stele snapshot limitation. The current P1.2 contract verifies the caller-supplied snapshot's ID, version, and canonical location but does not cryptographically authenticate the body or prove it was fetched from Stele.
2. If stronger Stele body authenticity is required, define a separate trusted-fetch or signed-snapshot contract before expanding P1.2; do not imply that metadata matching authenticates content.
3. Keep TASK-333 in progress until the owner accepts the documented trust boundary; then close it through the established task workflow.
