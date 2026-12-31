import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildRepositoryInventory } from './repository-inventory.mjs';
import { buildRepositoryUnderstanding, changedPathsFromGit } from './repository-understanding.mjs';

const HEAD = 'a'.repeat(40);

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oxenn-odcp-understanding-'));
  const write = (relativePath, content) => {
    const destination = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content);
  };
  write('package.json', JSON.stringify({
    name: 'fixture',
    dependencies: { react: '^19.0.0' },
    devDependencies: { typescript: '^5.0.0' },
  }));
  write('tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      allowJs: true,
      baseUrl: '.',
      paths: { '@/*': ['./src/*'] },
    },
  }));
  write('pnpm-lock.yaml', 'lockfileVersion: \'9.0\'\n');
  return { root, write };
}

function analyze(root, changedFiles = ['src/domain/core.ts'], overrides = {}) {
  const inventory = buildRepositoryInventory({
    root,
    checkedOutCommitSha: HEAD,
    sourceCommitSha: HEAD,
    analyzerRevisionSha: 'c'.repeat(40),
  });
  return buildRepositoryUnderstanding({
    root,
    inventory,
    expectedHeadSha: HEAD,
    changedFiles,
    ...overrides,
  });
}

test('keeps the versioned report schema aligned with emitted resolution and impact states', () => {
  const schemaFiles = [
    '../../docs/architecture/ODCP_REPOSITORY_UNDERSTANDING.schema.json',
    '../../docs/architecture/ODCP_REPOSITORY_INVENTORY.schema.json',
    '../../docs/architecture/ODCP_RECONCILIATION.schema.json',
  ];
  const schemas = schemaFiles.map((file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8')));
  for (const schema of schemas) {
    assert.equal(Object.hasOwn(schema, 'schemaVersion'), false, 'schemaVersion must not be a non-standard root keyword');
  }
  assert.deepEqual(
    schemas.map((schema) => schema.properties.schemaVersion.const),
    [2, 3, 3],
    'each report schema must retain its own independently versioned payload contract',
  );
  const inventorySchema = schemas[1];
  assert.equal(inventorySchema.$id, 'urn:oxenn:odcp:repository-inventory:3');
  assert.ok(inventorySchema.properties.skippedEntries.items.required.includes('impact'));
  assert.deepEqual(inventorySchema.properties.skippedEntries.items.properties.impact.enum, [
    'OUT_OF_SCOPE',
    'IN_SCOPE_UNINSPECTED',
  ]);
  const schema = schemas[0];
  assert.equal(schema.$id, 'urn:oxenn:odcp:repository-understanding:2');
  const resolutions = schema.properties.edges.items.properties.resolution.enum;
  assert.ok(resolutions.includes('STATIC_ASSET'));
  assert.ok(resolutions.includes('UNRESOLVED_LOCAL'));
  assert.ok(schema.properties.impact.properties.scope.enum.includes('NO_CHANGED_FILES'));
});

test('builds a TypeScript AST module graph and resolves relative and tsconfig alias imports', () => {
  const { root, write } = fixture();
  try {
    write('src/domain/core.ts', 'export const core = () => "private-source-must-not-leak";');
    write('src/domain/service.ts', 'import { core } from "./core"; export const service = () => core();');
    write('src/app/route.ts', 'import { service } from "@/domain/service"; export const route = () => service();');
    const report = analyze(root);
    assert.equal(report.analysis.status, 'COMPLETE');
    assert.ok(report.edges.some((edge) => edge.from === 'src/domain/service.ts' &&
      edge.to === 'src/domain/core.ts' && edge.resolution === 'LOCAL'));
    assert.ok(report.edges.some((edge) => edge.from === 'src/app/route.ts' &&
      edge.to === 'src/domain/service.ts' && edge.resolution === 'LOCAL'));
    assert.equal(JSON.stringify(report).includes('private-source-must-not-leak'), false);
    assert.equal(report.source.authority, 'COMMIT_BOUND_STATIC_TYPESCRIPT_AST_IMPORT_GRAPH');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('computes direct and transitive reverse dependency impact for changed source files', () => {
  const { root, write } = fixture();
  try {
    write('src/domain/core.ts', 'export const core = 1;');
    write('src/domain/service.ts', 'import { core } from "./core"; export const service = core;');
    write('src/app/page.tsx', 'import { service } from "../domain/service"; export default function Page() { return <div>{service}</div>; }');
    const report = analyze(root, ['src/domain/core.ts']);
    assert.deepEqual(report.impact.directDependents.map((item) => item.path), ['src/domain/service.ts']);
    assert.deepEqual(report.impact.transitiveDependents.map((item) => item.path), ['src/app/page.tsx']);
    assert.equal(report.impact.scope, 'CHANGED_SOURCE_AND_REVERSE_DEPENDENCIES');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('classifies Node built-ins and records declared but unresolved external packages separately', () => {
  const { root, write } = fixture();
  try {
    write('src/app/runtime.ts', 'import fs from "node:fs"; import React from "react"; export { fs, React };');
    const report = analyze(root, []);
    assert.ok(report.edges.some((edge) => edge.specifier === 'node:fs' && edge.resolution === 'NODE_BUILTIN'));
    assert.ok(report.edges.some((edge) => edge.specifier === 'react' &&
      edge.resolution === 'UNRESOLVED_EXTERNAL' && edge.dependencyDeclaration === 'production'));
    assert.equal(report.analysis.status, 'PARTIAL');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('classifies framework-managed CSS and asset imports separately from unresolved modules', () => {
  const { root, write } = fixture();
  try {
    write('src/app/globals.css', 'body { margin: 0; }');
    write('src/app/layout.tsx', 'import "./globals.css"; export const layout = true;');
    const report = analyze(root, []);
    assert.ok(report.edges.some((edge) => edge.specifier === './globals.css' &&
      edge.resolution === 'STATIC_ASSET'));
    assert.equal(report.analysis.unresolvedLocalCount, 0);
    assert.equal(report.analysis.status, 'COMPLETE');
    assert.equal(report.impact.scope, 'NO_CHANGED_FILES');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves installed node_modules packages as external dependencies, not local source nodes', () => {
  const { root, write } = fixture();
  try {
    write('node_modules/react/package.json', JSON.stringify({
      name: 'react',
      version: '19.0.0',
      types: 'index.d.ts',
    }));
    write('node_modules/react/index.d.ts', 'export declare function createElement(): unknown;');
    write('src/app/view.ts', 'import { createElement } from "react"; export const view = createElement;');
    const report = analyze(root, []);
    const edge = report.edges.find((item) => item.specifier === 'react');
    assert.equal(edge.resolution, 'EXTERNAL_PACKAGE');
    assert.equal(edge.packageName, 'react');
    assert.equal(edge.packageVersion, '19.0.0');
    assert.equal(edge.dependencyDeclaration, 'production');
    assert.equal(report.packages[0].name, 'react');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reports unresolved local imports without converting them into a confirmed defect', () => {
  const { root, write } = fixture();
  try {
    write('src/app/broken-reference.ts', 'import value from "./missing"; export default value;');
    const report = analyze(root, []);
    assert.equal(report.analysis.unresolvedLocalCount, 1);
    assert.equal(report.findings[0].code, 'UNRESOLVED_LOCAL_IMPORTS');
    assert.equal(report.analysis.status, 'PARTIAL');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('records literal and non-literal dynamic imports as distinct evidence', () => {
  const { root, write } = fixture();
  try {
    write('src/app/lazy.ts', [
      'export const literal = () => import("./target");',
      'export const attributed = () => import("./target", { with: { type: "json" } });',
      'export const computed = (name: string) => import(name);'
    ].join('\n'));
    write('src/app/target.ts', 'export const target = true;');
    const report = analyze(root, []);
    assert.equal(report.edges.filter((edge) => edge.kind === 'dynamic-import' &&
      edge.to === 'src/app/target.ts' && edge.resolution === 'LOCAL').length, 2);
    assert.ok(report.edges.some((edge) => edge.kind === 'dynamic-import-nonliteral' &&
      edge.resolution === 'NON_LITERAL'));
    assert.equal(report.analysis.nonLiteralLoadCount, 1);
    assert.equal(report.analysis.status, 'PARTIAL');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fails closed when the inventory is not bound to the requested source commit', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const ready = true;');
    const inventory = buildRepositoryInventory({
      root,
      checkedOutCommitSha: HEAD,
      sourceCommitSha: 'b'.repeat(40),
    });
    assert.throws(() => buildRepositoryUnderstanding({
      root, inventory, expectedHeadSha: HEAD, changedFiles: [],
    }), /not bound to the expected source commit/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('refuses to parse source content that no longer matches the inventory hash', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const snapshot = "before";');
    const inventory = buildRepositoryInventory({
      root,
      checkedOutCommitSha: HEAD,
      sourceCommitSha: HEAD,
    analyzerRevisionSha: 'c'.repeat(40),
    });
    write('src/app/index.ts', 'export const snapshot = "after";');
    const report = buildRepositoryUnderstanding({
      root, inventory, expectedHeadSha: HEAD, changedFiles: [],
    });
    assert.equal(report.analysis.status, 'INCOMPLETE');
    assert.equal(report.analysis.sourceFileCount, 0);
    assert.ok(report.diagnostics.readFailures.some((item) =>
      item.path === 'src/app/index.ts' && item.reason === 'SOURCE_HASH_MISMATCH'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects unsafe and duplicate inventory paths before graph construction', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const ready = true;');
    const inventory = buildRepositoryInventory({
      root,
      checkedOutCommitSha: HEAD,
      sourceCommitSha: HEAD,
    analyzerRevisionSha: 'c'.repeat(40),
    });
    const unsafe = structuredClone(inventory);
    unsafe.files[0].path = '../outside.ts';
    assert.throws(() => buildRepositoryUnderstanding({
      root, inventory: unsafe, expectedHeadSha: HEAD, changedFiles: [],
    }), /Repository inventory is invalid/);
    const duplicate = structuredClone(inventory);
    duplicate.files.push({ ...duplicate.files[0] });
    duplicate.summary.fileCount += 1;
    assert.throws(() => buildRepositoryUnderstanding({
      root, inventory: duplicate, expectedHeadSha: HEAD, changedFiles: [],
    }), /Repository inventory is invalid/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('marks source-node limit exhaustion as incomplete and explicit', () => {
  const { root, write } = fixture();
  try {
    write('src/app/a.ts', 'export const a = 1;');
    write('src/app/b.ts', 'export const b = 2;');
    const report = analyze(root, [], { maxSourceFiles: 1 });
    assert.equal(report.analysis.status, 'INCOMPLETE');
    assert.equal(report.analysis.truncated, true);
    assert.ok(report.findings.some((finding) => finding.code === 'ANALYSIS_LIMIT_REACHED'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('keeps project-wide configuration changes distinct from source dependency impact', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const ready = true;');
    const report = analyze(root, ['package.json']);
    assert.deepEqual(report.impact.globalConfigurationChanges, ['package.json']);
    assert.equal(report.impact.scope, 'PROJECT_CONFIGURATION_CHANGE');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('marks non-literal change evidence as partial instead of assuming no changes', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const ready = true;');
    const report = buildRepositoryUnderstanding({
      root,
      inventory: buildRepositoryInventory({ root, checkedOutCommitSha: HEAD, sourceCommitSha: HEAD, analyzerRevisionSha: 'c'.repeat(40) }),
      expectedHeadSha: HEAD,
    });
    assert.equal(report.impact.changeEvidence, 'BASE_OR_HEAD_NOT_PROVIDED');
    assert.equal(report.analysis.status, 'PARTIAL');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects project configuration that differs from the commit-bound inventory', () => {
  const { root, write } = fixture();
  try {
    write('src/app/index.ts', 'export const ready = true;');
    const inventory = buildRepositoryInventory({
      root, checkedOutCommitSha: HEAD, sourceCommitSha: HEAD, analyzerRevisionSha: 'c'.repeat(40),
    });
    write('package.json', JSON.stringify({ name: 'tampered-fixture', dependencies: {} }));
    write('tsconfig.json', JSON.stringify({ compilerOptions: { strict: false } }));
    write('pnpm-lock.yaml', 'lockfileVersion: \'9.0\'\nimporters: {}\n');
    const report = buildRepositoryUnderstanding({ root, inventory, expectedHeadSha: HEAD, changedFiles: [] });
    assert.equal(report.analysis.status, 'INCOMPLETE');
    assert.ok(report.findings.some((finding) =>
      finding.code === 'PROJECT_CONFIG_SNAPSHOT_MISMATCH' && finding.count === 3));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('parses NUL-delimited Git changes without corrupting unusual file names', () => {
  const { root, write } = fixture();
  try {
    write('baseline.ts', 'export const baseline = true;');
    execFileSync('git', ['init', '-q'], { cwd: root });
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['-c', 'user.name=ODCP Test', '-c', 'user.email=odcp-test@example.invalid', 'commit', '-qm', 'baseline'], { cwd: root });
    const baseSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

    const unusualPaths = ['space name.ts', 'quote"name.ts', 'line\nbreak.ts', 'tab\tname.ts', 'فارسی.ts'];
    for (const relativePath of unusualPaths) write(relativePath, 'export const value = true;');
    execFileSync('git', ['add', '--all'], { cwd: root });
    execFileSync('git', ['-c', 'user.name=ODCP Test', '-c', 'user.email=odcp-test@example.invalid', 'commit', '-qm', 'unusual paths'], { cwd: root });
    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

    const result = changedPathsFromGit(root, baseSha, headSha);
    assert.equal(result.state, 'BOUND_TO_BASE_AND_HEAD');
    for (const relativePath of unusualPaths) assert.ok(result.paths.includes(relativePath), JSON.stringify(relativePath));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
