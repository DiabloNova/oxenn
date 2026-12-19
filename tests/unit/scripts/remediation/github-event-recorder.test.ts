import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const integrity = require("../../../../scripts/git/github-commit-integrity.cjs") as { gitBlobSha: (content: string | Buffer) => string };
type GitHubStub = {
  rest: {
    git: {
      getRef: (args: { ref: string }) => Promise<{ data: { object: { sha: string } } }>;
      getCommit: (args: { commit_sha: string }) => Promise<{ data: { sha: string; tree: { sha: string }; parents: Array<{ sha: string }> } }>;
      getTree: (args: { tree_sha: string; recursive: string }) => Promise<{ data: { tree: Array<{ path: string; mode: string; type: string; sha: string }>; truncated: boolean } }>;
      getBlob: (args: { file_sha: string }) => Promise<{ data: { sha: string; size: number; encoding: string; content: string } }>;
      createBlob: (args: { content: string }) => Promise<{ data: { sha: string } }>;
      createTree: (args: { base_tree: string; tree: Array<{ path: string; mode: string; type: string; sha: string }> }) => Promise<{ data: { sha: string } }>;
      createCommit: (args: { tree: string; parents: string[]; message: string }) => Promise<{ data: { sha: string } }>;
      createRef: (args: { ref: string; sha: string }) => Promise<unknown>;
      updateRef: (args: { ref: string; sha: string; force: boolean }) => Promise<unknown>;
      deleteRef: (args: { ref: string }) => Promise<unknown>;
    };
    pulls: {
      list: (args: { state: string; head?: string; base?: string; per_page: number; page?: number }) => Promise<{ data: Array<{ number: number; state: string; merged: boolean; html_url: string; user: { login: string }; head: { ref: string; sha: string; repo: { full_name: string } }; base: { ref: string } }> }>;
      listFiles: (args: { pull_number: number; per_page: number; page: number }) => Promise<{ data: Array<{ filename: string }> }>;
      create: (args: { title: string; head: string; base: string; body: string }) => Promise<{ data: { number: number; html_url: string; head: { ref: string; sha: string }; base: { ref: string } } }>;
    };
    repos: {
      getContent: (args: { path: string }) => Promise<{ data: unknown }>;
      compareCommits: (args: { base: string; head: string }) => Promise<{ data: { status: string; merge_base_commit: { sha: string } } }>;
    };
  };
};
const recorder = require("../../../../scripts/remediation/github-event-recorder.cjs") as {
  appendEventIfNew: (existing: string, record: { event_id: string }) => { content: string; appended: boolean };
  directFindingId: (path: string) => string | null;
  eventIdFor: (eventType: string, pullRequest: Record<string, unknown> | null, workflowRun: Record<string, unknown> | null) => string;
  extractFindingIds: (pullRequest: Record<string, unknown>, files: Array<{ filename: string }>) => string[];
  extractExplicitFindingIds: (body: string) => string[];
  hasFindingVerificationApproval: (content: string) => boolean;
  isRecorderOwnedPullRequest: (pullRequest: Record<string, unknown>, owner: string, repo: string) => boolean;
  hasCompleteAcceptanceCriteria: (content: string) => boolean;
  applyEventCorrections: (records: Array<Record<string, unknown>>) => Array<Record<string, unknown>>;
  readFile: (github: GitHubStub, owner: string, repo: string, path: string, ref: string) => Promise<{ sha: string; content: string } | null>;
  recordGitHubEvent: (args: { github: GitHubStub; context: { eventName: string; repo: { owner: string; repo: string }; payload: Record<string, unknown> }; core: { info: (message: string) => void; warning: (message: string) => void } }) => Promise<void>;
  buildFindingAssociation: (candidateIds: string[], explicitIds: string[], fileFindingIds: Array<{ finding_id: string | null; path: string }>) => { candidate_finding_ids: string[]; explicit_finding_ids: string[]; finding_ids: string[] };
  statusForRecord: (record: Record<string, unknown>) => string | null;
  updateFindingStatus: (content: string, status: string, details: string) => { content: string; changed: boolean; valid: boolean; protected?: boolean };
  updateLedgerRow: (content: string, findingId: string, status: string, evidence: string, commitLink: string | null) => { content: string; changed: boolean; previousStatus: string | null };
  hasCanonicalFindingMapping: (record: Record<string, unknown>) => boolean;
  findFindingPaths: (github: GitHubStub, owner: string, repo: string, ref: string, ids: string[]) => Promise<Record<string, string>>;
  persistRecords: (github: GitHubStub, owner: string, repo: string, records: Array<Record<string, unknown>>, core: { info: () => void; warning: (message: string) => void }) => Promise<void>;
};

const canonicalMapping = {
  mapping_complete: true,
  canonical_mapping_complete: true,
  canonical_finding_paths: { "DOC-001": "ai_tasks/problem-register/findings/015-DOC-001.md" },
  file_finding_ids: [{ finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
};

describe("GitHub remediation event recorder", () => {
  it("allows completed CI workflow_run events from main pushes and manual dispatches only", () => {
    const workflow = readFileSync(".github/workflows/remediation-event-recorder.yml", "utf8");
    expect(workflow).toContain("github.event.workflow_run.event == 'push'");
    expect(workflow).toContain("github.event.workflow_run.event == 'workflow_dispatch'");
    expect(workflow).toContain("github.event.workflow_run.head_branch == 'main'");
    expect(workflow).toContain("github.event.workflow_run.head_repository.full_name == github.repository");
  });
  it("extracts and deduplicates finding IDs from branch names, PR text, and finding paths", () => {
    const ids = recorder.extractFindingIds(
      {
        title: "Remediate DOC-001 and DB-002",
        body: "Related finding: SRC-003\nFinding-IDs: SCR-001",
        head: { ref: "investigation/015-doc-001-scope" },
      },
      [{ filename: "ai_tasks/problem-register/findings/016-DOC-002.md" }],
    );
    expect(ids).toEqual(["DB-002", "DOC-001", "DOC-002", "SCR-001"]);
  });

  it("ignores incidental ID-like substrings in branch and title hints", () => {
    const candidates = recorder.extractFindingIds({
      title: "Fix SHA-256 and DOC-003",
      head: { ref: "fix/doc-003-tenant-2026-11-10" },
    }, []);
    expect(candidates).toEqual(["DOC-003", "SHA-256"]);
    const association = recorder.buildFindingAssociation(candidates, [], [
      { finding_id: "DOC-003", path: "ai_tasks/problem-register/findings/017-DOC-003.md" },
    ]);
    expect(association.finding_ids).toEqual(["DOC-003"]);
    expect(association.candidate_finding_ids).toContain("SHA-256");
  });

  it("keeps explicitly referenced unknown IDs in the fail-closed mapping set", () => {
    const explicit = recorder.extractExplicitFindingIds("Finding-IDs: DOC-003, SHA-256");
    expect(explicit).toEqual(["DOC-003", "SHA-256"]);
    const association = recorder.buildFindingAssociation(["DOC-003", "SHA-256"], explicit, [
      { finding_id: "DOC-003", path: "ai_tasks/problem-register/findings/017-DOC-003.md" },
    ]);
    expect(association.finding_ids).toEqual(["DOC-003", "SHA-256"]);
    expect(recorder.hasCanonicalFindingMapping({
      finding_ids: association.finding_ids,
      mapping_complete: true,
      canonical_mapping_complete: true,
      canonical_finding_paths: { "DOC-003": "ai_tasks/problem-register/findings/017-DOC-003.md" },
      file_finding_ids: [{ finding_id: "DOC-003", path: "ai_tasks/problem-register/findings/017-DOC-003.md" }],
    })).toBe(false);
  });

  it("recognizes only canonical numbered finding record paths", () => {
    expect(recorder.directFindingId("ai_tasks/problem-register/findings/015-DOC-001.md")).toBe("DOC-001");
    expect(recorder.directFindingId("src/scripts/verify.ts")).toBeNull();
  });

  it("does not resolve a finding from a pre-merge CI success", () => {
    expect(recorder.statusForRecord({
      event_type: "workflow_run.completed",
      finding_ids: ["DOC-001"],
      is_post_merge_main_ci: false,
      workflow_run: { conclusion: "success" },
    })).toBeNull();
  });

  it("requires explicit per-finding approval and completed acceptance criteria in addition to exact post-merge CI", () => {
    const base = {
      event_type: "workflow_run.completed",
      finding_ids: ["DOC-001"],
      is_post_merge_main_ci: true,
      ...canonicalMapping,
      workflow_run: { conclusion: "success" },
      acceptance_criteria_complete: true,
    };
    expect(recorder.statusForRecord(base)).toBe("Verified complete");
    expect(recorder.statusForRecord({ ...base, acceptance_criteria_complete: false })).toBeNull();
  });

  it("does not resolve when post-merge CI fails or file mapping is incomplete", () => {
    expect(recorder.statusForRecord({
      event_type: "workflow_run.completed",
      finding_ids: ["DOC-001"],
      is_post_merge_main_ci: true,
      ...canonicalMapping,
      workflow_run: { conclusion: "failure" },
    })).toBe("Integrated — verification failed");
    expect(recorder.statusForRecord({
      event_type: "workflow_run.completed",
      finding_ids: ["DOC-001"],
      is_post_merge_main_ci: true,
      ...canonicalMapping,
      mapping_complete: false,
      workflow_run: { conclusion: "success" },
    })).toBeNull();
  });

  it("does not transition on a cancelled or skipped post-merge CI run", () => {
    expect(recorder.statusForRecord({
      event_type: "workflow_run.completed",
      finding_ids: ["DOC-001"],
      is_post_merge_main_ci: true,
      ...canonicalMapping,
      workflow_run: { conclusion: "cancelled" },
    })).toBeNull();
  });

  it("marks merged and unmerged PR closures as distinct non-resolved states", () => {
    expect(recorder.statusForRecord({
      event_type: "pull_request.closed",
      finding_ids: ["DOC-001"],
      ...canonicalMapping,
      pull_request: { number: 122, merged: true },
    })).toBe("Integrated — verification pending");
    expect(recorder.statusForRecord({
      event_type: "pull_request.closed",
      finding_ids: ["DOC-001"],
      pull_request: { number: 123, merged: false },
    })).toBe("Closed without merge");
  });

  it("does not downgrade a main-verified ledger row when a delayed close event arrives", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Verified complete** — merged to main | [642ca184](https://github.com/example/commit/642ca184) | evidence |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Integrated — verification pending", "pending", null);
    expect(result.changed).toBe(false);
    expect(result.content).toBe(row);
  });

  it("preserves verified ledger status details on a later successful verification", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Verified complete** — merged to main; CI passed | — | prior evidence |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Verified complete", "new evidence", "[abcdef12](https://example.test/commit/abcdef12)");
    expect(result.content).toContain("merged to main; CI passed");
    expect(result.content).toContain("prior evidence");
    expect(result.content).toContain("abcdef12");
  });

  it("rejects a delayed pending event from the same PR after a failed verification", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification failed** | — | [PR #125](https://example.test/pull/125) |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Integrated — verification pending", "[PR #125](https://example.test/pull/125)", null);
    expect(result.changed).toBe(false);
    expect(result.content).toBe(row);
  });

  it("allows a new merged PR to retry a previously failed finding", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification failed** | — | [PR #124](https://example.test/pull/124) |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Integrated — verification pending", "[PR #125](https://example.test/pull/125)", null);
    expect(result.changed).toBe(true);
    expect(result.content).toContain("Integrated — verification pending");
    expect(result.content).toContain("PR #124");
    expect(result.content).toContain("PR #125");
  });

  it("allows a branch-only verified row to advance to integration-pending", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Verified complete** — investigation branch only | — | evidence |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Integrated — verification pending", "PR evidence", null);
    expect(result.changed).toBe(true);
    expect(result.content).toContain("Integrated — verification pending");
  });

  it("updates exactly one canonical Status line in bold or plain format, without treating historical labels as current status", () => {
    const original = "# Finding\n\n## Source\n- Finding ID: DOC-001\n- Status: **In progress**.\n";
    const updated = recorder.updateFindingStatus(original, "Verified complete on main", "PR #122 and CI run #42584501166 passed");
    expect(updated.changed).toBe(true);
    expect(updated.content).toContain("Verified complete on main");
    const plain = recorder.updateFindingStatus("# Finding\n\n## Source\n- Status: missing preflight confirmed; production validity unknown\n", "Integrated — verification pending", "PR #125 merged");
    expect(plain.valid).toBe(true);
    expect(plain.content).toContain("- Status: **Integrated — verification pending**");
    expect(recorder.updateFindingStatus("# Finding\n\n## Source\n- Status in source audit: confirmed static defect\n", "Verified complete", "").valid).toBe(false);
    expect(recorder.updateFindingStatus("# Finding\n\n## Source\n- Status: **A**.\n- Status: B\n", "Verified complete", "").changed).toBe(false);
  });

  it("requires exact canonical paths for every finding in a mixed-ID event", () => {
    expect(recorder.hasCanonicalFindingMapping({
      finding_ids: ["DOC-001", "SCR-999"],
      mapping_complete: true,
      canonical_mapping_complete: true,
      canonical_finding_paths: { "DOC-001": "ai_tasks/problem-register/findings/015-DOC-001.md" },
      file_finding_ids: [{ finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
    })).toBe(false);
  });

  it("finds canonical finding files without a filename-case mismatch", async () => {
    const github = { rest: { repos: { getContent: async () => ({ data: [
      { type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
    ] }) } } };
    await expect(recorder.findFindingPaths(github as unknown as GitHubStub, "DiabloNova", "oxenn", "main", ["DOC-001"]))
      .resolves.toEqual({ "DOC-001": "ai_tasks/problem-register/findings/015-DOC-001.md" });
  });

  it("preserves prior ledger evidence and fills a missing verified commit link", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification pending** | — | [Investigation](https://example.test/old) |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Verified complete", "[PR](https://example.test/pr)", "[abcdef12](https://example.test/commit/abcdef123456)");
    expect(result.content).toContain("https://example.test/old");
    expect(result.content).toContain("https://example.test/pr");
    expect(result.content).toContain("https://example.test/commit/abcdef123456");
  });

  it("replaces a stale verified commit when a non-verified finding advances", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification pending** | [oldsha1](https://example.test/commit/oldsha1) | [Prior](https://example.test/prior) |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Verified complete", "[PR #125](https://example.test/pull/125)", "[newsha22](https://example.test/commit/newsha22)");
    expect(result.content).toContain("https://example.test/commit/newsha22");
    expect(result.content).not.toContain("https://example.test/commit/oldsha1");
    expect(result.content).toContain("https://example.test/prior");
  });

  it("preserves the verified commit of a finding already verified on main", () => {
    const row = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Verified complete** — merged to main | [oldsha1](https://example.test/commit/oldsha1) | prior evidence |";
    const result = recorder.updateLedgerRow(row, "DOC-001", "Verified complete", "new evidence", "[newsha22](https://example.test/commit/newsha22)");
    expect(result.content).toContain("https://example.test/commit/oldsha1");
    expect(result.content).not.toContain("https://example.test/commit/newsha22");
  });

  it("allows a branch-only verified Finding to advance to main verification", () => {
    const previous = "- Status: **Verified complete** — investigation branch only.";
    const result = recorder.updateFindingStatus(previous, "Verified complete", "PR #125; exact main merge CI passed");
    expect(result.changed).toBe(true);
    expect(result.content).toContain("PR #125; exact main merge CI passed");
    expect(result.content).not.toContain("investigation branch only");
  });

  it("allows a new PR to retry a failed Finding while rejecting a delayed event from the same PR", () => {
    const previous = "- Status: **Integrated — verification failed** (PR #124; see CI run #42).";
    const next = recorder.updateFindingStatus(previous, "Integrated — verification pending", "PR #125 merged; post-merge CI pending");
    expect(next.changed).toBe(true);
    const delayed = recorder.updateFindingStatus(previous, "Integrated — verification pending", "PR #124 merged; post-merge CI pending");
    expect(delayed.changed).toBe(false);
    expect(delayed.content).toBe(previous);
  });

  it("preserves the original details of a Finding already verified on main", () => {
    const previous = "- Status: **Verified complete** (PR #123; exact main merge CI passed).";
    const result = recorder.updateFindingStatus(previous, "Verified complete", "PR #125; later successful CI event");
    expect(result.changed).toBe(false);
    expect(result.content).toBe(previous);
    expect(result.protected).toBe(true);
  });

  it("does not downgrade a persisted verified Finding status with event details", () => {
    const original = "# Finding\n- Status: **Verified complete** (merged to main; post-merge CI passed).\n";
    const result = recorder.updateFindingStatus(original, "Integrated — verification pending", "late close event");
    expect(result.changed).toBe(false);
    expect(result.content).toBe(original);
  });

  it("uses deterministic event IDs and appends each event only once", () => {
    const id = recorder.eventIdFor(
      "workflow_run.completed",
      { number: 122 },
      { id: 42584501166, run_attempt: 1 },
    );
    expect(id).toBe("workflow_run.completed:42584501166:1:122");
    const first = recorder.appendEventIfNew("", { event_id: id });
    const second = recorder.appendEventIfNew(first.content, { event_id: id });
    expect(first.appended).toBe(true);
    expect(second.appended).toBe(false);
    expect(second.content).toBe(first.content);
  });

  function makeFakeGitHub(options: { progress?: string; finding?: string; findingDirectory?: Array<{ type: string; name: string; path: string }>; event?: string; updateRef?: (call: number, ref: string) => Promise<void>; getContentFailure?: number; raceBranchAfterPrCreate?: boolean; failBranchRefAfterPrCreate?: boolean; publicationLockExists?: boolean; mainChangedPaths?: Array<string | { filename: string; previous_filename?: string }>; openPullRequests?: Array<{ number: number; state: string; merged: boolean; html_url: string; user: { login: string }; head: { ref: string; sha: string; repo: { full_name: string } }; base: { ref: string }; files?: Array<string | { filename: string; previous_filename?: string }> }> } = {}) {
    const progress = options.progress ?? "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification pending** | — | [Prior](https://example.test/prior) |\n";
    const finding = options.finding ?? "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n- Verification approval: **Approved**\n\n## Verification criteria\n- [x] The remediation-specific acceptance test passes.\n";
    let event = options.event;
    const blobs: string[] = [];
    const createdTags: string[] = [];
    const forceFlags: boolean[] = [];
    const createdRefs: string[] = [];
    const updatedRefs: string[] = [];
    const pullRequests: Array<{ number: number; state: string; merged: boolean; html_url: string; user: { login: string }; head: { ref: string; sha: string; repo: { full_name: string } }; base: { ref: string }; title?: string; body?: string; files?: Array<string | { filename: string; previous_filename?: string }> }> = options.openPullRequests ? [...options.openPullRequests] : [];
    const baseTreeContent = "unchanged base content\n";
    const baseTreeBlobSha = integrity.gitBlobSha(baseTreeContent);
    const blobContents = new Map<string, string>([[baseTreeBlobSha, baseTreeContent]]);
    const trees = new Map<string, Array<{ path: string; mode: string; type: string; sha: string }>>([["tree-base", [
      { path: "README.md", mode: "100644", type: "blob", sha: baseTreeBlobSha },
    ]]]);
    const commits = new Map<string, { sha: string; tree: { sha: string }; parents: Array<{ sha: string }> }>([["base-1", { sha: "base-1", tree: { sha: "tree-base" }, parents: [] }]]);
    const branchRefs = new Map<string, string>(options.publicationLockExists ? [["tags/automation/remediation-recorder-publication-lock", "base-1"]] : []);
    const progressRefs: Array<string | undefined> = [];
    let mainSha = "base-1";
    let pullRequestCreated = false;
    let mainAncestryValid = true;
    let updateCalls = 0;
    const missing = (status = 404) => Object.assign(new Error("not found"), { status });
    const encode = (content: string) => ({ data: { type: "file", encoding: "base64", content: Buffer.from(content).toString("base64"), sha: "blob-sha" } });
    const github = { rest: {
      git: {
        getRef: async ({ ref }: { ref: string }) => {
          if (ref === "heads/main") return { data: { object: { type: "commit", sha: mainSha } } };
          if (pullRequestCreated && options.failBranchRefAfterPrCreate && ref.startsWith("heads/automation/")) {
            throw Object.assign(new Error("temporary ref lookup failure"), { status: 503 });
          }
          const sha = branchRefs.get(ref);
          if (!sha) throw missing();
          return { data: { object: { type: "commit", sha } } };
        },
        getCommit: async ({ commit_sha }: { commit_sha: string }) => {
          const commit = commits.get(commit_sha);
          if (!commit) throw missing();
          return { data: commit };
        },
        getTree: async ({ tree_sha, recursive }: { tree_sha: string; recursive: string }) => {
          if (recursive !== "1") throw new Error("tree verification must request recursive results");
          return { data: { tree: trees.get(tree_sha) ?? [], truncated: false } };
        },
        getBlob: async ({ file_sha }: { file_sha: string }) => {
          const content = blobContents.get(file_sha);
          if (content === undefined) throw missing();
          return { data: { sha: file_sha, size: Buffer.byteLength(content), encoding: "base64", content: Buffer.from(content).toString("base64") } };
        },
        createBlob: async ({ content }: { content: string }) => {
          blobs.push(content);
          const sha = integrity.gitBlobSha(content);
          blobContents.set(sha, content);
          return { data: { sha } };
        },
        createTree: async ({ base_tree, tree }: { base_tree: string; tree: Array<{ path: string; mode: string; type: string; sha: string }> }) => {
          const baseEntries = trees.get(base_tree);
          if (!baseEntries) throw new Error("candidate tree must extend the requested base tree");
          trees.set("tree-new", [...baseEntries, ...tree]);
          return { data: { sha: "tree-new" } };
        },
        createCommit: async ({ tree, parents }: { tree: string; parents: string[]; message: string }) => {
          commits.set("commit-new", { sha: "commit-new", tree: { sha: tree }, parents: parents.map((sha) => ({ sha })) });
          return { data: { sha: "commit-new" } };
        },
        createRef: async ({ ref, sha }: { ref: string; sha: string }) => {
          const normalizedRef = ref.replace(/^refs\//, "");
          if (branchRefs.has(normalizedRef)) throw Object.assign(new Error("already exists"), { status: 422 });
          branchRefs.set(normalizedRef, sha);
          if (normalizedRef.startsWith("heads/")) createdRefs.push(ref);
          if (normalizedRef.startsWith("tags/") && normalizedRef !== "tags/automation/remediation-recorder-publication-lock") createdTags.push(ref);
        },
        deleteRef: async ({ ref }: { ref: string }) => { branchRefs.delete(ref); },
        updateRef: async ({ ref, sha, force }: { ref: string; sha: string; force: boolean }) => {
          updateCalls += 1;
          updatedRefs.push(ref);
          forceFlags.push(force);
          if (options.updateRef) await options.updateRef(updateCalls, ref);
          branchRefs.set(ref, sha);
        },
      },
      pulls: {
        list: async ({ head, base, state }: { state: string; head?: string; base?: string; per_page: number; page?: number }) => {
          const branch = head ? head.split(":")[1] : null;
          return { data: pullRequests.filter((pullRequest) => (!branch || pullRequest.head.ref === branch) && (!base || pullRequest.base.ref === base) && (state === "all" || pullRequest.state === state)) };
        },
        listFiles: async ({ pull_number }: { pull_number: number; per_page: number; page: number }) => {
          const pullRequest = pullRequests.find((item) => item.number === pull_number);
          return { data: (pullRequest?.files || []).map((file) => typeof file === "string" ? { filename: file } : file) };
        },
        create: async ({ title, head, base, body }: { title: string; head: string; base: string; body: string }) => {
          const headSha = branchRefs.get("heads/" + head) ?? "commit-new";
          const commitData = commits.get(headSha);
          const treeEntries = commitData ? (trees.get(commitData.tree.sha) ?? []) : [];
          const files = treeEntries.filter((entry) => entry.path !== "README.md").map((entry) => entry.path);
          const pullRequest = { number: 999, state: "open", merged: false, html_url: "https://example.test/pull/999", user: { login: "github-actions[bot]" }, head: { ref: head, sha: headSha, repo: { full_name: "DiabloNova/oxenn" } }, base: { ref: base }, title, body, files };
          pullRequests.push(pullRequest);
          pullRequestCreated = true;
          if (options.raceBranchAfterPrCreate) branchRefs.set("heads/" + head, "commit-raced");
          return { data: pullRequest };
        },
        update: async ({ pull_number, state }: { pull_number: number; state: string }) => {
          const pullRequest = pullRequests.find((item) => item.number === pull_number);
          if (!pullRequest) throw missing();
          pullRequest.state = state;
          return { data: pullRequest };
        },
      },
      repos: {
        compareCommits: async ({ base, head }: { base: string; head: string }) => ({ data: {
          status: base === head ? "identical" : (mainAncestryValid && base === "base-1" && head === "base-2" ? "ahead" : "behind"),
          merge_base_commit: { sha: mainAncestryValid ? base : "unrelated-base" },
          files: (base === "base-1" && head === "base-2" ? (options.mainChangedPaths ?? []) : []).map((file) => typeof file === "string" ? { filename: file } : file),
        } }),
        getContent: async ({ path, ref }: { path: string; ref?: string }) => {
          if (options.getContentFailure && path.endsWith("REMEDIATION_PROGRESS.md")) throw missing(options.getContentFailure);
          if (path === "ai_tasks/problem-register/REMEDIATION_PROGRESS.md") {
            progressRefs.push(ref);
            return encode(ref === "base-2" ? progress + "<!-- advanced main revision -->\\n" : progress);
          }
          if (path === "ai_tasks/problem-register/events") {
            const commit = ref ? commits.get(ref) : undefined;
            const entries = commit ? (trees.get(commit.tree.sha) ?? []).filter((entry) => entry.path.startsWith("ai_tasks/problem-register/events/")) : [];
            if (entries.length > 0) return { data: entries.map((entry) => ({ type: "file", name: entry.path.split("/").pop(), path: entry.path })) };
            return { data: event === undefined ? [] : [{ type: "file", name: "2026-11.jsonl", path: "ai_tasks/problem-register/events/2026-11.jsonl" }] };
          }
          if (path.startsWith("ai_tasks/problem-register/events/")) {
            const commit = ref ? commits.get(ref) : undefined;
            const entry = commit && (trees.get(commit.tree.sha) ?? []).find((item) => item.path === path);
            if (entry) {
              const content = blobContents.get(entry.sha);
              if (content === undefined) throw missing();
              return encode(content);
            }
            return event === undefined ? Promise.reject(missing()) : encode(event);
          }
          if (path === "ai_tasks/problem-register/findings") return { data: ref === "base-2" ? [] : (options.findingDirectory ?? [{ type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }]) };
          if (path === "ai_tasks/problem-register/findings/015-DOC-001.md") return encode(finding);
          throw missing();
        },
      },
    } };
    return {
      github, blobs, forceFlags, createdRefs, createdTags, updatedRefs, pullRequests, branchRefs, progressRefs,
      mergePublishedEvent(deleteBranch = false) {
        event = JSON.stringify({ ...mergedRecord, event_file: "ai_tasks/problem-register/events/2026-11.jsonl" }) + "\n";
        mainSha = "commit-new";
        if (pullRequests[0]) { pullRequests[0].state = "closed"; pullRequests[0].merged = true; }
        if (deleteBranch && createdRefs[0]) branchRefs.delete(createdRefs[0].replace(/^refs\//, ""));
      },
      advanceMain() { commits.set("base-2", { sha: "base-2", tree: { sha: "tree-base" }, parents: [{ sha: "base-1" }] }); mainSha = "base-2"; },
      rewriteMainHistory() {
        commits.set("base-2", { sha: "base-2", tree: { sha: "tree-base" }, parents: [{ sha: "unrelated-base" }] });
        mainAncestryValid = false;
        mainSha = "base-2";
      },
      get updateCalls() { return updateCalls; },
    };
  }

  const mergedRecord = {
    schema_version: 1,
    repository: "DiabloNova/oxenn",
    event_id: "workflow_run.completed:42:1:125",
    event_type: "workflow_run.completed",
    occurred_at: "2026-11-09T15:00:00Z",
    repository_url: "https://github.com/DiabloNova/oxenn",
    finding_ids: ["DOC-001"],
    candidate_finding_ids: [],
    explicit_finding_ids: [],
    mapping_complete: true,
    is_post_merge_main_ci: true,
    pull_request: { number: 125, url: "https://github.com/DiabloNova/oxenn/pull/125", merged: true, merge_commit_sha: "abcdef1234567890" },
    workflow_run: { id: 42, url: "https://github.com/DiabloNova/oxenn/actions/runs/42", conclusion: "success", head_sha: "abcdef1234567890" },
    changed_files: [{ path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
    file_finding_ids: [{ finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
  };

  function getPersistedEvent(blobs: string[], eventId: string): Record<string, unknown> | undefined {
    for (const blob of blobs) {
      for (const line of blob.split(/\r?\n/).filter(Boolean)) {
        try {
          const parsed = JSON.parse(line) as Record<string, unknown>;
          if (parsed.event_id === eventId) return parsed;
        } catch {
          // Other blobs are Markdown; only JSONL event records are relevant here.
        }
      }
    }
    return undefined;
  }

  it("requires exactly one explicit approval declaration in the canonical Finding file", () => {
    expect(recorder.hasFindingVerificationApproval("## Source\n- Verification approval: **Approved**\n")).toBe(true);
    expect(recorder.hasFindingVerificationApproval("## Source\n- Verification approval: **Approved**\n## Source\n- Verification approval: **Approved**\n")).toBe(false);
    expect(recorder.hasFindingVerificationApproval("## Source\n- Verification approval: **Pending**\n")).toBe(false);
    expect(recorder.hasFindingVerificationApproval("- Verification approval: **Approved**\n")).toBe(false);
    expect(recorder.hasFindingVerificationApproval("## Source\n- Verification approval: **Approved**\n- Verification approval: **Approved**\n")).toBe(false);
  });

  it("requires a non-empty Verification criteria checklist with every item checked", () => {
    expect(recorder.hasCompleteAcceptanceCriteria("## Verification criteria\n- [x] Test passes\n")).toBe(true);
    expect(recorder.hasCompleteAcceptanceCriteria("## Verification criteria\n- [x] Test passes\n- [ ] Runtime evidence pending\n")).toBe(false);
    expect(recorder.hasCompleteAcceptanceCriteria("## Verification criteria\n- Test passes\n")).toBe(false);
    expect(recorder.hasCompleteAcceptanceCriteria("## Verification criteria\n- [x] First\n## Verification criteria\n- [x] Duplicate\n")).toBe(false);
  });

  it("applies append-only correction events as overlays without mutating original event records", () => {
    const original = { event_id: "evt-1", event_type: "pull_request.closed", file_finding_ids: [{ path: "docs/guide.md", finding_id: "DOC-001" }] };
    const correction = { event_id: "correction-1", event_type: "event_record.correction", corrects_event_id: "evt-1", corrected_fields: { file_finding_ids: [{ path: "ai_tasks/problem-register/findings/015-DOC-001.md", finding_id: "DOC-001" }] } };
    const result = recorder.applyEventCorrections([original, correction]);
    expect(result).toHaveLength(1);
    expect(result[0].file_finding_ids).toEqual(correction.corrected_fields.file_finding_ids);
    expect(result[0].correction_event_ids).toEqual(["correction-1"]);
    expect(original.file_finding_ids[0].path).toBe("docs/guide.md");
  });

  it("reads Contents API files over 1 MB through the Git Blobs API fallback", async () => {
    const largeContent = "x".repeat(1024 * 1024 + 10);
    const github = { rest: {
      repos: { getContent: async () => ({ data: { type: "file", encoding: "none", content: "", sha: "large-blob", size: largeContent.length } }) },
      git: { getBlob: async () => ({ data: { sha: "large-blob", size: largeContent.length, encoding: "base64", content: Buffer.from(largeContent).toString("base64") } }) },
    } } as unknown as GitHubStub;
    await expect(recorder.readFile(github, "DiabloNova", "oxenn", "large.jsonl", "main"))
      .resolves.toEqual({ sha: "large-blob", content: largeContent });
  });

  it("rotates a full monthly JSONL file into a bounded numbered shard", async () => {
    const fullShard = "x".repeat(900 * 1024);
    const fake = makeFakeGitHub({ event: fullShard });
    const record: Record<string, unknown> = {
      event_id: "pull_request.closed:125:2026-11-10T00:00:00Z:unmerged-shard",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-10T00:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["DOC-001"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 125, merged: false },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.event_file).toBe("ai_tasks/problem-register/events/2026-11-001.jsonl");
    expect(fake.blobs.some((blob) => blob.includes(record.event_id as string))).toBe(true);
  });

  it("does not verify a finding from a canonical file edit and successful CI without explicit approval", async () => {
    const record: Record<string, unknown> = { ...mergedRecord };
    const findingWithoutApproval = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n\n## Verification criteria\n- [x] Acceptance test passes\n";
    const fake = makeFakeGitHub({ finding: findingWithoutApproval });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.verification_rejected).toBe(true);
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("- Status: **Verified complete**"))).toBe(false);
    expect(fake.blobs.some((blob) => blob.includes(record.event_id as string))).toBe(true);
  });

  it("does not verify when explicit approval exists but acceptance criteria remain unchecked", async () => {
    const finding = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n- Verification approval: **Approved**\n\n## Verification criteria\n- [ ] Runtime evidence pending\n";
    const fake = makeFakeGitHub({ finding });
    const record: Record<string, unknown> = { ...mergedRecord };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.verification_rejected).toBe(true);
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("- Status: **Verified complete**"))).toBe(false);
  });

  it("does not persist pre-merge CI runs to main", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord, is_post_merge_main_ci: false }], { info: () => {}, warning: () => {} });
    expect(fake.updateCalls).toBe(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("fails closed for a mixed valid/unknown finding set without changing the ledger", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = { ...mergedRecord, finding_ids: ["DOC-001", "SCR-999"] };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("Integrated — verification pending"))).toBe(false);
    expect(fake.updateCalls).toBe(1);
  });

  it("keeps a same-PR delayed merge-close event from downgrading failed post-merge CI", async () => {
    const progress = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification failed** | — | [PR #125](https://example.test/pull/125) |\n";
    const finding = "# DOC-001\n- Status: **Integrated — verification failed** (PR #125; see CI run #42).\n";
    const fake = makeFakeGitHub({ progress, finding });
    const record: Record<string, unknown> = {
      ...mergedRecord,
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:abcdef1234567890",
      event_type: "pull_request.closed",
      workflow_run: null,
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.resulting_statuses).toEqual({});
    expect(stored?.transition_rejected).toBe(true);
    expect(stored?.canonical_mapping_complete).toBe(true);
    expect(fake.blobs).toHaveLength(1);
    expect(fake.blobs[0]).toContain(record.event_id);
  });

  it("does not commit an unrelated closed PR whose candidate ID has no canonical finding file", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = {
      event_id: "pull_request.closed:101:2026-11-09T15:00:00Z:unmerged",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["FIX-101"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 101, merged: false },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.blobs).toHaveLength(0);
    expect(fake.updateCalls).toBe(0);
  });

  it("retains an unmerged PR as evidence only when its candidate resolves to a real finding file", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = {
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:unmerged",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["DOC-001"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 125, merged: false },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.recognized_candidate_finding_ids).toEqual(["DOC-001"]);
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.updateCalls).toBe(1);
  });

  it("does not mirror merged PR or post-merge CI events with no finding-ID reference", async () => {
    for (const event of [
      { event_type: "pull_request.closed", pull_request: { number: 125, merged: true } },
      { event_type: "workflow_run.completed", is_post_merge_main_ci: true, pull_request: { number: 125, merged: true, merge_commit_sha: "abcdef1234567890" }, workflow_run: { id: 42, conclusion: "success", head_sha: "abcdef1234567890" } },
    ]) {
      const fake = makeFakeGitHub();
      const record: Record<string, unknown> = {
        event_id: `${event.event_type}:no-finding-reference`,
        occurred_at: "2026-11-09T15:00:00Z",
        finding_ids: [],
        candidate_finding_ids: [],
        file_finding_ids: [],
        mapping_complete: true,
        changed_files: [],
        ...event,
      };
      await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
      expect(fake.blobs).toHaveLength(0);
      expect(fake.updateCalls).toBe(0);
    }
  });

  it("does not retain a merged candidate-only event when its ID has no canonical finding file", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = {
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:merged-candidate-only",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["FIX-101"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 125, merged: true },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.blobs).toHaveLength(0);
    expect(fake.updateCalls).toBe(0);
  });

  it("does not retain exact post-merge candidate-only CI without a canonical finding match", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = {
      event_id: "workflow_run.completed:42:1:125:candidate-only",
      event_type: "workflow_run.completed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["FIX-101"],
      file_finding_ids: [],
      mapping_complete: true,
      is_post_merge_main_ci: true,
      pull_request: { number: 125, merged: true, merge_commit_sha: "abcdef1234567890" },
      workflow_run: { id: 42, conclusion: "success", head_sha: "abcdef1234567890" },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.blobs).toHaveLength(0);
    expect(fake.updateCalls).toBe(0);
  });

  it("retains merged PR event evidence when authoritative finding paths are ambiguous", async () => {
    const duplicateDirectory = [
      { type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
      { type: "file", name: "016-DOC-001.md", path: "ai_tasks/problem-register/findings/016-DOC-001.md" },
    ];
    const fake = makeFakeGitHub({ findingDirectory: duplicateDirectory });
    const record: Record<string, unknown> = {
      ...mergedRecord,
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:merged-ambiguous",
      event_type: "pull_request.closed",
      workflow_run: null,
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.canonical_mapping_complete).toBe(false);
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.blobs[0]).toContain(record.event_id);
    expect(fake.updateCalls).toBe(1);
  });

  it("retains exact post-merge CI evidence when authoritative finding paths are ambiguous", async () => {
    const duplicateDirectory = [
      { type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
      { type: "file", name: "016-DOC-001.md", path: "ai_tasks/problem-register/findings/016-DOC-001.md" },
    ];
    const fake = makeFakeGitHub({ findingDirectory: duplicateDirectory });
    const record: Record<string, unknown> = { ...mergedRecord, event_id: "workflow_run.completed:42:1:125:ambiguous" };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.canonical_mapping_complete).toBe(false);
    expect(stored?.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.blobs[0]).toContain(record.event_id);
    expect(fake.updateCalls).toBe(1);
  });

  it("does not retain an unmerged candidate-only event when its canonical path is ambiguous", async () => {
    const duplicateDirectory = [
      { type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
      { type: "file", name: "016-DOC-001.md", path: "ai_tasks/problem-register/findings/016-DOC-001.md" },
    ];
    const fake = makeFakeGitHub({ findingDirectory: duplicateDirectory });
    const record: Record<string, unknown> = {
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:unmerged-ambiguous",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["DOC-001"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 125, merged: false },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.blobs).toHaveLength(0);
    expect(fake.updateCalls).toBe(0);
  });

  it("clears rejection state when a non-force retry reprocesses an event successfully", async () => {
    const invalidFinding = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Evidence only; no status line yet.\n";
    const validFinding = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n- Verification approval: **Approved**\n\n## Verification criteria\n- [x] The remediation-specific acceptance test passes.\n";
    const staleProgress = "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification pending** | [oldsha1](https://example.test/commit/oldsha1) | [Prior](https://example.test/prior) |\n";
    const fake = makeFakeGitHub({ progress: staleProgress, finding: validFinding });
    const record: Record<string, unknown> = { ...mergedRecord };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    const stored = getPersistedEvent(fake.blobs, String(record.event_id));
    expect(stored?.transition_rejected).toBeUndefined();
    expect(stored?.resulting_statuses).toEqual({ "DOC-001": "Verified complete" });
    expect(fake.blobs.some((blob) => blob.includes("| [abcdef12](https://github.com/DiabloNova/oxenn/commit/abcdef1234567890) |"))).toBe(true);
    expect(fake.blobs.some((blob) => blob.includes("https://example.test/commit/oldsha1"))).toBe(false);
    expect(fake.blobs.some((blob) => blob.includes("- Status: **Verified complete**"))).toBe(true);
    expect(fake.updateCalls).toBe(1);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.updatedRefs[0]).toMatch(/^heads\/automation\/remediation-events-/);
  });

  it("retains an unmerged PR closure as event evidence without changing finding dispositions", async () => {
    const fake = makeFakeGitHub();
    const record = {
      ...mergedRecord,
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:unmerged",
      event_type: "pull_request.closed",
      is_post_merge_main_ci: false,
      pull_request: { number: 125, url: "https://github.com/DiabloNova/oxenn/pull/125", merged: false, merge_commit_sha: null },
      workflow_run: null,
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.blobs.some((blob) => blob.includes(record.event_id))).toBe(true);
    expect(fake.blobs.some((blob) => blob.includes("Integrated — verification pending"))).toBe(false);
    expect(fake.updateCalls).toBe(1);
  });

  it("does not commit a duplicate event already present in the JSONL log", async () => {
    const record = { ...mergedRecord };
    const fake = makeFakeGitHub({ event: JSON.stringify({ event_id: record.event_id }) + "\n" });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.updateCalls).toBe(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("refuses publication while another recorder publication holds the atomic lock", async () => {
    const fake = makeFakeGitHub({ publicationLockExists: true });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("publication lock");
    expect(fake.blobs).toHaveLength(0);
    expect(fake.createdRefs).toHaveLength(0);
  });

  it("detects an open recorder PR that renamed an expected evidence file away from its current path", async () => {
    const fake = makeFakeGitHub({ openPullRequests: [{
      number: 778,
      state: "open",
      merged: false,
      html_url: "https://example.test/pull/778",
      user: { login: "github-actions[bot]" },
      head: {
        ref: "automation/remediation-events-0123456789abcdef",
        sha: "open-head",
        repo: { full_name: "DiabloNova/oxenn" },
      },
      base: { ref: "main" },
      files: [{
        filename: "ai_tasks/problem-register/events/2026-11-001.jsonl",
        previous_filename: "ai_tasks/problem-register/events/2026-11.jsonl",
      }],
    }] });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("overlaps this event's evidence files");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.createdRefs).toHaveLength(0);
  });

  it("does not publish a second recorder PR while an open recorder PR changes the same evidence files", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    const secondRecord = { ...mergedRecord, event_id: String(mergedRecord.event_id) + ":second-event" };
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [secondRecord], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("overlaps");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.createdRefs).toHaveLength(1);
  });

  it("ignores a reserved-prefix pull request from an external fork when checking recorder publication conflicts", async () => {
    const fake = makeFakeGitHub({ openPullRequests: [{
      number: 777,
      state: "open",
      merged: false,
      html_url: "https://github.com/contributor/oxenn/pull/777",
      user: { login: "contributor" },
      head: {
        ref: "automation/remediation-events-external",
        sha: "fork-head",
        repo: { full_name: "contributor/oxenn" },
      },
      base: { ref: "main" },
      files: ["README.md"],
    }] });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .resolves.toEqual({ ciRef: "automation/remediation-ci-commit-new", ciSha: "commit-new" });
    expect(fake.pullRequests).toHaveLength(2);
    expect(fake.pullRequests[0].number).toBe(777);
    expect(fake.pullRequests[1].user.login).toBe("github-actions[bot]");
  });

  it("still fails closed for an unowned reserved-prefix pull request from the same repository", async () => {
    const fake = makeFakeGitHub({ openPullRequests: [{
      number: 778,
      state: "open",
      merged: false,
      html_url: "https://github.com/DiabloNova/oxenn/pull/778",
      user: { login: "contributor" },
      head: {
        ref: "automation/remediation-events-internal",
        sha: "internal-head",
        repo: { full_name: "DiabloNova/oxenn" },
      },
      base: { ref: "main" },
      files: ["README.md"],
    }] });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("not owned by this recorder");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.createdRefs).toHaveLength(0);
  });

  it("scopes trusted CI dispatch deduplication to the exact SHA and retries unsuccessful runs", () => {
    const workflow = readFileSync(new URL("../../../../.github/workflows/remediation-event-recorder.yml", import.meta.url), "utf8");
    expect(workflow).toContain("head_sha: expectedSha");
    expect(workflow).toContain("run.conclusion === 'success'");
    expect(workflow).toContain("run.status !== 'completed'");
    expect(workflow).toContain("concurrency:");
  });

  it("writes the verified commit only to a deterministic automation branch and opens a pull request", async () => {
    const fake = makeFakeGitHub();
    const result = await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(result).toEqual({ ciRef: "automation/remediation-ci-commit-new", ciSha: "commit-new" });
    expect(fake.createdRefs).toHaveLength(1);
    expect(fake.createdTags).toEqual(["refs/tags/automation/remediation-ci-commit-new"]);
    expect(fake.createdRefs[0]).toMatch(/^refs\/heads\/automation\/remediation-events-[a-f0-9]{16}$/);
    expect(fake.updatedRefs).toEqual([fake.createdRefs[0].replace("refs/", "")]);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.pullRequests[0].base.ref).toBe("main");
    expect(fake.pullRequests[0].head.ref).toBe(fake.createdRefs[0].replace("refs/heads/", ""));
    expect(fake.pullRequests[0].body).toContain("never merges automatically");
    expect(fake.branchRefs.has("tags/automation/remediation-recorder-publication-lock")).toBe(false);
    expect(fake.updatedRefs).not.toContain("heads/main");
  });

  it("reuses an already-open pull request only after verifying its branch commit", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    const firstUpdateCount = fake.updateCalls;
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.createdRefs).toHaveLength(1);
    expect(fake.updateCalls).toBe(firstUpdateCount);
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.createdTags).toHaveLength(1);
  });

  it("fails closed if the immutable CI tag is moved to another commit", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.branchRefs.set("tags/automation/remediation-ci-commit-new", "different-commit");
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("immutable remediation CI tag");
    expect(fake.createdTags).toHaveLength(1);
  });

  it("leaves a generated pull request open when post-create branch verification is temporarily unavailable", async () => {
    const fake = makeFakeGitHub({ failBranchRefAfterPrCreate: true });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("temporary ref lookup failure");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.pullRequests[0].state).toBe("open");
    expect(fake.createdTags).toHaveLength(0);
  });

  it("leaves a generated pull request open if its branch moves after integrity verification", async () => {
    const fake = makeFakeGitHub({ raceBranchAfterPrCreate: true });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("does not point to the integrity-verified commit");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.pullRequests[0].state).toBe("open");
    expect(fake.createdTags).toHaveLength(0);
  });

  it("returns cleanly when a merged recorder pull request already persisted every event on main", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.mergePublishedEvent(true);
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.pullRequests[0].state).toBe("closed");
    expect(fake.pullRequests[0].merged).toBe(true);
    expect(fake.updateCalls).toBe(1);
  });

  it("does not retry or create a pull request when the automation branch update fails", async () => {
    const fake = makeFakeGitHub({ updateRef: async () => { throw Object.assign(new Error("non-fast-forward"), { status: 422 }); } });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("non-fast-forward");
    expect(fake.updateCalls).toBe(1);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.pullRequests).toHaveLength(0);
  });

  it("propagates protected-branch failures without retrying or opening a pull request", async () => {
    const fake = makeFakeGitHub({ updateRef: async () => { throw Object.assign(new Error("protected branch"), { status: 403 }); } });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("protected branch");
    expect(fake.updateCalls).toBe(1);
    expect(fake.updatedRefs[0]).toMatch(/^heads\/automation\/remediation-events-/);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.pullRequests).toHaveLength(0);
  });

  it("does not open a duplicate pull request when a prior one was closed", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.pullRequests[0].state = "closed";
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("closed");
    expect(fake.updatedRefs).toHaveLength(1);
    expect(fake.pullRequests).toHaveLength(1);
  });

  it("fails safely when the authoritative ledger cannot be read", async () => {
    const fake = makeFakeGitHub({ getContentFailure: 403 });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("not found");
    expect(fake.updateCalls).toBe(0);
  });

  it("recognizes recorder ownership only for the workflow bot's branch in this repository", () => {
    const base = { head: { ref: "automation/remediation-events-0123456789abcdef", repo: { full_name: "DiabloNova/oxenn" } }, user: { login: "github-actions[bot]" } };
    expect(recorder.isRecorderOwnedPullRequest(base, "DiabloNova", "oxenn")).toBe(true);
    expect(recorder.isRecorderOwnedPullRequest({ ...base, user: { login: "contributor" } }, "DiabloNova", "oxenn")).toBe(false);
    expect(recorder.isRecorderOwnedPullRequest({ ...base, head: { ...base.head, repo: { full_name: "contributor/oxenn" } } }, "DiabloNova", "oxenn")).toBe(false);
    expect(recorder.isRecorderOwnedPullRequest({ ...base, head: { ...base.head, ref: "feature/normal" } }, "DiabloNova", "oxenn")).toBe(false);
  });

  it("does not mutate the caller's event input while preparing a persisted record", async () => {
    const fake = makeFakeGitHub();
    const input = { ...mergedRecord };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [input], { info: () => {}, warning: () => {} });
    expect(input).toEqual(mergedRecord);
  });

  it("recovers an interrupted unmerged-closure event before current-main eligibility filters discard it", async () => {
    const fake = makeFakeGitHub();
    const interruptedRecord = {
      event_id: "pull_request.closed:125:2026-11-09T15:00:00Z:unmerged-recovery",
      event_type: "pull_request.closed",
      occurred_at: "2026-11-09T15:00:00Z",
      finding_ids: [],
      candidate_finding_ids: ["DOC-001"],
      file_finding_ids: [],
      mapping_complete: true,
      pull_request: { number: 125, merged: false },
      changed_files: [],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [interruptedRecord], { info: () => {}, warning: () => {} });
    const branchRef = fake.createdRefs[0].replace("refs/", "");
    fake.branchRefs.set(branchRef, "base-1");
    fake.pullRequests.splice(0);
    fake.advanceMain();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [interruptedRecord], { info: () => {}, warning: () => {} });
    expect(fake.branchRefs.get(branchRef)).toBe("commit-new");
    expect(fake.pullRequests).toHaveLength(1);
  });

  it("rejects an existing same-branch pull request owned by a different actor", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.pullRequests[0].user.login = "contributor";
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("not owned");
  });

  it("detects a prior same-branch pull request retargeted away from main", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.pullRequests[0].base.ref = "release";
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("does not target main");
  });

  it("reuses an integrity-verified event commit when main advances after the original commit", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.pullRequests).toHaveLength(1); expect(fake.updateCalls).toBe(1);
    fake.advanceMain();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.pullRequests).toHaveLength(1); expect(fake.updateCalls).toBe(1); expect(fake.pullRequests[0].head.sha).toBe("commit-new");
    expect(fake.progressRefs).toContain("base-1");
    expect(fake.progressRefs).not.toContain("base-2");
  });

  it("fails closed when main renames an expected evidence file before a stale event PR is retried", async () => {
    const fake = makeFakeGitHub({ mainChangedPaths: [{
      filename: "ai_tasks/problem-register/events/2026-11-001.jsonl",
      previous_filename: "ai_tasks/problem-register/events/2026-11.jsonl",
    }] });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.advanceMain();
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("main has advanced with changes to this remediation event's evidence files");
    expect(fake.pullRequests).toHaveLength(1);
    expect(fake.updateCalls).toBe(1);
  });

  it("rejects a persisted event snapshot that differs from independently fetched PR finding evidence", async () => {
    const fake = makeFakeGitHub();
    const original = {
      ...mergedRecord,
      candidate_finding_ids: ["DOC-001"],
      explicit_finding_ids: ["DOC-001"],
    };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [original], { info: () => {}, warning: () => {} });
    const firstUpdateCount = fake.updateCalls;
    const changedLiveMetadata = {
      ...mergedRecord,
      finding_ids: ["DOC-001", "DOC-002"],
      candidate_finding_ids: ["DOC-001", "DOC-002"],
      explicit_finding_ids: ["DOC-001", "DOC-002"],
      file_finding_ids: [
        { finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
        { finding_id: "DOC-002", path: "ai_tasks/problem-register/findings/016-DOC-002.md" },
      ],
    };
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [changedLiveMetadata], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("does not match independently fetched GitHub event data");
    expect(fake.updateCalls).toBe(firstUpdateCount);
    expect(fake.pullRequests).toHaveLength(1);
    expect(getPersistedEvent(fake.blobs, String(original.event_id))?.finding_ids).toEqual(["DOC-001"]);
  });

  it("rejects persisted CI conclusion or SHA values that differ from the trusted workflow-run event", async () => {
    for (const workflowRun of [
      { ...mergedRecord.workflow_run, conclusion: "failure" },
      { ...mergedRecord.workflow_run, head_sha: "attacker-controlled-sha" },
    ]) {
      const fake = makeFakeGitHub();
      await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
      const firstUpdateCount = fake.updateCalls;
      await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{
        ...mergedRecord,
        workflow_run: workflowRun,
      }], { info: () => {}, warning: () => {} }))
        .rejects.toThrow("does not match independently fetched GitHub event data");
      expect(fake.updateCalls).toBe(firstUpdateCount);
      expect(fake.pullRequests).toHaveLength(1);
    }
  });

  it("fails closed when the original event base is no longer in main history", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    fake.rewriteMainHistory();
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("original base is not an ancestor of main");
    expect(fake.pullRequests).toHaveLength(1); expect(fake.updateCalls).toBe(1);
  });

  it("does not ignore a contributor's same-prefix pull request", async () => {
    let pullLookupCalls = 0;
    const github = { rest: { pulls: { get: async () => { pullLookupCalls += 1; throw new Error("contributor PR must be inspected"); } } } } as unknown as GitHubStub;
    await expect(recorder.recordGitHubEvent({
      github,
      context: { eventName: "pull_request_target", repo: { owner: "DiabloNova", repo: "oxenn" }, payload: { pull_request: {
        number: 10, user: { login: "contributor" }, head: { ref: "automation/remediation-events-0123456789abcdef", repo: { full_name: "contributor/oxenn" } },
      } } },
      core: { info: () => {}, warning: () => {} },
    })).rejects.toThrow("contributor PR must be inspected");
    expect(pullLookupCalls).toBe(1);
  });

  it("ignores closure events for its own automation pull requests", async () => {
    let pullLookupCalls = 0;
    const github = { rest: { pulls: { get: async () => { pullLookupCalls += 1; throw new Error("must not fetch recorder PR"); } } } } as unknown as GitHubStub;
    await recorder.recordGitHubEvent({
      github,
      context: { eventName: "pull_request_target", repo: { owner: "DiabloNova", repo: "oxenn" }, payload: { pull_request: { number: 10, user: { login: "github-actions[bot]" }, head: { ref: "automation/remediation-events-0123456789abcdef", repo: { full_name: "DiabloNova/oxenn" } } } } },
      core: { info: () => {}, warning: () => {} },
    });
    expect(pullLookupCalls).toBe(0);
  });

  it("does not create a fallback record for a verified recorder-owned merged PR CI run", async () => {
    let fallbackCommitLookups = 0;
    const pullRequest = {
      number: 10, html_url: "https://github.com/DiabloNova/oxenn/pull/10", state: "closed", merged: true,
      merged_at: "2026-12-10T00:00:00Z", merge_commit_sha: "merge-10", changed_files: 0,
      base: { ref: "main", sha: "base-1" },
      head: { ref: "automation/remediation-events-0123456789abcdef", sha: "head-10", repo: { full_name: "DiabloNova/oxenn" } },
      user: { login: "github-actions[bot]" },
    };
    const github = { rest: {
      pulls: {
        get: async () => ({ data: pullRequest }),
        listFiles: async () => ({ data: [] }),
        listCommits: async () => ({ data: [] }),
      },
      repos: { getCommit: async () => { fallbackCommitLookups += 1; throw new Error("recorder-owned PR must not use fallback"); } },
    } } as unknown as GitHubStub;
    await recorder.recordGitHubEvent({
      github,
      context: { eventName: "workflow_run", repo: { owner: "DiabloNova", repo: "oxenn" }, payload: { workflow_run: {
        id: 10, name: "CI", status: "completed", event: "push", head_sha: "merge-10", head_branch: "main", pull_requests: [{ number: 10 }],
      } } },
      core: { info: () => {}, warning: () => {} },
    });
    expect(fallbackCommitLookups).toBe(0);
  });

  it("does not discard a same-prefix CI run before resolving its pull request ownership", async () => {
    let pullListCalls = 0;
    const github = { rest: {
      pulls: { list: async () => { pullListCalls += 1; return { data: [] }; } },
      repos: { getCommit: async () => ({ data: { files: [] } }) },
      git: { getRef: async () => { throw new Error("ownership resolution completed"); } },
    } } as unknown as GitHubStub;
    await expect(recorder.recordGitHubEvent({
      github,
      context: { eventName: "workflow_run", repo: { owner: "DiabloNova", repo: "oxenn" }, payload: { workflow_run: { id: 1, name: "CI", status: "completed", event: "pull_request", head_sha: "head-1", head_branch: "automation/remediation-events-0123456789abcdef" } } },
      core: { info: () => {}, warning: () => {} },
    })).rejects.toThrow("ownership resolution completed");
    expect(pullListCalls).toBe(1);
  });

});
