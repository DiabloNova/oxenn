import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { acquireDocuments, DOCUMENT_ACQUISITION_LIMITS } from "./document-acquisition.mjs";

const POLICY_PATH = "docs/architecture/ODCP_SOURCE_AUTHORITY.md";
const INTERNAL_PATHS = [
  "docs/investor_pitchdeck/investor_content/12-financials-funding.md",
  "docs/investor_pitchdeck/investor_content/13-funding-request-calculation.md",
  "docs/investor_pitchdeck/investor_content/14-investment-and-funding-request.md",
];
const OWNER = "Oxenn project owner";

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function makeRepositorySource(root, baseSha, stableId) {
  return {
    id: "repo:" + stableId,
    kind: "repository_document",
    stableId,
    version: { kind: "git-commit", commitSha: baseSha, blobSha: git(root, ["rev-parse", baseSha + ":" + stableId]) },
    language: "en",
    owner: OWNER,
    status: "active",
    sourceLocation: stableId,
    authorityClass: "odcp-test-document",
    provenance: {
      authorityPolicyPath: POLICY_PATH,
      authorityPolicyBlobSha: git(root, ["rev-parse", baseSha + ":" + POLICY_PATH]),
      registrationBasis: "DOC-314 P1.2 test fixture",
    },
  };
}

function makeSteleSource(documentId, version = 1) {
  return {
    id: "stele:" + documentId,
    kind: "stele_document",
    stableId: documentId,
    version: { kind: "stele-node-version", number: version },
    language: "en",
    owner: OWNER,
    status: "active",
    sourceLocation: "https://app.stele-ai.dev/p/oxenn-59hxc/nodes/" + documentId,
    authorityClass: "odcp-test-stele-document",
    provenance: { projectSlug: "oxenn-59hxc", registrationBasis: "DOC-314 P1.2 test fixture" },
  };
}

function makeSteleSnapshot(source, content = "# Explicit Stele snapshot\n") {
  return {
    documentId: source.stableId,
    version: source.version.number,
    sourceLocation: source.sourceLocation,
    content,
  };
}

function createFixture({ repoFiles = [], steleIds = [], extraSources = [], extraFiles = [], catalogTransform } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-document-acquisition-"));
  fs.mkdirSync(path.join(root, "docs", "architecture"), { recursive: true });
  fs.writeFileSync(path.join(root, POLICY_PATH), "# ODCP source authority\n");

  for (const file of [...repoFiles, ...extraFiles]) {
    const absolutePath = path.join(root, file.path);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    if (file.symlinkTarget !== undefined) fs.symlinkSync(file.symlinkTarget, absolutePath);
    else fs.writeFileSync(absolutePath, file.content);
  }

  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.email", "odcp-test@example.invalid"]);
  git(root, ["config", "user.name", "ODCP test"]);
  git(root, ["config", "core.autocrlf", "false"]);
  git(root, ["add", "--all"]);
  git(root, ["commit", "--quiet", "-m", "fixture source snapshot"]);
  const baseSha = git(root, ["rev-parse", "HEAD"]);

  const repositorySources = repoFiles.map((file) => makeRepositorySource(root, baseSha, file.path));
  const steleSources = steleIds.map((item) => makeSteleSource(item.id, item.version ?? 1));
  let catalog = {
    schemaVersion: 1,
    catalogId: "ODCP_SOURCE_CATALOG",
    metadataOnly: true,
    repository: { owner: "DiabloNova", name: "oxenn", defaultBranch: "main", baseCommitSha: baseSha },
    authorityPolicy: {
      repositoryPath: POLICY_PATH,
      repositoryBlobSha: git(root, ["rev-parse", baseSha + ":" + POLICY_PATH]),
      steleProjectSlug: "oxenn-59hxc",
    },
    exclusionPolicy: "Only explicitly registered ODCP sources are acquired.",
    sources: [...repositorySources, ...steleSources, ...extraSources],
    exclusions: INTERNAL_PATHS.map((stableId) => ({
      stableId,
      reason: "Internal-only source excluded by ODCP source authority policy.",
    })),
  };

  if (typeof catalogTransform === "function") catalog = catalogTransform(catalog);
  fs.writeFileSync(
    path.join(root, "docs", "architecture", "ODCP_SOURCE_CATALOG.json"),
    JSON.stringify(catalog, null, 2) + "\n",
  );
  git(root, ["add", "docs/architecture/ODCP_SOURCE_CATALOG.json"]);
  git(root, ["commit", "--quiet", "-m", "fixture source catalog"]);
  return { root, catalog, repositorySources, steleSources, baseSha };
}

function cleanup(fixture) {
  fs.rmSync(fixture.root, { recursive: true, force: true });
}

test("acquires pinned repository blobs and explicit version-matched Stele snapshots", () => {
  const fixture = createFixture({
    repoFiles: [{ path: "docs/odcp/roadmap.md", content: "# Roadmap\r\nPreserve wording.\r\n" }],
    steleIds: [{ id: "DOC-314", version: 1 }],
  });
  try {
    const result = acquireDocuments({
      repositoryRoot: fixture.root,
      steleSnapshots: [makeSteleSnapshot(fixture.steleSources[0])],
    });
    assert.equal(result.documents.length, 2);
    assert.equal(result.documents[0].content, "# Roadmap\r\nPreserve wording.\r\n");
    assert.equal(result.documents[0].acquisition.mode, "pinned-git-blob");
    assert.equal(result.documents[0].version.commitSha, fixture.baseSha);
    assert.equal(result.documents[1].content, "# Explicit Stele snapshot\n");
    assert.equal(result.documents[1].acquisition.versionCheck, "metadata-match-only");
    assert.equal(result.totalBytes, Buffer.byteLength(result.documents[0].content) + Buffer.byteLength(result.documents[1].content));
  } finally {
    cleanup(fixture);
  }
});

test("ignores Git replacement refs when resolving pinned repository documents", () => {
  const fixture = createFixture({
    repoFiles: [{ path: "docs/odcp/replaced.md", content: "original pinned content" }],
  });
  try {
    const originalBlobSha = fixture.repositorySources[0].version.blobSha;
    fs.writeFileSync(path.join(fixture.root, "docs/odcp/replaced.md"), "replacement object content");
    git(fixture.root, ["add", "docs/odcp/replaced.md"]);
    git(fixture.root, ["commit", "--quiet", "-m", "replacement blob"]);
    const replacementBlobSha = git(fixture.root, ["rev-parse", "HEAD:docs/odcp/replaced.md"]);
    git(fixture.root, ["replace", originalBlobSha, replacementBlobSha]);

    const result = acquireDocuments({
      repositoryRoot: fixture.root,
      sourceIds: ["repo:docs/odcp/replaced.md"],
    });
    assert.equal(result.documents.length, 1);
    assert.equal(result.documents[0].content, "original pinned content");
    assert.equal(result.documents[0].version.commitSha, fixture.baseSha);
  } finally {
    cleanup(fixture);
  }
});

test("does not lazily fetch missing objects from a promisor remote", (t) => {
  const version = execFileSync("git", ["--version"], { encoding: "utf8" });
  const match = /\bgit version (\d+)\.(\d+)/.exec(version);
  const supportsNoLazyFetch = match &&
    (Number(match[1]) > 2 || (Number(match[1]) === 2 && Number(match[2]) >= 45));
  if (!supportsNoLazyFetch) {
    t.skip("Git --no-lazy-fetch is supported by Git 2.45 and newer");
    return;
  }
  const fixture = createFixture({ repoFiles: [{ path: "docs/odcp/offline.md", content: "locally committed source" }] });
  const bareRepository = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-promisor-remote-"));
  const partialClone = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-partial-clone-"));
  try {
    execFileSync("git", ["init", "--bare", bareRepository], { encoding: "utf8", stdio: "ignore" });
    git(bareRepository, ["config", "uploadpack.allowFilter", "true"]);
    git(fixture.root, ["remote", "add", "origin", bareRepository]);
    git(fixture.root, ["push", "--quiet", "origin", "HEAD:refs/heads/main"]);
    git(bareRepository, ["symbolic-ref", "HEAD", "refs/heads/main"]);
    execFileSync("git", ["clone", "--quiet", "--filter=blob:none", "--no-checkout", "file://" + bareRepository, partialClone],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const catalogBlobSha = git(fixture.root, ["rev-parse", "HEAD:docs/architecture/ODCP_SOURCE_CATALOG.json"]);
    assert.equal(git(partialClone, ["config", "--get", "remote.origin.promisor"]), "true");
    assert.throws(() => acquireDocuments({ repositoryRoot: partialClone, sourceIds: [] }), /Git object lookup failed/);
    assert.throws(() => git(partialClone, ["--no-lazy-fetch", "cat-file", "-e", catalogBlobSha]));
  } finally {
    cleanup(fixture);
    fs.rmSync(bareRepository, { recursive: true, force: true });
    fs.rmSync(partialClone, { recursive: true, force: true });
  }
});

test("rejects Git 2.44 promisor filters supplied by included configuration before lazy fetching", (t) => {
  if (process.platform === "win32") {
    t.skip("the Git version shim in this regression test requires a POSIX shell");
    return;
  }

  const fixture = createFixture({
    repoFiles: [{ path: "docs/odcp/offline.md", content: "locally committed source" }],
  });
  const bareRepository = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-included-promisor-remote-"));
  const partialClone = fixture.root + "-included-filter";
  const configDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-included-git-config-"));
  const shimDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-included-git-shim-"));
  try {
    const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    const gitShim = path.join(shimDirectory, "git");
    fs.writeFileSync(
      gitShim,
      "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then\n  printf 'git version 2.44.0\\n'\nelse\n  exec \"" + realGit + "\" \"$@\"\nfi\n",
    );
    fs.chmodSync(gitShim, 0o755);

    execFileSync(realGit, ["init", "--bare", bareRepository], { encoding: "utf8", stdio: "ignore" });
    execFileSync(realGit, ["--git-dir", bareRepository, "config", "uploadpack.allowFilter", "true"]);
    git(fixture.root, ["remote", "add", "origin", bareRepository]);
    git(fixture.root, ["push", "--quiet", "origin", "HEAD:refs/heads/main"]);
    execFileSync(realGit, ["--git-dir", bareRepository, "symbolic-ref", "HEAD", "refs/heads/main"]);
    execFileSync(realGit, [
      "clone", "--quiet", "--filter=blob:none", "--no-checkout",
      "file://" + bareRepository, partialClone,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

    git(partialClone, ["config", "--local", "--unset-all", "remote.origin.promisor"]);
    git(partialClone, ["config", "--local", "--unset-all", "remote.origin.partialclonefilter"]);
    assert.throws(() => git(partialClone, ["config", "--local", "--get-regexp", "^remote\\.origin\\.(promisor|partialclonefilter)$"]));

    const filterConfig = path.join(configDirectory, "included-filter-config");
    const promisorConfig = path.join(configDirectory, "included-promisor-config");
    const valuelessFilterConfig = path.join(configDirectory, "valueless-filter-config");
    const emptyFilterConfig = path.join(configDirectory, "empty-filter-config");
    const globalIncludeConfig = path.join(configDirectory, "global-include-config");
    const globalIncludeIfConfig = path.join(configDirectory, "global-include-if-config");
    const globalValuelessFilterConfig = path.join(configDirectory, "global-valueless-filter-config");
    const globalEmptyFilterConfig = path.join(configDirectory, "global-empty-filter-config");
    fs.writeFileSync(filterConfig, '[remote "origin"]\n\tpartialclonefilter = blob:none\n');
    fs.writeFileSync(promisorConfig, '[remote "origin"]\n\tpromisor\n');
    fs.writeFileSync(valuelessFilterConfig, '[remote "origin"]\n\tpartialclonefilter\n');
    fs.writeFileSync(emptyFilterConfig, '[remote "origin"]\n\tpartialclonefilter =\n');
    fs.writeFileSync(globalIncludeConfig, "[include]\n\tpath = " + JSON.stringify(filterConfig) + "\n");
    fs.writeFileSync(globalValuelessFilterConfig, "[include]\n\tpath = " + JSON.stringify(valuelessFilterConfig) + "\n");
    fs.writeFileSync(globalEmptyFilterConfig, "[include]\n\tpath = " + JSON.stringify(emptyFilterConfig) + "\n");
    fs.writeFileSync(
      globalIncludeIfConfig,
      '[includeIf "gitdir:' + path.join(partialClone, ".git") + '"]\n\tpath = ' +
        JSON.stringify(promisorConfig) + "\n",
    );

    const catalogBlobSha = git(fixture.root, ["rev-parse", "HEAD:docs/architecture/ODCP_SOURCE_CATALOG.json"]);
    const moduleUrl = new URL("./document-acquisition.mjs?included-promisor-regression", import.meta.url).href;
    const childScript = [
      'import assert from "node:assert/strict";',
      'import { execFileSync } from "node:child_process";',
      'const { acquireDocuments } = await import(process.argv[1]);',
      'const [checkout, gitBinary, catalogBlob] = process.argv.slice(2);',
      'assert.throws(() => acquireDocuments({ repositoryRoot: checkout, sourceIds: [] }), /Git 2.45 or newer is required for offline document acquisition in partial clones/);',
      'assert.throws(() => execFileSync(gitBinary, ["--no-lazy-fetch", "cat-file", "-e", catalogBlob], { cwd: checkout, stdio: "ignore" }));',
    ].join("\n");
    for (const globalConfig of [globalIncludeConfig, globalIncludeIfConfig, globalValuelessFilterConfig, globalEmptyFilterConfig]) {
      execFileSync(process.execPath, [
        "--input-type=module", "-e", childScript,
        moduleUrl, partialClone, realGit, catalogBlobSha,
      ], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: shimDirectory + path.delimiter + process.env.PATH,
          GIT_CONFIG_GLOBAL: globalConfig,
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
    }
  } finally {
    cleanup(fixture);
    fs.rmSync(bareRepository, { recursive: true, force: true });
    fs.rmSync(partialClone, { recursive: true, force: true });
    fs.rmSync(configDirectory, { recursive: true, force: true });
    fs.rmSync(shimDirectory, { recursive: true, force: true });
  }
});

test("rechecks partial-clone safety when a checkout path is replaced", (t) => {
  if (process.platform === "win32") {
    t.skip("the Git version shim in this regression test requires a POSIX shell");
    return;
  }

  const fixture = createFixture({
    repoFiles: [{ path: "docs/odcp/offline.md", content: "locally committed source" }],
  });
  const bareRepository = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-cache-promisor-remote-"));
  const partialClone = fixture.root + "-replacement";
  const shimDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-git-version-shim-"));
  try {
    const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    const gitShim = path.join(shimDirectory, "git");
    fs.writeFileSync(
      gitShim,
      "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then\n  printf 'git version 2.44.0\\n'\nelse\n  exec \"" + realGit + "\" \"$@\"\nfi\n",
    );
    fs.chmodSync(gitShim, 0o755);

    execFileSync("git", ["init", "--bare", bareRepository], { encoding: "utf8", stdio: "ignore" });
    git(bareRepository, ["config", "uploadpack.allowFilter", "true"]);
    git(fixture.root, ["remote", "add", "origin", bareRepository]);
    git(fixture.root, ["push", "--quiet", "origin", "HEAD:refs/heads/main"]);
    git(bareRepository, ["symbolic-ref", "HEAD", "refs/heads/main"]);

    const catalogBlobSha = git(
      fixture.root,
      ["rev-parse", "HEAD:docs/architecture/ODCP_SOURCE_CATALOG.json"],
    );
    const moduleUrl = new URL("./document-acquisition.mjs?checkout-cache-regression", import.meta.url).href;
    const childScript = `
      import assert from "node:assert/strict";
      import fs from "node:fs";
      import { execFileSync } from "node:child_process";
      const { acquireDocuments } = await import(${JSON.stringify(moduleUrl)});
      const [fullCheckout, replacementCheckout, bareRepository, catalogBlobSha] = process.argv.slice(1);
      acquireDocuments({ repositoryRoot: fullCheckout, sourceIds: [] });
      fs.rmSync(fullCheckout, { recursive: true, force: true });
      execFileSync("git", [
        "clone", "--quiet", "--filter=blob:none", "--no-checkout",
        "file://" + bareRepository, replacementCheckout,
      ], { stdio: ["ignore", "pipe", "pipe"] });
      fs.renameSync(replacementCheckout, fullCheckout);
      assert.throws(
        () => acquireDocuments({ repositoryRoot: fullCheckout, sourceIds: [] }),
        /Git 2.45 or newer is required for offline document acquisition in partial clones/,
      );
      assert.throws(
        () => execFileSync("git", ["--no-lazy-fetch", "cat-file", "-e", catalogBlobSha], {
          cwd: fullCheckout, stdio: "ignore",
        }),
      );
    `;
    execFileSync(process.execPath, [
      "--input-type=module", "-e", childScript,
      fixture.root, partialClone, bareRepository, catalogBlobSha,
    ], {
      encoding: "utf8",
      env: { ...process.env, PATH: shimDirectory + path.delimiter + process.env.PATH },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } finally {
    cleanup(fixture);
    fs.rmSync(bareRepository, { recursive: true, force: true });
    fs.rmSync(partialClone, { recursive: true, force: true });
    fs.rmSync(shimDirectory, { recursive: true, force: true });
  }
});

test("reads pinned Git content rather than modified working-tree files", () => {
  const fixture = createFixture({ repoFiles: [{ path: "docs/odcp/immutable.md", content: "committed source" }] });
  try {
    fs.writeFileSync(path.join(fixture.root, "docs/odcp/immutable.md"), "uncommitted replacement");
    fs.writeFileSync(path.join(fixture.root, "docs/architecture/ODCP_SOURCE_CATALOG.json"), "uncommitted catalog replacement");
    const result = acquireDocuments({ repositoryRoot: fixture.root });
    assert.equal(result.documents[0].content, "committed source");
  } finally {
    cleanup(fixture);
  }
});

test("strips a leading UTF-8 BOM and preserves CRLF with inherited autocrlf enabled", () => {
  const globalConfigDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "odcp-git-global-config-"));
  const globalConfigPath = path.join(globalConfigDirectory, "config");
  fs.writeFileSync(globalConfigPath, "[core]\n\tautocrlf = true\n");
  const previousGlobalConfig = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = globalConfigPath;
  let fixture;
  try {
    fixture = createFixture({
      repoFiles: [{ path: "docs/odcp/bom.md", content: Buffer.from("\uFEFF# BOM\r\nBody\r\n", "utf8") }],
    });
    const result = acquireDocuments({ repositoryRoot: fixture.root });
    assert.equal(result.documents[0].content, "# BOM\r\nBody\r\n");
  } finally {
    if (fixture) cleanup(fixture);
    if (previousGlobalConfig === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = previousGlobalConfig;
    fs.rmSync(globalConfigDirectory, { recursive: true, force: true });
  }
});

test("treats embedded scripts and executable-looking text as inert", () => {
  const fixture = createFixture({
    repoFiles: [{
      path: "docs/odcp/untrusted.md",
      content: "<script>globalThis.__odcpExecuted = true</script>\nprocess.exit(99)\n",
    }],
  });
  try {
    delete globalThis.__odcpExecuted;
    const result = acquireDocuments({ repositoryRoot: fixture.root });
    assert.match(result.documents[0].content, /process\.exit\(99\)/);
    assert.equal(globalThis.__odcpExecuted, undefined);
  } finally {
    delete globalThis.__odcpExecuted;
    cleanup(fixture);
  }
});

test("rejects a final Git symlink", () => {
  const fixture = createFixture({
    repoFiles: [
      { path: "docs/odcp/target.md", content: "target" },
      { path: "docs/odcp/link.md", symlinkTarget: "target.md" },
    ],
  });
  try {
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root, sourceIds: ["repo:docs/odcp/link.md"] }),
      /symbolic links are not permitted/,
    );
  } finally {
    cleanup(fixture);
  }
});

test("rejects unsupported repository formats", () => {
  const fixture = createFixture({ repoFiles: [{ path: "docs/odcp/archive.pdf", content: "not supported" }] });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /unsupported repository document format/);
  } finally {
    cleanup(fixture);
  }
});

test("rejects malformed UTF-8 and NUL bytes", () => {
  const invalidUtf8 = createFixture({ repoFiles: [{ path: "docs/odcp/invalid.md", content: Buffer.from([0xc3, 0x28]) }] });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: invalidUtf8.root }), /not valid UTF-8/);
  } finally {
    cleanup(invalidUtf8);
  }

  const nul = createFixture({ repoFiles: [{ path: "docs/odcp/nul.md", content: Buffer.from([0x61, 0x00, 0x62]) }] });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: nul.root }), /NUL character/);
  } finally {
    cleanup(nul);
  }
});

test("rejects unsafe traversal paths", () => {
  const fixture = createFixture({
    extraSources: [{
      id: "repo:../outside.md",
      kind: "repository_document",
      stableId: "../outside.md",
      version: { kind: "git-commit", commitSha: "a".repeat(40), blobSha: "b".repeat(40) },
      language: "en",
      owner: OWNER,
      status: "active",
      sourceLocation: "../outside.md",
      authorityClass: "odcp-test-document",
      provenance: {
        authorityPolicyPath: POLICY_PATH,
        authorityPolicyBlobSha: "c".repeat(40),
        registrationBasis: "malicious fixture",
      },
    }],
  });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /safe repository-relative path/);
  } finally {
    cleanup(fixture);
  }
});

test("rejects catalog entries for internal-only investor drafts", () => {
  const fixture = createFixture({
    extraSources: [{
      id: "repo:" + INTERNAL_PATHS[0],
      kind: "repository_document",
      stableId: INTERNAL_PATHS[0],
      version: { kind: "git-commit", commitSha: "a".repeat(40), blobSha: "b".repeat(40) },
      language: "en",
      owner: OWNER,
      status: "active",
      sourceLocation: INTERNAL_PATHS[0],
      authorityClass: "approved-investor-content",
      provenance: {
        authorityPolicyPath: POLICY_PATH,
        authorityPolicyBlobSha: "c".repeat(40),
        registrationBasis: "malicious fixture",
      },
    }],
  });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /internal-only source/);
  } finally {
    cleanup(fixture);
  }
});

test("requires an explicit Stele snapshot with exact catalog version and location", () => {
  const fixture = createFixture({ steleIds: [{ id: "DOC-314", version: 3 }] });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /missing explicit Stele snapshot/);
    assert.throws(
      () => acquireDocuments({
        repositoryRoot: fixture.root,
        steleSnapshots: [{ ...makeSteleSnapshot(fixture.steleSources[0]), version: 2 }],
      }),
      /version does not match the catalog/,
    );
    assert.throws(
      () => acquireDocuments({
        repositoryRoot: fixture.root,
        steleSnapshots: [{ ...makeSteleSnapshot(fixture.steleSources[0]), sourceLocation: "https://example.invalid" }],
      }),
      /location does not match the catalog/,
    );
  } finally {
    cleanup(fixture);
  }
});

test("rejects snapshots for unselected sources and unknown or duplicate source IDs", () => {
  const fixture = createFixture({ steleIds: [{ id: "DOC-314", version: 1 }] });
  try {
    assert.throws(
      () => acquireDocuments({
        repositoryRoot: fixture.root,
        sourceIds: [],
        steleSnapshots: [makeSteleSnapshot(fixture.steleSources[0])],
      }),
      /not part of the selected catalog sources/,
    );
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root, sourceIds: ["repo:missing.md"] }),
      /absent from the catalog/,
    );
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root, sourceIds: ["stele:DOC-314", "stele:DOC-314"] }),
      /contains duplicates/,
    );
  } finally {
    cleanup(fixture);
  }
});

test("enforces the per-document size limit", () => {
  const content = Buffer.alloc(DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes + 1, 0x61);
  const fixture = createFixture({ repoFiles: [{ path: "docs/odcp/large.md", content }] });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /per-document size limit/);
  } finally {
    cleanup(fixture);
  }
});

test("enforces the aggregate content limit", () => {
  const content = Buffer.alloc(DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes, 0x61);
  const repoFiles = Array.from({ length: 26 }, (_, index) => ({
    path: "docs/odcp/source-" + String(index).padStart(2, "0") + ".md",
    content,
  }));
  const fixture = createFixture({ repoFiles });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /aggregate size limit/);
  } finally {
    cleanup(fixture);
  }
});

test("enforces the source-count limit", () => {
  const steleIds = Array.from({ length: DOCUMENT_ACQUISITION_LIMITS.maxSources + 1 }, (_, index) => ({
    id: "DOC-" + String(1000 + index),
    version: 1,
  }));
  const fixture = createFixture({ steleIds });
  try {
    assert.throws(() => acquireDocuments({ repositoryRoot: fixture.root }), /maximum source count/);
  } finally {
    cleanup(fixture);
  }
});

test("rejects an unpaired Unicode surrogate in a Stele snapshot", () => {
  const fixture = createFixture({ steleIds: [{ id: "DOC-314", version: 1 }] });
  try {
    const snapshot = makeSteleSnapshot(fixture.steleSources[0], "invalid " + String.fromCharCode(0xd800));
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root, steleSnapshots: [snapshot] }),
      /well-formed Unicode/,
    );
  } finally {
    cleanup(fixture);
  }
});


test("rejects a catalogued blob SHA that differs from the pinned Git tree", () => {
  const fixture = createFixture({
    repoFiles: [{ path: "docs/odcp/pinned.md", content: "approved" }],
    catalogTransform(catalog) {
      catalog.sources[0].version.blobSha = "b".repeat(40);
      return catalog;
    },
  });
  try {
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root }),
      /blobSha does not match the pinned Git tree/,
    );
  } finally {
    cleanup(fixture);
  }
});

test("rejects a catalogued repository path that is missing from the pinned tree", () => {
  const fixture = createFixture({
    catalogTransform(catalog) {
      catalog.sources.push({
        id: "repo:docs/odcp/missing.md",
        kind: "repository_document",
        stableId: "docs/odcp/missing.md",
        version: { kind: "git-commit", commitSha: catalog.repository.baseCommitSha, blobSha: "b".repeat(40) },
        language: "en",
        owner: OWNER,
        status: "active",
        sourceLocation: "docs/odcp/missing.md",
        authorityClass: "odcp-test-document",
        provenance: {
          authorityPolicyPath: POLICY_PATH,
          authorityPolicyBlobSha: catalog.authorityPolicy.repositoryBlobSha,
          registrationBasis: "missing source fixture",
        },
      });
      return catalog;
    },
  });
  try {
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root }),
      /blobSha does not match the pinned Git tree/,
    );
  } finally {
    cleanup(fixture);
  }
});

test("acquires JSON as inert text without parsing it in P1.2", () => {
  const fixture = createFixture({ repoFiles: [{ path: "docs/odcp/metadata.json", content: "{not valid json}" }] });
  try {
    const result = acquireDocuments({ repositoryRoot: fixture.root });
    assert.equal(result.documents[0].format, "json");
    assert.equal(result.documents[0].content, "{not valid json}");
  } finally {
    cleanup(fixture);
  }
});


test("enforces the per-document size limit for caller-supplied Stele snapshots", () => {
  const fixture = createFixture({ steleIds: [{ id: "DOC-314", version: 1 }] });
  try {
    const oversized = makeSteleSnapshot(fixture.steleSources[0], "x".repeat(DOCUMENT_ACQUISITION_LIMITS.maxDocumentBytes + 1));
    assert.throws(
      () => acquireDocuments({ repositoryRoot: fixture.root, steleSnapshots: [oversized] }),
      /per-document size limit/,
    );
  } finally {
    cleanup(fixture);
  }
});
