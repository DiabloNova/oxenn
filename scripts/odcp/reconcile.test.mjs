import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { buildRepositoryInventory } from './repository-inventory.mjs';
import {
  buildReconciliation,
  parseFunctionalRequirements,
  validateRequirementMappings,
  validateVerifiedEvidence,
  validateEvidenceRecordingProvenance,
  resolveEvidenceRecordingProvenance,
  buildEvidenceRecordingCommitIndex,
  validateNegativeReviewAttestations,
} from './reconcile.mjs';

const HEAD = 'a'.repeat(40);
const TESTED = 'd'.repeat(40);
const NOW = Date.parse('2026-12-27T10:00:00.000Z');
const spec = [
  '# Product specification',
  '| ID | Acceptance criterion |',
  '|---|---|',
  '| FR-01 | A user can create an Offer. |',
  '| FR-02 | A user can approve a Growth Execution Plan. |',
].join('\n');

function registry(overrides = {}) {
  return {
    schemaVersion: 1,
    source: { path: 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md', authority: 'NORMATIVE_FUNCTIONAL_ACCEPTANCE' },
    requirements: [
      { id: 'FR-01', status: 'unmapped', capabilityId: null, repositoryPaths: [], rationale: 'Not yet reviewed.', reviewedBy: null, reviewedAt: null },
      { id: 'FR-02', status: 'unmapped', capabilityId: null, repositoryPaths: [], rationale: 'Not yet reviewed.', reviewedBy: null, reviewedAt: null },
    ],
    ...overrides,
  };
}

function inventory(overrides = {}) {
  return {
    schemaVersion: 3,
    revision: { checkedOutCommitSha: HEAD, sourceCommitSha: HEAD, analyzerRevisionSha: 'c'.repeat(40), testedCommitSha: TESTED, baseSha: 'b'.repeat(40), binding: 'COMMIT_BOUND', ref: 'refs/pull/240/head' },
    scope: { fileContentIncluded: false, staticAnalysisOnly: true },
    summary: { truncated: false, fileCount: 1, skippedEntryCount: 0 },
    files: [{ path: 'src/features/offers/service.ts', inspection: 'HASHED_AND_SCANNED', sha256: 'c'.repeat(64) }],
    skippedEntries: [],
    ...overrides,
  };
}

function reviewedEntry(overrides = {}) {
  return {
    id: 'FR-01',
    status: 'reviewed',
    capabilityId: 'offer.create',
    repositoryPaths: ['src/features/offers/service.ts'],
    rationale: 'Reviewed mapping from the acceptance criterion to its implementation boundary.',
    reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
    ...overrides,
  };
}

function run(mapping = registry(), repoInventory = inventory(), ci = {}, verifiedEvidence = [], verifiedEvidencePath = 'docs/architecture/ODCP_VERIFIED_EVIDENCE.json', negativeReviewAttestations = [], trustedSourceCommitSha = TESTED) {
  return buildReconciliation({
    productSpec: spec,
    mappingRegistry: mapping,
    verifiedEvidence,
    verifiedEvidencePath,
    negativeReviewAttestations,
    verifiedEvidenceSourceCommitSha: trustedSourceCommitSha,
    inventory: repoInventory,
    expectedHeadSha: HEAD,
    expectedTestedCommitSha: TESTED,
    ciEvidence: { runId: '52080637522', testedCommitSha: TESTED, buildAndTest: 'success', unitTests: 'success', isolationSuite: 'success', ...ci },
    now: NOW,
  });
}


test('checked-in registry covers every canonical FR row and both schemas are valid JSON', () => {
  const canonicalSpec = readFileSync(new URL('../../docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md', import.meta.url), 'utf8');
  const checkedInRegistry = JSON.parse(readFileSync(new URL('../../docs/architecture/ODCP_REQUIREMENT_MAPPINGS.json', import.meta.url), 'utf8'));
  const mappingSchema = JSON.parse(readFileSync(new URL('../../docs/architecture/ODCP_REQUIREMENT_MAPPINGS.schema.json', import.meta.url), 'utf8'));
  const reportSchema = JSON.parse(readFileSync(new URL('../../docs/architecture/ODCP_RECONCILIATION.schema.json', import.meta.url), 'utf8'));
  const evidenceSchema = JSON.parse(readFileSync(new URL('../../docs/architecture/ODCP_VERIFIED_EVIDENCE.schema.json', import.meta.url), 'utf8'));
  const requirements = parseFunctionalRequirements(canonicalSpec);
  assert.deepEqual(checkedInRegistry.requirements.map((entry) => entry.id), requirements.map((entry) => entry.id));
  assert.equal(requirements.length, 11);
  assert.deepEqual(validateRequirementMappings(checkedInRegistry, requirements, { now: Date.now() }), []);
  const registryNow = Date.now();
  const firstReviewed = structuredClone(checkedInRegistry);
  firstReviewed.requirements[0] = reviewedEntry({
    reviewedAt: new Date(registryNow - 1_000).toISOString(),
  });
  assert.deepEqual(validateRequirementMappings(firstReviewed, requirements, { now: registryNow }), []);
  assert.match(run(checkedInRegistry).source.mappingRegistrySha256, /^[a-f0-9]{64}$/);
  assert.equal(mappingSchema.$id, 'urn:oxenn:odcp:requirement-mappings:1');
  assert.equal(Object.hasOwn(mappingSchema.$defs.mapping.properties, 'reviewedAgainstCommitSha'), false);
  assert.equal(Object.hasOwn(mappingSchema.$defs.mapping.properties, 'evidence'), false);
  assert.equal(evidenceSchema.$id, 'urn:oxenn:odcp:verified-evidence:1');
  assert.equal(evidenceSchema.properties.negativeReviews.items.$ref, '#/$defs/negativeReview');
  assert.ok(evidenceSchema.$defs.record.required.includes('subjectCommitSha') === false);
  assert.equal(evidenceSchema.$defs.record.required.includes('recordedAtCommitSha'), false);
  assert.equal(Object.hasOwn(evidenceSchema.$defs.record.properties, 'recordedAtCommitSha'), false);
  const repositoryPathPattern = new RegExp(mappingSchema.$defs.mapping.properties.repositoryPaths.items.pattern);
  assert.equal(repositoryPathPattern.test('src/features/offers/service.ts'), true);
  assert.equal(repositoryPathPattern.test('C:/private/file.ts'), false);
  assert.equal(repositoryPathPattern.test('src/features/**'), false);
  assert.equal(repositoryPathPattern.test('src/..'), false);
  assert.equal(reportSchema.$id, 'urn:oxenn:odcp:reconciliation-report:3');
  assert.ok(reportSchema.properties.requirements.items.properties.repositoryPaths.items.properties.status.enum.includes('SKIPPED'));
});

test('a synthetic registry accepts a valid review timestamp newer than the synthetic fixture clock', () => {
  const canonicalSpec = readFileSync(new URL('../../docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md', import.meta.url), 'utf8');
  const requirements = parseFunctionalRequirements(canonicalSpec);
  const registryNow = NOW + 86_400_000;
  const recentReviewAt = new Date(registryNow - 1_000).toISOString();
  const syntheticRegistry = {
    schemaVersion: 1,
    source: {
      path: 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md',
      authority: 'NORMATIVE_FUNCTIONAL_ACCEPTANCE',
    },
    requirements: requirements.map(({ id }) => ({
      id,
      status: 'unmapped',
      capabilityId: null,
      repositoryPaths: [],
      rationale: 'Synthetic regression fixture; not yet reviewed.',
      reviewedBy: null,
      reviewedAt: null,
    })),
  };

  assert.ok(Date.parse(recentReviewAt) > NOW, 'the regression fixture must be newer than the synthetic clock');
  syntheticRegistry.requirements[0] = reviewedEntry({
    id: requirements[0].id,
    reviewedAt: recentReviewAt,
  });

  assert.deepEqual(validateRequirementMappings(syntheticRegistry, requirements, { now: registryNow }), []);
});

test('parses all functional acceptance rows deterministically and rejects duplicates', () => {
  assert.deepEqual(parseFunctionalRequirements(spec), [
    { id: 'FR-01', statement: 'A user can create an Offer.' },
    { id: 'FR-02', statement: 'A user can approve a Growth Execution Plan.' },
  ]);
  assert.throws(() => parseFunctionalRequirements(spec + '\n| FR-01 | Duplicate. |'), /Duplicate functional requirement/);
  assert.throws(() => parseFunctionalRequirements('# no acceptance rows'), /No functional acceptance criteria/);
});

test('reconciliation report records the actual verified-evidence input path', () => {
  const defaultReport = run();
  assert.equal(defaultReport.source.verifiedEvidence, 'docs/architecture/ODCP_VERIFIED_EVIDENCE.json');
  const customReport = run(registry(), inventory(), {}, [], 'tmp/reviewed-evidence.json');
  assert.equal(customReport.source.verifiedEvidence, 'tmp/reviewed-evidence.json');
});

test('unmapped requirements remain unknown even when workflow-level CI passes', () => {
  const report = run();
  assert.equal(report.summary.status, 'REVIEW_REQUIRED');
  assert.equal(report.verification.ci.status, 'PASS');
  assert.equal(report.verification.ci.testedCommitSha, TESTED);
  assert.equal(report.revision.expectedTestedCommitSha, TESTED);
  assert.equal(report.requirements[0].state, 'UNMAPPED');
  assert.equal(report.requirements[1].state, 'UNMAPPED');
  assert.equal(report.verification.runtime, 'UNKNOWN');
  assert.equal(report.verification.productionLive, 'UNKNOWN');
});

test('reviewed_no_implementation requires a completed human review and no implementation paths', () => {
  const requirements = parseFunctionalRequirements(spec);
  const negativeReview = {
    id: 'FR-01',
    status: 'reviewed_no_implementation',
    capabilityId: null,
    repositoryPaths: [],
    rationale: 'The complete repository inventory was reviewed; no relevant implementation was found.',
    reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const attestation = { id: 'NR-FR01', requirementId: 'FR-01', reviewedAgainstCommitSha: HEAD, reviewedBy: negativeReview.reviewedBy, reviewedAt: negativeReview.reviewedAt, rationale: negativeReview.rationale };
  const mappings = registry();
  mappings.requirements[0] = negativeReview;
  assert.deepEqual(validateRequirementMappings(mappings, requirements, { now: NOW }), []);
  assert.equal(run(mappings).requirements[0].state, 'STALE_MAPPING_REVIEW');
  const report = run(mappings, inventory(), {}, [], undefined, [attestation]);
  assert.equal(report.requirements[0].mappingStatus, 'reviewed_no_implementation');
  assert.equal(report.requirements[0].state, 'REVIEWED_NO_IMPLEMENTATION');
  assert.deepEqual(report.requirements[0].repositoryPaths, []);
  assert.match(report.requirements[0].findings[0], /no relevant implementation was found/i);

  for (const invalid of [
    { ...negativeReview, repositoryPaths: ['src/features/offers/service.ts'] },
    { ...negativeReview, capabilityId: 'offer.create' },
    { ...negativeReview, reviewedBy: null },
    { ...negativeReview, reviewedAt: null },
  ]) {
    const invalidRegistry = registry();
    invalidRegistry.requirements[0] = invalid;
    assert.ok(validateRequirementMappings(invalidRegistry, requirements, { now: NOW }).length > 0);
    assert.equal(run(invalidRegistry).summary.status, 'INVALID_MAPPING_REGISTRY');
  }
});

test('trusted negative-review attestations reject non-string, malformed, stale, and mismatched approvals', () => {
  const mappings = registry(); mappings.requirements[0] = { id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [], rationale: 'The complete repository inventory was reviewed; no relevant implementation was found.', reviewedBy: 'human-reviewer', reviewedAt: '2026-12-27T09:00:00.000Z' };
  const valid = { id: 'NR-FR01', requirementId: 'FR-01', reviewedAgainstCommitSha: HEAD, reviewedBy: 'human-reviewer', reviewedAt: '2026-12-27T09:00:00.000Z', rationale: mappings.requirements[0].rationale };
  for (const sha of [null, 123, ['a'.repeat(40)], 'not-a-sha']) assert.ok(validateNegativeReviewAttestations(mappings, [{ ...valid, reviewedAgainstCommitSha: sha }], HEAD, TESTED, { now: NOW }).some((error) => /full SHA string/.test(error)));
  assert.deepEqual(validateNegativeReviewAttestations(mappings, [valid], HEAD, TESTED, { now: NOW }), []);
  assert.ok(validateNegativeReviewAttestations(mappings, [valid], 'b'.repeat(40), TESTED, { now: NOW }).some((error) => /different repository commit/.test(error)));
  assert.ok(validateNegativeReviewAttestations(mappings, [{ ...valid, rationale: 'different' }], HEAD, TESTED, { now: NOW }).some((error) => /exactly match/.test(error)));
  assert.ok(validateNegativeReviewAttestations(mappings, [valid], HEAD, null, { now: NOW }).some((error) => /trusted base source/.test(error)));
});

test('a current negative-review approval supersedes historical approvals for the same requirement', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'Current complete review found no implementation.', reviewedBy: 'current-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const historical = {
    id: 'NR-FR01-OLD', requirementId: 'FR-01', reviewedAgainstCommitSha: 'b'.repeat(40),
    reviewedBy: 'previous-reviewer', reviewedAt: '2026-12-26T09:00:00.000Z',
    rationale: 'Earlier review before the latest repository changes.',
  };
  const current = {
    id: 'NR-FR01-CURRENT', requirementId: 'FR-01', reviewedAgainstCommitSha: HEAD,
    reviewedBy: mappings.requirements[0].reviewedBy, reviewedAt: mappings.requirements[0].reviewedAt,
    rationale: mappings.requirements[0].rationale,
  };

  assert.deepEqual(validateNegativeReviewAttestations(mappings, [historical, current], HEAD, TESTED, { now: NOW }), []);
  assert.equal(run(mappings, inventory(), {}, [], undefined, [historical, current]).requirements[0].state, 'REVIEWED_NO_IMPLEMENTATION');
});

test('a historical negative-review approval without a current-head approval remains stale', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'Current complete review found no implementation.', reviewedBy: 'current-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const historical = {
    id: 'NR-FR01-OLD', requirementId: 'FR-01', reviewedAgainstCommitSha: 'b'.repeat(40),
    reviewedBy: 'previous-reviewer', reviewedAt: '2026-12-26T09:00:00.000Z',
    rationale: 'Earlier review before the latest repository changes.',
  };

  assert.ok(validateNegativeReviewAttestations(mappings, [historical], HEAD, TESTED, { now: NOW })
    .some((error) => /different repository commit.*stale/.test(error)));
  assert.equal(run(mappings, inventory(), {}, [], undefined, [historical]).requirements[0].state, 'STALE_MAPPING_REVIEW');
});

test('multiple negative-review approvals for the expected head are rejected as ambiguous', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'Current complete review found no implementation.', reviewedBy: 'current-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const current = {
    id: 'NR-FR01-CURRENT', requirementId: 'FR-01', reviewedAgainstCommitSha: HEAD,
    reviewedBy: mappings.requirements[0].reviewedBy, reviewedAt: mappings.requirements[0].reviewedAt,
    rationale: mappings.requirements[0].rationale,
  };
  const duplicate = { ...current, id: 'NR-FR01-SECOND' };

  assert.ok(validateNegativeReviewAttestations(mappings, [current, duplicate], HEAD, TESTED, { now: NOW })
    .some((error) => /duplicate trusted negative-review attestations for the expected commit/.test(error)));
  assert.notEqual(run(mappings, inventory(), {}, [], undefined, [current, duplicate]).requirements[0].state, 'REVIEWED_NO_IMPLEMENTATION');
});

test('negative-review attestation IDs remain unique across historical and current records', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'Current complete review found no implementation.', reviewedBy: 'current-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const historical = {
    id: 'NR-FR01-SHARED', requirementId: 'FR-01', reviewedAgainstCommitSha: 'b'.repeat(40),
    reviewedBy: 'previous-reviewer', reviewedAt: '2026-12-26T09:00:00.000Z',
    rationale: 'Earlier review before the latest repository changes.',
  };
  const current = {
    ...historical, requirementId: 'FR-02', reviewedAgainstCommitSha: HEAD,
    reviewedBy: 'current-reviewer', reviewedAt: '2026-12-27T09:00:00.000Z',
    rationale: 'Current complete review found no implementation.',
  };
  mappings.requirements[1] = {
    id: 'FR-02', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: current.rationale, reviewedBy: current.reviewedBy, reviewedAt: current.reviewedAt,
  };

  const validation = validateNegativeReviewAttestations(mappings, [historical, current], HEAD, TESTED, { now: NOW });
  assert.ok(validation.some((error) => /negative-review attestation IDs must be unique/.test(error)));
});

test('reviewed_no_implementation is stale when its trusted attestation commit differs from the target head', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'No implementation found in the reviewed repository scope.', reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const attestation = { id: 'NR-FR01', requirementId: 'FR-01', reviewedAgainstCommitSha: 'b'.repeat(40), reviewedBy: mappings.requirements[0].reviewedBy, reviewedAt: mappings.requirements[0].reviewedAt, rationale: mappings.requirements[0].rationale };
  assert.equal(run(mappings, inventory(), {}, [], undefined, [attestation]).requirements[0].state, 'STALE_MAPPING_REVIEW');
});

test('stale and orphaned negative-review attestations remain scoped to their requirement', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'No implementation found in the reviewed repository scope.', reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const staleAttestation = {
    id: 'NR-FR01', requirementId: 'FR-01', reviewedAgainstCommitSha: 'b'.repeat(40),
    reviewedBy: mappings.requirements[0].reviewedBy, reviewedAt: mappings.requirements[0].reviewedAt,
    rationale: mappings.requirements[0].rationale,
  };

  const staleReport = run(mappings, inventory(), {}, [], undefined, [staleAttestation]);
  assert.equal(staleReport.requirements.find((item) => item.id === 'FR-01').state, 'STALE_MAPPING_REVIEW');
  assert.equal(staleReport.requirements.find((item) => item.id === 'FR-02').state, 'UNMAPPED');
  assert.equal(staleReport.summary.mappingRegistryValid, true);

  mappings.requirements[0] = reviewedEntry();
  const orphanedReport = run(mappings, inventory(), {}, [], undefined, [staleAttestation]);
  assert.equal(orphanedReport.requirements.find((item) => item.id === 'FR-01').state, 'MAPPED_NOT_VERIFIED');
  assert.equal(orphanedReport.requirements.find((item) => item.id === 'FR-02').state, 'UNMAPPED');
  assert.equal(orphanedReport.summary.mappingRegistryValid, true);
});

test('reviewed_no_implementation does not assert absence when inventory is incomplete or unbound', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'Complete review found no implementation.', reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const attestation = { id: 'NR-FR01', requirementId: 'FR-01', reviewedAgainstCommitSha: HEAD, reviewedBy: mappings.requirements[0].reviewedBy, reviewedAt: mappings.requirements[0].reviewedAt, rationale: mappings.requirements[0].rationale };
  const runNegative = (repoInventory) => run(mappings, repoInventory, {}, [], undefined, [attestation]);
  assert.equal(runNegative(inventory({ revision: { binding: 'UNBOUND' } })).requirements[0].state, 'INVENTORY_UNBOUND');
  assert.equal(runNegative(inventory({ summary: { truncated: true } })).requirements[0].state, 'INVENTORY_TRUNCATED');
  assert.equal(runNegative(inventory({ summary: { truncated: false, fileCount: 2 } })).requirements[0].state, 'INVENTORY_INCOMPLETE');
  assert.equal(runNegative(inventory({ skippedEntries: [{ path: 'src/large.ts', reason: 'size limit', impact: 'IN_SCOPE_UNINSPECTED' }], summary: { truncated: false, fileCount: 1, skippedEntryCount: 1 } })).requirements[0].state, 'INVENTORY_INCOMPLETE');
  assert.equal(runNegative(inventory({ skippedEntries: [{ path: 'node_modules', reason: 'EXCLUDED_DIRECTORY', impact: 'OUT_OF_SCOPE' }], summary: { truncated: false, fileCount: 1, skippedEntryCount: 1 } })).requirements[0].state, 'REVIEWED_NO_IMPLEMENTATION');
  for (const inspection of ['SKIPPED_SIZE_LIMIT', 'BINARY_SKIPPED', 'UNKNOWN']) assert.equal(runNegative(inventory({ files: [{ path: 'src/large.ts', inspection, sha256: 'c'.repeat(64) }], summary: { truncated: false, fileCount: 1, skippedEntryCount: 0 } })).requirements[0].state, 'INVENTORY_INCOMPLETE');
  assert.equal(runNegative(inventory({ files: [{ path: 'src/large.ts', inspection: 'HASHED_AND_SCANNED', sha256: 'invalid' }], summary: { truncated: false, fileCount: 1, skippedEntryCount: 0 } })).requirements[0].state, 'INVENTORY_INCOMPLETE');
});

test('verified evidence cannot be attached to a reviewed_no_implementation mapping', () => {
  const mappings = registry();
  mappings.requirements[0] = {
    id: 'FR-01', status: 'reviewed_no_implementation', capabilityId: null, repositoryPaths: [],
    rationale: 'No implementation found in the reviewed repository scope.', reviewedBy: 'human-reviewer',
    reviewedAt: '2026-12-27T09:00:00.000Z',
  };
  const errors = validateVerifiedEvidence([{
    id: 'E-NEGATIVE-MAPPING', requirementId: 'FR-01', result: 'supports', revisionScope: 'commit',
    subjectCommitSha: HEAD, observedAt: '2026-12-27T09:30:00.000Z', sourceRef: 'test evidence',
    reviewedBy: 'reviewer', reviewedAt: '2026-12-27T09:40:00.000Z',
    approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z',
  }], parseFunctionalRequirements(spec), { now: NOW, mappingRegistry: mappings });
  assert.ok(errors.some((error) => /separately reviewed requirement mapping/.test(error)));
});

test('a reviewed path mapping without criterion-level evidence is not marked verified', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const report = run(mappings);
  assert.equal(report.requirements[0].state, 'MAPPED_NOT_VERIFIED');
  assert.equal(report.requirements[0].repositoryPaths[0].status, 'PRESENT');
});

test('reviewed, current, commit-bound criterion evidence is reported within its scope', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const report = run(mappings, inventory(), {}, [{
    id: 'E-FR01-TEST', requirementId: 'FR-01', result: 'supports', revisionScope: 'commit', subjectCommitSha: HEAD,
    observedAt: '2026-12-27T09:30:00.000Z', sourceRef: 'CI run 52080637522 / test evidence record',
    reviewedBy: 'human-reviewer', reviewedAt: '2026-12-27T09:45:00.000Z', approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z',
    }]);
  assert.equal(report.requirements[0].state, 'SUPPORTED_BY_REVIEWED_EVIDENCE');
  assert.match(report.requirements[0].findings[0], /not production-readiness proof/);
});

test('verified evidence requires a reviewed mapping even when the validator is called independently', () => {
  const record = {
    id: 'E-INDEPENDENT-CHECK', requirementId: 'FR-01', result: 'supports', revisionScope: 'independent',
    observedAt: '2026-12-27T09:30:00.000Z', sourceRef: 'test evidence',
    reviewedBy: 'reviewer', reviewedAt: '2026-12-27T09:45:00.000Z',
    approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z',
    };
  const errors = validateVerifiedEvidence([record], [{ id: 'FR-01' }], { now: NOW });
  assert.ok(errors.some((error) => /separately reviewed requirement mapping/.test(error)));
});

test('verified evidence records do not embed their own recording commit identity', () => {
  const record = verifiedRecord();
  assert.equal(Object.hasOwn(record, 'recordedAtCommitSha'), false);
  assert.deepEqual(validateVerifiedEvidence([record], [{ id: 'FR-01' }], {
    now: NOW, mappingRegistry: registry({ requirements: [reviewedEntry()] }),
  }), []);
});

test('contradictory current evidence is surfaced rather than averaged away', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const records = ['E-SUPPORT', 'E-CONTRADICT'].map((id, i) => ({
    id, requirementId: 'FR-01', result: i === 0 ? 'supports' : 'contradicts', revisionScope: 'commit', subjectCommitSha: HEAD,
    observedAt: `2026-12-27T09:${String(30 + i).padStart(2, '0')}:00.000Z`, sourceRef: `test result ${id}`,
    reviewedBy: 'reviewer', reviewedAt: `2026-12-27T09:${String(45 + i).padStart(2, '0')}:00.000Z`, approvedBy: 'owner', approvedAt: `2026-12-27T09:${String(50 + i).padStart(2, '0')}:00.000Z`,
    }));
  const report = run(mappings, inventory(), {}, records);
  assert.equal(report.requirements[0].state, 'CONFLICTED');
  assert.equal(report.summary.status, 'CONFLICTS_REQUIRE_REVIEW');
});

test('stale evidence and missing mapped paths are reported distinctly', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const oldEvidence = [{ id: 'E-OLD', requirementId: 'FR-01', result: 'supports', revisionScope: 'commit', subjectCommitSha: HEAD,
    observedAt: '2026-10-01T00:00:00.000Z', sourceRef: 'old test', reviewedBy: 'reviewer', reviewedAt: '2026-10-01T00:01:00.000Z',
    approvedBy: 'owner', approvedAt: '2026-10-01T00:02:00.000Z', }];
  assert.equal(run(mappings, inventory(), {}, oldEvidence).requirements[0].state, 'STALE_EVIDENCE');
  mappings.requirements[0] = reviewedEntry({ repositoryPaths: ['src/features/missing/service.ts'] });
  assert.equal(run(mappings).requirements[0].state, 'REPOSITORY_DRIFT');
});


test('a skipped inventory path remains incomplete rather than being called missing', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const skipped = inventory({
    files: [],
    summary: { truncated: false, fileCount: 0, skippedEntryCount: 1 },
    skippedEntries: [{ path: 'src/features/offers', reason: 'SYMLINK_NOT_FOLLOWED', impact: 'IN_SCOPE_UNINSPECTED' }],
  });
  assert.equal(run(mappings, skipped).requirements[0].state, 'INVENTORY_INCOMPLETE');
  assert.equal(run(mappings, skipped).requirements[0].repositoryPaths[0].status, 'SKIPPED');
});


test('missing skipped-entry provenance makes the repository snapshot incomplete', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const malformed = inventory({ skippedEntries: undefined });
  assert.equal(run(mappings, malformed).requirements[0].state, 'INVENTORY_INCOMPLETE');
});

test('unbound, stale, and truncated inventories cannot prove repository absence or presence', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  assert.equal(run(mappings, inventory({ revision: { binding: 'UNBOUND' } })).requirements[0].state, 'INVENTORY_UNBOUND');
  assert.equal(run(mappings, inventory({ revision: { checkedOutCommitSha: 'b'.repeat(40), sourceCommitSha: 'd'.repeat(40), binding: 'COMMIT_BOUND' } })).requirements[0].state, 'STALE_INVENTORY');
  assert.equal(run(mappings, inventory({ summary: { truncated: true } })).requirements[0].state, 'INVENTORY_TRUNCATED');
  assert.equal(run(mappings, inventory({ revision: { ...inventory().revision, testedCommitSha: 'e'.repeat(40) } })).requirements[0].state, 'STALE_INVENTORY');
});

test('invalid mappings fail closed and unknown requirements cannot be added', () => {
  const requirements = parseFunctionalRequirements(spec);
  const malformed = registry({ requirements: [reviewedEntry({ repositoryPaths: ['../escape'] })] });
  assert.ok(validateRequirementMappings(malformed, requirements).length > 0);
  assert.equal(run(malformed).summary.status, 'INVALID_MAPPING_REGISTRY');
});



test('malformed non-object mapping entries fail closed without crashing report generation', () => {
  const malformed = registry({ requirements: [null] });
  const report = run(malformed);
  assert.equal(report.summary.status, 'INVALID_MAPPING_REGISTRY');
  assert.equal(report.requirements[0].state, 'INVALID_MAPPING_REGISTRY');
});

test('inconsistent inventory summaries are incomplete, not evidence of absence', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const malformed = inventory({ summary: { truncated: false, fileCount: 2 } });
  assert.equal(run(mappings, malformed).requirements[0].state, 'INVENTORY_INCOMPLETE');
});

test('workflow evidence must identify the same PR head and never acts as requirement proof', () => {
  const report = run(registry(), inventory(), { testedCommitSha: 'e'.repeat(40) });
  assert.equal(report.verification.ci.status, 'UNBOUND');
  assert.equal(report.requirements[0].state, 'UNMAPPED');
});

test('explicitly revision-independent reviewed evidence can support a mapping', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const records = [{ id: 'E-INDEPENDENT', requirementId: 'FR-01', result: 'supports', revisionScope: 'independent',
    observedAt: '2026-12-27T09:30:00.000Z', sourceRef: 'approved policy record', reviewedBy: 'reviewer', reviewedAt: '2026-12-27T09:45:00.000Z',
    approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z', }];
  assert.equal(run(mappings, inventory(), {}, records).requirements[0].state, 'SUPPORTED_BY_REVIEWED_EVIDENCE');
});

function verifiedRecord(overrides = {}) {
  return {
    id: 'E-TIMELINE', requirementId: 'FR-01', result: 'supports', revisionScope: 'commit',
    subjectCommitSha: HEAD, observedAt: '2026-12-27T09:30:00.000Z',
    sourceRef: 'reviewed evidence source', reviewedBy: 'reviewer', reviewedAt: '2026-12-27T09:40:00.000Z',
    approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z',
    ...overrides,
  };
}

test('Git history index derives a unique record-introduction commit and rejects ambiguous introductions', () => {
  const record = verifiedRecord();
  const root = '1'.repeat(40);
  const first = '2'.repeat(40);
  const later = '3'.repeat(40);
  const divergent = '4'.repeat(40);
  const documents = new Map([
    [root, { schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [] }],
    [first, { schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [record] }],
    [later, { schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [record] }],
    [divergent, { schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [record] }],
  ]);
  const parents = new Map([[root, []], [first, [root]], [later, [first]], [divergent, [root]]]);
  const uniqueIndex = buildEvidenceRecordingCommitIndex({
    commits: [root, first, later],
    readEvidenceAtCommit: (sha) => documents.get(sha),
    readParents: (sha) => parents.get(sha),
  });
  assert.equal(uniqueIndex(record), first);
  const ambiguousIndex = buildEvidenceRecordingCommitIndex({
    commits: [root, first, later, divergent],
    readEvidenceAtCommit: (sha) => documents.get(sha),
    readParents: (sha) => parents.get(sha),
  });
  assert.equal(ambiguousIndex(record), null);
});

test('evidence recorded in a later trusted commit remains bound to its exact subject snapshot', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const record = verifiedRecord({ subjectCommitSha: HEAD });
  const sourceSha = 'f'.repeat(40);
  const errors = validateEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha,
    findRecordingCommit: () => 'e'.repeat(40),
    isAncestor: (recordedSha, trustedSha) => recordedSha === 'e'.repeat(40) && trustedSha === sourceSha,
    readEvidenceAtCommit: () => ({
      schemaVersion: 1,
      source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' },
      records: [structuredClone(record)],
    }),
  });
  assert.deepEqual(errors, []);
  const resolvedProvenance = resolveEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha, findRecordingCommit: () => 'e'.repeat(40),
    isAncestor: () => true,
    readEvidenceAtCommit: () => ({
      schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [structuredClone(record)],
    }),
  });
  assert.deepEqual(resolvedProvenance, {
    errors: [], recordingCommits: { [record.id]: 'e'.repeat(40) },
  });
  const circularIdentity = validateEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha, findRecordingCommit: () => HEAD,
    isAncestor: () => true, readEvidenceAtCommit: () => ({
      schemaVersion: 1, source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' }, records: [structuredClone(record)],
    }),
  });
  assert.match(circularIdentity[0], /must be separate commits/);
  const ambiguousHistory = validateEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha, findRecordingCommit: () => null,
    isAncestor: () => true, readEvidenceAtCommit: () => null,
  });
  assert.match(ambiguousHistory[0], /could not be uniquely derived/);
  const laterCommitReport = buildReconciliation({
    productSpec: spec, mappingRegistry: mappings, verifiedEvidence: [record],
    verifiedEvidenceSourceCommitSha: sourceSha,
    verifiedEvidenceProvenanceErrors: [],
    inventory: inventory(), expectedHeadSha: HEAD, expectedTestedCommitSha: TESTED, now: NOW,
  });
  assert.equal(laterCommitReport.source.verifiedEvidenceSourceCommitSha, sourceSha);
  const reportWithProvenance = buildReconciliation({
    productSpec: spec, mappingRegistry: mappings, verifiedEvidence: [record],
    verifiedEvidenceRecordingCommits: { [record.id]: 'e'.repeat(40) },
    verifiedEvidenceSourceCommitSha: sourceSha, inventory: inventory(), expectedHeadSha: HEAD,
    expectedTestedCommitSha: TESTED, now: NOW,
  });
  assert.equal(reportWithProvenance.requirements[0].evidence.records[0].recordedAtCommitSha, 'e'.repeat(40));
  assert.equal(laterCommitReport.requirements[0].state, 'SUPPORTED_BY_REVIEWED_EVIDENCE');
  const rejectedReport = buildReconciliation({
    productSpec: spec, mappingRegistry: mappings, verifiedEvidence: [record],
    verifiedEvidenceSourceCommitSha: sourceSha,
    verifiedEvidenceProvenanceErrors: ['recording commit provenance mismatch'],
    inventory: inventory(), expectedHeadSha: HEAD, expectedTestedCommitSha: TESTED, now: NOW,
  });
  assert.equal(rejectedReport.summary.status, 'INVALID_VERIFIED_EVIDENCE');
  assert.equal(rejectedReport.requirements[0].state, 'INVALID_VERIFIED_EVIDENCE');

  const wrongSubject = run(mappings, inventory(), {}, [verifiedRecord({ subjectCommitSha: 'f'.repeat(40) })]);
  assert.equal(wrongSubject.requirements[0].state, 'STALE_EVIDENCE');
  const unrecorded = validateEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha, findRecordingCommit: () => 'e'.repeat(40), isAncestor: () => false, readEvidenceAtCommit: () => null,
  });
  assert.match(unrecorded[0], /not an ancestor/);
  const altered = validateEvidenceRecordingProvenance([record], {
    evidenceSourceCommitSha: sourceSha, findRecordingCommit: () => 'e'.repeat(40), isAncestor: () => true,
    readEvidenceAtCommit: () => ({
      schemaVersion: 1,
      source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE' },
      records: [{ ...record, result: 'inconclusive' }],
    }),
  });
  assert.match(altered[0], /does not exactly match/);
});

test('evidence subject commit remains in the record while recording identity is external', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  const report = run(mappings, inventory(), {}, [verifiedRecord()]);
  assert.equal(report.requirements[0].state, 'SUPPORTED_BY_REVIEWED_EVIDENCE');
  assert.equal(verifiedRecord().subjectCommitSha, HEAD);
  assert.equal(Object.hasOwn(verifiedRecord(), 'recordedAtCommitSha'), false);
  const wrongSubject = run(mappings, inventory(), {}, [verifiedRecord({ subjectCommitSha: 'f'.repeat(40) })]);
  assert.equal(wrongSubject.requirements[0].state, 'STALE_EVIDENCE');
});

test('observation, review, and approval timestamps must be chronological and not future-dated', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  for (const record of [
    verifiedRecord({ observedAt: '2026-12-27T10:01:00.000Z' }),
    verifiedRecord({ reviewedAt: '2026-12-27T10:01:00.000Z' }),
    verifiedRecord({ approvedAt: '2026-12-27T10:01:00.000Z' }),
    verifiedRecord({ reviewedAt: '2026-12-27T09:20:00.000Z' }),
    verifiedRecord({ approvedAt: '2026-12-27T09:35:00.000Z' }),
  ]) {
    const report = run(mappings, inventory(), {}, [record]);
    assert.equal(report.summary.status, 'INVALID_VERIFIED_EVIDENCE');
  }
});

test('verified evidence timestamps must use valid RFC 3339 date-time values', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry();
  for (const field of ['observedAt', 'reviewedAt', 'approvedAt']) {
    for (const invalidValue of [
      '2026-12-27',
      '2026-02-30T09:30:00.000Z',
      '2026-12-27 09:30:00Z',
      '2026-12-27T24:00:00Z',
      '2026-12-27T09:30:00',
    ]) {
      const report = run(mappings, inventory(), {}, [verifiedRecord({ [field]: invalidValue })]);
      assert.equal(report.summary.status, 'INVALID_VERIFIED_EVIDENCE', field + ': ' + invalidValue);
      assert.equal(report.requirements[0].state, 'INVALID_VERIFIED_EVIDENCE');
    }
  }

  const validOffsetTimestamp = verifiedRecord({
    observedAt: '2026-12-27T10:30:00+01:00',
    reviewedAt: '2026-12-27T09:40:00Z',
    approvedAt: '2026-12-27T09:50:00.123456Z',
  });
  assert.equal(run(mappings, inventory(), {}, [validOffsetTimestamp]).summary.status, 'REVIEW_REQUIRED');
});

test('reviewed mapping timestamps must use valid RFC 3339 date-time values', () => {
  const mappings = registry();
  for (const invalidValue of [
    '2026-12-27',
    '2026-02-30T09:00:00.000Z',
    '2026-12-27 09:00:00Z',
    '2026-12-27T09:00:00',
  ]) {
    mappings.requirements[0] = reviewedEntry({ reviewedAt: invalidValue });
    assert.equal(run(mappings).summary.status, 'INVALID_MAPPING_REGISTRY', invalidValue);
  }

  mappings.requirements[0] = reviewedEntry({ reviewedAt: '2026-12-27T09:00:00+00:00' });
  const report = run(mappings);
  assert.equal(report.summary.status, 'REVIEW_REQUIRED');
  assert.equal(report.requirements.find((requirement) => requirement.id === 'FR-02').state, 'UNMAPPED');
});

test('mapping review timestamps are checked against the injected reference clock', () => {
  const mappings = registry();
  mappings.requirements[0] = reviewedEntry({ reviewedAt: '2026-12-27T10:01:00.000Z' });
  assert.equal(run(mappings).summary.status, 'INVALID_MAPPING_REGISTRY');
  mappings.requirements[0] = reviewedEntry();
  const report = buildReconciliation({
    productSpec: spec, mappingRegistry: mappings, verifiedEvidence: [], inventory: inventory(),
    expectedHeadSha: HEAD, expectedTestedCommitSha: TESTED,
    ciEvidence: { runId: '52080637522', testedCommitSha: TESTED, buildAndTest: 'success', unitTests: 'success', isolationSuite: 'success' },
    clock: () => NOW,
  });
  assert.equal(report.generatedAt, new Date(NOW).toISOString());
});

test('CLI skips Git history lookup for an empty external bootstrap evidence document', () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), 'oxenn-odcp-reconcile-'));
  const root = path.join(temporaryRoot, 'snapshot');
  const evidenceSourceRoot = path.join(temporaryRoot, 'evidence-source');
  const evidenceSourceRepository = path.join(temporaryRoot, 'evidence-source-full');
  const inventoryPath = path.join(temporaryRoot, 'inventory.json');
  const evidencePath = path.join(temporaryRoot, 'empty-evidence.json');
  const outputPath = path.join(temporaryRoot, 'report.json');
  try {
    mkdirSync(path.join(root, 'docs/product'), { recursive: true });
    mkdirSync(path.join(root, 'docs/architecture'), { recursive: true });
    writeFileSync(path.join(root, 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md'), spec);
    writeFileSync(path.join(root, 'docs/architecture/ODCP_REQUIREMENT_MAPPINGS.json'), JSON.stringify(registry()));
    const repoInventory = buildRepositoryInventory({
      root,
      checkedOutCommitSha: HEAD,
      sourceCommitSha: HEAD,
      analyzerRevisionSha: 'c'.repeat(40),
      testedCommitSha: TESTED,
    });
    writeFileSync(inventoryPath, JSON.stringify(repoInventory));
    writeFileSync(evidencePath, JSON.stringify({
      schemaVersion: 1,
      source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE', description: 'Empty bootstrap fixture.' },
      records: [],
    }));

    mkdirSync(evidenceSourceRepository, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: evidenceSourceRepository });
    writeFileSync(path.join(evidenceSourceRepository, 'README.md'), 'trusted empty evidence source');
    execFileSync('git', ['add', '.'], { cwd: evidenceSourceRepository });
    execFileSync('git', [
      '-c', 'user.name=ODCP Test',
      '-c', 'user.email=odcp-test@example.invalid',
      'commit', '-qm', 'trusted evidence source',
    ], { cwd: evidenceSourceRepository });
    execFileSync('git', ['clone', '--depth=1', 'file://' + evidenceSourceRepository, evidenceSourceRoot]);
    assert.equal(execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: evidenceSourceRoot, encoding: 'utf8',
    }).trim(), 'true');
    const evidenceSourceSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: evidenceSourceRoot, encoding: 'utf8',
    }).trim();

    execFileSync(process.execPath, [
      fileURLToPath(new URL('./reconcile.mjs', import.meta.url)),
      '--root', root,
      '--inventory', inventoryPath,
      '--verified-evidence', evidencePath,
      '--verified-evidence-source-root', evidenceSourceRoot,
      '--verified-evidence-source-sha', evidenceSourceSha,
      '--output', outputPath,
      '--head-sha', HEAD,
      '--tested-commit-sha', TESTED,
    ], { encoding: 'utf8' });

    const report = JSON.parse(readFileSync(outputPath, 'utf8'));
    assert.equal(report.source.verifiedEvidenceSourceCommitSha, evidenceSourceSha);
    assert.equal(report.summary.status, 'REVIEW_REQUIRED');
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});


test('CLI rejects non-empty verified evidence from a shallow trusted Git checkout', () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), 'oxenn-odcp-shallow-evidence-'));
  const root = path.join(temporaryRoot, 'snapshot');
  const evidenceSourceRepository = path.join(temporaryRoot, 'evidence-source-full');
  const evidenceSourceRoot = path.join(temporaryRoot, 'evidence-source-shallow');
  const inventoryPath = path.join(temporaryRoot, 'inventory.json');
  const outputPath = path.join(temporaryRoot, 'report.json');
  try {
    mkdirSync(path.join(root, 'docs/product'), { recursive: true });
    mkdirSync(path.join(root, 'docs/architecture'), { recursive: true });
    writeFileSync(path.join(root, 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md'), spec);
    writeFileSync(path.join(root, 'docs/architecture/ODCP_REQUIREMENT_MAPPINGS.json'), JSON.stringify(registry()));
    writeFileSync(inventoryPath, JSON.stringify(buildRepositoryInventory({
      root,
      checkedOutCommitSha: HEAD,
      sourceCommitSha: HEAD,
      analyzerRevisionSha: 'c'.repeat(40),
      testedCommitSha: TESTED,
    })));

    mkdirSync(path.join(evidenceSourceRepository, 'docs/architecture'), { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: evidenceSourceRepository });
    writeFileSync(path.join(evidenceSourceRepository, 'README.md'), 'trusted evidence history');
    execFileSync('git', ['add', '.'], { cwd: evidenceSourceRepository });
    execFileSync('git', [
      '-c', 'user.name=ODCP Test',
      '-c', 'user.email=odcp-test@example.invalid',
      'commit', '-qm', 'initialize trusted evidence history',
    ], { cwd: evidenceSourceRepository });
    const subjectCommitSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: evidenceSourceRepository, encoding: 'utf8',
    }).trim();
    const evidencePathInRepository = 'docs/architecture/ODCP_VERIFIED_EVIDENCE.json';
    writeFileSync(path.join(evidenceSourceRepository, evidencePathInRepository), JSON.stringify({
      schemaVersion: 1,
      source: { authority: 'INDEPENDENT_HUMAN_VERIFIED_EVIDENCE', description: 'Shallow history regression fixture.' },
      records: [{ id: 'E-SHALLOW', requirementId: 'FR-01', result: 'supports', revisionScope: 'commit',
        subjectCommitSha, observedAt: '2026-12-27T09:30:00.000Z', sourceRef: 'fixture',
        reviewedBy: 'reviewer', reviewedAt: '2026-12-27T09:40:00.000Z',
        approvedBy: 'owner', approvedAt: '2026-12-27T09:50:00.000Z' }],
    }));
    execFileSync('git', ['add', '.'], { cwd: evidenceSourceRepository });
    execFileSync('git', [
      '-c', 'user.name=ODCP Test',
      '-c', 'user.email=odcp-test@example.invalid',
      'commit', '-qm', 'record verified evidence',
    ], { cwd: evidenceSourceRepository });
    execFileSync('git', ['clone', '--depth=1', 'file://' + evidenceSourceRepository, evidenceSourceRoot]);
    const evidenceSourceSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: evidenceSourceRoot, encoding: 'utf8',
    }).trim();
    const evidencePath = path.join(evidenceSourceRoot, evidencePathInRepository);
    assert.equal(execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: evidenceSourceRoot, encoding: 'utf8',
    }).trim(), 'true');

    assert.throws(() => execFileSync(process.execPath, [
      fileURLToPath(new URL('./reconcile.mjs', import.meta.url)),
      '--root', root,
      '--inventory', inventoryPath,
      '--verified-evidence', evidencePath,
      '--verified-evidence-source-root', evidenceSourceRoot,
      '--verified-evidence-source-sha', evidenceSourceSha,
      '--output', outputPath,
      '--head-sha', HEAD,
      '--tested-commit-sha', TESTED,
    ], { encoding: 'utf8', stdio: 'pipe' }), (error) => {
      assert.equal(error.status, 1);
      assert.match(error.stderr.toString(), /must have complete Git history/);
      return true;
    });
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
