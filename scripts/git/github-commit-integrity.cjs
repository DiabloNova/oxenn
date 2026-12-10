"use strict";

function assertCommitIntegrity(commit, expected) {
  if (!commit || typeof commit !== "object") throw new Error("Generated commit response is missing.");
  const rawExpectedPaths = expected && expected.expectedPaths;
  if (!Array.isArray(rawExpectedPaths) || rawExpectedPaths.length === 0) throw new Error("Generated commit has no expected changed paths.");
  const expectedPaths = Array.from(new Set(rawExpectedPaths)).sort();
  if (expectedPaths.length !== rawExpectedPaths.length) throw new Error("Expected changed paths contain duplicates.");
  const actualSha = commit.sha;
  const actualTreeSha = commit.commit && commit.commit.tree && commit.commit.tree.sha ? commit.commit.tree.sha : commit.tree && commit.tree.sha;
  const parents = commit.parents;
  if (!expected.expectedSha || actualSha !== expected.expectedSha) throw new Error("Generated commit SHA does not match the created commit.");
  if (!expected.expectedTreeSha || actualTreeSha !== expected.expectedTreeSha) throw new Error("Generated commit tree does not match the validated tree.");
  if (!Array.isArray(parents) || parents.length !== 1 || !parents[0] || parents[0].sha !== expected.expectedParentSha) throw new Error("Generated commit must have exactly the expected single parent.");
  if (!Array.isArray(commit.files)) throw new Error("Generated commit changed-file list is unavailable; refusing publication.");
  const actualPaths = [];
  for (const file of commit.files) {
    if (!file || typeof file.filename !== "string" || !file.filename) throw new Error("Generated commit contains an invalid changed-file entry.");
    if (!["added", "modified"].includes(file.status)) throw new Error("Generated commit contains an unexpected file operation: " + file.filename);
    actualPaths.push(file.filename);
  }
  const sortedActualPaths = actualPaths.slice().sort();
  if (new Set(sortedActualPaths).size !== sortedActualPaths.length) throw new Error("Generated commit contains duplicate changed-file entries.");
  if (JSON.stringify(sortedActualPaths) !== JSON.stringify(expectedPaths)) throw new Error("Generated commit changed-file set does not match the staged file set.");
  return { sha: actualSha, parentSha: parents[0].sha, treeSha: actualTreeSha, changedPaths: sortedActualPaths };
}

module.exports = { assertCommitIntegrity };
