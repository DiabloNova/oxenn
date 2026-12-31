import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const CATALOG_PATH = "docs/architecture/ODCP_SOURCE_CATALOG.json";
const SOURCE_FIELDS = new Set([
  "id", "kind", "stableId", "version", "language", "owner", "status",
  "sourceLocation", "authorityClass", "provenance",
]);
const SHA_RE = /^[a-f0-9]{40}$/;
const INTERNAL_ONLY_PATHS = new Set([
  "docs/investor_pitchdeck/investor_content/12-financials-funding.md",
  "docs/investor_pitchdeck/investor_content/13-funding-request-calculation.md",
  "docs/investor_pitchdeck/investor_content/14-investment-and-funding-request.md",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeRepositoryPath(value) {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) return false;
  if (value.startsWith("/") || /^[A-Za-z]:/.test(value) || value.includes("\\") ||
      value.split("").some((character) => character.charCodeAt(0) < 32)) return false;
  return value.split("/").every((part) => part.length > 0 && part !== "." && part !== "..");
}

function hasOnlyKeys(value, allowed) {
  return isRecord(value) && Object.keys(value).every((key) => allowed.has(key));
}

export function validateSourceCatalog(catalog, { resolveBlobSha, resolveObjectType } = {}) {
  const errors = [];
  if (!isRecord(catalog)) return ["catalog must be an object"];
  const topKeys = new Set([
    "schemaVersion", "catalogId", "metadataOnly", "repository", "authorityPolicy",
    "exclusionPolicy", "sources", "exclusions",
  ]);
  if (!hasOnlyKeys(catalog, topKeys)) errors.push("catalog contains unknown properties");
  if (catalog.schemaVersion !== 1) errors.push("schemaVersion must equal 1");
  if (catalog.catalogId !== "ODCP_SOURCE_CATALOG") errors.push("catalogId is invalid");
  if (catalog.metadataOnly !== true) errors.push("metadataOnly must be true");

  const repository = catalog.repository;
  if (!hasOnlyKeys(repository, new Set(["owner", "name", "defaultBranch", "baseCommitSha"]))) {
    errors.push("repository contains unknown or missing properties");
  }
  if (!isRecord(repository) ||
      repository.owner !== "DiabloNova" ||
      repository.name !== "oxenn" ||
      repository.defaultBranch !== "main" ||
      !SHA_RE.test(repository.baseCommitSha ?? "")) {
    errors.push("repository identity or baseCommitSha is invalid");
  }
  if (typeof resolveBlobSha === "function" && typeof resolveObjectType !== "function") {
    errors.push("resolveObjectType is required when resolveBlobSha is provided");
  }
  if (isRecord(repository) && SHA_RE.test(repository.baseCommitSha ?? "") &&
      typeof resolveObjectType === "function") {
    let baseObjectType;
    try {
      baseObjectType = resolveObjectType(repository.baseCommitSha);
    } catch {
      baseObjectType = null;
    }
    if (baseObjectType !== "commit") {
      errors.push("repository.baseCommitSha must identify a Git commit");
    }
  }
  const policy = catalog.authorityPolicy;
  if (!hasOnlyKeys(policy, new Set(["repositoryPath", "repositoryBlobSha", "steleProjectSlug"]))) {
    errors.push("authorityPolicy contains unknown or missing properties");
  }
  if (!isRecord(policy) ||
      policy.repositoryPath !== "docs/architecture/ODCP_SOURCE_AUTHORITY.md" ||
      !SHA_RE.test(policy.repositoryBlobSha ?? "") ||
      policy.steleProjectSlug !== "oxenn-59hxc") {
    errors.push("authorityPolicy metadata is invalid");
  }
  if (isRecord(policy) && isRecord(repository) &&
      SHA_RE.test(repository.baseCommitSha ?? "") &&
      isSafeRepositoryPath(policy.repositoryPath) &&
      SHA_RE.test(policy.repositoryBlobSha ?? "") &&
      typeof resolveBlobSha === "function") {
    let actualPolicyBlobSha;
    try {
      actualPolicyBlobSha = resolveBlobSha(repository.baseCommitSha, policy.repositoryPath);
    } catch {
      actualPolicyBlobSha = null;
    }
    if (actualPolicyBlobSha && typeof resolveObjectType === "function") {
      let policyObjectType;
      try {
        policyObjectType = resolveObjectType(actualPolicyBlobSha);
      } catch {
        policyObjectType = null;
      }
      if (policyObjectType !== "blob") {
        errors.push("authorityPolicy.repositoryPath must resolve to a Git blob");
      }
    }
    if (actualPolicyBlobSha !== policy.repositoryBlobSha) {
      errors.push("authorityPolicy.repositoryBlobSha does not match the pinned Git tree");
    }
  }
  if (typeof catalog.exclusionPolicy !== "string" || !catalog.exclusionPolicy.trim()) {
    errors.push("exclusionPolicy is required");
  }
  if (!Array.isArray(catalog.sources) || catalog.sources.length === 0) {
    errors.push("sources must be a non-empty array");
    return errors;
  }

  const ids = new Set();
  for (const [index, source] of catalog.sources.entries()) {
    const prefix = `sources[${index}]`;
    if (!isRecord(source)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }
    if (!hasOnlyKeys(source, SOURCE_FIELDS)) errors.push(`${prefix} contains unknown properties`);
    for (const field of SOURCE_FIELDS) {
      if (!Object.hasOwn(source, field)) errors.push(`${prefix}.${field} is required`);
    }
    if (typeof source.id !== "string" || !source.id.trim()) {
      errors.push(`${prefix}.id is required`);
    } else if (ids.has(source.id)) {
      errors.push(`duplicate source id: ${source.id}`);
    } else {
      ids.add(source.id);
    }
    if (!["en", "fa"].includes(source.language)) errors.push(`${prefix}.language is unsupported`);
    if (typeof source.owner !== "string" || !source.owner.trim()) errors.push(`${prefix}.owner is required`);
    if (!["active", "historical", "needs-review", "superseded"].includes(source.status)) {
      errors.push(`${prefix}.status is unsupported`);
    }
    if (typeof source.authorityClass !== "string" || !source.authorityClass.trim()) {
      errors.push(`${prefix}.authorityClass is required`);
    }
    if (source.kind === "repository_document") {
      if (source.id !== `repo:${source.stableId}`) errors.push(`${prefix}.id must match its repository stableId`);
      if (!isSafeRepositoryPath(source.stableId)) errors.push(`${prefix}.stableId is not a safe repository-relative path`);
      if (source.sourceLocation !== source.stableId) errors.push(`${prefix}.sourceLocation must equal stableId`);
      if (INTERNAL_ONLY_PATHS.has(source.stableId)) errors.push(`${prefix} includes an internal-only source`);
      if (!isRecord(source.version) ||
          !hasOnlyKeys(source.version, new Set(["kind", "commitSha", "blobSha"])) ||
          source.version.kind !== "git-commit" ||
          !SHA_RE.test(source.version.commitSha ?? "") ||
          !SHA_RE.test(source.version.blobSha ?? "")) {
        errors.push(`${prefix}.version must contain a valid git commit and blob SHA`);
      } else if (repository?.baseCommitSha && source.version.commitSha !== repository.baseCommitSha) {
        errors.push(`${prefix}.version.commitSha does not match repository.baseCommitSha`);
      } else if (typeof resolveBlobSha === "function") {
        let actualBlobSha;
        try {
          actualBlobSha = resolveBlobSha(source.version.commitSha, source.stableId);
        } catch {
          actualBlobSha = null;
        }
        if (actualBlobSha && typeof resolveObjectType === "function") {
          let sourceObjectType;
          try {
            sourceObjectType = resolveObjectType(actualBlobSha);
          } catch {
            sourceObjectType = null;
          }
          if (sourceObjectType !== "blob") {
            errors.push(`${prefix}.version.blobSha must identify a Git blob`);
          }
        }
        if (actualBlobSha !== source.version.blobSha) {
          errors.push(`${prefix}.version.blobSha does not match the pinned Git tree`);
        }
      }
      const provenance = source.provenance;
      if (!isRecord(provenance) ||
          provenance.authorityPolicyPath !== policy?.repositoryPath ||
          provenance.authorityPolicyBlobSha !== policy?.repositoryBlobSha ||
          typeof provenance.registrationBasis !== "string" ||
          !provenance.registrationBasis.trim() ||
          !hasOnlyKeys(provenance, new Set(["authorityPolicyPath", "authorityPolicyBlobSha", "registrationBasis"]))) {
        errors.push(`${prefix}.provenance does not bind to the registered authority policy`);
      }
    } else if (source.kind === "stele_document") {
      if (!/^DOC-[0-9]+$/.test(source.stableId ?? "")) errors.push(`${prefix}.stableId must be a Stele document ID`);
      if (source.id !== `stele:${source.stableId}`) errors.push(`${prefix}.id must match its Stele stableId`);
      if (!isRecord(source.version) ||
          !hasOnlyKeys(source.version, new Set(["kind", "number"])) ||
          source.version.kind !== "stele-node-version" ||
          !Number.isInteger(source.version.number) || source.version.number < 1) {
        errors.push(`${prefix}.version must contain a positive Stele node version`);
      }
      const expectedUrl = `https://app.stele-ai.dev/p/oxenn-59hxc/nodes/${source.stableId}`;
      if (source.sourceLocation !== expectedUrl) errors.push(`${prefix}.sourceLocation is not the canonical Stele location`);
      const provenance = source.provenance;
      if (!isRecord(provenance) ||
          provenance.projectSlug !== "oxenn-59hxc" ||
          typeof provenance.registrationBasis !== "string" ||
          !provenance.registrationBasis.trim() ||
          !hasOnlyKeys(provenance, new Set(["projectSlug", "registrationBasis"]))) {
        errors.push(`${prefix}.provenance is outside the approved ODCP Stele project`);
      }
    } else {
      errors.push(`${prefix}.kind is unsupported`);
    }
  }

  if (!Array.isArray(catalog.exclusions)) {
    errors.push("exclusions must be an array");
  } else {
    const excludedIds = new Set();
    for (const [index, item] of catalog.exclusions.entries()) {
      if (!isRecord(item) || !hasOnlyKeys(item, new Set(["stableId", "reason"])) ||
          typeof item.stableId !== "string" || !item.stableId.trim() ||
          typeof item.reason !== "string" || !item.reason.trim()) {
        errors.push(`exclusions[${index}] is invalid`);
        continue;
      }
      if (excludedIds.has(item.stableId)) errors.push(`duplicate exclusion: ${item.stableId}`);
      excludedIds.add(item.stableId);
      if (ids.has(`repo:${item.stableId}`) || ids.has(`stele:${item.stableId}`)) {
        errors.push(`excluded source is also catalogued: ${item.stableId}`);
      }
    }
  }
  return [...new Set(errors)];
}

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function main() {
  const absolutePath = path.resolve(process.cwd(), CATALOG_PATH);
  const catalog = JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  const errors = validateSourceCatalog(catalog, {
    resolveBlobSha: (commitSha, repositoryPath) => git(["rev-parse", `${commitSha}:${repositoryPath}`]),
    resolveObjectType: (objectSha) => git(["cat-file", "-t", objectSha]),
  });
  if (errors.length) {
    process.stderr.write(`ODCP source catalog invalid:\n- ${errors.join("\n- ")}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`${JSON.stringify(catalog, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(process.cwd(), "scripts/odcp/source-catalog.mjs")) {
  main();
}
