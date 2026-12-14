/* eslint-disable @typescript-eslint/no-require-imports -- This file is intentionally CommonJS and must load Node built-ins with require(). */
const crypto = require("node:crypto");

function gitBlobSha(value) {
  const content = Buffer.isBuffer(value) ? value : Buffer.from(String(value), "utf8");
  return crypto.createHash("sha1").update("blob " + content.length + "\0").update(content).digest("hex");
}

async function readCompleteTree(github, owner, repo, treeSha, label) {
  const response = await github.rest.git.getTree({ owner, repo, tree_sha: treeSha, recursive: "1" });
  if (!response.data || response.data.truncated || !Array.isArray(response.data.tree)) {
    throw new Error("Cannot verify GitHub commit integrity: " + label + " tree is missing or truncated.");
  }
  return new Map(response.data.tree
    .filter((entry) => entry.type !== "tree")
    .map((entry) => [entry.path, { sha: entry.sha, mode: entry.mode, type: entry.type }]));
}

async function verifyCommitIntegrity({ github, owner, repo, commitSha, expectedParentSha, expectedFiles }) {
  if (!github || !owner || !repo || !commitSha || !expectedParentSha || !expectedFiles || typeof expectedFiles !== "object" || Array.isArray(expectedFiles)) {
    throw new TypeError("GitHub commit integrity verification requires a repository, commit, parent, and expected files.");
  }
  const expectedEntries = Object.entries(expectedFiles);
  if (expectedEntries.length === 0) throw new Error("Cannot verify an empty GitHub commit change set.");

  const commitResponse = await github.rest.git.getCommit({ owner, repo, commit_sha: commitSha });
  const commit = commitResponse.data;
  if (!commit || commit.sha !== commitSha) {
    throw new Error("GitHub returned a missing or different candidate commit identity than the one requested.");
  }
  const parents = Array.isArray(commit.parents) ? commit.parents.map((parent) => parent.sha) : [];
  if (parents.length !== 1 || parents[0] !== expectedParentSha) {
    throw new Error("GitHub commit parent does not match the recorded base commit.");
  }
  if (!commit.tree || !commit.tree.sha) throw new Error("GitHub commit has no verifiable tree.");

  const parentResponse = await github.rest.git.getCommit({ owner, repo, commit_sha: expectedParentSha });
  if (!parentResponse.data || parentResponse.data.sha !== expectedParentSha) {
    throw new Error("GitHub returned a missing or different parent commit identity than the one requested.");
  }
  if (!parentResponse.data.tree || !parentResponse.data.tree.sha) {
    throw new Error("The recorded parent commit has no verifiable tree.");
  }
  const [baseTree, targetTree] = await Promise.all([
    readCompleteTree(github, owner, repo, parentResponse.data.tree.sha, "base"),
    readCompleteTree(github, owner, repo, commit.tree.sha, "candidate"),
  ]);
  const allPaths = new Set([...baseTree.keys(), ...targetTree.keys()]);
  const changedPaths = [...allPaths].filter((path) => {
    const before = baseTree.get(path);
    const after = targetTree.get(path);
    return !before || !after || before.sha !== after.sha || before.mode !== after.mode || before.type !== after.type;
  }).sort();
  const expectedPaths = expectedEntries.map(([path]) => path).sort();
  if (changedPaths.length !== expectedPaths.length || changedPaths.some((path, index) => path !== expectedPaths[index])) {
    throw new Error("GitHub commit changed paths do not exactly match the approved file set. Expected: " + expectedPaths.join(", ") + "; actual: " + changedPaths.join(", "));
  }

  for (const [path, expectedContent] of expectedEntries) {
    const entry = targetTree.get(path);
    if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
      throw new Error("GitHub commit is missing the expected regular file: " + path);
    }
    const blobResponse = await github.rest.git.getBlob({ owner, repo, file_sha: entry.sha });
    const blob = blobResponse.data;
    if (!blob || blob.sha !== entry.sha || blob.encoding !== "base64" || typeof blob.content !== "string") {
      throw new Error("GitHub returned an unverifiable blob for: " + path);
    }
    const actualBytes = Buffer.from(blob.content, "base64");
    const expectedBytes = Buffer.from(String(expectedContent), "utf8");
    if (actualBytes.length !== blob.size || gitBlobSha(actualBytes) !== entry.sha || !actualBytes.equals(expectedBytes)) {
      throw new Error("GitHub commit blob content does not match the expected bytes for: " + path);
    }
  }

  return { commitSha, parentSha: expectedParentSha, treeSha: commit.tree.sha, changedPaths };
}

module.exports = { gitBlobSha, verifyCommitIntegrity };
