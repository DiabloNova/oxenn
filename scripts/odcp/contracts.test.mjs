import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classifyTaskReadiness,
  deriveEvidenceState,
  planReadyTasks,
  validateDeliveryGraph,
} from "./contracts.mjs";

function task(overrides = {}) {
  return {
    id: "ODCP-001",
    title: "Inspect repository evidence",
    status: "proposed",
    riskClass: "R1",
    authorization: "not-authorized",
    allowedPaths: ["scripts/odcp/**"],
    acceptanceCriteria: ["Evidence is commit-bound"],
    verification: ["node --test scripts/odcp/contracts.test.mjs"],
    dependsOn: [],
    humanApprovalRequired: false,
    humanApprovalGranted: false,
    ...overrides,
  };
}

function graph(tasks = [task()], overrides = {}) {
  return {
    schemaVersion: 1,
    project: "oxenn",
    executionMode: "manual-only",
    tasks,
    ...overrides,
  };
}

test("delivery graph requires manual-only execution", () => {
  assert.match(validateDeliveryGraph(graph([task()], { executionMode: "autonomous" })).join("\n"), /manual-only/);
});

test("task is not executable without explicit owner authorization", () => {
  assert.equal(classifyTaskReadiness("ODCP-001", graph()).state, "WAITING_FOR_OWNER_AUTHORIZATION");
});

test("incomplete dependencies block an otherwise authorized task", () => {
  const prerequisite = task({ id: "ODCP-000", status: "in_progress", authorization: "owner-approved" });
  const dependent = task({ id: "ODCP-001", authorization: "owner-approved", dependsOn: ["ODCP-000"] });
  assert.equal(classifyTaskReadiness("ODCP-001", graph([prerequisite, dependent])).state, "BLOCKED");
});

test("R3 and R4 tasks require a separate human approval", () => {
  const highRisk = task({
    riskClass: "R3",
    authorization: "owner-approved",
    humanApprovalRequired: true,
  });
  assert.equal(classifyTaskReadiness("ODCP-001", graph([highRisk])).state, "WAITING_FOR_HUMAN_APPROVAL");
  assert.equal(validateDeliveryGraph(graph([task({ riskClass: "R4" })])).some((e) => /humanApprovalRequired/.test(e)), true);
});

test("a fully authorized low-risk task can be classified ready, but is never started here", () => {
  const ready = task({ authorization: "owner-approved" });
  assert.deepEqual(classifyTaskReadiness("ODCP-001", graph([ready])), { state: "READY", blockers: [] });
});

test("an explicitly blocked task stays BLOCKED even when every other readiness gate is satisfied", () => {
  const blocked = task({
    status: "blocked",
    authorization: "owner-approved",
    humanApprovalRequired: true,
    humanApprovalGranted: true,
  });
  assert.deepEqual(classifyTaskReadiness("ODCP-001", graph([blocked])), {
    state: "BLOCKED",
    blockers: ["task is explicitly blocked"],
  });
});

test("dependency cycles and missing dependency IDs are rejected", () => {
  const first = task({ id: "ODCP-001", dependsOn: ["ODCP-002"] });
  const second = task({ id: "ODCP-002", dependsOn: ["ODCP-001"] });
  const errors = validateDeliveryGraph(graph([first, second]));
  assert.ok(errors.some((error) => /dependency cycle/.test(error)));
  assert.equal(validateDeliveryGraph(graph([task({ dependsOn: ["ODCP-999"] })])).some((error) => /unknown dependency/.test(error)), true);
});

test("repository paths cannot escape the repository root", () => {
  const errors = validateDeliveryGraph(graph([task({ allowedPaths: ["src/../secrets/**"] })]));
  assert.ok(errors.some((error) => /safe repository-relative paths/.test(error)));
});

test("evidence without a record remains UNKNOWN, never zero or failed", () => {
  assert.equal(deriveEvidenceState([]).state, "UNKNOWN");
});

test("evidence tied to an older commit is stale", () => {
  const result = deriveEvidenceState([{
    id: "E-1",
    result: "supports",
    observedAt: "2026-12-26T12:00:00.000Z",
    commitSha: "old-sha",
  }], { headSha: "new-sha", now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "STALE");
});

test("commit-scoped evaluation does not accept evidence without revision provenance", () => {
  const result = deriveEvidenceState([{
    id: "E-UNBOUND", result: "supports", observedAt: "2026-12-26T12:00:00.000Z",
  }], { headSha: "target-sha", now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "UNKNOWN");
  assert.deepEqual(result.invalidEvidenceIds, ["E-UNBOUND"]);
  assert.equal(result.reason, "NO_VALID_EVIDENCE");
});

test("explicitly revision-independent evidence remains usable for a commit-scoped evaluation", () => {
  const result = deriveEvidenceState([{
    id: "E-INDEPENDENT", result: "supports", revisionScope: "independent", observedAt: "2026-12-26T12:00:00.000Z",
  }], { headSha: "target-sha", now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "SUPPORTED");
  assert.deepEqual(result.currentEvidenceIds, ["E-INDEPENDENT"]);
});

test("commit-scoped evidence must identify the matching commit", () => {
  const now = Date.parse("2026-12-26T12:01:00.000Z");
  const matching = deriveEvidenceState([{
    id: "E-COMMIT", result: "supports", revisionScope: "commit", commitSha: "target-sha", observedAt: "2026-12-26T12:00:00.000Z",
  }], { headSha: "target-sha", now });
  const missingSha = deriveEvidenceState([{
    id: "E-MISSING-SHA", result: "supports", revisionScope: "commit", observedAt: "2026-12-26T12:00:00.000Z",
  }], { headSha: "target-sha", now });
  assert.equal(matching.state, "SUPPORTED");
  assert.equal(missingSha.state, "UNKNOWN");
  assert.deepEqual(missingSha.invalidEvidenceIds, ["E-MISSING-SHA"]);
});

test("contradictory revision scope metadata is rejected", () => {
  const result = deriveEvidenceState([{
    id: "E-CONTRADICTORY-SCOPE", result: "supports", revisionScope: "independent", commitSha: "some-sha", observedAt: "2026-12-26T12:00:00.000Z",
  }], { headSha: "target-sha", now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "UNKNOWN");
  assert.deepEqual(result.invalidEvidenceIds, ["E-CONTRADICTORY-SCOPE"]);
});

test("contradictory current evidence is reported as CONFLICTED", () => {
  const observedAt = "2026-12-26T12:00:00.000Z";
  const result = deriveEvidenceState([
    { id: "E-1", result: "supports", observedAt, commitSha: "head" },
    { id: "E-2", result: "contradicts", observedAt, commitSha: "head" },
  ], { headSha: "head", now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "CONFLICTED");
});

test("mixed support and inconclusive evidence remains partially supported", () => {
  const observedAt = "2026-12-26T12:00:00.000Z";
  const result = deriveEvidenceState([
    { id: "E-1", result: "supports", observedAt },
    { id: "E-2", result: "inconclusive", observedAt },
  ], { now: Date.parse("2026-12-26T12:01:00.000Z") });
  assert.equal(result.state, "PARTIALLY_SUPPORTED");
});

test("planner reports each task without mutating its source graph", () => {
  const source = graph([task()]);
  const before = JSON.stringify(source);
  const result = planReadyTasks(source);
  assert.equal(result.valid, true);
  assert.equal(result.tasks[0].state, "WAITING_FOR_OWNER_AUTHORIZATION");
  assert.equal(JSON.stringify(source), before);
});


test("duplicate dependency IDs are rejected", () => {
  const errors = validateDeliveryGraph(graph([task({ dependsOn: ["ODCP-000", "ODCP-000"] }), task({ id: "ODCP-000" })]));
  assert.ok(errors.some((error) => /duplicate IDs/.test(error)));
});

test("evidence expires by default; durable evidence requires an explicit freshness override", () => {
  const record = { id: "E-OLD", result: "supports", observedAt: "2026-11-01T00:00:00.000Z" };
  const now = Date.parse("2026-12-26T12:00:00.000Z");
  assert.equal(deriveEvidenceState([record], { now }).state, "STALE");
  assert.equal(deriveEvidenceState([record], { now, maxAgeMs: Infinity }).state, "SUPPORTED");
});

test("invalid freshness policies fall back to the finite default instead of disabling expiry", () => {
  const record = { id: "E-OLD", result: "supports", observedAt: "2026-11-01T00:00:00.000Z" };
  const now = Date.parse("2026-12-26T12:00:00.000Z");
  for (const maxAgeMs of [null, Number.NaN, -1, "2592000000"]) {
    assert.equal(deriveEvidenceState([record], { now, maxAgeMs }).state, "STALE", String(maxAgeMs));
  }
});

test("invalid and future evidence timestamps are not accepted as current", () => {
  const now = Date.parse("2026-12-26T12:00:00.000Z");
  const result = deriveEvidenceState([
    { id: "E-FUTURE", result: "supports", observedAt: "2026-12-27T12:00:00.000Z" },
    { id: "E-INVALID", result: "supports", observedAt: "not-a-date" },
  ], { now });
  assert.equal(result.state, "UNKNOWN");
  assert.deepEqual(result.invalidEvidenceIds.sort(), ["E-FUTURE", "E-INVALID"]);
});


test("delivery graph rejects unknown properties to match the JSON Schema contract", () => {
  assert.ok(validateDeliveryGraph(graph([task({ unexpected: true })])).some((error) => /unknown property/.test(error)));
  assert.ok(validateDeliveryGraph(graph([task()], { unexpected: true })).some((error) => /unknown graph property/.test(error)));
});

test("JavaScript and JSON Schema validators agree on canonical repository paths", () => {
  const schemaUrl = new URL("../../docs/architecture/ODCP_DELIVERY_CONTRACT.schema.json", import.meta.url);
  const schema = JSON.parse(readFileSync(schemaUrl, "utf8"));
  const pathPattern = new RegExp(schema.$defs.task.properties.allowedPaths.items.pattern);
  const accepted = ["scripts/odcp/**", "src/app/api/v1/route.ts"];
  const rejected = ["/etc/passwd", "C:/temp/file.ts", "src/../secrets", "src/./file.ts", "src//file.ts", "src/file.ts/", "src\\\\file.ts", " src/file.ts", "src/file.ts ", "src/\\0file.ts"];
  for (const value of accepted) {
    assert.equal(pathPattern.test(value), true, value);
    assert.deepEqual(validateDeliveryGraph(graph([task({ allowedPaths: [value] })])), []);
  }
  for (const value of rejected) {
    assert.equal(pathPattern.test(value), false, value);
    assert.ok(validateDeliveryGraph(graph([task({ allowedPaths: [value] })])).some((error) => /safe repository-relative paths/.test(error)), value);
  }
});
