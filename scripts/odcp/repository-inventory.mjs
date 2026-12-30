import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPOSITORY_INVENTORY_SCHEMA_VERSION = 3;
const ROOTS = ['.'];
const EXTENSIONS = new Set(['.cjs', '.cts', '.js', '.jsx', '.json', '.md', '.mjs', '.mts', '.sql', '.ts', '.tsx', '.yaml', '.yml']);
const SKIP_DIRS = new Set(['.cache', '.git', '.next', '.snowflake', '.temp', '.tmp', '.turbo', '.v0-trash', '.vercel', 'build', 'coverage', 'dist', 'logs', 'node_modules', 'vendor']);
const SENSITIVE = /^(?:\.env(?:\..*)?|.*(?:secret|credential|private[-_.]?key).*\.(?:json|ya?ml|txt|pem|key)|.*\.(?:pem|key|p12|pfx))$/i;
const INTERNAL_DRAFTS = new Set(['12-financials-funding.md', '13-funding-request-calculation.md', '14-investment-and-funding-request.md']);
const INTERNAL_DRAFT_DIRECTORY = 'docs/investor_pitchdeck/investor_content/';
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 50000;
const MAX_SKIPPED_ENTRIES = 100000;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const ZERO_SHA = '0'.repeat(40);
const lexical = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const sorted = (values) => [...new Set(values)].sort(lexical);
const inside = (root, file) => {
  const rel = path.relative(root, file);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
};
const relPath = (value) => value.split(path.sep).join('/');

export function assertCleanWorkingTree(root = process.cwd()) {
  const status = execFileSync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored=matching'], {
    cwd: path.resolve(root), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000,
  });
  const entries = status.split('\0').filter(Boolean);
  const unexpectedEntries = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const code = entry.slice(0, 2);
    const relativePath = entry.slice(3);
    const hasRenameOrCopy = code.includes('R') || code.includes('C');
    if (hasRenameOrCopy) index += 1; // -z emits the original path as a separate field.
    const untrackedOrIgnored = code === '??' || code === '!!';
    const excluded = untrackedOrIgnored && (
      relativePath.split('/').some((segment) => SKIP_DIRS.has(segment)) ||
      SENSITIVE.test(path.basename(relativePath))
    );
    if (!excluded) unexpectedEntries.push({ status: code, path: relativePath });
  }
  if (unexpectedEntries.length) {
    throw new Error('ODCP source or analyzer checkout working tree is not clean; inventory must be generated from exact committed trees');
  }
}

function recordSkipped(state, relativePath, reason, impact = 'IN_SCOPE_UNINSPECTED') {
  if (state.skipped.length >= state.maxSkippedEntries) {
    state.truncated = true;
    return false;
  }
  state.skipped.push({ path: relativePath, reason, impact });
  return true;
}

function category(file) {
  if (file.startsWith('.github/workflows/')) return 'ci-workflow';
  if (file.startsWith('docs/')) return 'documentation';
  if (file.startsWith('database/schema/_legacy/')) return 'database-schema-legacy';
  if (file.startsWith('database/schema/')) return 'database-schema';
  if (file.startsWith('database/migrations/') || file.startsWith('database/drizzle/') ||
      file.startsWith('database/platform-admin/drizzle/') || file.startsWith('drizzle/')) return 'database-migration';
  if (file.startsWith('tests/') || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) return 'test';
  if (/\/route\.[cm]?[jt]sx?$/.test(file) && file.includes('/app/api/')) return 'api-route';
  if (file.startsWith('src/app/actions/')) return 'server-action';
  if (/\/providers?\//.test(file) || /(provider|adapter)\.[cm]?[jt]sx?$/.test(file)) return 'provider-adapter';
  if (/\/repositories?\//.test(file) || /repository\.[cm]?[jt]sx?$/.test(file)) return 'repository';
  if (/\/services?\//.test(file) || /service\.[cm]?[jt]sx?$/.test(file)) return 'service';
  if (file.startsWith('src/app/') || file.startsWith('src/components/')) return 'ui-application';
  if (file.startsWith('src/core/')) return 'platform-core';
  if (file.startsWith('src/features/')) return 'product-feature';
  if (file.startsWith('src/lib/')) return 'shared-library';
  if (file.startsWith('scripts/')) return 'engineering-script';
  return 'source';
}

function declarations(file, source) {
  const result = { routeMethods: [], serverActions: [], backgroundJobs: [], databaseObjects: [] };
  if (file.includes('/app/api/') && /\/route\.[cm]?[jt]sx?$/.test(file)) {
    const found = [];
    for (const method of METHODS) {
      if (new RegExp('export\\s+(?:async\\s+)?function\\s+' + method + '\\b').test(source) ||
          new RegExp('export\\s+(?:const|let|var)\\s+' + method + '\\s*=').test(source)) found.push(method);
    }
    const destructured = source.match(/export\s+(?:const|let|var)\s*\{([^}]+)\}\s*=/s);
    if (destructured) for (const token of destructured[1].split(',')) {
      const name = token.trim().split(/\s*:\s*/).at(-1).split(/\s+as\s+/).at(-1).trim();
      if (METHODS.includes(name)) found.push(name);
    }
    result.routeMethods = sorted(found);
  }
  const useServer = /^\s*(?:\/\*[\s\S]*?\*\/\s*)?["']use server["'];/.test(source);
  if (file.startsWith('src/app/actions/') || useServer) {
    const names = [];
    for (const match of source.matchAll(/export\s+async\s+function\s+([\w$]+)\s*\(/g)) names.push(match[1]);
    for (const match of source.matchAll(/export\s+(?:const|let|var)\s+([\w$]+)\s*=\s*async\b/g)) names.push(match[1]);
    result.serverActions = sorted(names);
  }
  if (/inngest|background|jobs?\//i.test(file) || /\.createFunction\s*\(/.test(source)) {
    result.backgroundJobs = sorted([...source.matchAll(/export\s+(?:const|let|var)\s+([\w$]+)\s*=\s*(?:\w+\.)?createFunction\s*\(/g)].map((m) => m[1]));
  }
  if (file.startsWith('database/schema/')) {
    result.databaseObjects = sorted([...source.matchAll(/\b(?:pgTable|mysqlTable|sqliteTable|pgEnum|mysqlEnum)\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]));
  }
  return result;
}

function scanDirectory(root, directory, state) {
  const absolute = path.resolve(root, directory);
  if (!inside(root, absolute)) throw new Error('Scan path escaped repository root: ' + directory);
  if (!fs.existsSync(absolute)) { state.missingRoots.push(directory); return; }
  const dirStat = fs.lstatSync(absolute);
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    recordSkipped(state, directory, 'NOT_A_DIRECTORY_OR_SYMLINK', 'IN_SCOPE_UNINSPECTED'); return;
  }
  const entries = fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => lexical(a.name, b.name));
  for (const entry of entries) {
    if (state.truncated) return;
    const relative = relPath(path.join(directory, entry.name));
    if (SKIP_DIRS.has(entry.name)) {
      recordSkipped(state, relative, 'EXCLUDED_DIRECTORY', 'OUT_OF_SCOPE');
      continue;
    }
    const target = path.resolve(root, relative);
    if (!inside(root, target)) { recordSkipped(state, relative, 'PATH_OUTSIDE_ROOT', 'IN_SCOPE_UNINSPECTED'); continue; }
    if (entry.isSymbolicLink()) { recordSkipped(state, relative, 'SYMLINK_NOT_FOLLOWED', 'IN_SCOPE_UNINSPECTED'); continue; }
    if (entry.isDirectory()) { scanDirectory(root, relative, state); continue; }
    if (!entry.isFile()) { recordSkipped(state, relative, 'NON_REGULAR_FILE', 'IN_SCOPE_UNINSPECTED'); continue; }
    if (SENSITIVE.test(entry.name)) { recordSkipped(state, relative, 'SENSITIVE_FILE_EXCLUDED', 'OUT_OF_SCOPE'); continue; }
    if (relative.startsWith(INTERNAL_DRAFT_DIRECTORY) && INTERNAL_DRAFTS.has(entry.name)) { recordSkipped(state, relative, 'INTERNAL_ONLY_SOURCE', 'OUT_OF_SCOPE'); continue; }
    if (!EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      recordSkipped(state, relative, 'UNSUPPORTED_EXTENSION', 'IN_SCOPE_UNINSPECTED');
      continue;
    }
    if (state.files.length >= state.maxFiles) { state.truncated = true; return; }
    const stat = fs.statSync(target);
    const inspectedBytes = stat.size <= state.maxFileBytes ? stat.size : 0;
    if (state.totalBytes + inspectedBytes > state.maxTotalBytes) { state.truncated = true; return; }
    state.totalBytes += inspectedBytes;
    const record = { path: relative, category: category(relative), bytes: stat.size, sha256: null, inspection: 'SKIPPED_SIZE_LIMIT', declarations: { routeMethods: [], serverActions: [], backgroundJobs: [], databaseObjects: [] } };
    if (stat.size <= state.maxFileBytes) {
      const bytes = fs.readFileSync(target);
      record.sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
      const source = bytes.includes(0) ? null : bytes.toString('utf8');
      record.inspection = source === null ? 'BINARY_SKIPPED' : 'HASHED_AND_SCANNED';
      if (source !== null) record.declarations = declarations(relative, source);
    }
    state.files.push(record);
  }
}

export function buildRepositoryInventory({ root = process.cwd(), checkedOutCommitSha = process.env.ODCP_CHECKED_OUT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null, sourceCommitSha = process.env.ODCP_SOURCE_COMMIT ?? null, analyzerRevisionSha = process.env.ODCP_ANALYZER_REVISION_SHA ?? null, testedCommitSha = process.env.ODCP_TESTED_COMMIT_SHA ?? null, baseSha = process.env.ODCP_BASE_SHA ?? null, maxFileBytes = MAX_BYTES, maxFiles = MAX_FILES, maxSkippedEntries = MAX_SKIPPED_ENTRIES, maxTotalBytes = MAX_TOTAL_BYTES } = {}) {
  if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1) throw new TypeError('maxFileBytes must be a positive safe integer');
  if (!Number.isSafeInteger(maxFiles) || maxFiles < 1) throw new TypeError('maxFiles must be a positive safe integer');
  if (!Number.isSafeInteger(maxSkippedEntries) || maxSkippedEntries < 1) throw new TypeError('maxSkippedEntries must be a positive safe integer');
  if (!Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1) throw new TypeError('maxTotalBytes must be a positive safe integer');
  const absoluteRoot = path.resolve(root);
  if (!fs.existsSync(absoluteRoot) || !fs.lstatSync(absoluteRoot).isDirectory() || fs.lstatSync(absoluteRoot).isSymbolicLink()) throw new Error('Repository root is not a regular directory: ' + root);
  const state = { files: [], missingRoots: [], skipped: [], truncated: false, maxFileBytes, maxFiles, maxSkippedEntries, maxTotalBytes, totalBytes: 0 };
  for (const directory of ROOTS) scanDirectory(absoluteRoot, directory, state);
  state.files.sort((a, b) => lexical(a.path, b.path));
  const categoryCounts = {};
  const declarationCounts = { routes: 0, serverActions: 0, backgroundJobs: 0, databaseObjects: 0 };
  for (const file of state.files) {
    categoryCounts[file.category] = (categoryCounts[file.category] ?? 0) + 1;
    if (file.declarations.routeMethods.length) declarationCounts.routes += 1;
    declarationCounts.serverActions += file.declarations.serverActions.length;
    declarationCounts.backgroundJobs += file.declarations.backgroundJobs.length;
    declarationCounts.databaseObjects += file.declarations.databaseObjects.length;
  }
  const validSha = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value) && value.toLowerCase() !== ZERO_SHA;
  return {
    schemaVersion: REPOSITORY_INVENTORY_SCHEMA_VERSION,
    repositoryRoot: '.',
    revision: {
      checkedOutCommitSha: validSha(checkedOutCommitSha) ? checkedOutCommitSha.toLowerCase() : null,
      sourceCommitSha: validSha(sourceCommitSha) ? sourceCommitSha.toLowerCase() : null,
      analyzerRevisionSha: validSha(analyzerRevisionSha) ? analyzerRevisionSha.toLowerCase() : null,
      testedCommitSha: validSha(testedCommitSha) ? testedCommitSha.toLowerCase() : null,
      baseSha: validSha(baseSha) ? baseSha.toLowerCase() : null,
      binding: validSha(checkedOutCommitSha) && validSha(sourceCommitSha) &&
        checkedOutCommitSha.toLowerCase() === sourceCommitSha.toLowerCase() && validSha(analyzerRevisionSha)
        ? 'COMMIT_BOUND' : 'UNBOUND',
      ref: process.env.ODCP_SOURCE_REF || process.env.GITHUB_REF || null,
    },
    scope: { roots: [...ROOTS], excludedDirectoryNames: [...SKIP_DIRS].sort(), sensitiveFileNamesExcluded: true, fileContentIncluded: false, staticAnalysisOnly: true },
    summary: { fileCount: state.files.length, categoryCounts, declarationCounts, missingRoots: sorted(state.missingRoots), skippedEntryCount: state.skipped.length, truncated: state.truncated, totalBytes: state.totalBytes, limits: { maxFileBytes, maxFiles, maxTotalBytes } },
    files: state.files,
    skippedEntries: state.skipped.sort((a, b) => lexical(a.path, b.path)),
  };
}

function argumentsOf(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key !== '--output' && key !== '--root') throw new Error('Unknown argument: ' + key);
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(key + ' requires a value');
    options[key.slice(2)] = value; i += 1;
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = argumentsOf(process.argv.slice(2));
    const inventoryRoot = path.resolve(options.root ?? process.cwd());
    const actualCheckoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: inventoryRoot, encoding: 'utf8' }).trim().toLowerCase();
    assertCleanWorkingTree(inventoryRoot);
    const declaredCheckoutSha = process.env.ODCP_CHECKED_OUT_COMMIT_SHA || actualCheckoutSha;
    if (actualCheckoutSha !== declaredCheckoutSha.toLowerCase()) {
      throw new Error('ODCP source snapshot checkout does not match the declared checked-out commit');
    }
    const rawSourceSha = process.env.ODCP_SOURCE_COMMIT;
    if (rawSourceSha === '') throw new Error('ODCP_SOURCE_COMMIT must not be empty when set');
    const declaredSourceSha = (rawSourceSha ?? actualCheckoutSha).toLowerCase();
    if (!/^[a-f0-9]{40}$/.test(declaredSourceSha) || declaredSourceSha === ZERO_SHA) {
      throw new Error('ODCP_SOURCE_COMMIT must be a non-zero full commit SHA');
    }
    if (declaredSourceSha !== actualCheckoutSha) {
      throw new Error('ODCP_SOURCE_COMMIT does not match the checked-out source commit');
    }
    const analyzerRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    assertCleanWorkingTree(analyzerRoot);
    const actualAnalyzerSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: analyzerRoot, encoding: 'utf8' }).trim().toLowerCase();
    const declaredAnalyzerSha = process.env.ODCP_ANALYZER_REVISION_SHA || actualAnalyzerSha;
    if (actualAnalyzerSha !== declaredAnalyzerSha.toLowerCase()) {
      throw new Error('ODCP analyzer checkout does not match the declared analyzer revision');
    }
    const inventory = buildRepositoryInventory({
      root: inventoryRoot,
      checkedOutCommitSha: actualCheckoutSha,
      sourceCommitSha: declaredSourceSha,
      analyzerRevisionSha: declaredAnalyzerSha,
    });
    if (inventory.revision.binding !== 'COMMIT_BOUND') throw new Error('ODCP inventory revision binding is incomplete');
    const output = JSON.stringify(inventory, null, 2) + '\n';
    if (options.output) {
      const destination = path.resolve(options.output);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, output, { encoding: 'utf8', flag: 'w' });
    } else process.stdout.write(output);
    if (inventory.summary.truncated) process.exitCode = 2;
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  }
}
