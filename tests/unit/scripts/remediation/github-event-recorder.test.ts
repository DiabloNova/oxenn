import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
type GitHubStub = {
  rest: {
    git: {
      getRef: (args: { owner: string; repo: string; ref: string }) => Promise<{ data: { object: { sha: string } } }>;
      getCommit: (args: { owner: string; repo: string; commit_sha: string }) => Promise<{ data: { tree: { sha: string } } }>;
      getBlob: (args: { owner: string; repo: string; file_sha: string }) => Promise<{ data: { sha: string; size: number; encoding: string; content: string } }>;
      createBlob: (args: { owner: string; repo: string; content: string; encoding: string }) => Promise<{ data: { sha: string } }>;
      createTree: (args: { owner: string; repo: string; base_tree: string; tree: Array<{ path: string; mode: string; type: string; sha: string }> }) => Promise<{ data: { sha: string } }>;
      createCommit: (args: { owner: string; repo: string; message: string; tree: string; parents: string[] }) => Promise<{ data: { sha: string } }>;
      createRef: (args: { owner: string; repo: string; ref: string; sha: string }) => Promise<unknown>;
      updateRef: (args: { owner: string; repo: string; ref: string; sha: string; force: boolean }) => Promise<unknown>;
    };
    repos: {
      getContent: (args: { owner: string; repo: string; path: string; ref?: string }) => Promise<{ data: unknown }>;
      compareCommits: (args: { owner: string; repo: string; base: string; head: string }) => Promise<{ data: { status: string } }>;
      getCommit: (args: { owner: string; repo: string; ref: string }) => Promise<{ data: Record<string, any> }>;
    };
    pulls: {
      list: (args: { owner: string; repo: string; state: string; base: string; head?: string; per_page?: number }) => Promise<{ data: Array<Record<string, any>> }>;
      create: (args: { owner: string; repo: string; title: string; head: string; base: string; body: string }) => Promise<{ data: Record<string, any> }>;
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
  hasCompleteAcceptanceCriteria: (content: string) => boolean;
  applyEventCorrections: (records: Array<Record<string, unknown>>) => Array<Record<string, unknown>>;
  readFile: (github: GitHubStub, owner: string, repo: string, path: string, ref: string) => Promise<{ sha: string; content: string } | null>;
  buildFindingAssociation: (candidateIds: string[], explicitIds: string[], fileFindingIds: Array<{ finding_id: string | null; path: string }>) => { candidate_finding_ids: string[]; explicit_finding_ids: string[]; finding_ids: string[] };
  statusForRecord: (record: Record<string, unknown>) => string | null;
  updateFindingStatus: (content: string, status: string, details: string) => { content: string; changed: boolean; valid: boolean; protected?: boolean };
  updateLedgerRow: (content: string, findingId: string, status: string, evidence: string, commitLink: string | null) => { content: string; changed: boolean; previousStatus: string | null };
  hasCanonicalFindingMapping: (record: Record<string, unknown>) => boolean;
  findFindingPaths: (github: GitHubStub, owner: string, repo: string, ref: string, ids: string[]) => Promise<Record<string, string>>;
  persistRecords: (github: GitHubStub, owner: string, repo: string, records: Array<Record<string, unknown>>, core: { info: () => void; warning: (message: string) => void }) => Promise<void>;
  isAutomationEventRecorderBranch: (ref: string) => boolean;
};

const canonicalMapping = {
  mapping_complete: true,
  canonical_mapping_complete: true,
  canonical_finding_paths: { "DOC-001": "ai_tasks/problem-register/findings/015-DOC-001.md" },
  file_finding_ids: [{ finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
};

describe("GitHub remediation event recorder", () => {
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

  function makeFakeGitHub(options: {
    progress?: string;
    finding?: string;
    findingDirectory?: Array<{ type: string; name: string; path: string }>;
    event?: string;
    updateRef?: (call: number) => Promise<void>;
    getContentFailure?: number;
    branchExists?: boolean;
    branchSha?: string;
    compareStatus?: "ahead" | "behind" | "identical" | "diverged";
    openPullRequests?: Array<Record<string, any>>;
    historicalPullRequests?: Array<Record<string, any>>;
    extraCommitFiles?: Array<{ filename: string; status: string }>;
    createRefRace?: boolean;
  } = {}) {
    const progress = options.progress ?? "| [DOC-001](./findings/015-DOC-001.md) | Wave 1 | **Integrated — verification pending** | — | [Prior](https://example.test/prior) |\n";
    const finding = options.finding ?? "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n- Verification approval: **Approved**\n\n## Verification criteria\n- [x] The remediation-specific acceptance test passes.\n";
    const event = options.event;
    const mainSha = "base-main-sha";
    let branchSha: string | null = options.branchExists ? (options.branchSha ?? "branch-base-sha") : null;
    const branchName = "automation/remediation-events-" + createHash("sha256").update(mergedRecord.event_id).digest("hex").slice(0, 16);
    const activeBranchName = options.openPullRequests?.[0]?.head?.ref ?? branchName;
    const blobs: string[] = [];
    const forceFlags: boolean[] = [];
    const updatedRefs: string[] = [];
    const createdBranches: string[] = [];
    const createdPullRequests: Array<Record<string, any>> = [];
    let updateCalls = 0;
    let createRefCalls = 0;
    let refCalls = 0;
    let lastParentSha = "";
    let lastTreeSha = "";
    let lastTreePaths: string[] = [];
    const missing = (status = 404) => Object.assign(new Error("not found"), { status });
    const encode = (content: string) => ({ data: { type: "file", encoding: "base64", content: Buffer.from(content).toString("base64"), sha: "blob-sha" } });
    const github = { rest: {
      git: {
        getRef: async ({ ref }: { ref: string }) => {
          refCalls += 1;
          if (ref === "heads/main") return { data: { object: { sha: mainSha } } };
          if (ref === "heads/" + activeBranchName && branchSha) return { data: { object: { sha: branchSha } } };
          throw missing();
        },
        getCommit: async ({ commit_sha }: { commit_sha: string }) => ({ data: { sha: commit_sha, tree: { sha: "tree-base" } } }),
        getBlob: async ({ file_sha }: { file_sha: string }) => ({ data: { sha: file_sha, size: 0, encoding: "base64", content: "" } }),
        createBlob: async ({ content }: { content: string }) => { blobs.push(content); return { data: { sha: "blob-" + blobs.length } }; },
        createTree: async ({ tree }: { tree: Array<{ path: string }> }) => { lastTreePaths = tree.map((entry) => entry.path); lastTreeSha = "tree-new"; return { data: { sha: lastTreeSha } }; },
        createCommit: async ({ parents, tree }: { parents: string[]; tree: string }) => { lastParentSha = parents[0]; lastTreeSha = tree; return { data: { sha: "commit-new" } }; },
        createRef: async ({ ref, sha }: { ref: string; sha: string }) => {
          createRefCalls += 1;
          if (options.createRefRace && createRefCalls === 1) { branchSha = "raced-branch-sha"; throw Object.assign(new Error("Reference already exists"), { status: 422 }); }
          if (ref === "refs/heads/main") throw new Error("main ref creation is prohibited");
          createdBranches.push(ref);
          branchSha = sha;
          return { data: { ref, object: { sha } } };
        },
        updateRef: async ({ ref, sha, force }: { ref: string; sha: string; force: boolean }) => {
          if (ref === "heads/main") throw new Error("direct main ref updates are prohibited");
          updateCalls += 1;
          updatedRefs.push(ref);
          forceFlags.push(force);
          if (options.updateRef) await options.updateRef(updateCalls);
          branchSha = sha;
        },
      },
      repos: {
        getContent: async ({ path }: { path: string }) => {
          if (options.getContentFailure && path.endsWith("REMEDIATION_PROGRESS.md")) throw missing(options.getContentFailure);
          if (path === "ai_tasks/problem-register/REMEDIATION_PROGRESS.md") return encode(progress);
          if (path === "ai_tasks/problem-register/events") return { data: event === undefined ? [] : [{ type: "file", name: "2026-11.jsonl", path: "ai_tasks/problem-register/events/2026-11.jsonl" }] };
          if (path === "ai_tasks/problem-register/events/2026-11.jsonl") return event === undefined ? Promise.reject(missing()) : encode(event);
          if (path === "ai_tasks/problem-register/findings") return { data: options.findingDirectory ?? [{ type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }] };
          if (path === "ai_tasks/problem-register/findings/015-DOC-001.md") return encode(finding);
          throw missing();
        },
        compareCommits: async () => ({ data: { status: options.compareStatus ?? "behind" } }),
        getCommit: async ({ ref }: { ref: string }) => ({
          data: {
            sha: ref,
            commit: { tree: { sha: lastTreeSha } },
            parents: [{ sha: lastParentSha }],
            files: [...lastTreePaths.map((filename) => ({ filename, status: "modified" })), ...(options.extraCommitFiles ?? [])],
          },
        }),
      },
      pulls: {
        list: async ({ state }: { state: string }) => ({ data: state === "open" ? (options.openPullRequests ?? []) : (options.historicalPullRequests ?? []) }),
        create: async (args: Record<string, any>) => {
          const pr = { number: 501, html_url: "https://github.com/DiabloNova/oxenn/pull/501", ...args };
          createdPullRequests.push(pr);
          return { data: pr };
        },
      },
    } };
    return {
      github, blobs, forceFlags, updatedRefs, createdBranches, createdPullRequests, branchName,
      get updateCalls() { return updateCalls; },
      get refCalls() { return refCalls; },
      get branchSha() { return branchSha; },
      get createRefCalls() { return createRefCalls; },
    };
  }

  const mergedRecord = {
    event_id: "workflow_run.completed:42:1:125",
    event_type: "workflow_run.completed",
    occurred_at: "2026-11-09T15:00:00Z",
    repository_url: "https://github.com/DiabloNova/oxenn",
    finding_ids: ["DOC-001"],
    mapping_complete: true,
    is_post_merge_main_ci: true,
    pull_request: { number: 125, url: "https://github.com/DiabloNova/oxenn/pull/125", merged: true, merge_commit_sha: "abcdef1234567890" },
    workflow_run: { id: 42, url: "https://github.com/DiabloNova/oxenn/actions/runs/42", conclusion: "success", head_sha: "abcdef1234567890" },
    changed_files: [{ path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
    file_finding_ids: [{ finding_id: "DOC-001", path: "ai_tasks/problem-register/findings/015-DOC-001.md" }],
  };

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
    expect(record.event_file).toBe("ai_tasks/problem-register/events/2026-11-001.jsonl");
    expect(fake.blobs.some((blob) => blob.includes(record.event_id as string))).toBe(true);
  });

  it("does not verify a finding from a canonical file edit and successful CI without explicit approval", async () => {
    const record: Record<string, unknown> = { ...mergedRecord };
    const findingWithoutApproval = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n\n## Verification criteria\n- [x] Acceptance test passes\n";
    const fake = makeFakeGitHub({ finding: findingWithoutApproval });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(record.verification_rejected).toBe(true);
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("- Status: **Verified complete**"))).toBe(false);
    expect(fake.blobs.some((blob) => blob.includes(record.event_id as string))).toBe(true);
  });

  it("does not verify when explicit approval exists but acceptance criteria remain unchecked", async () => {
    const finding = "# DOC-001\n\n## Source\n- Finding ID: DOC-001\n- Status: **Integrated — verification pending**.\n- Verification approval: **Approved**\n\n## Verification criteria\n- [ ] Runtime evidence pending\n";
    const fake = makeFakeGitHub({ finding });
    const record: Record<string, unknown> = { ...mergedRecord };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(record.verification_rejected).toBe(true);
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("- Status: **Verified complete**"))).toBe(false);
  });

  it("does not persist pre-merge CI runs to main", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord, is_post_merge_main_ci: false }], { info: () => {}, warning: () => {} });
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("fails closed for a mixed valid/unknown finding set without changing the ledger", async () => {
    const fake = makeFakeGitHub();
    const record: Record<string, unknown> = { ...mergedRecord, finding_ids: ["DOC-001", "SCR-999"] };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs.some((blob) => blob.includes("Integrated — verification pending"))).toBe(false);
    expect(fake.createdBranches).toHaveLength(1);
    expect(fake.createdPullRequests).toHaveLength(1);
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
    expect(record.resulting_statuses).toEqual({});
    expect(record.transition_rejected).toBe(true);
    expect(record.canonical_mapping_complete).toBe(true);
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
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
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
    expect(record.recognized_candidate_finding_ids).toEqual(["DOC-001"]);
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.createdBranches).toHaveLength(1);
    expect(fake.createdPullRequests).toHaveLength(1);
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
      expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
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
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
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
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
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
    expect(record.canonical_mapping_complete).toBe(false);
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.blobs[0]).toContain(record.event_id);
    expect(fake.createdBranches).toHaveLength(1);
    expect(fake.createdPullRequests).toHaveLength(1);
  });

  it("retains exact post-merge CI evidence when authoritative finding paths are ambiguous", async () => {
    const duplicateDirectory = [
      { type: "file", name: "015-DOC-001.md", path: "ai_tasks/problem-register/findings/015-DOC-001.md" },
      { type: "file", name: "016-DOC-001.md", path: "ai_tasks/problem-register/findings/016-DOC-001.md" },
    ];
    const fake = makeFakeGitHub({ findingDirectory: duplicateDirectory });
    const record: Record<string, unknown> = { ...mergedRecord, event_id: "workflow_run.completed:42:1:125:ambiguous" };
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(record.canonical_mapping_complete).toBe(false);
    expect(record.resulting_statuses).toEqual({});
    expect(fake.blobs).toHaveLength(1);
    expect(fake.blobs[0]).toContain(record.event_id);
    expect(fake.createdBranches).toHaveLength(1);
    expect(fake.createdPullRequests).toHaveLength(1);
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
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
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
    expect(fake.createdBranches).toHaveLength(1);
    expect(fake.createdPullRequests).toHaveLength(1);
  });

  it("does not commit a duplicate event already present in the JSONL log", async () => {
    const record = { ...mergedRecord };
    const fake = makeFakeGitHub({ event: JSON.stringify({ event_id: record.event_id }) + "\n" });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("publishes verified remediation changes on an automation branch and opens a pull request", async () => {
    const fake = makeFakeGitHub();
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.createdBranches).toEqual(["refs/heads/" + fake.branchName]);
    expect(fake.createdPullRequests).toHaveLength(1);
    expect(fake.createdPullRequests[0].base).toBe("main");
    expect(fake.updatedRefs).toHaveLength(0);
    expect(fake.blobs.some((blob) => blob.includes(mergedRecord.event_id))).toBe(true);
  });

  it("retries a deterministic branch-creation race and recovers the existing event branch", async () => {
    const event = JSON.stringify({ event_id: mergedRecord.event_id }) + "\n";
    const fake = makeFakeGitHub({ createRefRace: true, event });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.createRefCalls).toBe(1);
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(1);
  });

  it("updates the existing recorder PR branch instead of creating a second pull request", async () => {
    const eventBranch = "automation/remediation-events-" + createHash("sha256").update(mergedRecord.event_id).digest("hex").slice(0, 16);
    const openPR = { number: 77, head: { ref: eventBranch, repo: { full_name: "DiabloNova/oxenn" } } };
    const fake = makeFakeGitHub({ branchExists: true, branchSha: "branch-base-sha", openPullRequests: [openPR] });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.updatedRefs).toEqual(["heads/" + eventBranch]);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
  });

  it("does not create a branch or pull request for an event already recorded on the selected base", async () => {
    const record = { ...mergedRecord };
    const fake = makeFakeGitHub({ event: JSON.stringify({ event_id: record.event_id }) + "\n" });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [record], { info: () => {}, warning: () => {} });
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("fast-forwards a stale automation branch only when main is its descendant", async () => {
    const fake = makeFakeGitHub({ branchExists: true, branchSha: "old-branch-sha", compareStatus: "ahead" });
    await recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} });
    expect(fake.updatedRefs[0]).toBe("heads/" + fake.branchName);
    expect(fake.updatedRefs).toHaveLength(2);
    expect(fake.forceFlags).toEqual([false, false]);
  });

  it("fails closed when the automation branch and main have diverged", async () => {
    const fake = makeFakeGitHub({ branchExists: true, branchSha: "diverged-branch-sha", compareStatus: "diverged" });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("diverged from main");
    expect(fake.updatedRefs).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
    expect(fake.blobs).toHaveLength(0);
  });

  it("fails closed when commit integrity detects an unexpected changed file", async () => {
    const fake = makeFakeGitHub({ extraCommitFiles: [{ filename: "README.md", status: "modified" }] });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("changed-file set");
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
  });

  it("does not retry or bypass a rejected automation-branch update", async () => {
    const fake = makeFakeGitHub({
      branchExists: true,
      updateRef: async () => { throw Object.assign(new Error("protected branch rule violation"), { status: 422 }); },
    });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("protected branch rule violation");
    expect(fake.updateCalls).toBe(1);
    expect(fake.forceFlags).toEqual([false]);
    expect(fake.createdPullRequests).toHaveLength(0);
  });

  it("does not reopen an automation PR that was previously closed without merge", async () => {
    const fake = makeFakeGitHub({
      branchExists: true,
      historicalPullRequests: [{ state: "closed", merged: false, merged_at: null }],
    });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("closed without merge");
    expect(fake.createdPullRequests).toHaveLength(0);
  });

  it("fails safely when the authoritative ledger cannot be read", async () => {
    const fake = makeFakeGitHub({ getContentFailure: 403 });
    await expect(recorder.persistRecords(fake.github, "DiabloNova", "oxenn", [{ ...mergedRecord }], { info: () => {}, warning: () => {} }))
      .rejects.toThrow("not found");
    expect(fake.createdBranches).toHaveLength(0);
    expect(fake.createdPullRequests).toHaveLength(0);
  });

  it("recognizes only the dedicated recorder branch prefix for recursion protection", () => {
    expect(recorder.isAutomationEventRecorderBranch("automation/remediation-events-abc123")).toBe(true);
    expect(recorder.isAutomationEventRecorderBranch("fix/remediation-events-abc123")).toBe(false);
    expect(recorder.isAutomationEventRecorderBranch("main")).toBe(false);
  });

});
