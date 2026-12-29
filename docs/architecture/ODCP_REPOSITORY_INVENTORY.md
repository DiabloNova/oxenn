---
visibility: internal
---

# ODCP Repository Reality & Evidence Inventory

**Version:** 0.1.0  
**Status:** Initial deterministic implementation in PR #240  
**Execution policy:** Read-only, static, manual-only

## Purpose

The repository inventory establishes a reproducible snapshot of what is statically present in the Oxenn repository. It is the evidence input for later requirement reconciliation and dependency-aware planning. It does not determine whether a feature works, is secure, is connected to a live provider, or is production-ready.

## Implementation

The collector is scripts/odcp/repository-inventory.mjs. It uses only Node.js built-ins.

Run it with Node.js from a clean Git checkout:
- node scripts/odcp/repository-inventory.mjs
- node scripts/odcp/repository-inventory.mjs --output /path/to/repository-inventory.json

The CLI derives the source revision from the `--root` checkout (the current checkout by default) and the analyzer revision from the checkout containing the executing script. CI may override these identities explicitly. Both the source checkout and the checkout containing the executing analyzer must have no tracked or untracked changes; otherwise the command fails closed. The default output is JSON on stdout. The output option writes the same JSON to a file. Unknown arguments and invalid limits fail closed. A truncated scan exits with a non-zero status.

A locally generated inventory leaves `testedCommitSha` unset because running the collector is not equivalent to running the CI verification suite. It can support local static analysis, but it must not be presented as commit-matched CI evidence or used to claim a CI-backed reconciliation result.

## Inventory scope

The collector scans the repository root recursively with an explicit directory exclusion list. This includes application code, documentation, schemas, migrations, scripts, tests, workflow definitions, and root-level project configuration.
- .github/workflows/
- database/schema/, database/migrations/, database/drizzle/, and database/platform-admin/drizzle/
- drizzle/
- scripts/
- src/app/, src/components/, src/core/, src/features/, and src/lib/
- tests/

It records normalized repository-relative paths, file categories, byte sizes, SHA-256 hashes, scan status, and statically recognizable declarations for:
- Next.js Route Handler HTTP method exports, including destructured exports;
- module-level Server Action declarations;
- exported Inngest createFunction declarations;
- Drizzle table and enum declarations;
- CI workflow files, migrations, tests, services, repositories, providers/adapters, UI, platform core, and shared libraries.

The machine-readable output contract is ODCP_REPOSITORY_INVENTORY.schema.json.

## Evidence and revision binding

The version-2 inventory records distinct revision identities:
- `checkedOutCommitSha` and `sourceCommitSha`: both identify the exact source snapshot whose files were scanned and must match;
- `analyzerRevisionSha`: the exact revision from which the inventory executable was loaded; the manifest separately identifies whether this is `TRUSTED_BASE` or the one-time `PR_BRANCH_BOOTSTRAP_READ_ONLY_NO_SECRETS` mode;
- `testedCommitSha`: the exact revision exercised by the CI verification jobs (for a pull request this is GitHub's synthetic merge commit);
- `baseSha`: the comparison base, when available;
- `ref`: the source branch/ref, not the synthetic merge ref.

The workflow verifies the analyzer checkout revision, and the CLI independently verifies `git rev-parse HEAD` in the source snapshot directory. An inventory is `COMMIT_BOUND` only when the observed checkout equals the declared source snapshot and the analyzer revision is valid. Reconciliation separately verifies that the inventory's tested commit matches the CI evidence. File hashes bind individual file observations to the exact source snapshot.

## Safety and boundedness

- Source contents are never emitted in the inventory.
- The three internal-only investor financial drafts are excluded before file reads and hashing.
- Sensitive filename patterns, non-allowlisted extensions, and excluded directories are recorded in `skippedEntries` with explicit reasons; skipped-path metadata has an independent 100,000-entry default limit. Reaching the inspected-file limit does not truncate skipped-path recording, while exhausting the skipped-path metadata limit marks the inventory incomplete.
- Symlinks are never followed.
- The source and analyzer Git worktrees must be clean. Tracked modifications, staged changes, deletions, and renames are always rejected; only untracked or ignored entries under excluded directories or matching excluded sensitive-name patterns are exempt.
- Generated/dependency/build directories are excluded, including `.git`, `node_modules`, `.next`, `.vercel`, `.cache`, `.tmp`, `.temp`, `.turbo`, `build`, `coverage`, `dist`, `logs`, and `vendor`.
- Per-file, total-file, and aggregate inspected-byte limits are enforced (2 MiB per file, 50,000 files, 50 MiB inspected bytes by default); a truncated inventory exits non-zero and cannot be treated as complete.
- `summary.totalBytes` counts bytes admitted to hashing/static inspection. Oversized files retain their observed path and size in each file record but have no hash or declaration scan and do not consume the inspected-byte budget; this is reported as SKIPPED_SIZE_LIMIT.
- Binary files are hashed when within limits but are not parsed.
- The collector does not execute application code, tests, migrations, discovered scripts, network calls, or external providers.

## Interpretation rules

HASHED_AND_SCANNED means only that bounded static text inspection and hashing completed. A route declaration is not proof of authorization, persistence, response correctness, or reachability. A Server Action declaration is not proof of authentication or tenant isolation. A job declaration is not proof that a scheduler is connected or that the job ran. A schema declaration is not proof that a migration was applied to any database. A test file is not proof that a test passed. A workflow file is not proof that a workflow ran successfully.

The inventory is a navigation and provenance artifact. Verification requires separate, commit-matched test/CI/runtime evidence. UNKNOWN, SKIPPED, TRUNCATED, and missing roots must remain visible; none may be silently converted into zero or success.

## Known limits

This first collector is deliberately syntax-light and deterministic. It does not build a TypeScript AST, resolve imports, construct a call graph, infer dependency injection, inspect runtime registration, prove route reachability, validate API semantics, or map declarations to product requirements. Regex-derived declarations are static hints and must be reviewed before being promoted into stronger evidence. Those capabilities belong to later, separately tested reconciliation work.
