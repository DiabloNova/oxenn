# ODCP P1.3 — Structural Parsing Execution Report

**Roadmap:** DOC-314 / ODCP-MASTER-ROADMAP-001 v1.0  
**Execution task:** TASK-335 (remains in progress; full verification is incomplete)  
**Repository:** DiabloNova/oxenn  
**Branch:** feat/odcp-p1-3-structural-parsing-2026-12-29  
**Base:** main@5fb743efb3e6ded4eafcc6d14ad4558102414c8e  
**Implementation snapshot before this report update:** bc706fea61ff907aa11c0f8755e3b37105195e89  
**Scope:** P1.3 structural parsing only

## Implementation

Implemented a pure in-memory parser for acquired Markdown and JSON document records. The module emits ordered structural blocks, headings, nested lists, tables, JSON-pointer nodes, and typed markers with source offsets and line spans. It preserves the original source text, does not translate or normalize source content, treats code fences as inert, and fails closed on malformed structures, duplicate JSON keys, duplicate requirement definitions, conflicting source metadata, unsupported formats, invalid Unicode, NUL characters, inconsistent byte metadata, and resource-limit violations.

No dependency was added. The parser, tests, package test command, architecture contract, generated documentation index, and execution report remain within P1.3. The existing CI workflow receives only a focused change to run the repository's ODCP test command. No product/runtime/UI/API/database/schema/migration/secret/production code was changed. No source body was persisted or logged. No additional PR was opened and no merge was performed.

## Dependency boundary

P1.2 is present on PR #250 but remains unmerged. At execution start, main was verified identical to 5fb743efb3e6ded4eafcc6d14ad4558102414c8e; PR #250 head was b43a1adf4e713b6f26e0a7faca5479d38fdd501b. This branch was created from main, not from PR #250. The parser consumes the documented acquired-document record shape but does not import or duplicate P1.2 code. End-to-end acquisition integration remains deferred until P1.2 is merged and its Stele snapshot authenticity limitation is accepted.

## Verification

Focused parser tests were run in an isolated Node.js 22.16.0 scratch harness using content whose Git blob SHAs were checked against the committed parser and test files. Result: 13 passed, 0 failed, 0 skipped. The RED phase was observed before the implementation existed; the GREEN run passed after implementation. Node syntax checks also passed.

A real repository checkout was unavailable in this execution environment; the attempted read-only Git remote check could not resolve github.com. Therefore pnpm test:odcp, pnpm lint, pnpm typecheck, and the repository build were not run locally. No claim is made that those checks passed.

The repository CI workflow is configured for pushes to main and pull requests targeting main; it does not run on this feature-branch push. No GitHub Actions run was returned for the branch head. The branch's combined status currently contains Vercel deployment failures reporting a build-rate-limit upgrade URL; these are not test or lint results and are not represented as such. A pull request was not opened because this task did not authorize one.

## Repository state

At the initial implementation verification, the branch compared against main as 6 commits ahead and 0 behind. That was a historical snapshot, not the current branch relationship. At the latest remediation review, the PR head is 12 commits ahead and 29 commits behind current main, and GitHub reports the PR as not mergeable. The branch was not synchronized with main because this task was limited to the requested P1.3 fixes; no merge was performed.

## Disposition

**INCOMPLETE — implementation and isolated focused tests are present; full-checkout verification and P1.2 integration remain outstanding.** Keep TASK-335 open until repository-level verification can be performed on an authorized checkout or CI workflow.


## PR review remediation — 2026-12-30

The two confirmed structural-parser findings have been corrected within P1.3:

- Markdown requirement definitions are now detected per physical source line. A self-reference no longer creates a false duplicate definition, and duplicate definitions later in a multi-line paragraph are rejected. LF, CRLF, and CR line endings are covered.
- Markdown table definitions are now read from the exact `ID` or `Requirement ID` header column, regardless of its position. Similar but non-exact headings such as `Valid ID` are not treated as the identifier column.
- Regression tests cover self-references, later-line duplicate definitions, all supported line endings, first/middle/last table-column positions, and non-exact header rejection.
The regression tests also assert the parser's existing grouped-marker contract: one marker record per ID with separate occurrence entries.
- The CI ODCP test job now runs the repository's `pnpm run test:odcp` script so the structural parser tests are part of PR validation.
- The generated `src/lib/docsIndex.ts` index is synchronized with both P1.3 documents.

The CI workflow is configured to run `pnpm run test:odcp`, but no GitHub Actions workflow run is currently associated with the latest remediation head. Repository-level test/build verification therefore remains pending. No claim is made here that the new tests or full build have passed.
