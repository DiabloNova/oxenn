import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { assertCommitIntegrity } = require("../../../../scripts/git/github-commit-integrity.cjs") as {
  assertCommitIntegrity: (commit: Record<string, unknown>, expected: { expectedSha: string; expectedParentSha: string; expectedTreeSha: string; expectedPaths: string[] }) => { sha: string; parentSha: string; treeSha: string; changedPaths: string[] };
};

const expected = {
  expectedSha: "commit-sha",
  expectedParentSha: "main-sha",
  expectedTreeSha: "tree-sha",
  expectedPaths: ["ai_tasks/problem-register/REMEDIATION_PROGRESS.md", "ai_tasks/problem-register/events/2026-12.jsonl"],
};

const validCommit = () => ({
  sha: "commit-sha",
  commit: { tree: { sha: "tree-sha" } },
  parents: [{ sha: "main-sha" }],
  files: [
    { filename: "ai_tasks/problem-register/events/2026-12.jsonl", status: "added" },
    { filename: "ai_tasks/problem-register/REMEDIATION_PROGRESS.md", status: "modified" },
  ],
});

describe("GitHub generated-commit integrity guard", () => {
  it("accepts only the exact expected parent, tree, and changed-file set", () => {
    expect(assertCommitIntegrity(validCommit(), expected)).toEqual({
      sha: "commit-sha",
      parentSha: "main-sha",
      treeSha: "tree-sha",
      changedPaths: expected.expectedPaths,
    });
  });
  it("rejects a commit with an unexpected or missing parent", () => {
    expect(() => assertCommitIntegrity({ ...validCommit(), parents: [{ sha: "other-parent" }] }, expected)).toThrow("exactly the expected single parent");
    expect(() => assertCommitIntegrity({ ...validCommit(), parents: [{ sha: "main-sha" }, { sha: "second-parent" }] }, expected)).toThrow("exactly the expected single parent");
  });
  it("rejects a tree that differs from the staged tree", () => {
    expect(() => assertCommitIntegrity({ ...validCommit(), commit: { tree: { sha: "other-tree" } } }, expected)).toThrow("tree does not match");
  });
  it("rejects unexpected, missing, duplicate, deleted, or renamed paths", () => {
    expect(() => assertCommitIntegrity({ ...validCommit(), files: [...validCommit().files, { filename: "README.md", status: "modified" }] }, expected)).toThrow("changed-file set");
    expect(() => assertCommitIntegrity({ ...validCommit(), files: validCommit().files.slice(0, 1) }, expected)).toThrow("changed-file set");
    expect(() => assertCommitIntegrity({ ...validCommit(), files: [...validCommit().files, { filename: expected.expectedPaths[0], status: "modified" }] }, expected)).toThrow("duplicate changed-file");
    expect(() => assertCommitIntegrity({ ...validCommit(), files: [{ filename: expected.expectedPaths[0], status: "removed" }, validCommit().files[1]] }, expected)).toThrow("unexpected file operation");
  });
  it("fails closed when the changed-file list is unavailable or the expectation is empty", () => {
    expect(() => assertCommitIntegrity({ ...validCommit(), files: undefined }, expected)).toThrow("changed-file list is unavailable");
    expect(() => assertCommitIntegrity(validCommit(), { ...expected, expectedPaths: [] })).toThrow("no expected changed paths");
  });
});
