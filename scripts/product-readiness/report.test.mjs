import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport,
  classifyPath,
  parseRouteMethods,
  parseSchemaTables,
  parseServerActions,
  renderMarkdown,
} from './report.mjs';

test('classifies high-risk and supporting change paths', () => {
  assert.equal(classifyPath('src/app/api/v1/audit/free/route.ts'), 'API route');
  assert.equal(classifyPath('src/app/actions/ai-visibility-audit.ts'), 'Server Action');
  assert.equal(classifyPath('database/schema/index.ts'), 'Database schema / migration');
  assert.equal(classifyPath('database/platform-admin/schema/index.ts'), 'Database schema / migration');
  assert.equal(classifyPath('database/platform-admin/drizzle/0000_platform_admin_control_plane.sql'), 'Database schema / migration');
  assert.equal(classifyPath('tests/features/acquisition/crawler.test.ts'), 'Test');
  assert.equal(classifyPath('.github/workflows/ci.yml'), 'CI / automation');
  assert.equal(classifyPath('src/features/ai-intelligence/repositories/index.ts'), 'Repository / persistence');
  assert.equal(classifyPath('src/core/database/tenant-context/index.ts'), 'Database access / tenant context');
});

test('extracts exported route methods without inventing methods', () => {
  const source = `export async function GET() {}\nexport const POST = async () => {};\nconst PATCH = () => {};`;
  assert.deepEqual(parseRouteMethods(source), ['GET', 'POST']);
  assert.deepEqual(parseRouteMethods('export const PUT: RequestHandler = async () => {};'), ['PUT']);
  assert.deepEqual(
    parseRouteMethods('export const { GET, POST, PUT } = serve(handler);'),
    ['GET', 'POST', 'PUT'],
  );
  assert.deepEqual(
    parseRouteMethods('const GET = handler; export { GET, POST as PATCH };'),
    ['GET', 'PATCH'],
  );
});

test('extracts only module-level server actions', () => {
  const valid = `'use server';\nexport async function saveAudit() {}\nexport const deleteAudit = async (id) => id;`;
  const invalid = `import x from 'x';\nexport async function notAnAction() {}`;
  assert.deepEqual(parseServerActions(valid), ['deleteAudit', 'saveAudit']);
  assert.deepEqual(parseServerActions(`'use server';\nexport const updateProfile: Action = async (input) => input;`), ['updateProfile']);
  assert.deepEqual(parseServerActions(invalid), []);
});

test('extracts literal pgTable names and ignores dynamic declarations', () => {
  const source = `pgTable('brands', {}); pgTable("audit_prompts", {}); pgTable(tableName, {});`;
  assert.deepEqual(parseSchemaTables(source), ['audit_prompts', 'brands']);
});

test('report never equates inventory or test filename matches with readiness', () => {
  const report = buildReport({
    files: ['src/app/api/v1/audit/free/route.ts', 'tests/api/free-audit.test.ts'],
    productSpec: '| FR-01 | Create Offer |\n| FR-02 | Version PIP |',
    changes: [{ status: 'M', path: 'src/app/api/v1/audit/free/route.ts' }],
    baseSha: 'base',
    headSha: 'head',
    checks: { buildAndTest: 'success', unitTests: 'success', isolationSuite: 'failure' },
    sourceContents: {
      'src/app/api/v1/audit/free/route.ts': 'export async function GET() {}\nexport async function POST() {}',
      'tests/api/free-audit.test.ts': 'test("x", () => {})',
    },
  });
  assert.equal(report.readiness.repositoryImplementation, 'INVENTORY_ONLY');
  assert.equal(report.readiness.runtime, 'UNKNOWN');
  assert.equal(report.readiness.productionLive, 'UNKNOWN');
  assert.deepEqual(report.productContract.acceptanceCriteria, ['FR-01', 'FR-02']);
  assert.equal(report.checks.isolationSuite, 'failure');
  assert.deepEqual(report.inventory.apiRoutes[0].methods, ['GET', 'POST']);
  assert.match(renderMarkdown(report), /not a launch-readiness decision/);
});

test('critical changes without heuristic test matches are surfaced but not blocked', () => {
  const report = buildReport({
    files: ['src/app/api/v1/unknown/route.ts'],
    productSpec: '',
    changes: [{ status: 'M', path: 'src/app/api/v1/unknown/route.ts' }],
  });
  assert.deepEqual(report.changes.reviewRequired, ['src/app/api/v1/unknown/route.ts']);
  assert.equal(report.changes.files[0].reviewSignal, 'REVIEW_REQUIRED_NO_HEURISTIC_TEST_MATCH');
});


test('readiness report distinguishes the checked-out merge revision from the PR head', () => {
  const report = buildReport({
    files: [], productSpec: '', baseSha: 'base-sha',
    headSha: 'synthetic-merge-sha', prHeadSha: 'contributor-head-sha',
  });
  assert.deepEqual(report.commit, {
    base: 'base-sha', head: 'synthetic-merge-sha', pullRequestHead: 'contributor-head-sha',
  });
  assert.match(renderMarkdown(report), /Checked-out inventory \/ CI revision: `synthetic-merge-sha`/);
  assert.match(renderMarkdown(report), /PR head used for changed-file comparison: `contributor-head-sha`/);
});

test('Platform Admin database changes only match Platform Admin test paths', () => {
  const files = [
    'tests/db/disposable-database.test.ts',
    'tests/db/platform-admin/migrations.test.ts',
    'tests/unit/database/aeo-persistence-preflight.test.ts',
    'tests/unit/database/platform-admin/schema.test.ts',
  ];
  const platformAdmin = buildReport({
    files, productSpec: '', changes: [{ status: 'M', path: 'database/platform-admin/schema/index.ts' }],
  });
  const workspace = buildReport({
    files, productSpec: '', changes: [{ status: 'M', path: 'database/schema/index.ts' }],
  });
  assert.deepEqual(platformAdmin.changes.files[0].testCandidates, [
    'tests/db/platform-admin/migrations.test.ts',
    'tests/unit/database/platform-admin/schema.test.ts',
  ]);
  assert.deepEqual(workspace.changes.files[0].testCandidates, [
    'tests/db/disposable-database.test.ts',
    'tests/unit/database/aeo-persistence-preflight.test.ts',
  ]);
});
