---
visibility: internal
---

# ODCP Repository Understanding & Dependency Impact

**Version:** 0.1.0  
**Status:** Initial deterministic implementation in PR #240  
**Execution mode:** Read-only / manual-only

## Purpose

The Repository Understanding Engine converts the existing commit-bound repository inventory into a bounded static module graph. The Dependency & Impact Analysis stage uses reverse edges in that graph to identify source modules that import a changed module, directly or transitively.

This is a structural evidence collector. It does not decide whether code is correct, whether a route is reachable, or whether a listed dependent will necessarily exhibit a behavioral regression.

## Why this implementation fits Oxenn

The current repository is a TypeScript/Next.js application with:
- App Router UI and API route modules;
- shared libraries and platform-core modules;
- product-feature modules;
- service and repository boundaries;
- provider adapters and background-job declarations;
- Drizzle schema and migration assets;
- unit, UI, database, and isolation tests;
- project-level TypeScript, Next.js, Vitest, Drizzle, ESLint, pnpm, and GitHub Actions configuration.

The implementation reuses the installed TypeScript compiler API and the existing \`tsconfig.json\` (\`moduleResolution: bundler\`, \`allowJs\`, and the \`@/*\` alias). It adds no dependency, database, service, agent framework, runtime integration, or mutation capability.

## Inputs and revision safety

The command consumes the JSON artifact produced by \`repository-inventory.mjs\`. It refuses to analyze an inventory unless:
- the inventory schema version is supported;
- the source snapshot SHA and checked-out SHA both exactly match the requested source head;
- the analyzer revision SHA is valid and recorded; the evidence manifest identifies the analyzer trust mode;
- the inventory is commit-bound to the exact scanned tree;
- the inventory is not truncated;
- file and skipped-entry counts are internally consistent;
- the inventory explicitly declares metadata-only/static-analysis scope.

The report records the inventory hash, TypeScript configuration hash, package manifest hash, source snapshot, analyzer implementation revision, tested CI commit, and optional base commit. Before parsing each source file, the engine recomputes its SHA-256 and byte length and rejects any mismatch with the inventory snapshot. It also verifies that `package.json` and `tsconfig.json` match their inventory hashes before using their contents; a mismatch leaves the analysis incomplete. Source bodies are read locally for AST parsing but are never copied into the report or artifact.

## Graph model

### Nodes

Each node represents one inspected JavaScript or TypeScript source file and records only:
- repository-relative path;
- inventory category;
- byte size;
- SHA-256 from the matching inventory snapshot.

The engine does not scan \`node_modules\`, generated build directories, symlink targets, files excluded by the inventory, or source files that exceeded the inventory inspection limit.

### Edges

The TypeScript AST identifies:
- static imports and type-only imports;
- re-exports and type-only re-exports;
- TypeScript import-equals references;
- import type references;
- literal dynamic imports;
- literal \`require()\` calls.

Each edge records the importer, module specifier, source line, reference kind, resolution state, and external package declaration metadata when applicable.

Resolution states:
- \`LOCAL\`: resolved to an inventoried repository file;
- \`LOCAL_NOT_IN_INVENTORY\`: TypeScript resolved a repository-local target not present in the inventory;
- \`EXTERNAL_PACKAGE\`: resolved to an external package;
- \`NODE_BUILTIN\`: resolved to a Node.js built-in module;
- \`UNRESOLVED_LOCAL\`: a relative, alias, or package-import reference could not be resolved;
- \`UNRESOLVED_EXTERNAL\`: a bare external package reference could not be resolved;
- \`NON_LITERAL\`: dynamic import or require expression is not a static string.

A package declared in \`dependencies\`, \`devDependencies\`, \`optionalDependencies\`, or \`peerDependencies\` is classified by that declaration. An unresolved package is not silently considered installed or healthy.

## Dependency impact

The engine constructs reverse adjacency from local module edges. Given a changed-file set, it walks from each changed path to the files that import it:
- direct dependents have depth 1;
- transitive dependents have depth 2 or greater;
- cycles are guarded by a visited set;
- a dependent reached through multiple paths is reported once at its shortest discovered depth.

For pull requests and pushes, the CLI derives the change set from NUL-delimited \`git diff --name-status -z --find-renames BASE...HEAD\` output, preserving unusual path names and both sides of renames/copies. The ODCP evidence job supplies the event base SHA and source head SHA while keeping the tested CI commit separate. If the comparison cannot be established, the report records \`DIFF_UNAVAILABLE\`; it does not claim that no files changed.

Project-wide configuration changes (including package manifests/lockfiles, TypeScript, Next.js, Vitest, ESLint, Drizzle configuration, and GitHub Actions workflows) are identified separately as \`PROJECT_CONFIGURATION_CHANGE\`. This is a broad impact signal, not an invented list of every affected source file.

## Completeness and interpretation

Report status:
- \`COMPLETE\`: bounded static graph and change evidence were collected without detected gaps in the declared scope;
- \`PARTIAL\`: the graph exists but has unresolved module references, non-literal loads, or no revision-bound change set;
- \`INCOMPLETE\`: required project configuration or package metadata is unavailable/invalid, source files could not be inspected/read/parsed, the analysis limit was reached, or the Git comparison failed.

These statuses describe analysis coverage, not application health.

Findings are diagnostic signals. In particular:
- unresolved local imports may indicate a broken path, unsupported resolution rule, generated source, or missing inventory entry; they require review;
- unresolved external imports may reflect an absent installation, optional dependency, package export condition, or resolver mismatch;
- non-literal dynamic imports cannot be mapped to a safe finite target set;
- an impacted dependent is a static import relationship, not proof that its runtime behavior changed.

## Explicit non-goals and known limitations

This first slice does not infer:
- function-level call graphs or symbol-level use/definition relationships;
- runtime reachability, control flow, data flow, or execution order;
- dependency injection, reflection, framework conventions, generated runtime wiring, or string-based registries;
- database foreign-key/Drizzle relation dependencies or SQL query-to-table relationships;
- API request/response contracts, event payload contracts, queue producers/consumers, or business capability relationships;
- behavioral impact, security correctness, tenant isolation, performance, or production readiness.

A later, separately scoped stage may add domain-specific relationship extractors for Drizzle schemas/migrations, Next.js route-to-service relationships, Inngest event/function contracts, and test-to-capability traceability. Those extractors must produce separately typed evidence and must not be conflated with module imports.

## Bounds and security

- Maximum inspected source nodes: 20,000.
- Maximum extracted edges: 200,000.
- Diagnostic arrays are capped.
- Source code is parsed, never executed.
- No shell command is constructed from repository text. Git diff uses an argument array and explicit revision identifiers.
- The report contains paths, hashes, module specifiers, package metadata, and diagnostics, but not source bodies or environment values.
- The engine is read-only and does not write to the repository, modify tasks, create branches, approve PRs, merge, deploy, or access production.

## Local usage

After generating the repository inventory:

\`\`\`sh
node scripts/odcp/repository-understanding.mjs \\
  --inventory ./repository-inventory.json \\
  --output ./repository-understanding.json \\
  --head-sha <40-character-source-head-sha> \\
  --base-sha <40-character-base-sha> \\
  --root <source-snapshot-directory>
\`\`\`

The command writes a machine-readable report. The JSON Schema is \`ODCP_REPOSITORY_UNDERSTANDING.schema.json\`.
