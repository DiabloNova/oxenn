import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveEvidenceState } from './contracts.mjs';

export const RECONCILIATION_SCHEMA_VERSION = 3;
export const PRODUCT_SPEC_PATH = 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md';
export const MAPPING_REGISTRY_PATH = 'docs/architecture/ODCP_REQUIREMENT_MAPPINGS.json';
const SHA_PATTERN = /^[a-f0-9]{40}$/;
const INVENTORY_SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const CI_RESULTS = new Set(['success', 'failure', 'cancelled', 'skipped', 'unknown']);
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

// JSON Schema's date-time format is RFC 3339, not JavaScript's broader Date.parse input.
const RFC3339_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):([0-5]\d):([0-5]\d)(?:\.(\d+))?([Zz]|([+-])(\d{2}):([0-5]\d))$/;
function parseRfc3339DateTime(value) {
  if (typeof value !== 'string') return null;
  const match = RFC3339_DATE_TIME.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, , , , , , offsetHourText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const offsetHour = offsetHourText === undefined ? 0 : Number(offsetHourText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth ||
      hour > 23 || offsetHour > 23) return null;
  const normalized = value.replace('t', 'T').replace(/z$/, 'Z');
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : null;
}
const lexical = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function parseFunctionalRequirements(markdown) {
  if (typeof markdown !== 'string') throw new TypeError('Product specification must be text');
  const requirements = [];
  const seen = new Set();
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^\s*\|\s*(FR-\d{2})\s*\|\s*(.*?)\s*\|\s*$/);
    if (!match) continue;
    const id = match[1];
    const statement = match[2].trim();
    if (!statement) throw new Error('Functional requirement ' + id + ' has an empty statement');
    if (seen.has(id)) throw new Error('Duplicate functional requirement: ' + id);
    seen.add(id);
    requirements.push({ id, statement });
  }
  if (requirements.length === 0) throw new Error('No functional acceptance criteria (FR-XX) found');
  return requirements.sort((a, b) => lexical(a.id, b.id));
}

export function validateRequirementMappings(registry, requirements, { now = Date.now() } = {}) {
  const errors = [];
  if (!isRecord(registry)) return ['mapping registry must be an object'];
  for (const key of Object.keys(registry)) {
    if (!['schemaVersion', 'source', 'requirements'].includes(key)) errors.push('unknown registry property: ' + key);
  }
  if (registry.schemaVersion !== 1) errors.push('mapping registry schemaVersion must equal 1');
  if (!isRecord(registry.source) || registry.source.path !== PRODUCT_SPEC_PATH ||
      registry.source.authority !== 'NORMATIVE_FUNCTIONAL_ACCEPTANCE') {
    errors.push('mapping registry source must identify ' + PRODUCT_SPEC_PATH + ' as normative functional acceptance');
  }
  if (!Array.isArray(registry.requirements)) {
    errors.push('mapping registry requirements must be an array');
    return errors;
  }

  const requirementIds = new Set(requirements.map((item) => item.id));
  const entries = new Map();
  for (const [index, entry] of registry.requirements.entries()) {
    const prefix = 'requirements[' + index + ']';
    if (!isRecord(entry)) { errors.push(prefix + ' must be an object'); continue; }
    const allowed = ['id', 'status', 'capabilityId', 'repositoryPaths', 'rationale', 'reviewedBy', 'reviewedAt'];
    for (const key of Object.keys(entry)) if (!allowed.includes(key)) errors.push(prefix + ' has unknown property: ' + key);
    if (!isNonEmpty(entry.id) || !/^FR-\d{2}$/.test(entry.id)) errors.push(prefix + '.id must be a functional requirement ID');
    else {
      if (!requirementIds.has(entry.id)) errors.push(prefix + ' references unknown requirement ' + entry.id);
      if (entries.has(entry.id)) errors.push('duplicate mapping entry: ' + entry.id);
      entries.set(entry.id, entry);
    }
    if (!['unmapped', 'reviewed', 'reviewed_no_implementation'].includes(entry.status)) errors.push(prefix + '.status must be unmapped, reviewed, or reviewed_no_implementation');
    if (!Array.isArray(entry.repositoryPaths) || new Set(entry.repositoryPaths).size !== entry.repositoryPaths.length ||
        !entry.repositoryPaths.every((value) => isNonEmpty(value) && value === value.trim() &&
          !value.startsWith('/') && !/^[A-Za-z]:/.test(value) && !/[\\*?]/.test(value) &&
          !value.split('').some((character) => character.charCodeAt(0) < 32) && value.split('/').every((segment) => segment && segment !== '.' && segment !== '..'))) {
      errors.push(prefix + '.repositoryPaths must contain safe repository-relative paths');
    }
    if (!isNonEmpty(entry.rationale)) errors.push(prefix + '.rationale is required');
    if (entry.status === 'unmapped') {
      if (entry.capabilityId !== null || !Array.isArray(entry.repositoryPaths) || entry.repositoryPaths.length !== 0 || entry.reviewedBy !== null || entry.reviewedAt !== null) {
        errors.push(prefix + ' unmapped entries cannot contain an asserted capability, paths, or review');
      }
    } else if (entry.status === 'reviewed') {
      if (!isNonEmpty(entry.capabilityId)) errors.push(prefix + '.capabilityId is required for reviewed mappings');
      if (!Array.isArray(entry.repositoryPaths) || entry.repositoryPaths.length === 0) errors.push(prefix + '.repositoryPaths must not be empty for reviewed mappings');
      const reviewedAt = parseRfc3339DateTime(entry.reviewedAt);
      if (!isNonEmpty(entry.reviewedBy) || reviewedAt === null || reviewedAt > now) {
        errors.push(prefix + ' reviewed mappings require a reviewer and a valid, non-future RFC 3339 date-time');
      }
    } else if (entry.status === 'reviewed_no_implementation') {
      if (entry.capabilityId !== null || !Array.isArray(entry.repositoryPaths) || entry.repositoryPaths.length !== 0) {
        errors.push(prefix + ' reviewed_no_implementation entries cannot assert a capability or contain repository paths');
      }
      const reviewedAt = parseRfc3339DateTime(entry.reviewedAt);
      if (!isNonEmpty(entry.reviewedBy) || reviewedAt === null || reviewedAt > now) {
        errors.push(prefix + ' reviewed_no_implementation entries require a reviewer and valid, non-future RFC 3339 review time; commit approval is recorded separately in the trusted evidence source');
      }
    }
  }
  for (const requirement of requirements) {
    if (!entries.has(requirement.id)) errors.push('missing mapping entry for ' + requirement.id);
  }
  return [...new Set(errors)];
}

export function validateNegativeReviewAttestationsByRequirement(mappingRegistry, attestations, expectedHeadSha, trustedSourceCommitSha, { now = Date.now() } = {}) {
  const globalErrors = [];
  const errorsByRequirement = {};
  const addRequirementError = (requirementId, message) => {
    (errorsByRequirement[requirementId] ||= []).push(message);
  };
  if (!Array.isArray(attestations)) {
    globalErrors.push('trusted negative-review attestations must be an array');
    return { globalErrors, errorsByRequirement };
  }
  if (typeof expectedHeadSha !== 'string' || !SHA_PATTERN.test(expectedHeadSha)) {
    globalErrors.push('negative-review attestations require a full expected repository commit SHA');
    return { globalErrors, errorsByRequirement };
  }

  const negativeMappings = (Array.isArray(mappingRegistry?.requirements) ? mappingRegistry.requirements : [])
    .filter((entry) => isRecord(entry) && entry.status === 'reviewed_no_implementation');
  if (negativeMappings.length === 0) return { globalErrors, errorsByRequirement };

  if (typeof trustedSourceCommitSha !== 'string' || !SHA_PATTERN.test(trustedSourceCommitSha)) {
    for (const mapping of negativeMappings) {
      addRequirementError(mapping.id, 'negative-review attestation requires a full commit SHA from the trusted base source');
    }
    return { globalErrors, errorsByRequirement };
  }

  const mappingsByRequirement = new Map(negativeMappings.map((entry) => [entry.id, entry]));
  const attestationsByRequirement = new Map();
  for (const attestation of attestations) {
    // Attestations for requirements without a current negative mapping are inert.
    if (!isRecord(attestation) || !mappingsByRequirement.has(attestation.requirementId)) continue;
    const entries = attestationsByRequirement.get(attestation.requirementId) || [];
    entries.push(attestation);
    attestationsByRequirement.set(attestation.requirementId, entries);
  }

  // IDs remain globally unique across current and historical attestations.
  const attestationIdOwners = new Map();
  for (const [requirementId, entries] of attestationsByRequirement) {
    for (const attestation of entries) {
      if (!isNonEmpty(attestation.id)) continue;
      const owners = attestationIdOwners.get(attestation.id) || new Set();
      if (owners.size > 0) {
        for (const owner of owners) addRequirementError(owner, 'negative-review attestation IDs must be unique');
        addRequirementError(requirementId, 'negative-review attestation IDs must be unique');
      }
      owners.add(requirementId);
      attestationIdOwners.set(attestation.id, owners);
    }
  }

  for (const [requirementId, mapping] of mappingsByRequirement) {
    const entries = attestationsByRequirement.get(requirementId) || [];
    if (entries.length === 0) {
      addRequirementError(requirementId, 'missing trusted negative-review attestation');
      continue;
    }

    const allowed = ['id', 'requirementId', 'reviewedAgainstCommitSha', 'reviewedBy', 'reviewedAt', 'rationale'];
    const currentEntries = [];
    for (const [index, attestation] of entries.entries()) {
      const prefix = 'negativeReviewAttestations[' + index + ']';
      for (const key of Object.keys(attestation)) {
        if (!allowed.includes(key)) addRequirementError(requirementId, prefix + ' has unknown property: ' + key);
      }
      if (!isNonEmpty(attestation.id)) addRequirementError(requirementId, prefix + '.id must be unique and non-empty');
      if (typeof attestation.reviewedAgainstCommitSha !== 'string' || !SHA_PATTERN.test(attestation.reviewedAgainstCommitSha)) {
        addRequirementError(requirementId, prefix + '.reviewedAgainstCommitSha must be a full SHA string');
      } else if (attestation.reviewedAgainstCommitSha === expectedHeadSha) {
        currentEntries.push({ attestation, prefix });
      }

      // Keep historical records structurally valid, but do not let their old
      // reviewer, timestamp, or rationale invalidate a newer review for this head.
      const reviewedAt = parseRfc3339DateTime(attestation.reviewedAt);
      if (!isNonEmpty(attestation.reviewedBy) || reviewedAt === null || reviewedAt > now || !isNonEmpty(attestation.rationale)) {
        addRequirementError(requirementId, prefix + ' requires a reviewer, rationale, and valid non-future RFC 3339 review time');
      }
    }

    if (currentEntries.length === 0) {
      addRequirementError(requirementId, 'negative-review attestation targets a different repository commit; the negative review is stale');
      continue;
    }
    if (currentEntries.length > 1) {
      addRequirementError(requirementId, 'requirement has duplicate trusted negative-review attestations for the expected commit');
    }

    for (const { attestation, prefix } of currentEntries) {
      if (attestation.reviewedBy !== mapping.reviewedBy || attestation.reviewedAt !== mapping.reviewedAt ||
          attestation.rationale !== mapping.rationale) {
        addRequirementError(requirementId, prefix + ' must exactly match the mapping reviewer, review time, and rationale using a valid non-future timestamp');
      }
    }
  }
  return {
    globalErrors,
    errorsByRequirement: Object.fromEntries(
      Object.entries(errorsByRequirement).map(([id, errors]) => [id, [...new Set(errors)]]),
    ),
  };
}

export function validateNegativeReviewAttestations(mappingRegistry, attestations, expectedHeadSha, trustedSourceCommitSha, options = {}) {
  const validation = validateNegativeReviewAttestationsByRequirement(
    mappingRegistry, attestations, expectedHeadSha, trustedSourceCommitSha, options,
  );
  return [
    ...validation.globalErrors,
    ...Object.entries(validation.errorsByRequirement).flatMap(([requirementId, errors]) =>
      errors.map((error) => requirementId + ': ' + error)),
  ];
}


const EVIDENCE_SHA_PATTERN = /^[a-f0-9]{40}$/;
const VERIFIED_EVIDENCE_KEYS = new Set([
  'id', 'requirementId', 'result', 'revisionScope', 'subjectCommitSha',
  'observedAt', 'sourceRef', 'reviewedBy', 'reviewedAt',
  'approvedBy', 'approvedAt',
]);

export function validateVerifiedEvidence(records, requirements, { now = Date.now(), mappingRegistry } = {}) {
  const errors = [];
  if (!Array.isArray(records)) return ['verified evidence records must be an array'];
  const requirementIds = new Set(requirements.map((item) => item.id));
  const mappingById = new Map((Array.isArray(mappingRegistry?.requirements) ? mappingRegistry.requirements : []).filter(isRecord).map((entry) => [entry.id, entry]));
  const evidenceIds = new Set();
  for (const [index, record] of records.entries()) {
    const prefix = 'verifiedEvidence[' + index + ']';
    if (!isRecord(record)) { errors.push(prefix + ' must be an object'); continue; }
    for (const key of Object.keys(record)) {
      if (!VERIFIED_EVIDENCE_KEYS.has(key)) errors.push(prefix + ' has unknown property: ' + key);
    }
    if (!isNonEmpty(record.id) || evidenceIds.has(record.id)) errors.push(prefix + '.id must be unique and non-empty');
    else evidenceIds.add(record.id);
    if (!requirementIds.has(record.requirementId)) errors.push(prefix + '.requirementId references an unknown requirement');
    else if (mappingById.get(record.requirementId)?.status !== 'reviewed') errors.push(prefix + ' requires a separately reviewed requirement mapping');
    if (!['supports', 'contradicts', 'inconclusive'].includes(record.result)) errors.push(prefix + '.result is invalid');
    if (!['commit', 'independent'].includes(record.revisionScope)) errors.push(prefix + '.revisionScope is invalid');
    if (record.revisionScope === 'commit' && !EVIDENCE_SHA_PATTERN.test(record.subjectCommitSha || '')) errors.push(prefix + ' commit-scoped evidence requires subjectCommitSha');
    if (record.revisionScope === 'independent' && Object.hasOwn(record, 'subjectCommitSha')) errors.push(prefix + ' independent evidence must not include subjectCommitSha');
    if (!isNonEmpty(record.sourceRef)) errors.push(prefix + '.sourceRef is required');

    const observedAt = parseRfc3339DateTime(record.observedAt);
    const reviewedAt = parseRfc3339DateTime(record.reviewedAt);
    const approvedAt = parseRfc3339DateTime(record.approvedAt);
    if ([observedAt, reviewedAt, approvedAt].some((timestamp) => timestamp === null)) {
      errors.push(prefix + ' observation, review, and approval values must be valid RFC 3339 date-time timestamps');
    } else if (observedAt > reviewedAt || reviewedAt > approvedAt || approvedAt > now) {
      errors.push(prefix + ' dates must satisfy observedAt <= reviewedAt <= approvedAt <= reference clock');
    }
    if (!isNonEmpty(record.reviewedBy)) errors.push(prefix + '.reviewedBy is required');
    if (!isNonEmpty(record.approvedBy)) errors.push(prefix + '.approvedBy is required');
  }
  return [...new Set(errors)];
}

function evidenceRecordFingerprint(record) {
  return crypto.createHash('sha256').update(JSON.stringify(record, Object.keys(record).sort())).digest('hex');
}

export function buildEvidenceRecordingCommitIndex({ commits, readEvidenceAtCommit, readParents } = {}) {
  if (!Array.isArray(commits) || typeof readEvidenceAtCommit !== 'function' || typeof readParents !== 'function') {
    throw new TypeError('evidence recording index requires commit history and Git readers');
  }
  const recordingCommitsByFingerprint = new Map();
  for (const commitSha of commits) {
    let document;
    try { document = readEvidenceAtCommit(commitSha); } catch { continue; }
    if (!isRecord(document) || !Array.isArray(document.records)) continue;
    const parentFingerprints = new Set();
    for (const parentSha of readParents(commitSha)) {
      try {
        const parentDocument = readEvidenceAtCommit(parentSha);
        if (Array.isArray(parentDocument?.records)) {
          for (const parentRecord of parentDocument.records) {
            if (isRecord(parentRecord)) parentFingerprints.add(evidenceRecordFingerprint(parentRecord));
          }
        }
      } catch {}
    }
    const seenInCommit = new Set();
    for (const historicalRecord of document.records) {
      if (!isRecord(historicalRecord)) continue;
      const fingerprint = evidenceRecordFingerprint(historicalRecord);
      if (parentFingerprints.has(fingerprint) || seenInCommit.has(fingerprint)) continue;
      seenInCommit.add(fingerprint);
      const candidates = recordingCommitsByFingerprint.get(fingerprint) || [];
      candidates.push(commitSha);
      recordingCommitsByFingerprint.set(fingerprint, candidates);
    }
  }
  return (record) => {
    if (!isRecord(record)) return null;
    const candidates = recordingCommitsByFingerprint.get(evidenceRecordFingerprint(record)) || [];
    return candidates.length === 1 ? candidates[0] : null;
  };
}

export function resolveEvidenceRecordingProvenance(records, {
  evidenceSourceCommitSha, findRecordingCommit, isAncestor, readEvidenceAtCommit,
} = {}) {
  const errors = [];
  const recordingCommits = {};
  if (!SHA_PATTERN.test(evidenceSourceCommitSha || '')) return { errors: ['verified evidence source must identify a full commit SHA'], recordingCommits };
  if (typeof findRecordingCommit !== 'function' || typeof isAncestor !== 'function' || typeof readEvidenceAtCommit !== 'function') {
    return { errors: ['verified evidence provenance requires Git-history, commit ancestry, and historical source readers'], recordingCommits };
  }
  for (const [index, record] of records.entries()) {
    const prefix = 'verifiedEvidence[' + index + ']';
    if (!isRecord(record) || !isNonEmpty(record.id)) continue;
    let recordingSha = null;
    try { recordingSha = findRecordingCommit(record, evidenceSourceCommitSha); } catch {}
    if (!SHA_PATTERN.test(recordingSha || '')) {
      errors.push(prefix + ' recording commit could not be uniquely derived from trusted Git history');
      continue;
    }
    if (record.revisionScope === 'commit' && recordingSha === record.subjectCommitSha) {
      errors.push(prefix + ' subject commit and evidence-recording commit must be separate commits');
      continue;
    }
    let ancestor = false;
    try { ancestor = isAncestor(recordingSha, evidenceSourceCommitSha) === true; } catch {}
    if (!ancestor) {
      errors.push(prefix + ' derived recording commit is not an ancestor of the trusted evidence source commit');
      continue;
    }
    let historicalDocument;
    try { historicalDocument = readEvidenceAtCommit(recordingSha); } catch {}
    if (!isRecord(historicalDocument) || historicalDocument.schemaVersion !== 1 ||
        historicalDocument.source?.authority !== 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' ||
        !Array.isArray(historicalDocument.records)) {
      errors.push(prefix + ' derived recording commit does not contain a valid verified-evidence document');
      continue;
    }
    const matchingVersions = historicalDocument.records.filter((item) => item?.id === record.id);
    if (matchingVersions.length !== 1 || !isDeepStrictEqual(matchingVersions[0], record)) {
      errors.push(prefix + ' does not exactly match one unique record stored in the derived historical commit');
      continue;
    }
    recordingCommits[record.id] = recordingSha;
  }
  return { errors: [...new Set(errors)], recordingCommits };
}

export function validateEvidenceRecordingProvenance(records, options = {}) {
  return resolveEvidenceRecordingProvenance(records, options).errors;
}

function ciSummary(ciEvidence, expectedTestedCommitSha) {
  const checks = ['buildAndTest', 'unitTests', 'isolationSuite'].map((name) => ({
    name,
    result: CI_RESULTS.has(ciEvidence?.[name]) ? ciEvidence[name] : 'unknown',
  }));
  const bound = SHA_PATTERN.test(expectedTestedCommitSha || '') &&
    ciEvidence?.testedCommitSha === expectedTestedCommitSha && isNonEmpty(ciEvidence?.runId);
  const status = !bound ? 'UNBOUND' :
    checks.every((check) => check.result === 'success') ? 'PASS' :
    checks.some((check) => check.result === 'failure' || check.result === 'cancelled') ? 'FAIL' : 'INCOMPLETE';
  return {
    runId: bound ? String(ciEvidence.runId) : null,
    testedCommitSha: bound ? expectedTestedCommitSha : null,
    status,
    checks,
    scope: 'WORKFLOW_LEVEL_ONLY_NOT_REQUIREMENT_LEVEL_PROOF',
  };
}

export function buildReconciliation({
  productSpec,
  mappingRegistry,
  verifiedEvidence = [],
  verifiedEvidencePath = 'docs/architecture/ODCP_VERIFIED_EVIDENCE.json',
  inventory,
  expectedHeadSha,
  expectedTestedCommitSha = null,
  ciEvidence = {},
  now,
  clock = () => Date.now(),
  maxEvidenceAgeMs,
  verifiedEvidenceProvenanceErrors = [],
  verifiedEvidenceRecordingCommits = {},
  verifiedEvidenceSourceCommitSha = null,
  negativeReviewAttestations = [],
} = {}) {
  if (!SHA_PATTERN.test(expectedHeadSha || '')) throw new TypeError('expectedHeadSha must be a full 40-character commit SHA');
  const referenceTime = now === undefined ? clock() : now;
  if (!Number.isFinite(referenceTime)) throw new TypeError('reference clock must return a finite timestamp');
  const requirements = parseFunctionalRequirements(productSpec);
  const negativeReviewValidation = validateNegativeReviewAttestationsByRequirement(
    mappingRegistry, negativeReviewAttestations, expectedHeadSha, verifiedEvidenceSourceCommitSha, { now: referenceTime },
  );
  const mappingErrors = [
    ...validateRequirementMappings(mappingRegistry, requirements, { now: referenceTime }),
    ...negativeReviewValidation.globalErrors,
  ];
  const negativeReviewErrorsByRequirement = negativeReviewValidation.errorsByRequirement;
  const evidenceErrors = [...validateVerifiedEvidence(verifiedEvidence, requirements, { now: referenceTime, mappingRegistry }), ...verifiedEvidenceProvenanceErrors];
  const inventoryRevision = inventory?.revision || {};
  const inventoryBinding = inventory?.schemaVersion === 3 && inventoryRevision.binding === 'COMMIT_BOUND' &&
    SHA_PATTERN.test(inventoryRevision.checkedOutCommitSha || '') &&
    inventoryRevision.checkedOutCommitSha === expectedHeadSha &&
    inventoryRevision.sourceCommitSha === expectedHeadSha &&
    SHA_PATTERN.test(inventoryRevision.analyzerRevisionSha || '') &&
    SHA_PATTERN.test(expectedTestedCommitSha || '') &&
    inventoryRevision.testedCommitSha === expectedTestedCommitSha;
  const inventoryStale = inventoryRevision.binding === 'COMMIT_BOUND' &&
    (inventoryRevision.sourceCommitSha !== expectedHeadSha || inventoryRevision.checkedOutCommitSha !== expectedHeadSha ||
      inventoryRevision.testedCommitSha !== expectedTestedCommitSha);
  const inventoryTruncated = inventory?.summary?.truncated === true;
  const inventoryFileRecords = Array.isArray(inventory?.files) ? inventory.files : [];
  const skippedEntries = Array.isArray(inventory?.skippedEntries) ? inventory.skippedEntries : [];
  const inventoryFileRecordsValid = inventoryFileRecords.every((file) => isRecord(file) && isNonEmpty(file.path)) &&
    new Set(inventoryFileRecords.map((file) => file.path)).size === inventoryFileRecords.length;
  const skippedEntriesValid = Array.isArray(inventory?.skippedEntries) &&
    Number.isSafeInteger(inventory?.summary?.skippedEntryCount) &&
    inventory.summary.skippedEntryCount === skippedEntries.length &&
    skippedEntries.every((entry) => isRecord(entry) && isNonEmpty(entry.path) && isNonEmpty(entry.reason) && ['OUT_OF_SCOPE', 'IN_SCOPE_UNINSPECTED'].includes(entry.impact));
  const inventoryUsable = inventoryBinding && !inventoryTruncated &&
    inventory?.summary?.truncated === false && inventoryFileRecordsValid && skippedEntriesValid &&
    inventory?.scope?.fileContentIncluded === false && inventory?.scope?.staticAnalysisOnly === true &&
    Number.isSafeInteger(inventory.summary.fileCount) && inventory.summary.fileCount === inventoryFileRecords.length;
  const inventoryFiles = new Map(inventoryFileRecords.filter((file) => isRecord(file) && isNonEmpty(file.path)).map((file) => [file.path, file]));
  const skippedPath = (repositoryPath) => skippedEntries.some((entry) => isRecord(entry) &&
    isNonEmpty(entry.path) && (repositoryPath === entry.path || repositoryPath.startsWith(entry.path + '/')));
  const mappingById = new Map((Array.isArray(mappingRegistry?.requirements) ? mappingRegistry.requirements : []).filter(isRecord).map((entry) => [entry.id, entry]));
  const reportRequirements = requirements.map((requirement) => {
    const mapping = mappingById.get(requirement.id);
    const base = { ...requirement, mappingStatus: ['unmapped', 'reviewed', 'reviewed_no_implementation'].includes(mapping?.status) ? mapping.status : 'missing', repositoryPaths: [], evidence: { state: 'UNKNOWN', currentEvidenceIds: [], staleEvidenceIds: [], invalidEvidenceIds: [], records: [] } };
    if (mappingErrors.length) return { ...base, state: 'INVALID_MAPPING_REGISTRY', findings: ['Mapping registry failed validation'] };
    if (evidenceErrors.length) return { ...base, state: 'INVALID_VERIFIED_EVIDENCE', findings: ['Independent verified-evidence records failed validation'] };
    if (!mapping || mapping.status === 'unmapped') return { ...base, state: 'UNMAPPED', findings: ['No human-reviewed requirement-to-capability mapping exists'] };
    if (mapping.status === 'reviewed_no_implementation' && negativeReviewErrorsByRequirement[requirement.id]?.length) {
      return { ...base, state: 'STALE_MAPPING_REVIEW', findings: negativeReviewErrorsByRequirement[requirement.id] };
    }
    if (!inventoryBinding) return { ...base, state: inventoryStale ? 'STALE_INVENTORY' : 'INVENTORY_UNBOUND', findings: ['Repository inventory is not bound to the expected PR head'] };
    if (inventoryTruncated) return { ...base, state: 'INVENTORY_TRUNCATED', findings: ['Truncated inventory cannot establish repository absence or completeness'] };
    if (!inventoryUsable) return { ...base, state: 'INVENTORY_INCOMPLETE', findings: ['Inventory summary is missing or inconsistent with its file records'] };
    if (mapping.status === 'reviewed_no_implementation') {
      const uninspectedFiles = inventoryFileRecords.filter((file) => file.inspection !== 'HASHED_AND_SCANNED' || typeof file.sha256 !== 'string' || !INVENTORY_SHA256_PATTERN.test(file.sha256));
      const inScopeSkippedEntries = skippedEntries.filter((entry) => entry.impact === 'IN_SCOPE_UNINSPECTED');
      if (inScopeSkippedEntries.length > 0 || uninspectedFiles.length > 0) {
        return { ...base, state: 'INVENTORY_INCOMPLETE', findings: ['Repository inventory contains in-scope skipped entries or files without complete content inspection and a valid SHA-256; no-implementation cannot be concluded'] };
      }
      return { ...base, state: 'REVIEWED_NO_IMPLEMENTATION', findings: ['A complete, commit-bound repository inventory was reviewed and no relevant implementation was found within its recorded scope'] };
    }

    const paths = mapping.repositoryPaths.map((repositoryPath) => ({
      path: repositoryPath,
      status: !inventoryFiles.has(repositoryPath) ? (skippedPath(repositoryPath) ? 'SKIPPED' : 'MISSING') :
        inventoryFiles.get(repositoryPath).inspection === 'HASHED_AND_SCANNED' &&
          /^[a-f0-9]{64}$/i.test(inventoryFiles.get(repositoryPath).sha256 || '') ? 'PRESENT' : 'INSPECTION_INCOMPLETE',
      sha256: inventoryFiles.get(repositoryPath)?.sha256 ?? null,
    }));
    const missing = paths.filter((item) => item.status === 'MISSING');
    const incomplete = paths.filter((item) => item.status === 'INSPECTION_INCOMPLETE' || item.status === 'SKIPPED');
    if (incomplete.length) return { ...base, repositoryPaths: paths, state: 'INVENTORY_INCOMPLETE', findings: incomplete.map((item) => 'Mapped path could not be verified from the inventory: ' + item.path) };
    if (missing.length) return { ...base, repositoryPaths: paths, state: 'REPOSITORY_DRIFT', findings: missing.map((item) => 'Mapped repository path is missing: ' + item.path) };

    const requirementEvidence = verifiedEvidence.filter((record) => record.requirementId === requirement.id).map((record) => ({
      ...record,
      ...(record.revisionScope === 'commit' ? { commitSha: record.subjectCommitSha } : {}),
    }));
    const evidence = deriveEvidenceState(requirementEvidence, {
      headSha: expectedHeadSha,
      now: referenceTime,
      ...(maxEvidenceAgeMs === undefined ? {} : { maxAgeMs: maxEvidenceAgeMs }),
    });
    const findings = [];
    if (evidence.state === 'CONFLICTED') findings.push('Current reviewed evidence contains both support and contradiction');
    else if (evidence.state === 'CONTRADICTED') findings.push('Current reviewed evidence contradicts the requirement mapping');
    else if (evidence.state === 'STALE') findings.push('No current evidence remains for this requirement');
    else if (evidence.state === 'UNKNOWN') findings.push('No valid current requirement-level evidence is available');
    else if (evidence.state === 'PARTIALLY_SUPPORTED') findings.push('Evidence includes support and unresolved/inconclusive observations');
    else if (evidence.state === 'SUPPORTED') findings.push('Reviewed evidence supports this requirement within the recorded scope; this is not production-readiness proof');
    const state = ({
      SUPPORTED: 'SUPPORTED_BY_REVIEWED_EVIDENCE',
      PARTIALLY_SUPPORTED: 'PARTIALLY_SUPPORTED',
      CONFLICTED: 'CONFLICTED',
      CONTRADICTED: 'CONTRADICTED',
      STALE: 'STALE_EVIDENCE',
      UNKNOWN: 'MAPPED_NOT_VERIFIED',
    })[evidence.state] || 'MAPPED_NOT_VERIFIED';
    return {
      ...base,
      repositoryPaths: paths,
      evidence: {
        state: evidence.state,
        currentEvidenceIds: evidence.currentEvidenceIds || [],
        staleEvidenceIds: evidence.staleEvidenceIds || [],
        invalidEvidenceIds: evidence.invalidEvidenceIds || [],
        records: requirementEvidence.map((record) => ({
          id: record.id,
          revisionScope: record.revisionScope,
          subjectCommitSha: record.subjectCommitSha ?? null,
          recordedAtCommitSha: verifiedEvidenceRecordingCommits[record.id] ?? null,
          observedAt: record.observedAt,
          reviewedAt: record.reviewedAt,
          approvedAt: record.approvedAt,
        })),
      },
      state,
      findings,
    };
  });

  const counts = {};
  for (const item of reportRequirements) counts[item.state] = (counts[item.state] || 0) + 1;
  const ci = ciSummary(ciEvidence, expectedTestedCommitSha);
  const inventoryState = !inventoryBinding ? (inventoryStale ? 'STALE' : 'UNBOUND') :
    inventoryTruncated ? 'TRUNCATED' : !inventoryUsable ? 'INCOMPLETE' : 'COMMIT_BOUND_COMPLETE';
  const hasConflict = reportRequirements.some((item) => ['CONFLICTED', 'CONTRADICTED'].includes(item.state));
  const allSupported = reportRequirements.length > 0 &&
    reportRequirements.every((item) => item.state === 'SUPPORTED_BY_REVIEWED_EVIDENCE');
  const status = mappingErrors.length ? 'INVALID_MAPPING_REGISTRY' :
    evidenceErrors.length ? 'INVALID_VERIFIED_EVIDENCE' :
    !inventoryUsable ? 'REPOSITORY_EVIDENCE_UNAVAILABLE' :
    hasConflict ? 'CONFLICTS_REQUIRE_REVIEW' :
    allSupported ? 'ALL_REQUIREMENTS_SUPPORTED_BY_REVIEWED_EVIDENCE' : 'REVIEW_REQUIRED';
  return {
    schemaVersion: RECONCILIATION_SCHEMA_VERSION,
    generatedAt: new Date(referenceTime).toISOString(),
    source: {
      productSpecification: PRODUCT_SPEC_PATH,
      productSpecificationSha256: crypto.createHash('sha256').update(productSpec).digest('hex'),
      mappingRegistry: MAPPING_REGISTRY_PATH,
      mappingRegistrySha256: crypto.createHash('sha256').update(JSON.stringify(mappingRegistry)).digest('hex'),
      verifiedEvidence: verifiedEvidencePath,
      verifiedEvidenceRecordsSha256: crypto.createHash('sha256').update(JSON.stringify(verifiedEvidence)).digest('hex'),
      verifiedEvidenceSourceCommitSha: verifiedEvidenceSourceCommitSha,
      authority: 'PRODUCT_SPECIFICATION_NORMATIVE_FOR_FUNCTIONAL_MVP_ACCEPTANCE',
    },
    revision: {
      expectedHeadSha,
      checkedOutCommitSha: inventoryRevision.checkedOutCommitSha || null,
      sourceCommitSha: inventoryRevision.sourceCommitSha || null,
      analyzerRevisionSha: inventoryRevision.analyzerRevisionSha || null,
      testedCommitSha: inventoryRevision.testedCommitSha || null,
      expectedTestedCommitSha: SHA_PATTERN.test(expectedTestedCommitSha || '') ? expectedTestedCommitSha : null,
      baseSha: inventoryRevision.baseSha || null,
      inventoryBinding: inventoryState,
    },
    verification: {
      ci,
      runtime: 'UNKNOWN',
      productionLive: 'UNKNOWN',
      requirementLevelProof: 'ONLY_EXPLICIT_REVIEWED_EVIDENCE_RECORDS_ARE_EVALUATED',
    },
    summary: {
      status,
      requirementCount: reportRequirements.length,
      stateCounts: counts,
      mappingRegistryValid: mappingErrors.length === 0,
      mappingErrors,
      verifiedEvidenceValid: evidenceErrors.length === 0,
      verifiedEvidenceErrors: evidenceErrors,
    },
    requirements: reportRequirements,
    interpretation: [
      'A repository path or static declaration is a navigation signal, not proof of behavior.',
      'Workflow-level CI success is not requirement-level acceptance evidence.',
      'Only independently recorded, reviewed, and approved evidence is evaluated; subjectCommitSha identifies the commit under review, while the reporting-only recordedAtCommitSha is derived from trusted Git history and is not embedded in the evidence record.',
      'Missing mappings and evidence remain unknown; they are never converted into failed or completed requirements.',
      'Runtime and production-live states remain UNKNOWN unless separately verified by controlled evidence.',
    ],
  };
}

function parseArguments(argv) {
  const options = {};
  const allowed = new Set(['--inventory', '--verified-evidence', '--verified-evidence-source-sha', '--verified-evidence-source-root', '--output', '--head-sha', '--tested-commit-sha', '--build-result', '--unit-result', '--isolation-result', '--run-id', '--root']);
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!allowed.has(key)) throw new Error('Unknown argument: ' + key);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(key + ' requires a value');
    options[key.slice(2)] = value;
    index += 1;
  }
  for (const required of ['inventory', 'output', 'head-sha', 'tested-commit-sha']) {
    if (!options[required]) throw new Error('--' + required + ' is required');
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    const root = path.resolve(options.root || process.cwd());
    const productSpec = fs.readFileSync(path.join(root, PRODUCT_SPEC_PATH), 'utf8');
    const mappingRegistry = JSON.parse(fs.readFileSync(path.join(root, MAPPING_REGISTRY_PATH), 'utf8'));
    const inventory = JSON.parse(fs.readFileSync(path.resolve(options.inventory), 'utf8'));
    const evidencePath = path.resolve(root, options['verified-evidence'] || 'docs/architecture/ODCP_VERIFIED_EVIDENCE.json');
    const verifiedEvidenceDocument = JSON.parse(fs.readFileSync(evidencePath, 'utf8'));
    if (verifiedEvidenceDocument.schemaVersion !== 1 || verifiedEvidenceDocument.source?.authority !== 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' || !Array.isArray(verifiedEvidenceDocument.records) || (verifiedEvidenceDocument.negativeReviews !== undefined && !Array.isArray(verifiedEvidenceDocument.negativeReviews))) throw new Error('Verified evidence document failed its envelope contract');
    const verifiedEvidenceSourceCommitSha = options['verified-evidence-source-sha'] || null;
    const evidenceSourceRoot = path.resolve(options['verified-evidence-source-root'] || root);
    const negativeReviewAttestations = verifiedEvidenceDocument.negativeReviews || [];
    const hasTrustedEvidenceEntries = verifiedEvidenceDocument.records.length > 0 || negativeReviewAttestations.length > 0;
    let verifiedEvidenceProvenanceErrors = hasTrustedEvidenceEntries && !options['verified-evidence-source-sha']
      ? ['non-empty verified evidence or negative-review attestations require a trusted Git source commit'] : [];
    let verifiedEvidenceRecordingCommits = {};
    if (verifiedEvidenceSourceCommitSha) {
      const checkedOutEvidenceSourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: evidenceSourceRoot, encoding: 'utf8' }).trim();
      if (checkedOutEvidenceSourceSha !== verifiedEvidenceSourceCommitSha) throw new Error('Trusted verified-evidence checkout does not match its declared source commit');
      const evidenceSourceRelativePath = path.relative(evidenceSourceRoot, evidencePath);
      if (hasTrustedEvidenceEntries &&
          (evidenceSourceRelativePath.startsWith('..') || path.isAbsolute(evidenceSourceRelativePath))) {
        throw new Error('Non-empty verified evidence must be inside the trusted evidence-source checkout');
      }
      if (verifiedEvidenceDocument.records.length > 0) {
        let shallowRepositoryState;
        try {
          shallowRepositoryState = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
            cwd: evidenceSourceRoot, encoding: 'utf8',
          }).trim();
        } catch {
          throw new Error('Unable to verify that the trusted verified-evidence repository has complete Git history');
        }
        if (shallowRepositoryState !== 'false') {
          throw new Error('Trusted verified-evidence repository must have complete Git history when evidence records are present');
        }
        const evidenceHistory = execFileSync('git', [
          'log', '--reverse', '--full-history', '--format=%H', verifiedEvidenceSourceCommitSha, '--', evidenceSourceRelativePath,
        ], { cwd: evidenceSourceRoot, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
        const historicalDocumentCache = new Map();
        const readEvidenceAtCommit = (commitSha) => {
          if (historicalDocumentCache.has(commitSha)) return historicalDocumentCache.get(commitSha);
          const content = execFileSync('git', ['show', commitSha + ':' + evidenceSourceRelativePath], { cwd: evidenceSourceRoot, encoding: 'utf8' });
          const document = JSON.parse(content);
          historicalDocumentCache.set(commitSha, document);
          return document;
        };
        const findRecordingCommit = buildEvidenceRecordingCommitIndex({
          commits: evidenceHistory,
          readEvidenceAtCommit,
          readParents: (commitSha) => execFileSync('git', ['rev-list', '--parents', '-n', '1', commitSha], {
            cwd: evidenceSourceRoot, encoding: 'utf8',
          }).trim().split(/\s+/).slice(1),
        });
        const provenance = resolveEvidenceRecordingProvenance(verifiedEvidenceDocument.records, {
          evidenceSourceCommitSha: verifiedEvidenceSourceCommitSha,
          findRecordingCommit,
          isAncestor: (recordingSha, sourceSha) => {
            try {
              execFileSync('git', ['merge-base', '--is-ancestor', recordingSha, sourceSha], { cwd: evidenceSourceRoot, stdio: 'ignore' });
              return true;
            } catch { return false; }
          },
          readEvidenceAtCommit,
        });
        verifiedEvidenceProvenanceErrors = provenance.errors;
        verifiedEvidenceRecordingCommits = provenance.recordingCommits;
      }
    }
    const report = buildReconciliation({
      productSpec,
      mappingRegistry,
      verifiedEvidence: verifiedEvidenceDocument.records,
      verifiedEvidencePath: path.relative(root, evidencePath).split(path.sep).join('/'),
      verifiedEvidenceProvenanceErrors,
      verifiedEvidenceRecordingCommits,
      verifiedEvidenceSourceCommitSha,
      negativeReviewAttestations,
      inventory,
      expectedHeadSha: options['head-sha'],
      expectedTestedCommitSha: options['tested-commit-sha'],
      ciEvidence: {
        testedCommitSha: options['tested-commit-sha'],
        runId: options['run-id'] || process.env.GITHUB_RUN_ID || null,
        buildAndTest: options['build-result'] || 'unknown',
        unitTests: options['unit-result'] || 'unknown',
        isolationSuite: options['isolation-result'] || 'unknown',
      },
    });
    const destination = path.resolve(options.output);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, JSON.stringify(report, null, 2) + '\n', 'utf8');
    process.stdout.write('ODCP reconciliation report written to ' + destination + '\n');
    if (report.summary.status === 'INVALID_MAPPING_REGISTRY' || report.summary.status === 'INVALID_VERIFIED_EVIDENCE' || report.summary.status === 'REPOSITORY_EVIDENCE_UNAVAILABLE') process.exitCode = 2;
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  }
}
