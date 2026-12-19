const PROGRESS_PATH = "ai_tasks/problem-register/REMEDIATION_PROGRESS.md";
const FINDINGS_DIR = "ai_tasks/problem-register/findings";
const EVENTS_DIR = "ai_tasks/problem-register/events";
const MAX_EVENT_SHARD_BYTES = 900 * 1024;
const MAX_GIT_BLOB_BYTES = 100 * 1000 * 1000;
/* eslint-disable @typescript-eslint/no-require-imports -- This file is intentionally CommonJS and must load its Node and local modules with require(). */
const crypto = require("node:crypto");
const { verifyCommitIntegrity } = require("../git/github-commit-integrity.cjs");
const RECORDER_BRANCH_PREFIX = "automation/remediation-events-";
const RECORDER_BOT_LOGIN = "github-actions[bot]";
const RECORDER_PUBLICATION_LOCK_REF = "tags/automation/remediation-recorder-publication-lock";

function isRecorderOwnedPullRequest(pullRequest, owner, repo) {
  return Boolean(pullRequest && pullRequest.user && pullRequest.user.login === RECORDER_BOT_LOGIN &&
    pullRequest.head && typeof pullRequest.head.ref === "string" && pullRequest.head.ref.startsWith(RECORDER_BRANCH_PREFIX) &&
    pullRequest.head.repo && pullRequest.head.repo.full_name === owner + "/" + repo);
}

function changedFilePaths(file) {
  const paths = [];
  if (file && typeof file.filename === "string") paths.push(file.filename);
  if (file && typeof file.previous_filename === "string") paths.push(file.previous_filename);
  return paths;
}

async function listPullRequestsForBranch(github, owner, repo, branch) {
  const pullRequests = [];
  for (let page = 1; page <= 100; page += 1) {
    const response = await github.rest.pulls.list({ owner, repo, state: "all", head: owner + ":" + branch, per_page: 100, page });
    if (!response || !Array.isArray(response.data)) {
      throw new Error("Cannot establish the complete pull request history for remediation branch " + branch + ".");
    }
    pullRequests.push(...response.data);
    if (response.data.length < 100) {
      return pullRequests.filter((pullRequest) => pullRequest && pullRequest.head && pullRequest.head.ref === branch);
    }
  }
  throw new Error("The remediation branch pull request history exceeded the safe pagination limit; refusing ambiguous reuse.");
}

function validateExistingRecorderPullRequest(pullRequests, owner, repo, branch) {
  if (pullRequests.length > 1) throw new Error("Multiple pull requests exist for remediation branch " + branch + "; refusing ambiguous reuse.");
  if (pullRequests.length === 0) return null;
  const pullRequest = pullRequests[0];
  if (!isRecorderOwnedPullRequest(pullRequest, owner, repo)) {
    throw new Error("The existing remediation branch pull request is not owned by this repository recorder; refusing reuse.");
  }
  if (!pullRequest.base || pullRequest.base.ref !== "main") {
    throw new Error("The existing remediation branch pull request does not target main; refusing reuse.");
  }
  return pullRequest;
}

async function acquireRecorderPublicationLock(github, owner, repo, baseSha) {
  try {
    await github.rest.git.createRef({ owner, repo, ref: "refs/" + RECORDER_PUBLICATION_LOCK_REF, sha: baseSha });
  } catch (error) {
    if (error.status === 422) {
      throw new Error("A remediation recorder publication lock already exists; another publication may be running or a previous run was interrupted. Inspect the lock ref before retrying.");
    }
    throw error;
  }
  let released = false;
  return async function releaseRecorderPublicationLock() {
    if (released) return;
    try {
      await github.rest.git.deleteRef({ owner, repo, ref: RECORDER_PUBLICATION_LOCK_REF });
      released = true;
    } catch (error) {
      if (error.status === 404) { released = true; return; }
      throw new Error("Could not release the remediation recorder publication lock: " + String(error && error.message || error));
    }
  };
}

async function withRecorderPublicationLock(github, owner, repo, baseSha, core, operation) {
  const release = await acquireRecorderPublicationLock(github, owner, repo, baseSha);
  let operationError = null;
  try {
    return await operation();
  } catch (error) {
    operationError = error;
    throw error;
  } finally {
    try {
      await release();
    } catch (releaseError) {
      if (operationError) {
        core.warning("The recorder publication failed and its temporary lock could not be released: " + String(releaseError && releaseError.message || releaseError));
      } else {
        throw releaseError;
      }
    }
  }
}

async function assertNoOverlappingRecorderPullRequests(github, owner, repo, branch, expectedPaths) {
  const openPullRequests = [];
  for (let page = 1; page <= 100; page += 1) {
    const response = await github.rest.pulls.list({ owner, repo, state: "open", base: "main", per_page: 100, page });
    if (!response || !Array.isArray(response.data)) {
      throw new Error("Cannot enumerate open pull requests to verify remediation evidence path conflicts.");
    }
    openPullRequests.push(...response.data);
    if (response.data.length < 100) break;
    if (page === 100) throw new Error("Open pull request history exceeded the safe pagination limit; refusing remediation publication.");
  }

  const expected = new Set(expectedPaths);
  for (const pullRequest of openPullRequests) {
    const headRepo = pullRequest && pullRequest.head && pullRequest.head.repo && pullRequest.head.repo.full_name;
    // Only branches hosted by this repository can reserve its automation namespace.
    // Forks (including forks whose repository was deleted) must not block publication.
    if (headRepo !== owner + "/" + repo) continue;
    const headRef = pullRequest && pullRequest.head && pullRequest.head.ref;
    if (typeof headRef !== "string" || !headRef.startsWith(RECORDER_BRANCH_PREFIX) || headRef === branch) continue;
    if (!isRecorderOwnedPullRequest(pullRequest, owner, repo)) {
      throw new Error("An open pull request uses the reserved remediation branch namespace but is not owned by this recorder; refusing publication for human review.");
    }
    if (typeof github.rest.pulls.listFiles !== "function") {
      throw new Error("Cannot inspect changed paths for an open remediation pull request; refusing potentially conflicting publication.");
    }
    const changedPaths = [];
    for (let page = 1; page <= 100; page += 1) {
      const response = await github.rest.pulls.listFiles({ owner, repo, pull_number: pullRequest.number, per_page: 100, page });
      if (!response || !Array.isArray(response.data)) {
        throw new Error("Cannot enumerate changed paths for remediation pull request #" + pullRequest.number + ".");
      }
      for (const file of response.data) {
        if (!file || typeof file.filename !== "string") throw new Error("A remediation pull request returned an invalid changed-file entry.");
        changedPaths.push(...changedFilePaths(file));
      }
      if (response.data.length < 100) break;
      if (page === 100) throw new Error("Changed-file history for remediation pull request #" + pullRequest.number + " exceeded the safe pagination limit.");
    }
    const overlap = Array.from(new Set(changedPaths.filter((path) => expected.has(path)))).sort();
    if (overlap.length > 0) {
      throw new Error("Open remediation pull request #" + pullRequest.number + " overlaps this event's evidence files (" + overlap.join(", ") + "). Re-run this workflow after that pull request is merged or closed.");
    }
  }
}

async function isCommitAncestor(github, owner, repo, ancestorSha, descendantSha) {
  if (ancestorSha === descendantSha) return true;
  if (!github.rest.repos.compareCommits) throw new Error("Cannot safely reuse a remediation branch without GitHub commit ancestry verification.");
  const response = await github.rest.repos.compareCommits({ owner, repo, base: ancestorSha, head: descendantSha });
  return Boolean(response.data && response.data.status === "ahead" && response.data.merge_base_commit && response.data.merge_base_commit.sha === ancestorSha);
}

async function ensureCiDispatchTag(github, owner, repo, commitSha) {
  const ciRef = "automation/remediation-ci-" + commitSha;
  const ref = "tags/" + ciRef;
  let tagResponse;
  try {
    tagResponse = await github.rest.git.getRef({ owner, repo, ref });
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      await github.rest.git.createRef({ owner, repo, ref: "refs/" + ref, sha: commitSha });
    } catch (createError) {
      if (createError.status !== 422) throw createError;
    }
    tagResponse = await github.rest.git.getRef({ owner, repo, ref });
  }
  if (!tagResponse || !tagResponse.data || !tagResponse.data.object ||
      tagResponse.data.object.type !== "commit" || tagResponse.data.object.sha !== commitSha) {
    throw new Error("The immutable remediation CI tag does not point to the integrity-verified commit.");
  }
  return { ciRef, ciSha: commitSha };
}

function extractIdTokens(value) {
  const ids = [];
  const pattern = /(?:^|[^A-Z0-9])([A-Z]{2,5}-\d{3})(?!\d)/gi;
  for (const match of String(value || "").matchAll(pattern)) ids.push(match[1].toUpperCase());
  return ids;
}

function extractExplicitFindingIds(body) {
  const ids = new Set();
  const markers = String(body || "").matchAll(/^\s*Finding-IDs?\s*:\s*([^\r\n]+)/gim);
  for (const marker of markers) {
    for (const id of extractIdTokens(marker[1])) ids.add(id);
  }
  return Array.from(ids).sort();
}

function hasFindingVerificationApproval(content) {
  const lines = String(content || "").split(/\r?\n/);
  const sourceHeadings = lines.map((line, index) => /^##\s+Source\s*$/i.test(line) ? index : -1).filter((index) => index >= 0);
  if (sourceHeadings.length !== 1) return false;
  const sourceHeading = sourceHeadings[0];
  let end = lines.length;
  for (let index = sourceHeading + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) { end = index; break; }
  }
  const source = lines.slice(sourceHeading + 1, end);
  const approvals = source.filter((line) => /^- Verification approval:\s*\*\*Approved\*\*\.?\s*$/i.test(line));
  const declarations = source.filter((line) => /^- Verification approval:/i.test(line));
  return approvals.length === 1 && declarations.length === 1;
}

function hasCompleteAcceptanceCriteria(content) {
  const lines = String(content || "").split(/\r?\n/);
  const headings = lines.map((line, index) => /^##\s+Verification criteria\s*$/i.test(line) ? index : -1).filter((index) => index >= 0);
  if (headings.length !== 1) return false;
  const heading = headings[0];
  let end = lines.length;
  for (let index = heading + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) { end = index; break; }
  }
  const criteria = lines.slice(heading + 1, end).filter((line) => /^\s*[-*]\s+/.test(line));
  return criteria.length > 0 && criteria.every((line) => /^\s*[-*]\s+\[[xX]\]\s+\S/.test(line));
}

function isCanonicalStatusLine(line) {
  return /^- Status:\s*\S.*$/i.test(String(line || ""));
}

function applyEventCorrections(records) {
  const events = (records || []).filter((record) => record && record.event_type !== "event_record.correction").map((record) => ({ ...record }));
  const byId = new Map(events.filter((record) => record.event_id).map((record) => [record.event_id, record]));
  for (const correction of (records || []).filter((record) => record && record.event_type === "event_record.correction")) {
    const target = byId.get(correction.corrects_event_id);
    const replacement = correction.corrected_fields && correction.corrected_fields.file_finding_ids;
    if (!target || !Array.isArray(replacement) || !replacement.every((item) =>
      item && typeof item.path === "string" &&
      (item.finding_id == null || typeof item.finding_id === "string")
    )) continue;
    target.file_finding_ids = replacement.map((item) => ({ path: item.path, finding_id: item.finding_id || null }));
    target.correction_event_ids = Array.from(new Set([...(target.correction_event_ids || []), correction.event_id]));
  }
  return events;
}

function extractFindingIds(pullRequest, files) {
  const ids = new Set();
  const sources = [pullRequest && pullRequest.title, pullRequest && pullRequest.head && pullRequest.head.ref];
  for (const source of sources) {
    for (const id of extractIdTokens(source)) ids.add(id);
  }
  for (const id of extractExplicitFindingIds(pullRequest && pullRequest.body)) ids.add(id);
  for (const file of files || []) {
    const id = directFindingId(file.filename || file.path);
    if (id) ids.add(id);
  }
  return Array.from(ids).sort();
}

function buildFindingAssociation(candidateIds, explicitIds, fileFindingIds) {
  const candidates = Array.from(new Set(candidateIds || [])).sort();
  const explicit = Array.from(new Set(explicitIds || [])).sort();
  const canonicalFileIds = (fileFindingIds || [])
    .filter((file) => file && file.finding_id && directFindingId(file.path) === file.finding_id)
    .map((file) => file.finding_id);
  return {
    candidate_finding_ids: candidates,
    explicit_finding_ids: explicit,
    // Branch/title matches are hints only. Transitions use changed canonical files plus explicit markers.
    finding_ids: Array.from(new Set([...canonicalFileIds, ...explicit])).sort(),
  };
}

function directFindingId(path) {
  const match = String(path || "").match(/(?:^|\/)\d{3}-([A-Z]{2,5}-\d{3})\.md$/i);
  return match ? match[1].toUpperCase() : null;
}

function isMainVerifiedStatus(value) {
  return /Verified complete/i.test(String(value || "")) && !/investigation branch only|branch-only/i.test(String(value || ""));
}

function hasCanonicalFindingMapping(record) {
  if (!record || record.mapping_complete !== true || record.canonical_mapping_complete !== true) return false;
  const ids = Array.from(new Set(record.finding_ids || []));
  const paths = record.canonical_finding_paths || {};
  const changedFiles = record.file_finding_ids || [];
  return ids.length > 0 && ids.every((id) =>
    typeof paths[id] === "string" &&
    directFindingId(paths[id]) === id &&
    changedFiles.filter((file) => file && file.finding_id === id && file.path === paths[id]).length === 1
  );
}

function ledgerHasFinding(content, findingId) {
  const prefix = "| [" + findingId + "](";
  return String(content).split(/\r?\n/).filter((line) => line.startsWith(prefix)).length === 1;
}

function hasNewPullRequestReference(existing, incoming) {
  const previous = new Set((String(existing || "").match(/\bPR #\d+\b/g) || []).map((value) => value.toUpperCase()));
  const next = (String(incoming || "").match(/\bPR #\d+\b/g) || []).map((value) => value.toUpperCase());
  return next.some((value) => !previous.has(value));
}

function mergeEvidence(existing, incoming) {
  const parts = [];
  for (const value of [existing, incoming]) {
    for (const part of String(value || "").split(/\s*·\s*/)) {
      const item = part.trim();
      if (item && item !== "—" && !parts.includes(item)) parts.push(item);
    }
  }
  return parts.length ? parts.join(" · ") : "—";
}

function statusForRecord(record) {
  if (!record || !record.finding_ids || record.finding_ids.length === 0) return null;
  if (record.event_type === "pull_request.closed") {
    if (!record.pull_request || !record.pull_request.merged) return "Closed without merge";
    return hasCanonicalFindingMapping(record) ? "Integrated — verification pending" : null;
  }
  if (record.event_type === "workflow_run.completed" && record.is_post_merge_main_ci) {
    if (!hasCanonicalFindingMapping(record)) return null;
    if (record.workflow_run && record.workflow_run.conclusion === "success") {
      if (record.acceptance_criteria_complete !== true) return null;
      return "Verified complete";
    }
    if (record.workflow_run && ["failure", "timed_out", "action_required"].includes(record.workflow_run.conclusion)) {
      return "Integrated — verification failed";
    }
    return null;
  }
  return null;
}

function updateLedgerRow(content, findingId, status, evidence, commitLink) {
  const lines = String(content).split(/\r?\n/);
  const prefix = "| [" + findingId + "](";
  const index = lines.findIndex((line) => line.startsWith(prefix));
  if (index < 0) return { content, changed: false, previousStatus: null };

  const cells = lines[index].split("|");
  if (cells.length < 7) return { content, changed: false, previousStatus: null };
  const previousStatus = cells[3].trim();
  if (isMainVerifiedStatus(previousStatus) && status !== "Verified complete") {
    return { content, changed: false, previousStatus, resultingStatus: previousStatus };
  }
  if ((/Integrated — verification failed/i.test(previousStatus) || /Closed without merge/i.test(previousStatus)) &&
      status === "Integrated — verification pending" && !hasNewPullRequestReference(cells[5], evidence)) {
    return { content, changed: false, previousStatus, resultingStatus: previousStatus };
  }

  if (!(isMainVerifiedStatus(previousStatus) && status === "Verified complete")) {
    cells[3] = " **" + status + "** ";
  }
  cells[5] = " " + mergeEvidence(cells[5], evidence) + " ";
  const previousCommit = cells[4].trim();
  const canRefreshCommit = !isMainVerifiedStatus(previousStatus) || !previousCommit || previousCommit === "—";
  if (commitLink && canRefreshCommit && previousCommit !== commitLink) {
    cells[4] = " " + commitLink + " ";
  }
  lines[index] = cells.join("|");
  return { content: lines.join("\n"), changed: lines.join("\n") !== content, previousStatus, resultingStatus: status };
}

function updateFindingStatus(content, status, details) {
  const lines = String(content).split(/\r?\n/);
  const matches = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (isCanonicalStatusLine(lines[i])) matches.push(i);
  }
  if (matches.length !== 1) return { content, changed: false, valid: false };
  const index = matches[0];
  const previous = lines[index];
  if (isMainVerifiedStatus(previous)) {
    return { content, changed: false, valid: true, protected: true };
  }
  if ((/Integrated — verification failed/i.test(previous) || /Closed without merge/i.test(previous)) &&
      status === "Integrated — verification pending" && !hasNewPullRequestReference(previous, details)) {
    return { content, changed: false, valid: true, protected: true };
  }
  lines[index] = "- Status: **" + status + "**" + (details ? " (" + details + ")" : "") + ".";
  return { content: lines.join("\n"), changed: lines.join("\n") !== content, valid: true };
}

function appendEventIfNew(existing, record) {
  const current = String(existing || "");
  const known = new Set();
  for (const line of current.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed.event_id) known.add(parsed.event_id);
    } catch {
      // Preserve malformed historical lines; do not treat them as valid IDs.
    }
  }
  if (known.has(record.event_id)) return { content: current, appended: false };
  const separator = current && !current.endsWith("\n") ? "\n" : "";
  return {
    content: current + separator + JSON.stringify(record) + "\n",
    appended: true,
  };
}

function eventIdFor(eventType, pullRequest, workflowRun) {
  if (eventType === "pull_request.closed") {
    return [
      eventType,
      pullRequest.number,
      pullRequest.closed_at || pullRequest.updated_at || "unknown-time",
      pullRequest.merge_commit_sha || "unmerged",
    ].join(":");
  }
  return [
    eventType,
    workflowRun.id,
    workflowRun.run_attempt || 1,
    pullRequest ? pullRequest.number : "unassociated",
  ].join(":");
}

function safeMarkdown(value) {
  return String(value == null ? "" : value).replace(/[|\r\n]/g, " ").trim();
}

function evidenceFor(record) {
  const links = [];
  if (record.pull_request && record.pull_request.url) {
    links.push("[PR #" + record.pull_request.number + "](" + record.pull_request.url + ")");
  }
  if (record.workflow_run && record.workflow_run.url) {
    links.push("[CI run #" + record.workflow_run.id + "](" + record.workflow_run.url + ")");
  }
  if (record.pull_request && record.pull_request.merge_commit_sha) {
    links.push("[merge commit](" + record.repository_url + "/commit/" + record.pull_request.merge_commit_sha + ")");
  }
  return links.join(" · ") || "GitHub event recorded in the monthly event log";
}

function appendExecutionLog(content, record, status, eventPath) {
  if (!status || !record.finding_ids || record.finding_ids.length === 0) return content;
  if (String(content).includes(record.event_id)) return content;
  const label = record.pull_request
    ? "PR #" + record.pull_request.number
    : "CI run #" + (record.workflow_run ? record.workflow_run.id : "unknown");
  const lines = [
    "",
    "",
    "### Automated GitHub event — " + label,
    "",
    "- Event ID: " + record.event_id,
    "- Event type: " + record.event_type,
    "- Recorded at (UTC): " + record.occurred_at,
    "- Finding IDs: " + record.finding_ids.join(", "),
    "- Branch: " + safeMarkdown(record.pull_request ? record.pull_request.head_branch : record.workflow_run && record.workflow_run.head_branch),
    "- Commit: " + safeMarkdown(record.workflow_run ? record.workflow_run.head_sha : record.pull_request && record.pull_request.head_sha),
    "- Changed files: " + record.changed_files.length + "; exact paths and per-file finding references are preserved in [" + eventPath.split("/").pop() + "](./events/" + eventPath.split("/").pop() + ").",
    "- Resulting status: " + status + (record.workflow_run ? " (CI conclusion: " + record.workflow_run.conclusion + ")" : ""),
    "- Evidence: " + evidenceFor(record),
  ];
  return String(content).replace(/\s*$/, "") + "\n" + lines.join("\n") + "\n";
}

function statusDetailsForFinding(status, record) {
  if (status === "Integrated — verification pending") {
    return "PR #" + record.pull_request.number + " merged; post-merge CI pending";
  }
  if (status === "Integrated — verification failed") {
    return "PR #" + record.pull_request.number + " merged; see CI run #" + record.workflow_run.id;
  }
  if (status === "Closed without merge") {
    return "PR #" + record.pull_request.number + " closed without merge; no resolution is claimed";
  }
  if (status === "Verified complete") {
    return "PR #" + record.pull_request.number + " merged and post-merge CI run #" + record.workflow_run.id + " passed";
  }
  return "";
}

async function readFile(github, owner, repo, path, ref) {
  try {
    const response = await github.rest.repos.getContent({ owner, repo, path, ref });
    if (Array.isArray(response.data) || response.data.type !== "file") return null;
    if (Number(response.data.size || 0) > MAX_GIT_BLOB_BYTES) {
      throw new Error("Refusing to rewrite " + path + ": file exceeds the Git Blobs API 100 MB limit.");
    }
    if (response.data.encoding === "base64") {
      return {
        sha: response.data.sha,
        content: Buffer.from(response.data.content || "", "base64").toString("utf8"),
      };
    }
    if (response.data.sha && github.rest.git && github.rest.git.getBlob) {
      const blobResponse = await github.rest.git.getBlob({ owner, repo, file_sha: response.data.sha });
      const blob = blobResponse.data;
      if (Number(blob.size || response.data.size || 0) > MAX_GIT_BLOB_BYTES || blob.encoding !== "base64") {
        throw new Error("Refusing to rewrite " + path + ": Git blob content is unavailable or exceeds the 100 MB API limit.");
      }
      return { sha: blob.sha || response.data.sha, content: Buffer.from(blob.content || "", "base64").toString("utf8") };
    }
    throw new Error("Refusing to rewrite " + path + ": GitHub did not return complete file content.");
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

async function listChangedFiles(github, owner, repo, pullRequest) {
  const files = [];
  let page = 1;
  while (page <= 30) {
    const response = await github.rest.pulls.listFiles({
      owner,
      repo,
      pull_number: pullRequest.number,
      per_page: 100,
      page,
    });
    files.push(...response.data);
    if (response.data.length < 100) break;
    page += 1;
  }
  return {
    files,
    complete: files.length === Number(pullRequest.changed_files || files.length),
  };
}

async function fetchPullRequestRecord(github, owner, repo, number, run, eventSnapshot = null) {
  const response = await github.rest.pulls.get({ owner, repo, pull_number: number });
  const apiPr = response.data;
  const pr = eventSnapshot && Number(eventSnapshot.number) === Number(apiPr.number)
    ? { ...apiPr, ...eventSnapshot }
    : apiPr;
  if (!pr.base || pr.base.ref !== "main") return null;
  const fileResult = await listChangedFiles(github, owner, repo, pr);
  const firstCommitResponse = pr.base && pr.base.sha
    ? null
    : await github.rest.pulls.listCommits({ owner, repo, pull_number: pr.number, per_page: 1, page: 1 });
  const baseSha = pr.base && pr.base.sha
    ? pr.base.sha
    : firstCommitResponse && firstCommitResponse.data[0] && firstCommitResponse.data[0].parents && firstCommitResponse.data[0].parents[0]
      ? firstCommitResponse.data[0].parents[0].sha
      : null;
  if (!baseSha) throw new Error("Cannot establish the event-time base commit for remediation pull request #" + pr.number + ".");
  const files = fileResult.files.map((file) => ({
    path: file.filename,
    status: file.status,
    additions: file.additions,
    deletions: file.deletions,
  }));
  const fileFindingIds = files.map((file) => ({
    path: file.path,
    finding_id: directFindingId(file.path),
  }));
  const association = buildFindingAssociation(
    extractFindingIds(pr, fileResult.files),
    extractExplicitFindingIds(pr.body),
    fileFindingIds,
  );
  const findingIds = association.finding_ids;
  const postMerge = Boolean(
    run &&
    ["push", "workflow_dispatch"].includes(run.event) &&
    run.head_branch === "main" &&
    pr.merged &&
    pr.merge_commit_sha &&
    pr.merge_commit_sha === run.head_sha
  );
  return {
    schema_version: 1,
    event_id: "",
    event_type: run ? "workflow_run.completed" : "pull_request.closed",
    occurred_at: run ? (run.updated_at || run.run_started_at) : (pr.closed_at || pr.updated_at),
    repository: owner + "/" + repo,
    repository_url: "https://github.com/" + owner + "/" + repo,
    finding_ids: findingIds,
    candidate_finding_ids: association.candidate_finding_ids,
    explicit_finding_ids: association.explicit_finding_ids,
    file_finding_ids: fileFindingIds,
    changed_files: files,
    mapping_complete: fileResult.complete,
    pull_request: {
      number: pr.number,
      url: pr.html_url,
      state: pr.state,
      merged: Boolean(pr.merged),
      merged_at: pr.merged_at || null,
      base_branch: pr.base.ref,
      base_sha: baseSha,
      head_branch: pr.head.ref,
      head_sha: pr.head.sha,
      recorder_owned: isRecorderOwnedPullRequest(pr, owner, repo),
      merge_commit_sha: pr.merge_commit_sha || null,
    },
    workflow_run: run ? {
      id: run.id,
      url: run.html_url,
      name: run.name,
      event: run.event,
      conclusion: run.conclusion,
      head_branch: run.head_branch,
      head_sha: run.head_sha,
      run_attempt: run.run_attempt || 1,
    } : null,
    is_post_merge_main_ci: postMerge,
  };
}

async function resolvePullRequestsForRun(github, owner, repo, run) {
  const numbers = new Set((run.pull_requests || []).map((pr) => pr.number).filter(Boolean));
  if (numbers.size === 0 && github.rest.repos.listPullRequestsAssociatedWithCommit) {
    try {
      const response = await github.rest.repos.listPullRequestsAssociatedWithCommit({
        owner,
        repo,
        commit_sha: run.head_sha,
      });
      for (const pr of response.data || []) {
        if (pr.number && pr.base && pr.base.ref === "main") numbers.add(pr.number);
      }
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  if (numbers.size === 0) {
    for (let page = 1; page <= 10; page += 1) {
      const response = await github.rest.pulls.list({
        owner,
        repo,
        state: "all",
        base: "main",
        sort: "updated",
        direction: "desc",
        per_page: 100,
        page,
      });
      for (const pr of response.data || []) {
        const matchesHead = pr.head && pr.head.sha === run.head_sha;
        const matchesMerge = pr.merge_commit_sha && pr.merge_commit_sha === run.head_sha;
        if (pr.number && (matchesHead || matchesMerge)) numbers.add(pr.number);
      }
      if (numbers.size > 0 || response.data.length < 100) break;
    }
  }
  return Array.from(numbers);
}

async function buildUnassociatedRunRecord(github, owner, repo, run) {
  let files = [];
  try {
    const response = await github.rest.repos.getCommit({
      owner,
      repo,
      ref: run.head_sha,
    });
    files = (response.data.files || []).map((file) => ({
      path: file.filename,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
    }));
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  const fileFindingIds = files.map((file) => ({ path: file.path, finding_id: directFindingId(file.path) }));
  const association = buildFindingAssociation(
    extractFindingIds({ title: run.head_commit && run.head_commit.message, body: "", head: { ref: run.head_branch } }, files),
    [],
    fileFindingIds,
  );
  const findingIds = association.finding_ids;
  return {
    schema_version: 1,
    event_id: "",
    event_type: "workflow_run.completed",
    occurred_at: run.updated_at || run.run_started_at,
    repository: owner + "/" + repo,
    repository_url: "https://github.com/" + owner + "/" + repo,
    finding_ids: findingIds,
    candidate_finding_ids: association.candidate_finding_ids,
    explicit_finding_ids: association.explicit_finding_ids,
    file_finding_ids: fileFindingIds,
    changed_files: files,
    mapping_complete: true,
    pull_request: null,
    workflow_run: {
      id: run.id,
      url: run.html_url,
      name: run.name,
      event: run.event,
      conclusion: run.conclusion,
      head_branch: run.head_branch,
      head_sha: run.head_sha,
      run_attempt: run.run_attempt || 1,
    },
    is_post_merge_main_ci: false,
  };
}

async function findFindingPaths(github, owner, repo, ref, findingIds) {
  if (findingIds.length === 0) return {};
  const response = await github.rest.repos.getContent({
    owner,
    repo,
    path: FINDINGS_DIR,
    ref,
  });
  const entries = Array.isArray(response.data) ? response.data : [];
  const result = {};
  for (const id of findingIds) {
    const suffix = ("-" + id + ".md").toUpperCase();
    const matches = entries.filter((entry) => entry.type === "file" && typeof entry.path === "string" && entry.path.startsWith(FINDINGS_DIR + "/") && /^\d{3}-[A-Z]{2,5}-\d{3}\.md$/i.test(entry.name) && entry.name.toUpperCase().endsWith(suffix));
    if (matches.length === 1) result[id] = matches[0].path;
  }
  return result;
}

async function loadMonthlyEventState(github, owner, repo, ref, month, eventContents) {
  let listing;
  try {
    listing = await github.rest.repos.getContent({ owner, repo, path: EVENTS_DIR, ref });
  } catch (error) {
    if (error.status !== 404) throw error;
    listing = { data: [] };
  }
  if (!Array.isArray(listing.data)) {
    throw new Error("The event directory could not be enumerated; refusing an incomplete idempotency scan.");
  }
  if (listing.data.length >= 1000) {
    throw new Error("The event directory reached the Contents API 1,000-entry limit; refusing an incomplete idempotency scan.");
  }
  const pattern = new RegExp("^" + month + "(?:-(\d{3}))?\.jsonl$");
  const entries = (Array.isArray(listing.data) ? listing.data : [])
    .filter((entry) => entry && entry.type === "file" && typeof entry.name === "string" && pattern.test(entry.name))
    .sort((a, b) => {
      const ai = Number((a.name.match(/-(\d{3})\.jsonl$/) || [])[1] || 0);
      const bi = Number((b.name.match(/-(\d{3})\.jsonl$/) || [])[1] || 0);
      return ai - bi;
    });
  const state = { paths: [], knownIds: new Set() };
  for (const entry of entries) {
    const file = await readFile(github, owner, repo, entry.path, ref);
    if (!file) throw new Error("Refusing to append: listed event shard disappeared: " + entry.path);
    eventContents.set(entry.path, file.content);
    state.paths.push(entry.path);
    for (const line of file.content.split(/\r?\n/).filter(Boolean)) {
      try { const parsed = JSON.parse(line); if (parsed.event_id) state.knownIds.add(parsed.event_id); }
      catch { /* Preserve malformed historical lines; do not treat them as valid IDs. */ }
    }
  }
  if (state.paths.length === 0) {
    const path = EVENTS_DIR + "/" + month + ".jsonl";
    state.paths.push(path);
    eventContents.set(path, "");
  }
  return state;
}

function selectMonthlyEventShard(month, state, eventContents, record) {
  const serialized = JSON.stringify(record) + "\n";
  const serializedBytes = Buffer.byteLength(serialized, "utf8");
  if (serializedBytes + 256 > MAX_EVENT_SHARD_BYTES) {
    throw new Error("A single remediation event exceeds the bounded JSONL shard size.");
  }
  let path = state.paths[state.paths.length - 1];
  let content = eventContents.get(path) || "";
  const separatorBytes = content && !content.endsWith("\n") ? 1 : 0;
  if (Buffer.byteLength(content, "utf8") + separatorBytes + serializedBytes + 256 > MAX_EVENT_SHARD_BYTES) {
    const indexes = state.paths.map((item) => Number((item.match(/-(\d{3})\.jsonl$/) || [])[1] || 0));
    const next = Math.max(0, ...indexes) + 1;
    path = EVENTS_DIR + "/" + month + "-" + String(next).padStart(3, "0") + ".jsonl";
    content = "";
    state.paths.push(path);
    eventContents.set(path, content);
  }
  return path;
}

const EVENT_SNAPSHOT_SOURCE_FIELDS = [
  "schema_version",
  "event_id",
  "event_type",
  "occurred_at",
  "repository",
  "repository_url",
  "finding_ids",
  "candidate_finding_ids",
  "explicit_finding_ids",
  "file_finding_ids",
  "changed_files",
  "mapping_complete",
  "pull_request",
  "workflow_run",
  "is_post_merge_main_ci",
];

function canonicalizeSnapshotValue(value) {
  if (Array.isArray(value)) return value.map(canonicalizeSnapshotValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalizeSnapshotValue(value[key])]));
  }
  return value;
}

function eventSnapshotSource(record) {
  const source = {};
  for (const field of EVENT_SNAPSHOT_SOURCE_FIELDS) source[field] = record && record[field] === undefined ? null : record[field];
  return JSON.stringify(canonicalizeSnapshotValue(source));
}

async function loadPersistedEventSnapshots(github, owner, repo, ref, records) {
  const expectedById = new Map(records.map((record) => [String(record.event_id || ""), record]));
  const months = new Set();
  for (const record of records) {
    const month = String(record.occurred_at || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new Error("Cannot restore an event-time snapshot without a stable event month.");
    }
    months.add(month);
  }

  const snapshots = new Map();
  for (const month of months) {
    const eventContents = new Map();
    await loadMonthlyEventState(github, owner, repo, ref, month, eventContents);
    for (const content of eventContents.values()) {
      for (const line of String(content).split(/\r?\n/).filter(Boolean)) {
        let stored;
        try { stored = JSON.parse(line); } catch { continue; }
        const eventId = String(stored && stored.event_id || "");
        if (!expectedById.has(eventId)) continue;
        if (snapshots.has(eventId)) {
          throw new Error("The existing remediation branch contains duplicate records for event " + eventId + ".");
        }
        const current = expectedById.get(eventId);
        const currentPrNumber = current.pull_request && current.pull_request.number || null;
        const storedPrNumber = stored.pull_request && stored.pull_request.number || null;
        const currentRunId = current.workflow_run && current.workflow_run.id || null;
        const storedRunId = stored.workflow_run && stored.workflow_run.id || null;
        if (stored.schema_version !== 1 || stored.repository !== owner + "/" + repo ||
            stored.event_type !== current.event_type || stored.occurred_at !== current.occurred_at ||
            currentPrNumber !== storedPrNumber || currentRunId !== storedRunId ||
            !Array.isArray(stored.finding_ids) || !Array.isArray(stored.candidate_finding_ids) ||
            !Array.isArray(stored.explicit_finding_ids) || !Array.isArray(stored.file_finding_ids) ||
            !Array.isArray(stored.changed_files)) {
          throw new Error("The existing remediation event snapshot does not match the immutable event identity; refusing to reuse it.");
        }
        if (eventSnapshotSource(stored) !== eventSnapshotSource(current)) {
          throw new Error("The existing remediation event snapshot does not match independently fetched GitHub event data; refusing to trust candidate evidence.");
        }
        snapshots.set(eventId, stored);
      }
    }
  }
  if (snapshots.size > 0 && snapshots.size !== records.length) {
    throw new Error("The existing remediation branch contains only a partial event snapshot set; refusing mixed-input recovery.");
  }
  return snapshots;
}

async function assertNoOverlappingMainChanges(github, owner, repo, baseSha, mainSha, expectedPaths) {
  if (baseSha === mainSha) return;
  if (!github.rest.repos.compareCommits) {
    throw new Error("Cannot safely reuse a stale remediation branch without comparing main's changed paths.");
  }
  const response = await github.rest.repos.compareCommits({
    owner, repo, base: baseSha, head: mainSha, per_page: 100, page: 1,
  });
  const files = response.data && response.data.files;
  if (!Array.isArray(files) || response.data.status !== "ahead" ||
      !response.data.merge_base_commit || response.data.merge_base_commit.sha !== baseSha) {
    throw new Error("Cannot verify a complete, linear main-branch comparison since the remediation branch base; refusing stale publication.");
  }
  if (files.length >= 300) {
    throw new Error("The main-branch comparison reached GitHub's 300-file response limit; refusing incomplete overlap verification.");
  }
  const expected = new Set(expectedPaths);
  const overlaps = Array.from(new Set(files
    .flatMap((file) => changedFilePaths(file))
    .filter((path) => expected.has(path)))).sort();
  if (overlaps.length > 0) {
    throw new Error("main has advanced with changes to this remediation event's evidence files (" + overlaps.join(", ") + "); refusing to reuse or publish a conflicting stale branch. Reconcile the existing evidence PR and rerun only after human review.");
  }
}

async function persistRecords(github, owner, repo, records, core, recordedBaseSha = null) {
  const refResponse = await github.rest.git.getRef({ owner, repo, ref: "heads/main" });
  const currentMainSha = refResponse.data.object.sha;
  const baseSha = recordedBaseSha || currentMainSha;
  if (recordedBaseSha && !(await isCommitAncestor(github, owner, repo, recordedBaseSha, currentMainSha))) {
    throw new Error("The remediation commit's original base is no longer an ancestor of main; refusing automatic reuse.");
  }

  const eventIds = Array.from(new Set(records.map((record) => String(record && record.event_id || "")).filter(Boolean))).sort();
  const branchSuffix = eventIds.length
    ? crypto.createHash("sha256").update(eventIds.join("\n"), "utf8").digest("hex").slice(0, 16)
    : null;
  const branch = branchSuffix ? RECORDER_BRANCH_PREFIX + branchSuffix : null;
  let existingPullRequest = null;
  let branchSha = null;
  if (branch) {
    const branchPullRequests = await listPullRequestsForBranch(github, owner, repo, branch);
    existingPullRequest = validateExistingRecorderPullRequest(branchPullRequests, owner, repo, branch);
    try {
      const branchRef = await github.rest.git.getRef({ owner, repo, ref: "heads/" + branch });
      branchSha = branchRef.data.object.sha;
    } catch (error) {
      if (error.status !== 404) throw error;
      if (existingPullRequest && !(existingPullRequest.merged === true || Boolean(existingPullRequest.merged_at))) {
        throw new Error("An existing unmerged remediation pull request has no corresponding branch; refusing to recreate or replace it.");
      }
    }

    if (branchSha && branchSha !== baseSha) {
      const snapshots = await loadPersistedEventSnapshots(github, owner, repo, branchSha, records);
      if (snapshots.size === records.length && records.length > 0) {
        // A persisted branch is candidate evidence, never the source of truth. Keep the
        // independently reconstructed records from the GitHub event/API response.
        core.info("Verified the persisted event snapshots against independently fetched GitHub event data; retaining the trusted current records.");
      }
    }

    // Recover an interrupted publication before current-main eligibility filters can discard its event.
    if (branchSha && !recordedBaseSha && branchSha !== currentMainSha &&
        !(existingPullRequest && (existingPullRequest.merged === true || Boolean(existingPullRequest.merged_at)))) {
      if (!existingPullRequest && await isCommitAncestor(github, owner, repo, branchSha, currentMainSha)) {
        core.info("Recovering an event branch left at its original base " + branchSha + ".");
        return persistRecords(github, owner, repo, records, core, branchSha);
      }
      const branchCommit = await github.rest.git.getCommit({ owner, repo, commit_sha: branchSha });
      const parents = Array.isArray(branchCommit.data && branchCommit.data.parents) ? branchCommit.data.parents.map((parent) => parent.sha) : [];
      if (parents.length !== 1 || !parents[0]) {
        throw new Error("An existing remediation branch has an ambiguous or non-single-parent state; refusing automatic recovery.");
      }
      if (parents[0] !== currentMainSha) {
        if (!(await isCommitAncestor(github, owner, repo, parents[0], currentMainSha))) {
          throw new Error("The existing remediation commit's original base is not an ancestor of main; refusing automatic reuse.");
        }
        core.info("Replaying the original event input against its verified original base " + parents[0] + ".");
        return persistRecords(github, owner, repo, records, core, parents[0]);
      }
    }
  }

  const baseCommit = await github.rest.git.getCommit({ owner, repo, commit_sha: baseSha });
  const progressFile = await readFile(github, owner, repo, PROGRESS_PATH, baseSha);
  if (!progressFile) throw new Error("The remediation progress ledger is missing from main.");

  let progress = progressFile.content;
  const eventContents = new Map();
  const eventStates = new Map();
  const changed = new Map();
  const pendingRecords = [];

  for (const inputRecord of records) {
    // Each replay starts from untouched event input; derived fields belong only to this pass.
    const record = { ...inputRecord };
    // Pre-merge CI is intentionally not persisted to main: it is not a remediation disposition.
    if (record.event_type === "workflow_run.completed" && !record.is_post_merge_main_ci) continue;
    if (record.event_type === "workflow_run.completed" &&
        (!record.finding_ids || record.finding_ids.length === 0) &&
        (!record.candidate_finding_ids || record.candidate_finding_ids.length === 0)) continue;
    if (record.event_type === "pull_request.closed" &&
        (!record.finding_ids || record.finding_ids.length === 0) &&
        (!record.candidate_finding_ids || record.candidate_finding_ids.length === 0)) continue;

    const month = String(record.occurred_at || new Date().toISOString()).slice(0, 7);
    if (!eventStates.has(month)) {
      eventStates.set(month, await loadMonthlyEventState(github, owner, repo, baseSha, month, eventContents));
    }
    const eventState = eventStates.get(month);
    if (eventState.knownIds.has(record.event_id)) continue;
    const eventPath = selectMonthlyEventShard(month, eventState, eventContents, record);
    record.event_file = eventPath;
    const existingText = eventContents.get(eventPath) || "";

    let status = null;
    let paths = {};
    let stagedProgress = progress;
    const stagedFindingChanges = [];
    delete record.transition_rejected;
    delete record.verification_rejected;
    record.resulting_statuses = {};
    const findingIds = record.finding_ids || [];
    const candidateIds = record.candidate_finding_ids || [];
    const lookupIds = record.event_type === "pull_request.closed" || record.is_post_merge_main_ci
      ? Array.from(new Set([...findingIds, ...candidateIds]))
      : findingIds;
    if (lookupIds.length > 0) {
      const resolvedPaths = await findFindingPaths(github, owner, repo, baseSha, lookupIds);
      const resolvedIds = Object.keys(resolvedPaths);
      const hasResolvedCandidate = candidateIds.some((id) => Boolean(resolvedPaths[id]));
      const mergedClosure = record.event_type === "pull_request.closed" && Boolean(record.pull_request && record.pull_request.merged);
      const unmergedClosure = record.event_type === "pull_request.closed" && !mergedClosure;
      const postMergeCi = record.event_type === "workflow_run.completed" && record.is_post_merge_main_ci === true;
      const authoritativeAuditEvent = findingIds.length > 0 && (mergedClosure || postMergeCi);
      // Mapping failures remain auditable for authoritative merged/post-merge events; candidate-only hints must resolve uniquely.
      if (unmergedClosure && resolvedIds.length === 0) continue;
      if (findingIds.length === 0 && !hasResolvedCandidate) continue;
      if (resolvedIds.length === 0 && !authoritativeAuditEvent) continue;
      for (const findingId of findingIds) {
        if (resolvedPaths[findingId]) paths[findingId] = resolvedPaths[findingId];
      }
      record.recognized_candidate_finding_ids = candidateIds.filter((id) => Boolean(resolvedPaths[id]));
      record.canonical_finding_paths = paths;
      record.canonical_mapping_complete = findingIds.length > 0 && findingIds.every((id) =>
        Boolean(paths[id]) &&
        ledgerHasFinding(progress, id) &&
        (record.file_finding_ids || []).filter((file) => file && file.finding_id === id && file.path === paths[id]).length === 1
      );
      if (record.canonical_mapping_complete && record.mapping_complete === true) {
        if (record.event_type === "workflow_run.completed" && record.workflow_run && record.workflow_run.conclusion === "success") {
          let complete = findingIds.length > 0;
          const verificationRef = record.pull_request && record.pull_request.merge_commit_sha
            ? record.pull_request.merge_commit_sha
            : baseSha;
          if (complete) {
            for (const findingId of findingIds) {
              const findingFile = await readFile(github, owner, repo, paths[findingId], verificationRef);
              if (!findingFile || !hasFindingVerificationApproval(findingFile.content) ||
                  !hasCompleteAcceptanceCriteria(findingFile.content)) { complete = false; break; }
            }
          }
          record.acceptance_criteria_complete = complete;
          if (!complete) record.verification_rejected = true;
        }
        status = statusForRecord(record);
      }
    } else {
      record.canonical_finding_paths = {};
      record.canonical_mapping_complete = false;
      if (record.event_type === "pull_request.closed" && !(record.pull_request && record.pull_request.merged)) continue;
      if (record.event_type === "workflow_run.completed" && !record.is_post_merge_main_ci) continue;
    }

    // An unmerged PR is retained as event evidence only, and only when an ID resolves to a real finding file.
    const mayChangeDisposition = Boolean(
      status && status !== "Closed without merge" &&
      ((record.event_type === "pull_request.closed" && record.pull_request && record.pull_request.merged) || record.is_post_merge_main_ci)
    );
    if (mayChangeDisposition) {
      const evidence = evidenceFor(record);
      const mergeSha = record.pull_request && record.pull_request.merge_commit_sha;
      const commitLink = status === "Verified complete" && mergeSha && record.workflow_run && record.workflow_run.head_sha === mergeSha
        ? "[" + mergeSha.slice(0, 8) + "](https://github.com/" + owner + "/" + repo + "/commit/" + mergeSha + ")"
        : null;
      const findingFiles = {};
      let allFindingRecordsValid = true;
      for (const findingId of record.finding_ids) {
        const path = paths[findingId];
        const file = await readFile(github, owner, repo, path, baseSha);
        if (!file) { allFindingRecordsValid = false; break; }
        const statusLines = file.content.split(/\r?\n/).filter(isCanonicalStatusLine);
        if (statusLines.length !== 1) { allFindingRecordsValid = false; break; }
        if (isMainVerifiedStatus(statusLines[0]) && status !== "Verified complete") { allFindingRecordsValid = false; break; }
        findingFiles[findingId] = { path, content: file.content };
      }
      for (const findingId of record.finding_ids) {
        const ledgerRow = updateLedgerRow(stagedProgress, findingId, status, evidence, commitLink);
        if (ledgerRow.previousStatus == null || ledgerRow.resultingStatus !== status ||
            (isMainVerifiedStatus(ledgerRow.previousStatus) && status !== "Verified complete")) {
          allFindingRecordsValid = false;
          break;
        }
        stagedProgress = ledgerRow.content;
      }
      if (allFindingRecordsValid) {
        for (const findingId of record.finding_ids) {
          const item = findingFiles[findingId];
          const updated = updateFindingStatus(item.content, status, statusDetailsForFinding(status, record));
          if (!updated.valid || (updated.protected && status !== "Verified complete")) { allFindingRecordsValid = false; break; }
          if (updated.changed) stagedFindingChanges.push([item.path, updated.content]);
        }
      }
      if (allFindingRecordsValid) {
        progress = stagedProgress;
        for (const [path, content] of stagedFindingChanges) changed.set(path, content);
        for (const findingId of record.finding_ids) record.resulting_statuses[findingId] = status;
        progress = appendExecutionLog(progress, record, status, eventPath);
      } else {
        record.transition_rejected = true;
        record.resulting_statuses = {};
        core.warning("Refusing all finding transitions for this event: at least one finding record or ledger association is missing or invalid.");
      }
    }

    const append = appendEventIfNew(existingText, record);
    if (append.appended) {
      eventContents.set(eventPath, append.content);
      eventState.knownIds.add(record.event_id);
      changed.set(eventPath, append.content);
      pendingRecords.push(record);
    }
  }

  if (pendingRecords.length === 0) {
    core.info("No relevant remediation event requires persistence; no commit required.");
    return;
  }

  if (existingPullRequest && existingPullRequest.state !== "open") {
    throw new Error("A prior remediation event pull request for this exact event set is closed; refusing to reopen or replace it automatically.");
  }

  if (progress !== progressFile.content) changed.set(PROGRESS_PATH, progress);
  if (changed.size === 0) return;

  if (!branch) throw new Error("Cannot create a remediation pull request without stable event IDs.");
  if (branchSha && branchSha !== baseSha) {
    const existingCommitResponse = await github.rest.git.getCommit({ owner, repo, commit_sha: branchSha });
    const existingParents = existingCommitResponse.data && Array.isArray(existingCommitResponse.data.parents)
      ? existingCommitResponse.data.parents.map((parent) => parent.sha) : [];
    if (existingParents.length !== 1 || !existingParents[0]) throw new Error("An existing remediation branch does not contain exactly one verifiable original base parent.");
    const originalBaseSha = existingParents[0];
    if (originalBaseSha !== baseSha) {
      if (recordedBaseSha) throw new Error("The existing remediation commit does not match its recorded original base.");
      if (!(await isCommitAncestor(github, owner, repo, originalBaseSha, currentMainSha))) {
        throw new Error("The existing remediation commit's original base is not an ancestor of main; refusing automatic reuse.");
      }
      core.info("Retrying remediation persistence against the original verified base " + originalBaseSha + " rather than the advanced main head.");
      return persistRecords(github, owner, repo, records, core, originalBaseSha);
    }
  }

  return withRecorderPublicationLock(github, owner, repo, baseSha, core, async () => {
    const latestMainRef = await github.rest.git.getRef({ owner, repo, ref: "heads/main" });
    const latestMainSha = latestMainRef && latestMainRef.data && latestMainRef.data.object && latestMainRef.data.object.sha;
    if (!recordedBaseSha && latestMainSha !== currentMainSha) {
      throw new Error("main advanced while the remediation event was being prepared; refusing a stale-base publication. Re-run the workflow.");
    }
    await assertNoOverlappingRecorderPullRequests(github, owner, repo, branch, Array.from(changed.keys()));
    await assertNoOverlappingMainChanges(github, owner, repo, baseSha, latestMainSha, Array.from(changed.keys()));

  if (!branchSha) {
    try {
      await github.rest.git.createRef({ owner, repo, ref: "refs/heads/" + branch, sha: baseSha });
      branchSha = baseSha;
    } catch (createError) {
      if (createError.status !== 422) throw createError;
      const racedRef = await github.rest.git.getRef({ owner, repo, ref: "heads/" + branch });
      branchSha = racedRef.data.object.sha;
    }
  }

  let commitSha = branchSha;
  const expectedFiles = Object.fromEntries(changed.entries());
  if (branchSha !== baseSha) {
    const existingCommitResponse = await github.rest.git.getCommit({ owner, repo, commit_sha: branchSha });
    const existingParents = existingCommitResponse.data && Array.isArray(existingCommitResponse.data.parents)
      ? existingCommitResponse.data.parents.map((parent) => parent.sha) : [];
    if (existingParents.length !== 1 || !existingParents[0]) throw new Error("An existing remediation branch does not contain exactly one verifiable original base parent.");
    const originalBaseSha = existingParents[0];
    if (originalBaseSha !== baseSha) throw new Error("The existing remediation commit does not match its recorded original base.");
    await verifyCommitIntegrity({ github, owner, repo, commitSha: branchSha, expectedParentSha: originalBaseSha, expectedFiles });
    core.info("Reusing an already-created, integrity-verified remediation commit on " + branch + ".");
  }
  if (existingPullRequest) {
    if (existingPullRequest.state === "open" && branchSha !== baseSha && existingPullRequest.head && existingPullRequest.head.sha === branchSha) {
      core.info("Remediation event pull request already exists and its head is integrity-verified: " + existingPullRequest.html_url);
      return ensureCiDispatchTag(github, owner, repo, branchSha);
    }
    throw new Error("A prior remediation event pull request for this exact event set is closed or does not match the verified branch head; refusing to create a duplicate or reopen it automatically.");
  }
  if (branchSha === baseSha) {
    const treeEntries = [];
    for (const [path, content] of changed.entries()) {
      const blob = await github.rest.git.createBlob({ owner, repo, content, encoding: "utf-8" });
      treeEntries.push({ path, mode: "100644", type: "blob", sha: blob.data.sha });
    }
    const tree = await github.rest.git.createTree({
      owner,
      repo,
      base_tree: baseCommit.data.tree.sha,
      tree: treeEntries,
    });
    const ids = Array.from(new Set(pendingRecords.flatMap((record) => record.finding_ids || []))).sort();
    const commit = await github.rest.git.createCommit({
      owner,
      repo,
      message: "chore(remediation): record GitHub lifecycle evidence" + (ids.length ? " (" + ids.join(", ") + ")" : ""),
      tree: tree.data.sha,
      parents: [baseSha],
    });
    commitSha = commit.data.sha;
    await github.rest.git.updateRef({
      owner,
      repo,
      ref: "heads/" + branch,
      sha: commitSha,
      force: false,
    });
    await verifyCommitIntegrity({ github, owner, repo, commitSha, expectedParentSha: baseSha, expectedFiles });
    const updatedBranchRef = await github.rest.git.getRef({ owner, repo, ref: "heads/" + branch });
    if (updatedBranchRef.data.object.sha !== commitSha) throw new Error("The automation branch does not point to the integrity-verified commit.");
  }

  const ids = Array.from(new Set(pendingRecords.flatMap((record) => record.finding_ids || []))).sort();
  let pullRequest;
  try {
    pullRequest = await github.rest.pulls.create({
      owner,
      repo,
      title: "chore(remediation): record GitHub lifecycle evidence",
      head: branch,
      base: "main",
      body: [
        "This automated pull request records verified GitHub lifecycle and CI evidence.",
        "",
        "- Event records: " + pendingRecords.length,
        "- Finding IDs: " + (ids.length ? ids.join(", ") : "none"),
        "- Verified commit: " + commitSha,
        "- Source branch: `" + branch + "`",
        "- The recorder does not write to `main` and never merges automatically.",
        "- Normal CI, review, and branch-protection requirements apply.",
      ].join("\n"),
    });
  } catch (error) {
    if (error.status === 422) {
      const racedPullRequests = await listPullRequestsForBranch(github, owner, repo, branch);
      const racedPullRequest = validateExistingRecorderPullRequest(racedPullRequests, owner, repo, branch);
      if (racedPullRequest && racedPullRequest.state === "open" && racedPullRequest.head && racedPullRequest.head.sha === commitSha) {
        const latestBranchRef = await github.rest.git.getRef({ owner, repo, ref: "heads/" + branch });
        if (latestBranchRef.data.object.sha !== commitSha) {
          core.warning("The concurrently created remediation pull request branch no longer points to the integrity-verified commit; leaving the pull request open for human review.");
          throw new Error("The concurrently created remediation pull request branch no longer points to the integrity-verified commit.");
        }
        core.info("Remediation event pull request was created concurrently for the verified commit: " + racedPullRequest.html_url);
        return ensureCiDispatchTag(github, owner, repo, commitSha);
      }
      if (racedPullRequest && racedPullRequest.head && racedPullRequest.head.sha !== commitSha) {
        core.warning("A concurrently created remediation pull request has an unverified head; leaving it open for human review.");
        throw new Error("A concurrently created remediation pull request has an unverified head.");
      }
    }
    throw error;
  }

  const createdPullRequest = pullRequest && pullRequest.data;
  let latestBranchSha = null;
  const latestBranchRef = await github.rest.git.getRef({ owner, repo, ref: "heads/" + branch });
  latestBranchSha = latestBranchRef && latestBranchRef.data && latestBranchRef.data.object && latestBranchRef.data.object.sha;
  if (!createdPullRequest || !createdPullRequest.head || createdPullRequest.head.ref !== branch ||
      createdPullRequest.head.sha !== commitSha || latestBranchSha !== commitSha ||
      !createdPullRequest.base || createdPullRequest.base.ref !== "main") {
    core.warning("The created remediation pull request or its branch ref does not point to the integrity-verified commit; leaving the pull request open for human review and withholding CI dispatch.");
    throw new Error("The created remediation pull request or its branch ref does not point to the integrity-verified commit.");
  }
  core.info("Opened remediation event pull request " + createdPullRequest.html_url + " from verified commit " + commitSha + ".");
  return ensureCiDispatchTag(github, owner, repo, commitSha);
  });
}

async function recordGitHubEvent({ github, context, core }) {
  const owner = context.repo.owner;
  const repo = context.repo.repo;
  const records = [];

  if (context.eventName === "pull_request_target") {
    const pr = context.payload.pull_request;
    if (!pr || !pr.number) return;
    if (isRecorderOwnedPullRequest(pr, owner, repo)) {
      core.info("Ignoring the recorder's own pull request lifecycle event to prevent recursive event pull requests.");
      return;
    }
    const record = await fetchPullRequestRecord(github, owner, repo, pr.number, null, pr);
    if (record) {
      record.event_id = eventIdFor(record.event_type, {
        number: record.pull_request.number,
        closed_at: pr.closed_at || record.occurred_at,
        updated_at: pr.updated_at,
        merge_commit_sha: record.pull_request.merge_commit_sha,
      }, null);
      records.push(record);
    }
  } else if (context.eventName === "workflow_run") {
    const run = context.payload.workflow_run;
    if (!run || run.name !== "CI" || run.status !== "completed") return;
    const numbers = await resolvePullRequestsForRun(github, owner, repo, run);
    let hasRecorderOwnedAssociation = false;
    for (const number of numbers) {
      const eventSnapshot = (run.pull_requests || []).find((item) => Number(item.number) === Number(number)) || null;
      const record = await fetchPullRequestRecord(github, owner, repo, number, run, eventSnapshot);
      if (record && record.pull_request && record.pull_request.recorder_owned === true) { hasRecorderOwnedAssociation = true; continue; }
      if (!record) continue;
      record.event_id = eventIdFor(record.event_type, record.pull_request, run);
      records.push(record);
    }
    if (records.length === 0 && !hasRecorderOwnedAssociation) {
      const record = await buildUnassociatedRunRecord(github, owner, repo, run);
      record.event_id = eventIdFor(record.event_type, null, run);
      records.push(record);
    }
  } else {
    core.info("Unsupported event type; nothing recorded.");
    return;
  }

  if (records.length === 0) {
    core.info("No applicable GitHub event was found.");
    return;
  }
  return await persistRecords(github, owner, repo, records, core);
}

module.exports = {
  appendEventIfNew,
  applyEventCorrections,
  buildFindingAssociation,
  hasFindingVerificationApproval,
  isRecorderOwnedPullRequest,
  hasCompleteAcceptanceCriteria,
  isCanonicalStatusLine,
  directFindingId,
  extractExplicitFindingIds,
  findFindingPaths,
  hasCanonicalFindingMapping,
  isMainVerifiedStatus,
  ledgerHasFinding,
  mergeEvidence,
  persistRecords,
  eventIdFor,
  extractFindingIds,
  statusForRecord,
  updateFindingStatus,
  updateLedgerRow,
  recordGitHubEvent,
  readFile,
};
