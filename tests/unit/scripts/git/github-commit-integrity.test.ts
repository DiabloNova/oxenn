import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const integrity = require("../../../../scripts/git/github-commit-integrity.cjs") as {
  gitBlobSha: (content: string | Buffer) => string;
  verifyCommitIntegrity: (args: {
    github: unknown;
    owner: string;
    repo: string;
    commitSha: string;
    expectedParentSha: string;
    expectedFiles: Record<string, string>;
  }) => Promise<{ commitSha: string; parentSha: string; treeSha: string; changedPaths: string[] }>;
};

function makeGitHub(options: {
  truncatedTree?: "base" | "candidate";
  extraPath?: boolean;
  wrongParent?: boolean;
  alteredContent?: boolean;
  missingCandidateSha?: boolean;
  wrongFetchedParentSha?: boolean;
  wrongTreeBlobSha?: boolean;
  mismatchedReturnedBlobSha?: boolean;
} = {}) {
  const content = options.alteredContent ? "tampered\n" : "expected\n";
  const actualBlobSha = integrity.gitBlobSha(content);
  const treeBlobSha = options.wrongTreeBlobSha ? "incorrect-tree-blob-sha" : actualBlobSha;
  const entries = [{ path: "docs/tasks_reports/repository_hygiene/example.md", mode: "100644", type: "blob", sha: treeBlobSha }];
  if (options.extraPath) entries.push({ path: "unexpected.txt", mode: "100644", type: "blob", sha: integrity.gitBlobSha("extra") });
  const blobs = new Map([[actualBlobSha, content], [integrity.gitBlobSha("extra"), "extra"]]);
  const baseCommit: { sha?: string; tree: { sha: string }; parents: Array<{ sha: string }> } = {
    sha: options.wrongFetchedParentSha ? "different-parent" : "base-commit",
    tree: { sha: "base-tree" },
    parents: [],
  };
  const candidateCommit: { sha?: string; tree: { sha: string }; parents: Array<{ sha: string }> } = {
    ...(options.missingCandidateSha ? {} : { sha: "candidate-commit" }),
    tree: { sha: "candidate-tree" },
    parents: [{ sha: options.wrongParent ? "other-parent" : "base-commit" }],
  };
  const commits = new Map<string, { sha?: string; tree: { sha: string }; parents: Array<{ sha: string }> }>([
    ["base-commit", baseCommit],
    ["candidate-commit", candidateCommit],
  ]);
  const treeCalls: Array<{ tree_sha: string; recursive: string }> = [];
  return {
    treeCalls,
    github: { rest: { git: {
      getCommit: async ({ commit_sha }: { commit_sha: string }) => ({ data: commits.get(commit_sha) }),
      getTree: async ({ tree_sha, recursive }: { tree_sha: string; recursive: string }) => {
        treeCalls.push({ tree_sha, recursive });
        return { data: {
          tree: tree_sha === "base-tree" ? [] : entries,
          truncated: options.truncatedTree === (tree_sha === "base-tree" ? "base" : "candidate"),
        } };
      },
      getBlob: async ({ file_sha }: { file_sha: string }) => {
        const value = blobs.get(file_sha) ?? content;
        return { data: {
          sha: options.mismatchedReturnedBlobSha ? "different-returned-blob-sha" : file_sha,
          size: Buffer.byteLength(value),
          encoding: "base64",
          content: Buffer.from(value).toString("base64"),
        } };
      },
    } } },
  };
}

const verificationArgs = {
  owner: "DiabloNova",
  repo: "oxenn",
  commitSha: "candidate-commit",
  expectedParentSha: "base-commit",
  expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
};

describe("GitHub commit integrity verifier", () => {
  it("verifies the exact parent, recursive trees, changed paths, and complete blob bytes", async () => {
    const fake = makeGitHub();
    const result = await integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github });
    expect(result.changedPaths).toEqual(["docs/tasks_reports/repository_hygiene/example.md"]);
    expect(fake.treeCalls.map((call) => call.tree_sha).sort()).toEqual(["base-tree", "candidate-tree"]);
    expect(fake.treeCalls.every((call) => call.recursive === "1")).toBe(true);
  });

  it("rejects a commit with an unexpected parent", async () => {
    const fake = makeGitHub({ wrongParent: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("parent does not match");
  });

  it("rejects a missing candidate commit SHA", async () => {
    const fake = makeGitHub({ missingCandidateSha: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("candidate commit identity");
  });

  it("rejects a fetched parent whose returned SHA differs from the requested parent", async () => {
    const fake = makeGitHub({ wrongFetchedParentSha: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("parent commit identity");
  });

  it("rejects changed paths outside the expected allowlist", async () => {
    const fake = makeGitHub({ extraPath: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("do not exactly match");
  });

  it("rejects a truncated candidate tree rather than treating partial results as proof", async () => {
    const fake = makeGitHub({ truncatedTree: "candidate" });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("truncated");
  });

  it("rejects a truncated base tree rather than treating partial results as proof", async () => {
    const fake = makeGitHub({ truncatedTree: "base" });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("truncated");
  });

  it("rejects a tree entry with an incorrect Git blob SHA even when fetched bytes look approved", async () => {
    const fake = makeGitHub({ wrongTreeBlobSha: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("does not match the expected bytes");
  });

  it("rejects a returned blob SHA that differs from the requested tree SHA", async () => {
    const fake = makeGitHub({ mismatchedReturnedBlobSha: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("unverifiable blob");
  });

  it("rejects blob content that differs from the approved bytes", async () => {
    const fake = makeGitHub({ alteredContent: true });
    await expect(integrity.verifyCommitIntegrity({ ...verificationArgs, github: fake.github })).rejects.toThrow("does not match the expected bytes");
  });
});
