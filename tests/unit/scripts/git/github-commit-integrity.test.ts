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

function makeGitHub(options: { truncated?: boolean; extraPath?: boolean; wrongParent?: boolean; alteredContent?: boolean } = {}) {
  const content = options.alteredContent ? "tampered\n" : "expected\n";
  const blobSha = integrity.gitBlobSha(content);
  const entries = [{ path: "docs/tasks_reports/repository_hygiene/example.md", mode: "100644", type: "blob", sha: blobSha }];
  if (options.extraPath) entries.push({ path: "unexpected.txt", mode: "100644", type: "blob", sha: integrity.gitBlobSha("extra") });
  const blobs = new Map([[blobSha, content], [integrity.gitBlobSha("extra"), "extra"]]);
  const commits = new Map([
    ["base-commit", { sha: "base-commit", tree: { sha: "base-tree" }, parents: [] }],
    ["candidate-commit", { sha: "candidate-commit", tree: { sha: "candidate-tree" }, parents: [{ sha: options.wrongParent ? "other-parent" : "base-commit" }] }],
  ]);
  return {
    github: { rest: { git: {
      getCommit: async ({ commit_sha }: { commit_sha: string }) => ({ data: commits.get(commit_sha) }),
      getTree: async ({ tree_sha }: { tree_sha: string }) => ({ data: {
        tree: tree_sha === "base-tree" ? [] : entries,
        truncated: Boolean(options.truncated && tree_sha === "candidate-tree"),
      } }),
      getBlob: async ({ file_sha }: { file_sha: string }) => {
        const value = blobs.get(file_sha) ?? "";
        return { data: { sha: file_sha, size: Buffer.byteLength(value), encoding: "base64", content: Buffer.from(value).toString("base64") } };
      },
    } } },
  };
}

describe("GitHub commit integrity verifier", () => {
  it("verifies the exact parent, changed paths, and complete blob bytes", async () => {
    const fake = makeGitHub();
    const result = await integrity.verifyCommitIntegrity({
      github: fake.github, owner: "DiabloNova", repo: "oxenn", commitSha: "candidate-commit",
      expectedParentSha: "base-commit", expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
    });
    expect(result.changedPaths).toEqual(["docs/tasks_reports/repository_hygiene/example.md"]);
  });

  it("rejects a commit with an unexpected parent", async () => {
    const fake = makeGitHub({ wrongParent: true });
    await expect(integrity.verifyCommitIntegrity({
      github: fake.github, owner: "DiabloNova", repo: "oxenn", commitSha: "candidate-commit",
      expectedParentSha: "base-commit", expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
    })).rejects.toThrow("parent does not match");
  });

  it("rejects changed paths outside the expected allowlist", async () => {
    const fake = makeGitHub({ extraPath: true });
    await expect(integrity.verifyCommitIntegrity({
      github: fake.github, owner: "DiabloNova", repo: "oxenn", commitSha: "candidate-commit",
      expectedParentSha: "base-commit", expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
    })).rejects.toThrow("do not exactly match");
  });

  it("rejects truncated trees rather than treating partial results as proof", async () => {
    const fake = makeGitHub({ truncated: true });
    await expect(integrity.verifyCommitIntegrity({
      github: fake.github, owner: "DiabloNova", repo: "oxenn", commitSha: "candidate-commit",
      expectedParentSha: "base-commit", expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
    })).rejects.toThrow("truncated");
  });

  it("rejects blob content that differs from the approved bytes", async () => {
    const fake = makeGitHub({ alteredContent: true });
    await expect(integrity.verifyCommitIntegrity({
      github: fake.github, owner: "DiabloNova", repo: "oxenn", commitSha: "candidate-commit",
      expectedParentSha: "base-commit", expectedFiles: { "docs/tasks_reports/repository_hygiene/example.md": "expected\n" },
    })).rejects.toThrow("does not match the expected bytes");
  });
});
