const RISK_CLASSES = new Set(["R0", "R1", "R2", "R3", "R4"]);
const TASK_STATES = new Set([
  "proposed",
  "ready",
  "blocked",
  "in_progress",
  "implemented",
  "verified",
  "done",
  "cancelled",
]);
const AUTHORIZATION_STATES = new Set(["not-authorized", "owner-approved"]);
const EVIDENCE_RESULTS = new Set(["supports", "contradicts", "inconclusive"]);
const HIGH_RISK_CLASSES = new Set(["R3", "R4"]);
const GRAPH_KEYS = new Set(["schemaVersion", "project", "executionMode", "tasks"]);
const TASK_KEYS = new Set([
  "id", "title", "status", "riskClass", "authorization", "allowedPaths",
  "acceptanceCriteria", "verification", "dependsOn", "humanApprovalRequired",
  "humanApprovalGranted",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isSafeRepositoryPath(value) {
  if (!isNonEmptyString(value) || value.trim() !== value) return false;
  if (value.startsWith("/") || /^[A-Za-z]:/.test(value) ||
      /[\u0000-\u001f]/.test(value) || value.includes("\\")) return false;
  return value.split("/").every((segment) =>
    segment.length > 0 && segment !== ".." && segment !== "."
  );
}

function isStringArray(value, { min = 0 } = {}) {
  return Array.isArray(value) && value.length >= min && value.every(isNonEmptyString);
}

export function validateDeliveryGraph(graph) {
  const errors = [];
  if (!isRecord(graph)) return ["graph must be an object"];
  for (const key of Object.keys(graph)) {
    if (!GRAPH_KEYS.has(key)) errors.push(`unknown graph property: ${key}`);
  }
  if (graph.schemaVersion !== 1) errors.push("schemaVersion must equal 1");
  if (!isNonEmptyString(graph.project)) errors.push("project must be a non-empty string");
  if (graph.executionMode !== "manual-only") errors.push("executionMode must be manual-only");
  if (!Array.isArray(graph.tasks)) {
    errors.push("tasks must be an array");
    return errors;
  }

  const tasksById = new Map();
  for (const [index, task] of graph.tasks.entries()) {
    const prefix = `tasks[${index}]`;
    if (!isRecord(task)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }
    for (const key of Object.keys(task)) {
      if (!TASK_KEYS.has(key)) errors.push(`${prefix} has unknown property: ${key}`);
    }
    if (!isNonEmptyString(task.id) || !/^[A-Z][A-Z0-9_-]{1,63}$/.test(task.id)) {
      errors.push(`${prefix}.id must be a stable uppercase identifier`);
    } else if (tasksById.has(task.id)) {
      errors.push(`duplicate task id: ${task.id}`);
    } else {
      tasksById.set(task.id, task);
    }
    if (!isNonEmptyString(task.title)) errors.push(`${prefix}.title is required`);
    if (!TASK_STATES.has(task.status)) errors.push(`${prefix}.status is invalid`);
    if (!RISK_CLASSES.has(task.riskClass)) errors.push(`${prefix}.riskClass is invalid`);
    if (!AUTHORIZATION_STATES.has(task.authorization)) errors.push(`${prefix}.authorization is invalid`);
    if (!Array.isArray(task.allowedPaths) || task.allowedPaths.length === 0 ||
        !task.allowedPaths.every(isSafeRepositoryPath)) {
      errors.push(`${prefix}.allowedPaths must contain safe repository-relative paths`);
    }
    if (!isStringArray(task.acceptanceCriteria, { min: 1 })) {
      errors.push(`${prefix}.acceptanceCriteria must contain at least one non-empty criterion`);
    }
    if (!isStringArray(task.verification, { min: 1 })) {
      errors.push(`${prefix}.verification must contain at least one verification method`);
    }
    if (!isStringArray(task.dependsOn)) errors.push(`${prefix}.dependsOn must be an array of task IDs`);
    else if (new Set(task.dependsOn).size !== task.dependsOn.length) {
      errors.push(`${prefix}.dependsOn must not contain duplicate IDs`);
    }
    if (typeof task.humanApprovalRequired !== "boolean") {
      errors.push(`${prefix}.humanApprovalRequired must be boolean`);
    }
    if (typeof task.humanApprovalGranted !== "boolean") {
      errors.push(`${prefix}.humanApprovalGranted must be boolean`);
    }
    if (HIGH_RISK_CLASSES.has(task.riskClass) && task.humanApprovalRequired !== true) {
      errors.push(`${prefix} risk class ${task.riskClass} requires humanApprovalRequired=true`);
    }
    if (task.humanApprovalGranted === true && task.authorization !== "owner-approved") {
      errors.push(`${prefix} cannot record human approval before owner authorization`);
    }
  }

  for (const [index, task] of graph.tasks.entries()) {
    if (!isRecord(task) || !Array.isArray(task.dependsOn)) continue;
    for (const dependencyId of task.dependsOn) {
      if (!tasksById.has(dependencyId)) errors.push(`tasks[${index}] references unknown dependency: ${dependencyId}`);
      if (dependencyId === task.id) errors.push(`task ${task.id} cannot depend on itself`);
    }
  }

  const visiting = new Set();
  const visited = new Set();
  function visit(taskId) {
    if (visiting.has(taskId)) {
      errors.push(`dependency cycle detected at task ${taskId}`);
      return;
    }
    if (visited.has(taskId)) return;
    const task = tasksById.get(taskId);
    if (!task || !Array.isArray(task.dependsOn)) return;
    visiting.add(taskId);
    for (const dependencyId of task.dependsOn) visit(dependencyId);
    visiting.delete(taskId);
    visited.add(taskId);
  }
  for (const taskId of tasksById.keys()) visit(taskId);

  return [...new Set(errors)];
}

export function classifyTaskReadiness(taskId, graph) {
  const validationErrors = validateDeliveryGraph(graph);
  if (validationErrors.length) {
    return { state: "INVALID_GRAPH", blockers: validationErrors };
  }
  const tasksById = new Map(graph.tasks.map((task) => [task.id, task]));
  const task = tasksById.get(taskId);
  if (!task) return { state: "UNKNOWN_TASK", blockers: [`task not found: ${taskId}`] };
  if (task.status === "blocked") {
    return { state: "BLOCKED", blockers: ["task is explicitly blocked"] };
  }
  if (!["proposed", "ready"].includes(task.status)) {
    return { state: "NOT_ELIGIBLE", blockers: [`task status is ${task.status}`] };
  }
  if (task.authorization !== "owner-approved") {
    return { state: "WAITING_FOR_OWNER_AUTHORIZATION", blockers: ["explicit owner authorization is required"] };
  }
  const incompleteDependencies = task.dependsOn.filter((id) => tasksById.get(id)?.status !== "done");
  if (incompleteDependencies.length) {
    return { state: "BLOCKED", blockers: incompleteDependencies.map((id) => `dependency not done: ${id}`) };
  }
  if ((task.humanApprovalRequired || HIGH_RISK_CLASSES.has(task.riskClass)) && !task.humanApprovalGranted) {
    return { state: "WAITING_FOR_HUMAN_APPROVAL", blockers: ["required human approval has not been recorded"] };
  }
  return { state: "READY", blockers: [] };
}

export function planReadyTasks(graph) {
  const validationErrors = validateDeliveryGraph(graph);
  if (validationErrors.length) return { valid: false, errors: validationErrors, tasks: [] };
  return {
    valid: true,
    errors: [],
    tasks: graph.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      ...classifyTaskReadiness(task.id, graph),
    })),
  };
}

const DEFAULT_EVIDENCE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * With headSha, records must carry a matching commitSha or explicitly declare
 * revisionScope: "independent". Without a target SHA, legacy unscoped records
 * remain evaluable. Only explicit maxAgeMs: Infinity disables age expiry.
 */
export function deriveEvidenceState(records, {
  headSha = null,
  now = Date.now(),
  maxAgeMs = DEFAULT_EVIDENCE_MAX_AGE_MS,
} = {}) {
  // Only an explicit Infinity opts durable evidence out of age-based expiry.
  // Invalid caller input falls back to the finite default; it never disables freshness.
  const freshnessWindowMs = maxAgeMs === Infinity ||
    (typeof maxAgeMs === "number" && Number.isFinite(maxAgeMs) && maxAgeMs >= 0)
    ? maxAgeMs
    : DEFAULT_EVIDENCE_MAX_AGE_MS;

  if (!Array.isArray(records) || records.length === 0) {
    return { state: "UNKNOWN", currentEvidenceIds: [], staleEvidenceIds: [], reason: "NO_EVIDENCE" };
  }

  const current = [];
  const stale = [];
  const invalid = [];
  for (const record of records) {
    if (!isRecord(record) || !isNonEmptyString(record.id) || !EVIDENCE_RESULTS.has(record.result)) {
      invalid.push(record?.id || "unknown");
      continue;
    }
    const hasCommitSha = Object.hasOwn(record, "commitSha");
    const hasRevisionScope = Object.hasOwn(record, "revisionScope");
    if ((hasRevisionScope && !["commit", "independent"].includes(record.revisionScope)) ||
        (hasCommitSha && !isNonEmptyString(record.commitSha)) ||
        (record.revisionScope === "commit" && !hasCommitSha) ||
        (record.revisionScope === "independent" && hasCommitSha)) {
      invalid.push(record.id);
      continue;
    }
    // Commit-scoped evaluation accepts exact-commit evidence or an explicit
    // revision-independent declaration; unspecified scope is never promoted.
    if (headSha && !hasCommitSha && record.revisionScope !== "independent") {
      invalid.push(record.id);
      continue;
    }
    const observedAt = Date.parse(record.observedAt);
    const validUntil = record.validUntil == null ? null : Date.parse(record.validUntil);
    if (!Number.isFinite(observedAt) || observedAt > now + 5 * 60 * 1000 ||
        (record.validUntil != null && !Number.isFinite(validUntil))) {
      invalid.push(record.id);
      continue;
    }
    const expired = validUntil != null && validUntil < now;
    const wrongCommit = Boolean(headSha && hasCommitSha && record.commitSha !== headSha);
    const tooOld = Number.isFinite(freshnessWindowMs) && now - observedAt > freshnessWindowMs;
    if (expired || wrongCommit || tooOld) stale.push(record.id);
    else current.push(record);
  }

  if (current.length === 0) {
    return {
      state: stale.length ? "STALE" : "UNKNOWN",
      currentEvidenceIds: [],
      staleEvidenceIds: stale,
      invalidEvidenceIds: invalid,
      reason: stale.length ? "NO_CURRENT_EVIDENCE" : "NO_VALID_EVIDENCE",
    };
  }

  const hasSupport = current.some((record) => record.result === "supports");
  const hasContradiction = current.some((record) => record.result === "contradicts");
  const hasInconclusive = current.some((record) => record.result === "inconclusive");
  let state = "UNKNOWN";
  if (hasSupport && hasContradiction) state = "CONFLICTED";
  else if (hasSupport && hasInconclusive) state = "PARTIALLY_SUPPORTED";
  else if (hasSupport) state = "SUPPORTED";
  else if (hasContradiction) state = "CONTRADICTED";

  return {
    state,
    currentEvidenceIds: current.map((record) => record.id),
    staleEvidenceIds: stale,
    invalidEvidenceIds: invalid,
    reason: state === "UNKNOWN" ? "ONLY_INCONCLUSIVE_EVIDENCE" : null,
  };
}
