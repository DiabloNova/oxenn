#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = process.cwd();
const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);
const TEST_PATTERN = /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/i;
const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'coverage', 'dist', 'build', '.turbo']);

export function classifyPath(filePath) {
  const p = filePath.replaceAll('\\', '/');
  if (/^src\/app\/api\/.*\/route\.(?:ts|tsx)$/.test(p)) return 'API route';
  if (/^src\/app\/actions\/.*\.(?:ts|tsx)$/.test(p)) return 'Server Action';
  if (/^src\/core\/database\//.test(p)) return 'Database access / tenant context';
  if (/^src\/(?:core\/(?:auth|security)|services\/auth|features\/[^/]+\/.*(?:auth|authorization|permission|security)|.*\/auth\/)/.test(p)) return 'Authentication / authorization';
  if (/^database\/platform-admin\/(?:schema|drizzle)\//.test(p)) return 'Database schema / migration';
  if (/^(?:database\/schema\/|database\/drizzle\/)/.test(p)) return 'Database schema / migration';
  if (/^src\/.*(?:\/repositories?\/|\/infrastructure\/persistence\/)/.test(p)) return 'Repository / persistence';
  if (/(?:provider|crawler|acquisition)/i.test(p) && /^src\//.test(p)) return 'Provider / acquisition';
  if (/(?:entitlement|billing|quota|subscription)/i.test(p) && /^src\//.test(p)) return 'Commercial access / quota';
  if (/^src\//.test(p) && /(?:inngest|job|worker)/i.test(p)) return 'Background processing';
  if (/^(?:tests?\/|.*\/__tests__\/)/.test(p) || TEST_PATTERN.test(p)) return 'Test';
  if (/^\.github\//.test(p)) return 'CI / automation';
  if (/^(?:docs|README|CHANGELOG)(?:\/|\.|$)/i.test(p)) return 'Documentation';
  if (/^src\//.test(p)) return 'Application source';
  return 'Other';
}

export function parseRouteMethods(source) {
  const methods = new Set();
  const directPatterns = [
    /\bexport\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b/g,
    /\bexport\s+(?:const|let|var)\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s*(?::[^=]+)?=/g,
  ];

  for (const pattern of directPatterns) {
    for (const match of source.matchAll(pattern)) {
      if (HTTP_METHODS.has(match[1])) methods.add(match[1]);
    }
  }

  // Next.js route modules may export the methods returned by an adapter:
  // export const { GET, POST, PUT } = serve(...).
  const destructuredExports = /\bexport\s+(?:const|let|var)\s+\{([^}]+)\}\s*(?::[^=]+)?=/g;
  for (const match of source.matchAll(destructuredExports)) {
    for (const binding of match[1].split(',')) {
      const parts = binding.trim().split(':').map((part) => part.trim());
      const exportedName = parts.at(-1);
      if (HTTP_METHODS.has(exportedName)) methods.add(exportedName);
    }
  }

  // Also recognize explicit named exports, including aliases:
  // export { GET, POST as PATCH }.
  const namedExports = /\bexport\s*\{([^}]+)\}/g;
  for (const match of source.matchAll(namedExports)) {
    for (const specifier of match[1].split(',')) {
      const parts = specifier.trim().split(/\s+as\s+/);
      const exportedName = (parts.at(-1) || '').trim();
      if (HTTP_METHODS.has(exportedName)) methods.add(exportedName);
    }
  }

  return [...methods].sort();
}

export function parseServerActions(source) {
  const firstStatements = source.replace(/^\uFEFF/, '').trimStart();
  if (!/^(?:['"]use server['"])(?:\s*;|\s|$)/.test(firstStatements)) return [];
  const names = new Set();
  const patterns = [
    /\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g,
    /\bexport\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g,
  ];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) names.add(match[1]);
  return [...names].sort();
}

export function parseSchemaTables(source) {
  const names = new Set();
  const pattern = /\bpgTable\s*\(\s*(['"`])([^'"`]+)\1/g;
  for (const match of source.matchAll(pattern)) names.add(match[2]);
  return [...names].sort();
}

function walkFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

function relative(file, root = DEFAULT_ROOT) {
  return path.relative(root, file).split(path.sep).join('/');
}

function readText(file) {
  try { return fs.readFileSync(file, 'utf8'); }
  catch { return ''; }
}

function gitDiff(base, head, root = DEFAULT_ROOT) {
  if (!base || !head || base === head) return [];
  try {
    const raw = execFileSync('git', ['diff', '--name-status', `${base}...${head}`], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });
    return raw.split(/\r?\n/).filter(Boolean).map((line) => {
      const [status, first, second] = line.split('\t');
      if (status.startsWith('R') || status.startsWith('C')) return { status, path: second || first, previousPath: first };
      return { status, path: first };
    });
  } catch (error) {
    return [{ status: 'DIFF_UNAVAILABLE', path: '(git diff unavailable)', detail: String(error.message || error) }];
  }
}

function testCandidates(sourcePath, testPaths) {
  const p = sourcePath.replaceAll('\\', '/');
  let needles = [];
  if (p.startsWith('src/features/')) {
    const feature = p.split('/')[2];
    needles = [`tests/features/${feature}/`, `tests/services/${feature}/`, `tests/${feature}/`];
  } else if (p.startsWith('src/services/')) {
    const service = p.split('/')[2]?.replace(/\.[^.]+$/, '');
    needles = [`tests/services/${service}`, `tests/${service}`];
  } else if (p.startsWith('src/app/actions/')) {
    const base = path.basename(p).replace(/\.[^.]+$/, '').toLowerCase();
    needles = [`tests/actions/${base}`, `tests/unit/app/actions/${base}`, `tests/${base}`];
  } else if (p.startsWith('src/app/api/')) {
    const tokens = p.split('/').slice(3, -1).filter((part) => part.length > 2 && !part.startsWith('['));
    needles = tokens.map((token) => token.toLowerCase());
  } else if (p.startsWith('database/platform-admin/')) {
    // Platform Admin has a separate database boundary. Never match Workspace
    // database tests as evidence for Platform Admin schema or migrations.
    needles = [
      'tests/db/platform-admin/',
      'tests/database/platform-admin/',
      'tests/unit/database/platform-admin/',
      // This existing ownership-registry test reads the Platform Admin schema
      // and verifies complete, non-stale table ownership coverage.
      ...(p === 'database/platform-admin/schema/index.ts'
        ? ['tests/unit/core/tenant-context/table-ownership-registry.test.ts']
        : []),
    ];
  } else if (p.startsWith('database/') || p.startsWith('src/core/database/')) {
    needles = ['tests/db/', 'tests/database/', 'tests/unit/database/'];
  }
  if (needles.length === 0) return [];
  const isWorkspaceDatabaseSource =
    p.startsWith('database/schema/') || p.startsWith('database/drizzle/') || p.startsWith('src/core/database/');
  return testPaths.filter((testPath) => {
    const normalizedTestPath = testPath.toLowerCase();
    if (isWorkspaceDatabaseSource && /(^|\/)platform-admin\//.test(normalizedTestPath)) return false;
    return needles.some((needle) => normalizedTestPath.includes(needle));
  }).slice(0, 20);
}

function isCriticalCategory(category) {
  return new Set([
    'API route', 'Server Action', 'Authentication / authorization',
    'Database schema / migration', 'Database access / tenant context', 'Repository / persistence', 'Provider / acquisition',
    'Commercial access / quota', 'Background processing',
  ]).has(category);
}

export function buildReport({ files, productSpec, changes = [], baseSha = null, headSha = null, prHeadSha = null, analyzerRevisionSha = null, root = DEFAULT_ROOT, checks = {}, sourceContents = {} }) {
  const apiRoutes = [];
  const serverActions = [];
  const backgroundJobs = [];
  const schemaTables = [];
  const testFiles = files.filter((file) => TEST_PATTERN.test(file));

  for (const file of files) {
    const source = Object.hasOwn(sourceContents, file) ? sourceContents[file] : readText(path.resolve(root, file));
    if (/^src\/app\/api\/.*\/route\.(?:ts|tsx)$/.test(file)) {
      apiRoutes.push({ path: file, methods: parseRouteMethods(source) });
    }
    if (/^src\/app\/actions\/.*\.(?:ts|tsx)$/.test(file)) {
      const actions = parseServerActions(source);
      if (actions.length) serverActions.push({ path: file, actions });
    }
    if (/^src\//.test(file) && /\.createFunction\s*\(/.test(source)) {
      backgroundJobs.push({ path: file, declaration: 'Inngest createFunction call detected' });
    }
    if (/^database\/schema\/.*\.ts$/.test(file)) {
      for (const table of parseSchemaTables(source)) schemaTables.push({ path: file, table });
    }
  }

  const normalizedChanges = changes.map((change) => {
    const category = classifyPath(change.path);
    const candidates = testCandidates(change.path, testFiles);
    const critical = isCriticalCategory(category);
    return {
      ...change,
      category,
      testCandidates: candidates,
      reviewSignal: critical && candidates.length === 0 ? 'REVIEW_REQUIRED_NO_HEURISTIC_TEST_MATCH' : 'NO_AUTOMATIC_BLOCK',
    };
  });
  const acceptanceCriteria = [...productSpec.matchAll(/\|\s*(FR-\d{2})\s*\|/g)].map((match) => match[1]);

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    commit: {
      base: baseSha,
      head: headSha,
      pullRequestHead: prHeadSha || headSha,
      testedCommitSha: headSha,
      analyzerRevisionSha,
    },
    checks: {
      buildAndTest: checks.buildAndTest || 'NOT_REPORTED',
      unitTests: checks.unitTests || 'NOT_REPORTED',
      isolationSuite: checks.isolationSuite || 'NOT_REPORTED',
    },
    productContract: {
      source: 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md',
      acceptanceCriteria,
      implementationTraceability: 'NOT_AUTOMATICALLY_ESTABLISHED',
    },
    inventory: {
      apiRoutes: apiRoutes.sort((a, b) => a.path.localeCompare(b.path)),
      serverActions: serverActions.sort((a, b) => a.path.localeCompare(b.path)),
      backgroundJobs: backgroundJobs.sort((a, b) => a.path.localeCompare(b.path)),
      schemaTables: schemaTables.sort((a, b) => `${a.table}:${a.path}`.localeCompare(`${b.table}:${b.path}`)),
      testFiles: [...testFiles].sort(),
    },
    changes: {
      files: normalizedChanges,
      reviewRequired: normalizedChanges.filter((change) => change.reviewSignal === 'REVIEW_REQUIRED_NO_HEURISTIC_TEST_MATCH').map((change) => change.path),
    },
    readiness: {
      repositoryImplementation: 'INVENTORY_ONLY',
      testVerification: 'SEE_CI_CHECK_RESULTS',
      runtime: 'UNKNOWN',
      productionLive: 'UNKNOWN',
      note: 'Routes, actions, schema declarations, fixtures, and test-file presence do not prove an end-to-end capability or production readiness. Test candidates are heuristic and are not proof that a test exercises the changed behavior.',
    },
  };
}

export function renderMarkdown(report) {
  const lines = [
    '# OXENN Product Readiness Evidence Report',
    '',
    `- Product Readiness tested revision: \`${report.commit.testedCommitSha || report.commit.head || 'unknown'}\``,
    `- Base: \`${report.commit.base || 'not supplied'}\``,
    `- PR head used for changed-file comparison: \`${report.commit.pullRequestHead || report.commit.head || 'unknown'}\``,
    `- Product Readiness analyzer revision: \`${report.commit.analyzerRevisionSha || 'not supplied'}\``,
    `- Generated: ${report.generatedAt}`,
    '- Interpretation: repository inventory and CI evidence only; not a launch-readiness decision.',
    '',
    '## CI evidence',
    '',
    '| Check | Result |',
    '|---|---|',
    `| Build and Test | ${report.checks.buildAndTest} |`,
    `| Unit Tests | ${report.checks.unitTests} |`,
    `| PostgreSQL Isolation Suite | ${report.checks.isolationSuite} |`,
    '',
    '## Repository inventory',
    '',
    `- API route files: ${report.inventory.apiRoutes.length}`,
    `- Server Action modules with exported server actions: ${report.inventory.serverActions.length}`,
    `- Inngest job declaration files detected: ${report.inventory.backgroundJobs.length}`,
    `- Literal PostgreSQL table declarations detected: ${report.inventory.schemaTables.length}`,
    `- Test files discovered: ${report.inventory.testFiles.length}`,
    `- Product acceptance criteria: ${report.productContract.acceptanceCriteria.length}`,
    '',
    '## Changed files',
    '',
  ];
  if (report.changes.files.length === 0) lines.push('_No changed-file diff was available for this run._', '');
  else {
    lines.push('| Status | Category | Path | Test candidates | Review signal |', '|---|---|---|---:|---|');
    for (const change of report.changes.files) {
      lines.push(`| ${change.status} | ${change.category} | \`${change.path}\` | ${change.testCandidates.length} | ${change.reviewSignal} |`);
    }
    lines.push('');
  }
  lines.push(
    '## Readiness boundaries',
    '',
    '- Repository implementation: `INVENTORY_ONLY`.',
    '- Runtime verification: `UNKNOWN` unless separately established by controlled runtime evidence.',
    '- Production-live status: `UNKNOWN` unless directly verified against the intended production-connected path.',
    '- A test-file name match is only a navigation hint; it does not prove that the test covers the changed behavior.',
    '- Missing heuristic test matches are surfaced for review but do not automatically fail the PR in this initial rollout.',
    '',
    'The canonical product requirements remain in the Product Specification. This generated report is a per-run CI artifact and is not committed back to the repository.',
    '',
  );
  return lines.join('\n');
}

export function generateReport({ env = process.env } = {}) {
  const root = path.resolve(env.PRODUCT_READINESS_ROOT || DEFAULT_ROOT);
  const sourceFiles = walkFiles(path.join(root, 'src')).map((file) => relative(file, root));
  const schemaFiles = walkFiles(path.join(root, 'database/schema')).map((file) => relative(file, root));
  const testFiles = walkFiles(path.join(root, 'tests')).map((file) => relative(file, root));
  const allFiles = [...new Set([...sourceFiles, ...schemaFiles, ...testFiles])].sort();
  const productSpecPath = path.join(root, 'docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md');
  if (!fs.existsSync(productSpecPath)) throw new Error('Canonical product specification is missing: docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md');
  // Product Readiness analyzes the exact tested tree using a trusted analyzer
  // checkout. Changed paths are compared against the contributor's PR head.
  const checkedOutSha = env.CHECKED_OUT_SHA || env.GITHUB_SHA || env.HEAD_SHA || null;
  const prHeadSha = env.PR_HEAD_SHA || checkedOutSha;
  const changes = gitDiff(env.BASE_SHA, prHeadSha, root);
  const report = buildReport({
    files: allFiles,
    productSpec: readText(productSpecPath),
    changes,
    baseSha: env.BASE_SHA || null,
    headSha: checkedOutSha,
    prHeadSha,
    analyzerRevisionSha: env.ANALYZER_REVISION_SHA || null,
    root,
    checks: {
      buildAndTest: env.BUILD_AND_TEST_RESULT,
      unitTests: env.UNIT_TESTS_RESULT,
      isolationSuite: env.ISOLATION_SUITE_RESULT,
    },
  });
  const outputDir = path.resolve(env.PRODUCT_READINESS_OUTPUT_DIR || path.join(os.tmpdir(), 'oxenn-product-readiness'));
  fs.mkdirSync(outputDir, { recursive: true });
  const jsonPath = path.join(outputDir, 'product-readiness-report.json');
  const markdownPath = path.join(outputDir, 'product-readiness-report.md');
  const markdown = renderMarkdown(report);
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(markdownPath, markdown);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  console.log(`Product readiness evidence report written to ${outputDir}`);
  return { report, outputDir, jsonPath, markdownPath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { generateReport(); }
  catch (error) {
    console.error('[Product readiness evidence report] FAILED');
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  }
}
