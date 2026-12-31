import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { assertCleanWorkingTree, buildRepositoryInventory } from './repository-inventory.mjs';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oxenn-odcp-inventory-'));
  const write = (relativePath, content) => {
    const destination = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content);
  };
  return { root, write };
}

test('collects deterministic, commit-bound metadata without returning source contents', () => {
  const { root, write } = fixture();
  try {
    write('src/app/api/health/route.ts', [
      'export async function GET() { return Response.json({ ok: true }); }',
      'export const { POST, PUT: PATCH } = handlers;',
    ].join('\n'));
    write('src/app/actions/account.ts', '"use server";\nexport async function updateAccount() {}\nexport const removeAccount = async () => {};');
    write('src/lib/inngest/functions.ts', 'export const syncWorkspace = inngest.createFunction({}, {}, async () => {});');
    write('database/schema/users.ts', 'export const users = pgTable("users", {});\nexport const state = pgEnum("state", []);');
    write('database/drizzle/0001_workspace.sql', 'select 1;');
    write('database/platform-admin/drizzle/0001_admin.sql', 'select 1;');
    write('tests/account.test.ts', 'test("account", () => {});');
    write('src/core/module.mts', 'export const modernModule = true;');
    write('src/core/legacy.cts', 'export const legacyModule = true;');
    write('.github/workflows/ci.yml', 'name: CI');
    write('.env', 'DO_NOT_READ=secret');
    write('src/app/api/health/ignored.txt', 'ignored');
    write('node_modules/private-package/index.js', 'must not be scanned');

    const first = buildRepositoryInventory({ root, checkedOutCommitSha: 'a'.repeat(40), sourceCommitSha: 'a'.repeat(40), analyzerRevisionSha: 'c'.repeat(40) });
    const second = buildRepositoryInventory({ root, checkedOutCommitSha: 'a'.repeat(40), sourceCommitSha: 'a'.repeat(40), analyzerRevisionSha: 'c'.repeat(40) });
    assert.deepEqual(first, second);
    assert.equal(first.revision.binding, 'COMMIT_BOUND');
    assert.equal(first.files.some((file) => file.path === '.env'), false);
    assert.equal(first.files.some((file) => file.path.endsWith('ignored.txt')), false);
    assert.ok(first.skippedEntries.some((entry) => entry.path === 'src/app/api/health/ignored.txt' && entry.reason === 'UNSUPPORTED_EXTENSION' && entry.impact === 'IN_SCOPE_UNINSPECTED'));
    assert.ok(first.skippedEntries.some((entry) => entry.path === 'node_modules' && entry.reason === 'EXCLUDED_DIRECTORY' && entry.impact === 'OUT_OF_SCOPE'));
    assert.equal(first.files.find((file) => file.path === 'database/drizzle/0001_workspace.sql').category, 'database-migration');
    assert.equal(first.files.find((file) => file.path === 'database/platform-admin/drizzle/0001_admin.sql').category, 'database-migration');
    assert.equal(first.files.some((file) => file.path === 'src/core/module.mts'), true);
    assert.equal(first.files.some((file) => file.path === 'src/core/legacy.cts'), true);
    assert.equal(JSON.stringify(first).includes('DO_NOT_READ'), false);
    assert.equal(JSON.stringify(first).includes('return Response.json'), false);

    const route = first.files.find((file) => file.path === 'src/app/api/health/route.ts');
    assert.deepEqual(route.declarations.routeMethods, ['GET', 'PATCH', 'POST']);
    const actions = first.files.find((file) => file.path === 'src/app/actions/account.ts');
    assert.deepEqual(actions.declarations.serverActions, ['removeAccount', 'updateAccount']);
    const job = first.files.find((file) => file.path === 'src/lib/inngest/functions.ts');
    assert.deepEqual(job.declarations.backgroundJobs, ['syncWorkspace']);
    const schema = first.files.find((file) => file.path === 'database/schema/users.ts');
    assert.deepEqual(schema.declarations.databaseObjects, ['state', 'users']);
    assert.equal(first.summary.declarationCounts.routes, 1);
    assert.equal(first.summary.declarationCounts.serverActions, 2);
    assert.equal(first.summary.declarationCounts.backgroundJobs, 1);
    assert.equal(first.summary.declarationCounts.databaseObjects, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('does not follow symlinks and reports files over the inspection limit', () => {
  const { root, write } = fixture();
  let external = null;
  try {
    write('src/core/large.ts', 'x'.repeat(32));
    write('src/core/normal.ts', 'export const normal = true;');
    write('src/core/binary.ts', Buffer.from([0, 1, 2, 3]));
    external = fs.mkdtempSync(path.join(os.tmpdir(), 'oxenn-odcp-external-'));
    fs.writeFileSync(path.join(external, 'secret.ts'), 'must not be followed');
    fs.symlinkSync(external, path.join(root, 'src/core/linked'), 'dir');
    const inventory = buildRepositoryInventory({ root, maxFileBytes: 16 });
    const large = inventory.files.find((file) => file.path === 'src/core/large.ts');
    assert.equal(large.inspection, 'SKIPPED_SIZE_LIMIT');
    assert.equal(large.sha256, null);
    const binary = inventory.files.find((file) => file.path === 'src/core/binary.ts');
    assert.equal(binary.inspection, 'BINARY_SKIPPED');
    assert.match(binary.sha256, /^[a-f0-9]{64}$/);
    assert.equal(inventory.files.some((file) => file.path.includes('secret.ts')), false);
    assert.ok(inventory.skippedEntries.some((entry) => entry.reason === 'SYMLINK_NOT_FOLLOWED' && entry.impact === 'IN_SCOPE_UNINSPECTED'));
  } finally {
    if (external) fs.rmSync(external, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fails closed on invalid limits and marks missing or invalid commit binding', () => {
  const { root } = fixture();
  try {
    assert.throws(() => buildRepositoryInventory({ root, maxFiles: 0 }), /maxFiles/);
    const inventory = buildRepositoryInventory({ root, checkedOutCommitSha: 'not-a-sha', sourceCommitSha: null });
    assert.equal(inventory.revision.checkedOutCommitSha, null);
    assert.equal(inventory.revision.binding, 'UNBOUND');
    assert.equal(inventory.revision.sourceCommitSha, null);
    const zeroSha = '0'.repeat(40);
    const zeroBound = buildRepositoryInventory({ root, checkedOutCommitSha: zeroSha, sourceCommitSha: zeroSha, analyzerRevisionSha: 'c'.repeat(40), baseSha: zeroSha });
    assert.equal(zeroBound.revision.checkedOutCommitSha, null);
    assert.equal(zeroBound.revision.sourceCommitSha, null);
    assert.equal(zeroBound.revision.baseSha, null);
    assert.equal(zeroBound.revision.binding, 'UNBOUND');
    const mismatched = buildRepositoryInventory({ root, checkedOutCommitSha: 'a'.repeat(40), sourceCommitSha: 'b'.repeat(40), analyzerRevisionSha: 'c'.repeat(40) });
    assert.equal(mismatched.revision.binding, 'UNBOUND');
    const missingAnalyzer = buildRepositoryInventory({ root, checkedOutCommitSha: 'a'.repeat(40), sourceCommitSha: 'a'.repeat(40) });
    assert.equal(missingAnalyzer.revision.binding, 'UNBOUND');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('marks a file-count-limited snapshot as truncated', () => {
  const { root, write } = fixture();
  try {
    write('src/core/a.ts', 'export const a = 1;');
    write('src/core/b.ts', 'export const b = 2;');
    const inventory = buildRepositoryInventory({ root, maxFiles: 1 });
    assert.equal(inventory.files.length, 1);
    assert.equal(inventory.summary.truncated, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('oversized skipped files do not consume the aggregate inspected-byte budget', () => {
  const { root, write } = fixture();
  try {
    write('src/core/large.ts', 'x'.repeat(32));
    write('src/core/normal.ts', 'y'.repeat(20));
    const inventory = buildRepositoryInventory({ root, maxFileBytes: 24, maxTotalBytes: 25 });
    const large = inventory.files.find((file) => file.path === 'src/core/large.ts');
    const normal = inventory.files.find((file) => file.path === 'src/core/normal.ts');
    assert.equal(large.inspection, 'SKIPPED_SIZE_LIMIT');
    assert.equal(large.bytes, 32);
    assert.equal(large.sha256, null);
    assert.equal(normal.inspection, 'HASHED_AND_SCANNED');
    assert.equal(inventory.summary.totalBytes, 20);
    assert.equal(inventory.summary.truncated, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('excludes internal-only investor draft bodies from repository inventory', () => {
  const { root, write } = fixture();
  try {
    write('docs/investor_pitchdeck/investor_content/12-financials-funding.md', 'private funding figures');
    write('docs/investor_pitchdeck/investor_content/04-product.md', 'approved product content');
    const inventory = buildRepositoryInventory({ root });
    assert.equal(inventory.files.some((file) => file.path.endsWith('12-financials-funding.md')), false);
    assert.ok(inventory.skippedEntries.some((entry) => entry.reason === 'INTERNAL_ONLY_SOURCE'));
    assert.equal(JSON.stringify(inventory).includes('private funding figures'), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('enforces a total byte budget and marks the snapshot truncated', () => {
  const { root, write } = fixture();
  try {
    write('src/core/a.ts', 'a'.repeat(20));
    write('src/core/b.ts', 'b'.repeat(20));
    const inventory = buildRepositoryInventory({ root, maxTotalBytes: 25 });
    assert.equal(inventory.summary.totalBytes, 20);
    assert.equal(inventory.summary.truncated, true);
    assert.equal(inventory.files.length, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('requires a clean committed working tree before producing commit-bound inventory', () => {
  const { root, write } = fixture();
  try {
    write('src/core/index.ts', 'export const ready = true;');
    write('src/logs/tracked.ts', 'export const tracked = true;');
    write('src/config.secret.json', '{"secret":false}');
    write('.gitignore', 'ignored.ts\nnode_modules/\n');
    execFileSync('git', ['init', '-q'], { cwd: root });
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['-c', 'user.name=ODCP Test', '-c', 'user.email=odcp-test@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root });
    assert.doesNotThrow(() => assertCleanWorkingTree(root));

    write('src/core/index.ts', 'export const ready = false;');
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    execFileSync('git', ['checkout', '--', 'src/core/index.ts'], { cwd: root });

    write('src/logs/tracked.ts', 'export const tracked = false;');
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    execFileSync('git', ['checkout', '--', 'src/logs/tracked.ts'], { cwd: root });

    write('src/config.secret.json', '{"secret":true}');
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    execFileSync('git', ['checkout', '--', 'src/config.secret.json'], { cwd: root });

    fs.mkdirSync(path.join(root, 'logs'), { recursive: true });
    execFileSync('git', ['mv', 'src/core/index.ts', 'logs/index.ts'], { cwd: root });
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    execFileSync('git', ['reset', '--hard', 'HEAD'], { cwd: root });

    write('untracked.ts', 'export const untracked = true;');
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    fs.rmSync(path.join(root, 'untracked.ts'));
    write('ignored.ts', 'export const ignored = true;');
    assert.throws(() => assertCleanWorkingTree(root), /working tree is not clean/);
    fs.rmSync(path.join(root, 'ignored.ts'));
    write('node_modules/private-package/index.js', 'excluded dependency file');
    write('logs/generated.js', 'excluded generated file');
    write('src/api-token-credential.json', '{"credential":"excluded"}');
    assert.doesNotThrow(() => assertCleanWorkingTree(root));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('skipped-path metadata has an independent budget from inspected files', () => {
  const { root, write } = fixture();
  try {
    write('assets/a.bin', 'a');
    write('assets/b.bin', 'b');
    const complete = buildRepositoryInventory({ root, maxFiles: 1 });
    assert.equal(complete.files.length, 0);
    assert.equal(complete.skippedEntries.length, 2);
    assert.equal(complete.summary.truncated, false);

    const bounded = buildRepositoryInventory({ root, maxFiles: 1, maxSkippedEntries: 1 });
    assert.equal(bounded.skippedEntries.length, 1);
    assert.equal(bounded.summary.truncated, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CLI infers local source and analyzer revisions from their actual Git checkouts', () => {
  const { root, write } = fixture();
  try {
    write('src/core/index.ts', 'export const ready = true;');
    execFileSync('git', ['init', '-q'], { cwd: root });
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['-c', 'user.name=ODCP Test', '-c', 'user.email=odcp-test@example.invalid', 'commit', '-qm', 'fixture'], { cwd: root });
    const output = execFileSync(process.execPath, [
      fileURLToPath(new URL('./repository-inventory.mjs', import.meta.url)),
      '--root', root,
    ], { encoding: 'utf8' });
    const inventory = JSON.parse(output);
    assert.equal(inventory.revision.binding, 'COMMIT_BOUND');
    assert.match(inventory.revision.checkedOutCommitSha, /^[a-f0-9]{40}$/);
    assert.equal(inventory.revision.sourceCommitSha, inventory.revision.checkedOutCommitSha);
    assert.match(inventory.revision.analyzerRevisionSha, /^[a-f0-9]{40}$/);
    assert.equal(inventory.revision.testedCommitSha, null);

    assert.throws(() => execFileSync(process.execPath, [
      fileURLToPath(new URL('./repository-inventory.mjs', import.meta.url)),
      '--root', root,
    ], {
      encoding: 'utf8',
      env: { ...process.env, ODCP_SOURCE_COMMIT: '' },
    }), (error) => String(error.stderr).includes('ODCP_SOURCE_COMMIT must not be empty when set'));

    assert.throws(() => execFileSync(process.execPath, [
      fileURLToPath(new URL('./repository-inventory.mjs', import.meta.url)),
      '--root', root,
    ], {
      encoding: 'utf8',
      env: { ...process.env, ODCP_SOURCE_COMMIT: 'e'.repeat(40) },
    }), (error) => String(error.stderr).includes('ODCP_SOURCE_COMMIT does not match the checked-out source commit'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
