# ODCP Document Acquisition

**Phase:** DOC-314 P1.2 — Safe document acquisition  
**Execution mode:** Manual-only, read-only, ephemeral  
**Status:** Implemented on the P1.2 branch; verification is recorded in the task report.

## 1. Purpose and phase boundary

This module acquires only the documents explicitly registered in `docs/architecture/ODCP_SOURCE_CATALOG.json`. It provides bounded, version-bound text to later ODCP phases. It does not parse document structure, extract requirements, normalize languages, build provenance graphs, detect changes, or generate ingestion reports. Those remain separate phases under DOC-314.

The acquisition API is `acquireDocuments()` in `scripts/odcp/document-acquisition.mjs`. It returns document bodies in memory only. It does not write document bodies to disk, print them, log them, call external providers, or alter application behavior.

## 2. Source authority and version binding

### Repository documents

- The catalog is read from the committed Git tree at `HEAD`, not from a potentially modified working-tree file.
- The catalog is validated by the existing source-catalog validator.
- The catalog's pinned source commit must be an ancestor of the acquisition checkout.
- Each repository document is resolved by its exact catalogued path at its pinned commit.
- The resolved Git blob SHA must match the catalogued blob SHA.
- Only regular Git blob modes are accepted. Symbolic links, submodules, trees, missing entries, and mismatched blobs fail closed.
- The content is read with Git object plumbing. The working-tree copy is never opened.

### Stele documents

Stele documents are accepted only as explicit caller-supplied snapshots containing the catalogued document ID, node version, canonical source location, and text body. The document ID, version, and location must match the catalog.

This is a metadata match, not cryptographic proof of the Stele body. The caller must obtain the snapshot through an authorized read path and preserve its source/version details. The acquisition module does not call Stele, access the network, synchronize records, or infer content from a URL.

## 3. Supported formats and encoding

- Repository files: UTF-8 Markdown (`.md`) and JSON (`.json`) only.
- Stele snapshots: UTF-8 Markdown text.
- A leading UTF-8 BOM is accepted and removed.
- Malformed UTF-8, unpaired Unicode surrogates, and NUL characters are rejected.
- Line endings and all other source text are preserved.
- JSON and Markdown are not parsed in P1.2. Embedded scripts, code fences, commands, and macro-like text remain inert data.

No archive, office-document, executable, or binary format is unpacked or interpreted.

## 4. Resource limits

| Limit | Maximum |
|---|---:|
| Catalogued sources per acquisition | 50 |
| Individual document | 2 MiB |
| Total acquired document bodies | 50 MiB |
| Committed source catalog | 2 MiB |

The limits are enforced before returning a result. The module fails closed rather than returning a silently truncated or partially acquired bundle.

## 5. Path and execution safety

Repository paths must be safe repository-relative POSIX paths. Absolute paths, traversal segments, empty segments, backslashes, and control characters are rejected before Git tree lookup. Git pathspecs are treated literally.

Acquisition Git reads disable replacement-object resolution through `GIT_NO_REPLACE_OBJECTS` and use Git's documented `--no-lazy-fetch` global option on Git 2.45 or newer. The standalone source-catalog validator also disables replacement-object resolution so commit, tree, and blob identity checks use the original objects. On older Git versions, the module checks Git's effective configuration (including `include` and `includeIf` files) for `extensions.partialclone`, `remote.*.promisor`, and the presence of any `remote.*.partialclonefilter` key, including explicitly empty values, before each Git invocation. A detected promisor/partial-clone configuration is rejected before object acquisition; full clones remain supported.

Only fixed Git read commands are invoked through argument arrays without a shell. Acquired content is never passed to a shell, imported, evaluated, executed, or unpacked. No content-dependent command is constructed.

## 6. Privacy and exclusions

The source catalog is the allowlist. A caller cannot request an unregistered source by supplying its path or ID. The three internal-only investor drafts remain explicitly excluded:

- `12-financials-funding.md`
- `13-funding-request-calculation.md`
- `14-investment-and-funding-request.md`

The module requires these exclusions to remain present in the catalog and rejects any attempt to catalogue them. It does not emit source bodies in errors, logs, reports, or generated artifacts. Returned bodies are in-memory values for the next approved phase only.

## 7. Failure behavior and limitations

Any invalid catalog, unsupported source, missing or mismatched snapshot, unsafe path, symlink, unsupported format, malformed encoding, or resource-limit violation aborts the acquisition with an error. No partial bundle is returned.

For Stele snapshots, the module can validate only the caller-provided identity/version/location metadata. It cannot independently authenticate the body or prove that the caller fetched that version from Stele. This limitation is represented in the result as `versionCheck: metadata-match-only`.

## 8. Verification boundary

The focused Node tests exercise pinned Git acquisition, working-tree tampering, explicit Stele snapshots, version mismatch, symlink rejection, traversal, unsupported formats, encoding failures, internal-only exclusions, inert content, source-count limits, per-document limits, and aggregate limits.

A successful test run verifies the tested local Git fixtures. It does not establish a live Stele integration or production behavior. No automatic synchronization, PR creation, merge, deployment, or external side effect is part of P1.2.
