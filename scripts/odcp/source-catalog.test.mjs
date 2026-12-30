import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateSourceCatalog } from "./source-catalog.mjs";

const commitSha = "a".repeat(40);
const blobSha = "b".repeat(40);

function repositorySource(overrides = {}) {
  return {
    id: "repo:docs/product/SPEC.md",
    kind: "repository_document",
    stableId: "docs/product/SPEC.md",
    version: { kind: "git-commit", commitSha, blobSha },
    language: "en",
    owner: "Oxenn project owner",
    status: "active",
    sourceLocation: "docs/product/SPEC.md",
    authorityClass: "normative-product-specification",
    provenance: {
      authorityPolicyPath: "docs/architecture/ODCP_SOURCE_AUTHORITY.md",
      authorityPolicyBlobSha: blobSha,
      registrationBasis: "DOC-314 §3"
    },
    ...overrides
  };
}

function steleSource(overrides = {}) {
  return {
    id: "stele:DOC-314",
    kind: "stele_document",
    stableId: "DOC-314",
    version: { kind: "stele-node-version", number: 1 },
    language: "en",
    owner: "Oxenn project owner",
    status: "active",
    sourceLocation: "https://app.stele-ai.dev/p/oxenn-59hxc/nodes/DOC-314",
    authorityClass: "odcp-master-roadmap",
    provenance: {
      projectSlug: "oxenn-59hxc",
      registrationBasis: "DOC-314 P1.1"
    },
    ...overrides
  };
}

function catalog(sources = [repositorySource(), steleSource()], overrides = {}) {
  return {
    schemaVersion: 1,
    catalogId: "ODCP_SOURCE_CATALOG",
    metadataOnly: true,
    repository: {
      owner: "DiabloNova",
      name: "oxenn",
      defaultBranch: "main",
      baseCommitSha: commitSha
    },
    authorityPolicy: {
      repositoryPath: "docs/architecture/ODCP_SOURCE_AUTHORITY.md",
      repositoryBlobSha: blobSha,
      steleProjectSlug: "oxenn-59hxc"
    },
    exclusionPolicy: "Only explicit ODCP sources are catalogued.",
    sources,
    exclusions: [],
    ...overrides
  };
}

test("accepts explicit repository and ODCP Stele metadata without document bodies", () => {
  const result = catalog();
  assert.deepEqual(validateSourceCatalog(result, {
    resolveBlobSha: () => blobSha,
    resolveObjectType: (objectSha) => objectSha === commitSha ? "commit" : "blob"
  }), []);
  assert.equal(JSON.stringify(result).includes("content"), false);
});

test("converts Git object lookup exceptions into catalog validation errors", () => {
  const errors = validateSourceCatalog(catalog(), {
    resolveBlobSha: () => {
      throw new Error("Git object lookup failed");
    },
    resolveObjectType: () => "commit",
  });
  assert.ok(errors.includes("authorityPolicy.repositoryBlobSha does not match the pinned Git tree"));
  assert.ok(errors.includes("sources[0].version.blobSha does not match the pinned Git tree"));
});

test("rejects duplicate stable source IDs", () => {
  const source = repositorySource();
  const errors = validateSourceCatalog(catalog([source, { ...source }]));
  assert.ok(errors.some((error) => /duplicate source id/.test(error)));
});

test("rejects missing metadata and unknown source properties", () => {
  const source = repositorySource({ owner: "", unexpected: true });
  const errors = validateSourceCatalog(catalog([source]));
  assert.ok(errors.some((error) => /owner is required/.test(error)));
  assert.ok(errors.some((error) => /unknown properties/.test(error)));
});

test("rejects unsafe repository paths and internal-only investor drafts", () => {
  const unsafe = repositorySource({
    id: "repo:../private.md",
    stableId: "../private.md",
    sourceLocation: "../private.md"
  });
  const internal = repositorySource({
    id: "repo:docs/investor_pitchdeck/investor_content/12-financials-funding.md",
    stableId: "docs/investor_pitchdeck/investor_content/12-financials-funding.md",
    sourceLocation: "docs/investor_pitchdeck/investor_content/12-financials-funding.md"
  });
  const errors = validateSourceCatalog(catalog([unsafe, internal]));
  assert.ok(errors.some((error) => /safe repository-relative path/.test(error)));
  assert.ok(errors.some((error) => /internal-only source/.test(error)));
});

test("rejects repository version metadata bound to a different commit", () => {
  const source = repositorySource({
    version: { kind: "git-commit", commitSha: "c".repeat(40), blobSha }
  });
  const errors = validateSourceCatalog(catalog([source]));
  assert.ok(errors.some((error) => /does not match repository.baseCommitSha/.test(error)));
});

test("rejects stale or mismatched blob SHA against the pinned Git tree", () => {
  const result = catalog();
  const errors = validateSourceCatalog(result, {
    resolveBlobSha: (_commitSha, repositoryPath) =>
      repositoryPath === result.authorityPolicy.repositoryPath ? blobSha : "c".repeat(40),
    resolveObjectType: (objectSha) => objectSha === commitSha ? "commit" : "blob"
  });
  assert.ok(errors.includes("sources[0].version.blobSha does not match the pinned Git tree"));
});

test("rejects an authority-policy blob SHA that differs from the pinned Git tree", () => {
  const result = catalog();
  const errors = validateSourceCatalog(result, {
    resolveBlobSha: (_commitSha, repositoryPath) =>
      repositoryPath === result.authorityPolicy.repositoryPath ? "c".repeat(40) : blobSha,
    resolveObjectType: (objectSha) => objectSha === commitSha ? "commit" : "blob"
  });
  assert.ok(errors.includes("authorityPolicy.repositoryBlobSha does not match the pinned Git tree"));
});

test("rejects unsupported source kinds", () => {
  const source = { ...repositorySource(), kind: "remote_url" };
  const errors = validateSourceCatalog(catalog([source]));
  assert.ok(errors.some((error) => /kind is unsupported/.test(error)));
});

test("rejects Stele records outside the approved project or with mismatched versions", () => {
  const source = steleSource({
    version: { kind: "stele-node-version", number: 0 },
    provenance: { projectSlug: "another-project", registrationBasis: "unapproved" }
  });
  const errors = validateSourceCatalog(catalog([source]));
  assert.ok(errors.some((error) => /positive Stele node version/.test(error)));
  assert.ok(errors.some((error) => /approved ODCP Stele project/.test(error)));
});

test("rejects a source that is both included and explicitly excluded", () => {
  const errors = validateSourceCatalog(catalog([repositorySource()], {
    exclusions: [{ stableId: "docs/product/SPEC.md", reason: "excluded" }]
  }));
  assert.ok(errors.some((error) => /also catalogued/.test(error)));
});

test("rejects a tree object used as the repository base commit", () => {
  const errors = validateSourceCatalog(catalog(), {
    resolveBlobSha: () => blobSha,
    resolveObjectType: (objectSha) => objectSha === commitSha ? "tree" : "blob"
  });
  assert.ok(errors.includes("repository.baseCommitSha must identify a Git commit"));
});

test("rejects tree objects used as authority-policy or document blobs", () => {
  const result = catalog([repositorySource({
    version: { kind: "git-commit", commitSha, blobSha: "c".repeat(40) }
  })], {
    authorityPolicy: {
      ...catalog().authorityPolicy,
      repositoryBlobSha: "d".repeat(40)
    }
  });
  const errors = validateSourceCatalog(result, {
    resolveBlobSha: (_commitSha, repositoryPath) =>
      repositoryPath === result.authorityPolicy.repositoryPath ? "d".repeat(40) : "c".repeat(40),
    resolveObjectType: (objectSha) => objectSha === commitSha ? "commit" : "tree"
  });
  assert.ok(errors.includes("authorityPolicy.repositoryPath must resolve to a Git blob"));
  assert.ok(errors.includes("sources[0].version.blobSha must identify a Git blob"));
});

test("schema and runtime validator accept and reject the same repository paths", () => {
  const schema = JSON.parse(fs.readFileSync(new URL("../../docs/architecture/ODCP_SOURCE_CATALOG.schema.json", import.meta.url), "utf8"));
  const pattern = new RegExp(schema.properties.sources.items.oneOf[0].properties.stableId.pattern);
  const paths = [
    ["docs/project/tasks/critical/RLS/brain²/audit_1.0.1.4.md", true],
    ["docs/project/architecture notes.md", true],
    ["docs/valid/nested-file.md", true],
    ["../private.md", false],
    ["docs//private.md", false],
    ["docs/../private.md", false],
    ["/etc/passwd", false],
    ["C:/secret.md", false],
    ["docs\\secret.md", false],
    ["docs/file.md\n", false],
    [" docs/file.md", false],
    ["docs/file.md ", false],
    ["docs/", false]
  ];

  for (const [repositoryPath, expected] of paths) {
    const source = repositorySource({
      id: `repo:${repositoryPath}`,
      stableId: repositoryPath,
      sourceLocation: repositoryPath
    });
    const errors = validateSourceCatalog(catalog([source]));
    const runtimeAccepts = !errors.includes("sources[0].stableId is not a safe repository-relative path");
    assert.equal(pattern.test(repositoryPath), expected, `schema result for ${JSON.stringify(repositoryPath)}`);
    assert.equal(runtimeAccepts, expected, `runtime result for ${JSON.stringify(repositoryPath)}`);
  }
});

test("requires an object-type resolver whenever Git blob resolution is enabled", () => {
  const errors = validateSourceCatalog(catalog(), { resolveBlobSha: () => blobSha });
  assert.ok(errors.includes("resolveObjectType is required when resolveBlobSha is provided"));
});

test("rejects unknown repository and authority-policy metadata", () => {
  const result = catalog();
  result.repository.unexpected = true;
  result.authorityPolicy.unexpected = true;
  const errors = validateSourceCatalog(result);
  assert.ok(errors.some((error) => /repository contains unknown or missing properties/.test(error)));
  assert.ok(errors.some((error) => /authorityPolicy contains unknown or missing properties/.test(error)));
});


test("source-catalog CLI ignores replacement refs when validating pinned repository objects", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-source-catalog-replacement-"));
  const git = (args) => execFileSync("git", args, {
    cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  try {
    const policyPath = "docs/architecture/ODCP_SOURCE_AUTHORITY.md";
    const sourcePath = "docs/product/SPEC.md";
    fs.mkdirSync(path.dirname(path.join(root, policyPath)), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(root, sourcePath)), { recursive: true });
    fs.writeFileSync(path.join(root, policyPath), "# Approved source authority\n");
    fs.writeFileSync(path.join(root, sourcePath), "# Original specification\n");
    git(["init", "--quiet"]);
    git(["config", "user.email", "odcp-test@example.invalid"]);
    git(["config", "user.name", "ODCP test"]);
    git(["add", "--all"]);
    git(["commit", "--quiet", "-m", "pinned source snapshot"]);
    const baseSha = git(["rev-parse", "HEAD"]);
    const policyBlobSha = git(["rev-parse", baseSha + ":" + policyPath]);
    const sourceBlobSha = git(["rev-parse", baseSha + ":" + sourcePath]);
    const source = repositorySource({
      version: { kind: "git-commit", commitSha: baseSha, blobSha: sourceBlobSha },
      provenance: {
        authorityPolicyPath: policyPath,
        authorityPolicyBlobSha: policyBlobSha,
        registrationBasis: "DOC-314 source-catalog replacement-ref regression",
      },
    });
    const actualCatalog = catalog([source], {
      repository: { owner: "DiabloNova", name: "oxenn", defaultBranch: "main", baseCommitSha: baseSha },
      authorityPolicy: { repositoryPath: policyPath, repositoryBlobSha: policyBlobSha, steleProjectSlug: "oxenn-59hxc" },
    });
    const catalogPath = "docs/architecture/ODCP_SOURCE_CATALOG.json";
    fs.writeFileSync(path.join(root, catalogPath), JSON.stringify(actualCatalog, null, 2) + "\n");
    const cliDirectory = path.join(root, "scripts", "odcp");
    fs.mkdirSync(cliDirectory, { recursive: true });
    fs.copyFileSync(fileURLToPath(new URL("./source-catalog.mjs", import.meta.url)), path.join(cliDirectory, "source-catalog.mjs"));
    git(["add", "--all"]);
    git(["commit", "--quiet", "-m", "register source catalog"]);
    fs.writeFileSync(path.join(root, sourcePath), "# Replacement specification\n");
    git(["add", sourcePath]);
    git(["commit", "--quiet", "-m", "replacement commit"]);
    const replacementCommitSha = git(["rev-parse", "HEAD"]);
    git(["replace", baseSha, replacementCommitSha]);
    const childEnv = { ...process.env };
    delete childEnv.GIT_NO_REPLACE_OBJECTS;
    const result = spawnSync(process.execPath, ["scripts/odcp/source-catalog.mjs"], {
      cwd: root, encoding: "utf8", env: childEnv,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /ODCP_SOURCE_CATALOG/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
