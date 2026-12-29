import test from "node:test";
import assert from "node:assert/strict";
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
    resolveBlobSha: () => blobSha
  }), []);
  assert.equal(JSON.stringify(result).includes("content"), false);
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
      repositoryPath === result.authorityPolicy.repositoryPath ? blobSha : "c".repeat(40)
  });
  assert.ok(errors.includes("sources[0].version.blobSha does not match the pinned Git tree"));
});

test("rejects an authority-policy blob SHA that differs from the pinned Git tree", () => {
  const result = catalog();
  const errors = validateSourceCatalog(result, {
    resolveBlobSha: (_commitSha, repositoryPath) =>
      repositoryPath === result.authorityPolicy.repositoryPath ? "c".repeat(40) : blobSha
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

test("rejects unknown repository and authority-policy metadata", () => {
  const result = catalog();
  result.repository.unexpected = true;
  result.authorityPolicy.unexpected = true;
  const errors = validateSourceCatalog(result);
  assert.ok(errors.some((error) => /repository contains unknown or missing properties/.test(error)));
  assert.ok(errors.some((error) => /authorityPolicy contains unknown or missing properties/.test(error)));
});
