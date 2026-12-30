import { builtinModules } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const REPOSITORY_UNDERSTANDING_SCHEMA_VERSION = 2;
const SHA_PATTERN = /^[a-f0-9]{40}$/i;
const HASH_PATTERN = /^[a-f0-9]{64}$/i;
const CODE_EXTENSIONS = new Set(['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx', '.mts', '.cts']);
const STATIC_ASSET_EXTENSIONS = new Set(['.avif', '.css', '.gif', '.ico', '.jpeg', '.jpg', '.less', '.mp3', '.mp4', '.otf', '.png', '.sass', '.scss', '.svg', '.ttf', '.webp', '.woff', '.woff2']);
const MAX_SOURCE_FILES = 20000;
const MAX_EDGES = 200000;
const MAX_FINDINGS = 10000;
const BUILTINS = new Set(builtinModules.flatMap((name) => [name, 'node:' + name]));
const lexical = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (values) => [...new Set(values)].sort(lexical);
const posix = (value) => value.split(path.sep).join('/');
const inside = (root, file) => {
  const relative = path.relative(root, file);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
};
const sourceExtension = (file) => CODE_EXTENSIONS.has(path.extname(file).toLowerCase());
const safeRepositoryPath = (value) => typeof value === 'string' && value.length > 0 &&
  !value.startsWith('/') && !value.includes('\\') &&
  value.split('/').every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');

function diagnosticText(diagnostic) {
  return ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
}

function loadProjectConfiguration(root) {
  const configPath = path.join(root, 'tsconfig.json');
  if (!fs.existsSync(configPath)) {
    return {
      options: { allowJs: true, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX },
      diagnostics: [{ code: 'TSConfigMissing', message: 'tsconfig.json was not found; fallback resolution settings are in use' }],
      sha256: null,
    };
  }
  const bytes = fs.readFileSync(configPath);
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) {
    return {
      options: {},
      diagnostics: [{ code: String(config.error.code), message: diagnosticText(config.error) }],
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    };
  }
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root, undefined, configPath);
  return {
    options: parsed.options,
    diagnostics: parsed.errors.map((item) => ({ code: String(item.code), message: diagnosticText(item) })),
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
}

function declaredDependencies(root) {
  const manifestPath = path.join(root, 'package.json');
  if (!fs.existsSync(manifestPath)) return { dependencies: new Map(), sha256: null, diagnostics: ['package.json was not found'] };
  const bytes = fs.readFileSync(manifestPath);
  try {
    const manifest = JSON.parse(bytes.toString('utf8'));
    const dependencies = new Map();
    for (const [field, type] of [
      ['dependencies', 'production'],
      ['devDependencies', 'development'],
      ['optionalDependencies', 'optional'],
      ['peerDependencies', 'peer'],
    ]) {
      for (const [name, version] of Object.entries(manifest[field] || {})) {
        if (!dependencies.has(name)) dependencies.set(name, { name, version: String(version), declaration: type });
      }
    }
    return { dependencies, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), diagnostics: [] };
  } catch {
    return {
      dependencies: new Map(),
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      diagnostics: ['package.json is not valid JSON'],
    };
  }
}

function packageNameFromSpecifier(specifier) {
  const value = specifier.replace(/^node:/, '');
  if (value.startsWith('@')) return value.split('/').slice(0, 2).join('/');
  return value.split('/')[0];
}

function packageMetadata(resolvedPath) {
  const segments = path.resolve(resolvedPath).split(path.sep);
  let nodeModulesIndex = -1;
  for (let index = 0; index < segments.length; index += 1) {
    if (segments[index] === 'node_modules') nodeModulesIndex = index;
  }
  let name = null;
  if (nodeModulesIndex >= 0 && segments[nodeModulesIndex + 1]) {
    const first = segments[nodeModulesIndex + 1];
    name = first.startsWith('@')
      ? [first, segments[nodeModulesIndex + 2]].filter(Boolean).join('/')
      : first;
  }
  let directory = path.dirname(resolvedPath);
  let version = null;
  while (directory !== path.dirname(directory)) {
    const candidate = path.join(directory, 'package.json');
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (typeof parsed.name === 'string') name = parsed.name;
        if (typeof parsed.version === 'string') version = parsed.version;
      } catch {
        // Package metadata is advisory; resolution evidence remains available.
      }
      break;
    }
    if (path.basename(directory) === 'node_modules') break;
    directory = path.dirname(directory);
  }
  return { name, version };
}

function validateProjectMetadataSnapshot(root, inventoryByPath) {
  const failures = [];
  for (const relativePath of ['package.json', 'pnpm-lock.yaml', 'tsconfig.json']) {
    const absolutePath = path.join(root, relativePath);
    const exists = fs.existsSync(absolutePath);
    const record = inventoryByPath.get(relativePath);
    if (!exists) {
      if (record) failures.push({ path: relativePath, reason: 'INVENTORIED_FILE_MISSING' });
      continue;
    }
    if (!record || record.inspection !== 'HASHED_AND_SCANNED' || !HASH_PATTERN.test(record.sha256 || '')) {
      failures.push({ path: relativePath, reason: 'METADATA_NOT_IN_INVENTORY' });
      continue;
    }
    try {
      const bytes = fs.readFileSync(absolutePath);
      const hash = crypto.createHash('sha256').update(bytes).digest('hex');
      if (hash !== record.sha256 || bytes.length !== record.bytes) {
        failures.push({ path: relativePath, reason: 'METADATA_HASH_MISMATCH' });
      }
    } catch {
      failures.push({ path: relativePath, reason: 'METADATA_UNAVAILABLE' });
    }
  }
  return failures;
}

function scriptKind(file) {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.tsx') return ts.ScriptKind.TSX;
  if (extension === '.jsx') return ts.ScriptKind.JSX;
  if (extension === '.js' || extension === '.mjs' || extension === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function collectModuleReferences(sourceFile) {
  const references = [];
  const add = (specifier, kind, node) => {
    const position = node.getStart(sourceFile);
    const line = sourceFile.getLineAndCharacterOfPosition(position).line + 1;
    references.push({ specifier, kind, line });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      add(node.moduleSpecifier.text, node.importClause?.isTypeOnly ? 'type-import' : 'import', node);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      add(node.moduleSpecifier.text, node.isTypeOnly ? 'type-export' : 're-export', node);
    } else if (ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression && ts.isStringLiteralLike(node.moduleReference.expression)) {
      add(node.moduleReference.expression.text, 'import-equals', node);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)) {
      add(node.argument.literal.text, 'import-type', node);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      if (node.arguments.length >= 1 && ts.isStringLiteralLike(node.arguments[0])) {
        add(node.arguments[0].text, 'dynamic-import', node);
      } else {
        add(null, 'dynamic-import-nonliteral', node);
      }
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
      node.expression.text === 'require') {
      if (node.arguments.length === 1 && ts.isStringLiteralLike(node.arguments[0])) {
        add(node.arguments[0].text, 'require', node);
      } else {
        add(null, 'require-nonliteral', node);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return references;
}

function resolveReference({ reference, importer, absoluteImporter, root, options, inventoryPaths, dependencies }) {
  const specifier = reference.specifier;
  if (specifier === null) {
    return { ...reference, from: importer, to: null, resolution: 'NON_LITERAL', packageName: null, packageVersion: null, dependencyDeclaration: null };
  }
  if (BUILTINS.has(specifier)) {
    return { ...reference, from: importer, to: null, resolution: 'NODE_BUILTIN', packageName: null, packageVersion: null, dependencyDeclaration: null };
  }
  if ((specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/')) &&
      STATIC_ASSET_EXTENSIONS.has(path.extname(specifier).toLowerCase())) {
    return { ...reference, from: importer, to: null, resolution: 'STATIC_ASSET', packageName: null, packageVersion: null, dependencyDeclaration: null };
  }
  const result = ts.resolveModuleName(specifier, absoluteImporter, options, ts.sys).resolvedModule;
  if (!result) {
    const localLike = specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/') || specifier.startsWith('#');
    return {
      ...reference,
      from: importer,
      to: null,
      resolution: localLike ? 'UNRESOLVED_LOCAL' : 'UNRESOLVED_EXTERNAL',
      packageName: localLike ? null : packageNameFromSpecifier(specifier),
      packageVersion: null,
      dependencyDeclaration: localLike ? null : (dependencies.get(packageNameFromSpecifier(specifier))?.declaration ?? 'not-declared'),
    };
  }
  const resolvedPath = path.resolve(result.resolvedFileName);
  const resolvedSegments = path.relative(root, resolvedPath).split(path.sep);
  const isInstalledDependency = resolvedSegments.includes('node_modules');
  if (inside(root, resolvedPath) && !isInstalledDependency) {
    const target = posix(path.relative(root, resolvedPath));
    return {
      ...reference,
      from: importer,
      to: target,
      resolution: inventoryPaths.has(target) ? 'LOCAL' : 'LOCAL_NOT_IN_INVENTORY',
      packageName: null,
      packageVersion: null,
      dependencyDeclaration: null,
    };
  }
  const metadata = packageMetadata(resolvedPath);
  const packageName = packageNameFromSpecifier(specifier) || metadata.name;
  const packageVersion = metadata.name === packageName ? metadata.version : null;
  return {
    ...reference,
    from: importer,
    to: null,
    resolution: 'EXTERNAL_PACKAGE',
    packageName,
    packageVersion,
    dependencyDeclaration: dependencies.get(packageName)?.declaration ?? 'transitive-or-undeclared',
  };
}

export function changedPathsFromGit(root, baseSha, headSha) {
  if (!baseSha || !headSha) return { state: 'BASE_OR_HEAD_NOT_PROVIDED', paths: [] };
  if (!SHA_PATTERN.test(baseSha) || !SHA_PATTERN.test(headSha)) {
    return { state: 'INVALID_REVISION', paths: [] };
  }
  try {
    const output = execFileSync('git', ['diff', '--name-status', '-z', '--find-renames', baseSha + '...' + headSha], {
      cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000,
    });
    const fields = output.split('\0');
    const paths = [];
    for (let index = 0; index < fields.length;) {
      const status = fields[index++];
      if (!status) continue;
      const pathCount = status.startsWith('R') || status.startsWith('C') ? 2 : 1;
      for (let count = 0; count < pathCount; count += 1) {
        const changedPath = fields[index++];
        if (changedPath) paths.push(changedPath);
      }
    }
    return { state: 'BOUND_TO_BASE_AND_HEAD', paths: sorted(paths) };
  } catch (error) {
    return { state: 'DIFF_UNAVAILABLE', paths: [], error: error instanceof Error ? error.message : String(error) };
  }
}

function globalConfigurationPath(file) {
  return /^(?:package\.json|pnpm-lock\.yaml|tsconfig(?:\.[^/]+)?\.json|next\.config\.[^/]+|vitest\.config\.[^/]+|eslint\.config\.[^/]+|drizzle(?:\.[^/]+)?\.config\.[^/]+|\.github\/workflows\/.+\.ya?ml)$/.test(file);
}

function analyzeImpact(changedFiles, nodes, edges, changeEvidence) {
  const nodePaths = new Set(nodes.map((node) => node.path));
  const reverse = new Map();
  for (const edge of edges) {
    if (edge.resolution !== 'LOCAL' && edge.resolution !== 'LOCAL_NOT_IN_INVENTORY') continue;
    if (!edge.to) continue;
    if (!reverse.has(edge.to)) reverse.set(edge.to, new Set());
    reverse.get(edge.to).add(edge.from);
  }
  const impacted = new Map();
  const changedPathsNotInGraph = [];
  const globalConfigurationChanges = changedFiles.filter(globalConfigurationPath);
  for (const changed of changedFiles) {
    const hasIncoming = reverse.has(changed);
    if (!nodePaths.has(changed) && !hasIncoming && !globalConfigurationPath(changed)) {
      changedPathsNotInGraph.push(changed);
    }
    const queue = [{ path: changed, depth: 0 }];
    const visited = new Set([changed]);
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor];
      for (const dependent of [...(reverse.get(current.path) || [])].sort(lexical)) {
        if (visited.has(dependent)) continue;
        visited.add(dependent);
        const depth = current.depth + 1;
        const previous = impacted.get(dependent);
        if (!previous || depth < previous.depth) impacted.set(dependent, { path: dependent, depth, impactedBy: changed });
        queue.push({ path: dependent, depth });
      }
    }
  }
  const files = [...impacted.values()].sort((a, b) => a.depth - b.depth || lexical(a.path, b.path));
  return {
    changedFiles,
    directDependents: files.filter((item) => item.depth === 1),
    transitiveDependents: files.filter((item) => item.depth > 1),
    changedPathsNotInGraph: sorted(changedPathsNotInGraph),
    globalConfigurationChanges,
    scope: globalConfigurationChanges.length ? 'PROJECT_CONFIGURATION_CHANGE' :
      changedFiles.length ? 'CHANGED_SOURCE_AND_REVERSE_DEPENDENCIES' :
        (changeEvidence === 'BOUND_TO_BASE_AND_HEAD' || changeEvidence === 'EXPLICIT_INPUT')
          ? 'NO_CHANGED_FILES' : 'NO_CHANGESET_AVAILABLE',
  };
}

export function buildRepositoryUnderstanding({
  root = process.cwd(),
  inventory,
  expectedHeadSha,
  baseSha = null,
  changedFiles = null,
  maxSourceFiles = MAX_SOURCE_FILES,
  maxEdges = MAX_EDGES,
} = {}) {
  const absoluteRoot = path.resolve(root);
  if (!SHA_PATTERN.test(expectedHeadSha || '')) throw new TypeError('expectedHeadSha must be a full 40-character commit SHA');
  if (!Number.isSafeInteger(maxSourceFiles) || maxSourceFiles < 1) throw new TypeError('maxSourceFiles must be a positive safe integer');
  if (!Number.isSafeInteger(maxEdges) || maxEdges < 1) throw new TypeError('maxEdges must be a positive safe integer');
  const inventoryFilesValid = Array.isArray(inventory?.files) &&
    inventory.files.every((file) => file && typeof file === 'object' && safeRepositoryPath(file.path));
  const inventoryPathsUnique = inventoryFilesValid &&
    new Set(inventory.files.map((file) => file.path)).size === inventory.files.length;
  const skippedEntriesValid = Array.isArray(inventory?.skippedEntries) &&
    inventory.skippedEntries.every((entry) => entry && typeof entry === 'object' &&
      safeRepositoryPath(entry.path) && typeof entry.reason === 'string' && entry.reason.length > 0 &&
      ['OUT_OF_SCOPE', 'IN_SCOPE_UNINSPECTED'].includes(entry.impact));
  if (!inventory || inventory.schemaVersion !== 3 || inventory.revision?.binding !== 'COMMIT_BOUND' ||
      inventory.revision?.sourceCommitSha !== expectedHeadSha ||
      inventory.revision?.checkedOutCommitSha !== expectedHeadSha ||
      !SHA_PATTERN.test(inventory.revision?.analyzerRevisionSha || '') ||
      inventory.summary?.truncated !== false ||
      !inventoryFilesValid || !inventoryPathsUnique ||
      inventory.summary?.fileCount !== inventory.files.length ||
      !skippedEntriesValid ||
      inventory.summary?.skippedEntryCount !== inventory.skippedEntries.length ||
      inventory.scope?.fileContentIncluded !== false || inventory.scope?.staticAnalysisOnly !== true) {
    throw new Error('Repository inventory is invalid, incomplete, truncated, or not bound to the expected source commit');
  }

  const inventoryByPath = new Map(inventory.files.map((file) => [file.path, file]));
  const metadataSnapshotFailures = validateProjectMetadataSnapshot(absoluteRoot, inventoryByPath);
  const invalidMetadataPaths = new Set(metadataSnapshotFailures.map((failure) => failure.path));
  const config = invalidMetadataPaths.has('tsconfig.json')
    ? { options: {}, diagnostics: [{ code: 'TSConfigSnapshotMismatch', message: 'tsconfig.json does not match the commit-bound inventory' }], sha256: null }
    : loadProjectConfiguration(absoluteRoot);
  const manifest = invalidMetadataPaths.has('package.json')
    ? { dependencies: new Map(), sha256: null, diagnostics: ['package.json does not match the commit-bound inventory'] }
    : declaredDependencies(absoluteRoot);
  const sourceRecords = inventory.files.filter((file) => sourceExtension(file.path));
  const skippedSourcePaths = inventory.skippedEntries
    .filter((entry) => sourceExtension(entry.path))
    .map((entry) => entry.path);
  const uninspectedSourcePaths = sourceRecords
    .filter((file) => file.inspection !== 'HASHED_AND_SCANNED' || !HASH_PATTERN.test(file.sha256 || ''))
    .map((file) => file.path);
  const nodes = [];
  const edges = [];
  const parseDiagnostics = [];
  const readFailures = [];
  const packageMap = new Map();
  let edgeTruncated = false;

  for (const record of sourceRecords.sort((a, b) => lexical(a.path, b.path))) {
    if (nodes.length >= maxSourceFiles) {
      edgeTruncated = true;
      break;
    }
    if (record.inspection !== 'HASHED_AND_SCANNED' || !HASH_PATTERN.test(record.sha256 || '')) continue;
    const absolutePath = path.resolve(absoluteRoot, record.path);
    if (!inside(absoluteRoot, absolutePath)) {
      readFailures.push({ path: record.path, reason: 'PATH_OUTSIDE_REPOSITORY' });
      continue;
    }
    let sourceBytes;
    try {
      sourceBytes = fs.readFileSync(absolutePath);
    } catch {
      readFailures.push({ path: record.path, reason: 'SOURCE_UNAVAILABLE' });
      continue;
    }
    const observedHash = crypto.createHash('sha256').update(sourceBytes).digest('hex');
    if (observedHash !== record.sha256 || sourceBytes.length !== record.bytes) {
      readFailures.push({ path: record.path, reason: 'SOURCE_HASH_MISMATCH' });
      continue;
    }
    if (sourceBytes.includes(0)) {
      readFailures.push({ path: record.path, reason: 'SOURCE_CONTENT_CHANGED_TO_BINARY' });
      continue;
    }
    const source = sourceBytes.toString('utf8');
    const sourceFile = ts.createSourceFile(absolutePath, source, ts.ScriptTarget.Latest, true, scriptKind(record.path));
    nodes.push({ path: record.path, category: record.category, bytes: record.bytes, sha256: record.sha256 });
    for (const diagnostic of sourceFile.parseDiagnostics.slice(0, 20)) {
      const location = diagnostic.file?.getLineAndCharacterOfPosition(diagnostic.start || 0);
      parseDiagnostics.push({
        path: record.path,
        line: location ? location.line + 1 : null,
        code: String(diagnostic.code),
        message: 'TypeScript parser reported a syntax diagnostic',
      });
      if (parseDiagnostics.length >= MAX_FINDINGS) break;
    }
    for (const reference of collectModuleReferences(sourceFile)) {
      if (edges.length >= maxEdges) {
        edgeTruncated = true;
        break;
      }
      const edge = resolveReference({
        reference, importer: record.path, absoluteImporter: absolutePath, root: absoluteRoot,
        options: config.options, inventoryPaths: inventoryByPath, dependencies: manifest.dependencies,
      });
      edges.push(edge);
      if (edge.resolution === 'EXTERNAL_PACKAGE') {
        const key = edge.packageName || edge.specifier;
        if (!packageMap.has(key)) packageMap.set(key, {
          name: key,
          resolvedVersion: edge.packageVersion,
          declaration: edge.dependencyDeclaration,
          importCount: 0,
        });
        const pkg = packageMap.get(key);
        pkg.importCount += 1;
        if (!pkg.resolvedVersion && edge.packageVersion) pkg.resolvedVersion = edge.packageVersion;
      }
    }
    if (edgeTruncated) break;
  }

  const gitChanges = changedFiles === null
    ? changedPathsFromGit(absoluteRoot, baseSha, expectedHeadSha)
    : { state: 'EXPLICIT_INPUT', paths: sorted(changedFiles) };
  const impact = analyzeImpact(gitChanges.paths, nodes, edges, gitChanges.state);
  const unresolvedLocal = edges.filter((edge) => edge.resolution === 'UNRESOLVED_LOCAL');
  const unresolvedExternal = edges.filter((edge) => edge.resolution === 'UNRESOLVED_EXTERNAL');
  const nonLiteral = edges.filter((edge) => edge.resolution === 'NON_LITERAL');
  const localNotInventoried = edges.filter((edge) => edge.resolution === 'LOCAL_NOT_IN_INVENTORY');
  const incomplete = config.diagnostics.length > 0 || manifest.diagnostics.length > 0 || metadataSnapshotFailures.length > 0 ||
    skippedSourcePaths.length > 0 || uninspectedSourcePaths.length > 0 ||
    readFailures.length > 0 || parseDiagnostics.length > 0 || edgeTruncated ||
    gitChanges.state === 'DIFF_UNAVAILABLE' || gitChanges.state === 'INVALID_REVISION';
  const partial = unresolvedLocal.length > 0 || unresolvedExternal.length > 0 ||
    nonLiteral.length > 0 || localNotInventoried.length > 0 ||
    gitChanges.state === 'BASE_OR_HEAD_NOT_PROVIDED';
  const status = incomplete ? 'INCOMPLETE' : partial ? 'PARTIAL' : 'COMPLETE';
  const findings = [];
  if (config.diagnostics.length) findings.push({ code: 'PROJECT_CONFIG_UNAVAILABLE', count: config.diagnostics.length });
  if (metadataSnapshotFailures.length) findings.push({ code: 'PROJECT_CONFIG_SNAPSHOT_MISMATCH', count: metadataSnapshotFailures.length });
  if (manifest.diagnostics.length) findings.push({ code: 'PACKAGE_MANIFEST_UNAVAILABLE', count: manifest.diagnostics.length });
  if (skippedSourcePaths.length || uninspectedSourcePaths.length) findings.push({ code: 'SOURCE_FILES_NOT_INSPECTED', count: skippedSourcePaths.length + uninspectedSourcePaths.length });
  if (readFailures.length) findings.push({ code: 'SOURCE_READ_FAILURE', count: readFailures.length });
  if (parseDiagnostics.length) findings.push({ code: 'SOURCE_PARSE_DIAGNOSTICS', count: parseDiagnostics.length });
  if (unresolvedLocal.length) findings.push({ code: 'UNRESOLVED_LOCAL_IMPORTS', count: unresolvedLocal.length });
  if (unresolvedExternal.length) findings.push({ code: 'UNRESOLVED_EXTERNAL_IMPORTS', count: unresolvedExternal.length });
  if (nonLiteral.length) findings.push({ code: 'NON_LITERAL_MODULE_LOADS', count: nonLiteral.length });
  if (localNotInventoried.length) findings.push({ code: 'LOCAL_TARGET_NOT_IN_INVENTORY', count: localNotInventoried.length });
  if (edgeTruncated) findings.push({ code: 'ANALYSIS_LIMIT_REACHED', count: 1 });
  if (gitChanges.state !== 'BOUND_TO_BASE_AND_HEAD' && gitChanges.state !== 'EXPLICIT_INPUT') {
    findings.push({ code: 'CHANGESET_UNAVAILABLE', count: 1 });
  }

  return {
    schemaVersion: REPOSITORY_UNDERSTANDING_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    source: {
      inventorySha256: crypto.createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),
      tsconfigSha256: config.sha256,
      packageManifestSha256: manifest.sha256,
      authority: 'COMMIT_BOUND_STATIC_TYPESCRIPT_AST_IMPORT_GRAPH',
    },
    revision: {
      expectedHeadSha,
      checkedOutCommitSha: inventory.revision.checkedOutCommitSha,
      sourceCommitSha: inventory.revision.sourceCommitSha,
      analyzerRevisionSha: inventory.revision.analyzerRevisionSha,
      testedCommitSha: inventory.revision.testedCommitSha || null,
      baseSha: SHA_PATTERN.test(baseSha || '') ? baseSha : null,
    },
    analysis: {
      status,
      engine: 'TYPESCRIPT_COMPILER_API',
      scope: 'STATIC_MODULE_IMPORT_EXPORT_REQUIRE_AND_LITERAL_DYNAMIC_IMPORT_GRAPH',
      sourceFileCount: nodes.length,
      edgeCount: edges.length,
      localEdgeCount: edges.filter((edge) => edge.resolution === 'LOCAL').length,
      externalPackageCount: packageMap.size,
      unresolvedLocalCount: unresolvedLocal.length,
      unresolvedExternalCount: unresolvedExternal.length,
      nonLiteralLoadCount: nonLiteral.length,
      skippedSourceFileCount: skippedSourcePaths.length + uninspectedSourcePaths.length,
      parseDiagnosticCount: parseDiagnostics.length,
      truncated: edgeTruncated,
    },
    nodes,
    edges,
    packages: [...packageMap.values()].sort((a, b) => lexical(a.name, b.name)),
    impact: {
      ...impact,
      changeEvidence: gitChanges.state,
      changeEvidenceError: gitChanges.error || null,
    },
    diagnostics: {
      projectConfiguration: config.diagnostics,
      packageManifest: manifest.diagnostics,
      parseDiagnostics: parseDiagnostics.slice(0, MAX_FINDINGS),
      readFailures: readFailures.slice(0, MAX_FINDINGS),
      skippedSourcePaths: sorted([...skippedSourcePaths, ...uninspectedSourcePaths]).slice(0, MAX_FINDINGS),
      unresolvedLocal: unresolvedLocal.slice(0, MAX_FINDINGS),
      unresolvedExternal: unresolvedExternal.slice(0, MAX_FINDINGS),
      nonLiteralLoads: nonLiteral.slice(0, MAX_FINDINGS),
      localTargetsNotInventoried: localNotInventoried.slice(0, MAX_FINDINGS),
    },
    findings,
    limitations: [
      'Static module references are dependency evidence, not proof of runtime execution or behavioral correctness.',
      'Non-literal dynamic imports, reflection, dependency injection, framework conventions, generated runtime wiring, and string-based registries may not be resolved.',
      'Database foreign keys, Drizzle relations, SQL query dependencies, API contracts, event payloads, and business-level capability relationships are not inferred by this module graph.',
      'External package resolution depends on the checked-out dependency installation and TypeScript module-resolution configuration.',
      'Impact analysis follows reverse static module edges; it does not prove that every listed dependent is behaviorally affected.',
      'A missing or unresolved edge is a finding requiring review, not an automatic defect verdict.',
    ],
  };
}

function parseArguments(argv) {
  const options = {};
  const allowed = new Set(['--inventory', '--output', '--head-sha', '--base-sha', '--root']);
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!allowed.has(key)) throw new Error('Unknown argument: ' + key);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(key + ' requires a value');
    options[key.slice(2)] = value;
    index += 1;
  }
  for (const required of ['inventory', 'output', 'head-sha']) {
    if (!options[required]) throw new Error('--' + required + ' is required');
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    const root = path.resolve(options.root || process.cwd());
    const inventory = JSON.parse(fs.readFileSync(path.resolve(options.inventory), 'utf8'));
    const report = buildRepositoryUnderstanding({
      root,
      inventory,
      expectedHeadSha: options['head-sha'],
      baseSha: options['base-sha'] || null,
    });
    const destination = path.resolve(options.output);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, JSON.stringify(report, null, 2) + '\n', 'utf8');
    process.stdout.write('ODCP repository understanding report written to ' + destination + ' (' + report.analysis.status + ')\n');
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  }
}
