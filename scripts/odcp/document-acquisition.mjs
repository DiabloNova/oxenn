import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { TextDecoder } from "node:util";
import { validateSourceCatalog } from "./source-catalog.mjs";

export const DOCUMENT_ACQUISITION_LIMITS = Object.freeze({
  maxSources: 50,
  maxDocumentBytes: 2 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
});

const CATALOG_PATH = "docs/architecture/ODCP_SOURCE_CATALOG.json";
const ALLOWED_EXTENSIONS = new Set([".md", ".json"]);
const INTERNAL_ONLY_PATHS = new Set([
  "docs/investor_pitchdeck/investor_content/12-financials-funding.md",
  "docs/investor_pitchdeck/investor_content/13-funding-request-calculation.md",
  "docs/investor_pitchdeck/investor_content/14-investment-and-funding-request.md",
]);
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const SHA_RE = /^[a-f0-9]{40}$/;

function fail(message) {
  throw new Error("ODCP document acquisition: " + message);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeRepositoryPath(value) {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) return false;
  if (value.startsWith("/") || /^[A-Za-z]:/.test(value) || value.includes("\\")) return false;
  if (value.split("").some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    return false;
  }
  return value.split("/").every((part) => part.length > 0 && part !== "." && part !== "..");
}

let cachedGitVersion;
function getGitVersion(cwd) {
  if (cachedGitVersion) return cachedGitVersion;
  let output;
  try {
    output = execFileSync("git", ["--version"], {
      cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
    });
  } catch {
    fail("unable to determine the installed Git version");
  }
  const match = /\bgit version (\d+)\.(\d+)(?:\.(\d+))?/.exec(output);
  if (!match) fail("unable to parse the installed Git version");
  cachedGitVersion = { major: Number(match[1]), minor: Number(match[2]) };
  return cachedGitVersion;
}
function isPartialClone(cwd) {
  let output;
  try {
    output = execFileSync(
      "git",
      [
        "config",
        "--includes",
        "--null",
        "--get-regexp",
        "^(extensions\\.partialclone|remote\\..*\\.(promisor|partialclonefilter))$",
      ],
      { cwd, encoding: null, stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );
  } catch (error) {
    if (error?.status === 1) return false;
    fail("unable to inspect effective Git partial-clone configuration");
  }

  for (const record of output.toString("utf8").split("\0")) {
    if (!record) continue;
    const separator = record.indexOf("\n");
    if (separator < 0) fail("unable to parse effective Git partial-clone configuration");

    const key = record.slice(0, separator).toLowerCase();
    const value = record.slice(separator + 1).trim().toLowerCase();
    if (key === "extensions.partialclone" && value.length > 0) return true;
    if (/^remote\..*\.partialclonefilter$/.test(key) && value.length > 0) return true;
    if (/^remote\..*\.promisor$/.test(key) &&
        !["false", "no", "off", "0"].includes(value)) return true;
  }
  return false;
}
function ensureLazyFetchSafety(cwd) {
  const version = getGitVersion(cwd);
  const supportsNoLazyFetch = version.major > 2 || (version.major === 2 && version.minor >= 45);
  if (!supportsNoLazyFetch && isPartialClone(cwd)) {
    fail("Git 2.45 or newer is required for offline document acquisition in partial clones");
  }
  return supportsNoLazyFetch;
}
function runGit(args, cwd, maxBuffer = 1024 * 1024) {
  const supportsNoLazyFetch = ensureLazyFetchSafety(cwd);
  const gitArgs = supportsNoLazyFetch ? ["--no-lazy-fetch", ...args] : args;
  try {
    return execFileSync("git", gitArgs, {
      cwd,
      encoding: null,
      maxBuffer,
      env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
  } catch {
    fail("Git object lookup failed");
  }
}

function gitText(args, cwd) {
  return runGit(args, cwd).toString("utf8").trim();
}

function getRepositoryRoot(repositoryRoot) {
  const requestedRoot = path.resolve(repositoryRoot);
  const actualRoot = gitText(["rev-parse", "--show-toplevel"], requestedRoot);
  return path.resolve(actualRoot);
}

function resolveTreeEntry(cwd, commitSha, repositoryPath) {
  if (!SHA_RE.test(commitSha) || !isSafeRepositoryPath(repositoryPath)) {
    fail("unsafe or invalid Git tree lookup");
  }

  const output = runGit(
    ["--literal-pathspecs", "ls-tree", "-r", "-z", commitSha, "--", repositoryPath],
    cwd,
  );
  const matches = [];

  for (const record of output.toString("utf8").split("\0")) {
    if (!record) continue;
    const separator = record.indexOf("\t");
    if (separator < 0) fail("malformed Git tree entry");

    const metadata = record.slice(0, separator).split(" ");
    const entryPath = record.slice(separator + 1);
    if (entryPath !== repositoryPath) continue;
    if (metadata.length !== 3 || !SHA_RE.test(metadata[2])) fail("malformed Git tree metadata");

    matches.push({ mode: metadata[0], type: metadata[1], sha: metadata[2], path: entryPath });
  }

  if (matches.length === 0) return null;
  if (matches.length !== 1) fail("Git tree lookup was ambiguous");
  return matches[0];
}

function readBlobSize(cwd, blobSha) {
  if (!SHA_RE.test(blobSha)) fail("invalid Git blob identity");
  const value = gitText(["cat-file", "-s", blobSha], cwd);
  if (!/^(0|[1-9][0-9]*)$/.test(value)) fail("invalid Git blob size");
  const size = Number(value);
  if (!Number.isSafeInteger(size)) fail("Git blob size is outside the supported range");
  return size;
}

function readBlob(cwd, blobSha, size) {
  const bytes = runGit(["cat-file", "blob", blobSha], cwd, size + 1);
  if (bytes.length !== size) fail("Git blob size changed during acquisition");
  return bytes;
}

function decodeUtf8(bytes, sourceId) {
  let content;
  try {
    content = UTF8_DECODER.decode(bytes);
  } catch {
    fail("source " + sourceId + " is not valid UTF-8");
  }

  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  if (content.includes("\0")) fail("source " + sourceId + " contains a NUL character");
  return content;
}

function validateCatalogExclusions(catalog) {
  const excluded = new Set(
    Array.isArray(catalog.exclusions) ? catalog.exclusions.map((item) => item?.stableId) : [],
  );
  for (const internalPath of INTERNAL_ONLY_PATHS) {
    if (!excluded.has(internalPath)) fail("catalog does not explicitly exclude internal-only source material");
  }
  for (const source of catalog.sources) {
    if (source.kind === "repository_document") {
      if (INTERNAL_ONLY_PATHS.has(source.stableId)) fail("catalog includes an internal-only source");
      if (!ALLOWED_EXTENSIONS.has(path.posix.extname(source.stableId))) {
        fail("catalog contains an unsupported repository document format");
      }
    }
  }
}

function loadValidatedCatalog(cwd, headSha) {
  const entry = resolveTreeEntry(cwd, headSha, CATALOG_PATH);
  if (!entry || entry.type !== "blob" || !["100644", "100755"].includes(entry.mode)) {
    fail("the committed source catalog is missing or is not a regular file");
  }

  const size = readBlobSize(cwd, entry.sha);
  if (size > DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes) fail("source catalog exceeds the document size limit");
  const bytes = readBlob(cwd, entry.sha, size);
  const catalogText = decodeUtf8(bytes, "ODCP_SOURCE_CATALOG");
  let catalog;
  try {
    catalog = JSON.parse(catalogText);
  } catch {
    fail("committed source catalog is not valid JSON");
  }

  if (!isRecord(catalog) || !Array.isArray(catalog.sources) ||
      catalog.sources.length > DOCUMENT_ACQUISITION_LIMITS.maxSources) {
    fail("catalog exceeds the maximum source count");
  }

  const errors = validateSourceCatalog(catalog, {
    resolveBlobSha: (commitSha, repositoryPath) => {
      const sourceEntry = resolveTreeEntry(cwd, commitSha, repositoryPath);
      return sourceEntry?.sha ?? null;
    },
    resolveObjectType: (objectSha) => {
      if (!SHA_RE.test(objectSha)) return null;
      try {
        return gitText(["cat-file", "-t", objectSha], cwd);
      } catch {
        return null;
      }
    },
  });
  if (errors.length > 0) fail("source catalog validation failed: " + errors.join("; "));

  try {
    runGit(["merge-base", "--is-ancestor", catalog.repository.baseCommitSha, headSha], cwd);
  } catch {
    fail("catalog source commit is not an ancestor of the acquisition checkout");
  }

  validateCatalogExclusions(catalog);
  return catalog;
}

function normalizeSnapshot(snapshot, source) {
  if (!isRecord(snapshot)) fail("Stele snapshot must be an object");
  const keys = Object.keys(snapshot);
  const allowed = new Set(["documentId", "version", "sourceLocation", "content"]);
  if (keys.some((key) => !allowed.has(key)) || keys.length !== allowed.size) {
    fail("Stele snapshot contains unknown or missing fields");
  }
  if (snapshot.documentId !== source.stableId) fail("Stele snapshot document ID does not match the catalog");
  if (snapshot.version !== source.version.number) fail("Stele snapshot version does not match the catalog");
  if (snapshot.sourceLocation !== source.sourceLocation) {
    fail("Stele snapshot location does not match the catalog");
  }
  if (typeof snapshot.content !== "string" || !snapshot.content.isWellFormed()) {
    fail("Stele snapshot content must be well-formed Unicode text");
  }
  if (snapshot.content.includes("\0")) fail("Stele snapshot contains a NUL character");
  if (Buffer.byteLength(snapshot.content, "utf8") > DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes) {
    fail("Stele snapshot exceeds the per-document size limit");
  }
  return snapshot.content;
}

function createDocument(source, bytes, content, acquisition) {
  return {
    sourceId: source.id,
    kind: source.kind,
    stableId: source.stableId,
    sourceLocation: source.sourceLocation,
    version: { ...source.version },
    language: source.language,
    owner: source.owner,
    status: source.status,
    authorityClass: source.authorityClass,
    format: source.kind === "stele_document" ? "markdown" : path.posix.extname(source.stableId).slice(1),
    byteLength: bytes.length,
    contentSha256: createHash("sha256").update(bytes).digest("hex"),
    acquisition,
    content,
  };
}

/**
 * Acquires catalogued documents as inert UTF-8 text.
 *
 * Repository sources are read from pinned Git blobs, never from the working tree.
 * Stele sources require an explicit caller-supplied snapshot; this function performs
 * no network access and cannot independently attest the authenticity of that snapshot.
 * Returned bodies remain in memory and are not written or logged.
 */
export function acquireDocuments({
  repositoryRoot = process.cwd(),
  sourceIds,
  steleSnapshots = [],
} = {}) {
  const cwd = getRepositoryRoot(repositoryRoot);
  const headSha = gitText(["rev-parse", "--verify", "HEAD^{commit}"], cwd);
  if (!SHA_RE.test(headSha)) fail("current checkout does not resolve to a commit");

  const catalog = loadValidatedCatalog(cwd, headSha);
  if (catalog.sources.length > DOCUMENT_ACQUISITION_LIMITS.maxSources) {
    fail("catalog exceeds the maximum source count");
  }

  let selectedSources = catalog.sources;
  if (sourceIds !== undefined) {
    if (!Array.isArray(sourceIds) || sourceIds.some((id) => typeof id !== "string" || !id.trim())) {
      fail("sourceIds must be an array of non-empty source IDs");
    }
    if (sourceIds.length > DOCUMENT_ACQUISITION_LIMITS.maxSources) fail("selection exceeds the maximum source count");
    if (new Set(sourceIds).size !== sourceIds.length) fail("sourceIds contains duplicates");
    const selected = new Set(sourceIds);
    const known = new Set(catalog.sources.map((source) => source.id));
    for (const id of selected) {
      if (!known.has(id)) fail("selection contains a source absent from the catalog");
    }
    selectedSources = catalog.sources.filter((source) => selected.has(source.id));
  }

  if (selectedSources.length > DOCUMENT_ACQUISITION_LIMITS.maxSources) {
    fail("selection exceeds the maximum source count");
  }
  if (!Array.isArray(steleSnapshots)) fail("steleSnapshots must be an array");
  if (steleSnapshots.length > DOCUMENT_ACQUISITION_LIMITS.maxSources) {
    fail("Stele snapshot input exceeds the maximum source count");
  }

  const selectedStele = new Map(
    selectedSources.filter((source) => source.kind === "stele_document").map((source) => [source.stableId, source]),
  );
  const snapshotsById = new Map();
  for (const snapshot of steleSnapshots) {
    if (!isRecord(snapshot) || typeof snapshot.documentId !== "string") {
      fail("Stele snapshot identity is missing");
    }
    const source = selectedStele.get(snapshot.documentId);
    if (!source) fail("Stele snapshot is not part of the selected catalog sources");
    if (snapshotsById.has(snapshot.documentId)) fail("duplicate Stele snapshot");
    snapshotsById.set(snapshot.documentId, normalizeSnapshot(snapshot, source));
  }

  const documents = [];
  let totalBytes = 0;

  for (const source of selectedSources) {
    let bytes;
    let acquisition;

    if (source.kind === "repository_document") {
      const entry = resolveTreeEntry(cwd, source.version.commitSha, source.stableId);
      if (!entry || entry.path !== source.stableId) fail("pinned repository source path is missing");
      if (entry.mode === "120000") fail("symbolic links are not permitted as document sources");
      if (entry.mode === "160000" || entry.type !== "blob" || !["100644", "100755"].includes(entry.mode)) {
        fail("repository source is not a regular Git blob");
      }
      if (entry.sha !== source.version.blobSha) fail("repository source blob does not match its pinned identity");

      const size = readBlobSize(cwd, entry.sha);
      if (size > DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes) {
        fail("source " + source.id + " exceeds the per-document size limit");
      }
      totalBytes += size;
      if (totalBytes > DOCUMENT_ACQUISITION_LIMITS.maxTotalBytes) {
        fail("acquisition exceeds the aggregate size limit");
      }
      bytes = readBlob(cwd, entry.sha, size);
      acquisition = {
        mode: "pinned-git-blob",
        commitSha: source.version.commitSha,
        blobSha: source.version.blobSha,
      };
    } else if (source.kind === "stele_document") {
      const snapshot = snapshotsById.get(source.stableId);
      if (snapshot === undefined) fail("missing explicit Stele snapshot for " + source.stableId);
      const size = Buffer.byteLength(snapshot, "utf8");
      if (size > DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes) {
        fail("Stele source " + source.id + " exceeds the per-document size limit");
      }
      totalBytes += size;
      if (totalBytes > DOCUMENT_ACQUISITION_LIMITS.maxTotalBytes) {
        fail("acquisition exceeds the aggregate size limit");
      }
      bytes = Buffer.from(snapshot, "utf8");
      acquisition = {
        mode: "caller-supplied-stele-snapshot",
        catalogVersion: source.version.number,
        versionCheck: "metadata-match-only",
      };
    } else {
      fail("unsupported catalog source kind");
    }

    const content = decodeUtf8(bytes, source.id);
    documents.push(createDocument(source, bytes, content, acquisition));
  }

  return {
    catalogId: catalog.catalogId,
    catalogBaseCommitSha: catalog.repository.baseCommitSha,
    acquisitionHeadSha: headSha,
    totalBytes,
    documents,
  };
}
