#!/usr/bin/env node
/**
 * M3X UI CLI
 * Zero-dependency shadcn/ui-style source installer, dependency resolver,
 * diff inspector, and OKLCH seed theme generator for Material 3 Expressive.
 *
 * Security invariants:
 *   - Strict component ID validation (/^[a-z0-9-]+$/)
 *   - Strict path containment checks on every file write (resolved within target root)
 *   - Remote --registry restricted to https:// (or http://127.0.0.1 / http://localhost)
 *   - Strict schema + SHA-256 integrity validation on registry payloads
 *   - Zero shell spawning and zero dynamic code execution
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  contrastRatio,
  generateThemeFromSeed,
  normalizeHex,
  wcagLevel,
} from '../src/core/theme.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_REPO_ROOT = resolve(__dirname, '..');
const DEFAULT_BUILTIN_REGISTRY = resolve(CLI_REPO_ROOT, 'registry');

const COMPONENT_ID_RE = /^[a-z0-9-]+$/;
const SAFE_TARGET_PATH_RE = /^[a-zA-Z0-9._/-]+$/;
const BLOCKED_SCHEME_RE = /^(?:javascript|data|vbscript|ftp|file):/i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[\\/]/;
const ANY_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const OFFICIAL_CATEGORIES = [
  'Actions',
  'Forms and Inputs',
  'Navigation',
  'Surfaces and Containers',
  'Feedback and Notifications',
  'Overlays',
  'Data Display',
  'Layout and Structure',
  'Utilities',
];

function sha256(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function assertNoNullByte(value, label) {
  if (typeof value === 'string' && value.includes('\0')) {
    throw new Error(`Invalid ${label}: contains null byte.`);
  }
}

export function assertValidComponentId(name) {
  if (typeof name !== 'string' || !COMPONENT_ID_RE.test(name)) {
    throw new Error(
      `Invalid component name "${String(name)}". Component names must match /^[a-z0-9-]+$/.`,
    );
  }
  return name;
}

export function assertSafeTargetRelPath(targetRel) {
  assertNoNullByte(targetRel, 'registry target path');
  if (typeof targetRel !== 'string' || !SAFE_TARGET_PATH_RE.test(targetRel)) {
    throw new Error(`Unsafe registry file target "${String(targetRel)}".`);
  }
  if (targetRel.startsWith('/') || targetRel.includes('\\') || targetRel.includes(':')) {
    throw new Error(`Registry file target must be a relative POSIX path: "${targetRel}".`);
  }
  const segments = targetRel.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new Error(`Unsafe path segment "${seg}" in registry target "${targetRel}".`);
    }
  }
  return targetRel;
}

export function assertSafeTargetPath(baseRoot, targetPath) {
  assertNoNullByte(baseRoot, 'base root');
  assertNoNullByte(targetPath, 'target path');
  const resolvedBase = resolve(baseRoot);
  const resolvedTarget = resolve(targetPath);
  const prefix = resolvedBase.endsWith(sep) ? resolvedBase : resolvedBase + sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(
      `Security error: target path "${resolvedTarget}" escapes project root "${resolvedBase}".`,
    );
  }
  return resolvedTarget;
}

export function validateRegistryLocation(rawRegistry, cwd) {
  assertNoNullByte(rawRegistry, '--registry');
  const input = String(rawRegistry || '').trim();
  if (!input) {
    throw new Error('Registry path or URL must not be empty.');
  }

  if (BLOCKED_SCHEME_RE.test(input)) {
    throw new Error(
      `Blocked registry URI scheme in "${input}". Only local filesystem paths or https:// (and localhost/127.0.0.1 http://) are allowed.`,
    );
  }

  if (/^https?:\/\//i.test(input)) {
    let url;
    try {
      url = new URL(input);
    } catch {
      throw new Error(`Invalid registry URL: "${input}".`);
    }
    if (url.username || url.password) {
      throw new Error('Registry URL must not include embedded credentials.');
    }
    if (url.protocol === 'https:') {
      return { kind: 'remote', baseUrl: input.replace(/\/+$/, '').replace(/\/registry\.json$/i, '') };
    }
    if (
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]')
    ) {
      return { kind: 'remote', baseUrl: input.replace(/\/+$/, '').replace(/\/registry\.json$/i, '') };
    }
    throw new Error(
      `Insecure remote registry URL "${input}". Remote registries must use https:// (http:// is allowed only for localhost / 127.0.0.1).`,
    );
  }

  if (ANY_SCHEME_RE.test(input) && !WINDOWS_DRIVE_RE.test(input)) {
    throw new Error(`Unsupported registry URI scheme in "${input}".`);
  }

  const localDir = resolve(cwd, input);
  if (!existsSync(localDir) || !statSync(localDir).isDirectory()) {
    throw new Error(`Local registry directory not found: "${localDir}".`);
  }
  return { kind: 'local', dir: localDir };
}

function validateRegistryIndexPayload(data, sourceLabel) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`Invalid registry manifest from ${sourceLabel}: expected JSON object.`);
  }
  if (typeof data.name !== 'string' || !data.name.trim()) {
    throw new Error(`Invalid registry manifest from ${sourceLabel}: missing "name".`);
  }
  if (!Array.isArray(data.items)) {
    throw new Error(`Invalid registry manifest from ${sourceLabel}: missing "items" array.`);
  }
  for (const item of data.items) {
    if (!item || typeof item !== 'object') {
      throw new Error(`Invalid registry item entry in ${sourceLabel}.`);
    }
    assertValidComponentId(item.name);
    if (Array.isArray(item.files)) {
      for (const f of item.files) {
        if (!f || typeof f !== 'object') {
          throw new Error(`Invalid file entry in registry item "${item.name}".`);
        }
        assertSafeTargetRelPath(f.target);
      }
    }
  }
  return data;
}

function validateRegistryItemPayload(data, expectedName, sourceLabel) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`Invalid registry item payload for "${expectedName}" from ${sourceLabel}.`);
  }
  assertValidComponentId(data.name);
  if (data.name !== expectedName) {
    throw new Error(
      `Registry item mismatch from ${sourceLabel}: expected "${expectedName}", received "${data.name}".`,
    );
  }
  if (!Array.isArray(data.files)) {
    throw new Error(`Invalid registry item "${expectedName}": missing "files" array.`);
  }
  const deps = data.registryDependencies ?? [];
  if (!Array.isArray(deps)) {
    throw new Error(`Invalid registry item "${expectedName}": "registryDependencies" must be an array.`);
  }
  for (const dep of deps) {
    assertValidComponentId(dep);
  }
  for (const file of data.files) {
    if (!file || typeof file !== 'object') {
      throw new Error(`Invalid file object in registry item "${expectedName}".`);
    }
    assertSafeTargetRelPath(file.target);
    if (typeof file.content !== 'string') {
      throw new Error(`Missing string content for "${file.target}" in "${expectedName}".`);
    }
    if (typeof file.sha256 === 'string' && sha256(file.content) !== file.sha256) {
      throw new Error(
        `Integrity check failed (SHA-256 mismatch) for "${file.target}" in "${expectedName}".`,
      );
    }
  }
  return data;
}

async function fetchJsonStrict(url) {
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(15000)
    : undefined;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch "${url}": HTTP ${response.status} ${response.statusText}`);
  }
  return response.json();
}

async function loadRegistryIndex(reg) {
  if (reg.kind === 'local') {
    const indexPath = assertSafeTargetPath(reg.dir, resolve(reg.dir, 'registry.json'));
    if (!existsSync(indexPath)) {
      throw new Error(`Registry index not found at "${indexPath}". Run "build-registry.mjs" first.`);
    }
    const parsed = JSON.parse(readFileSync(indexPath, 'utf8'));
    return validateRegistryIndexPayload(parsed, indexPath);
  }
  const url = `${reg.baseUrl}/registry.json`;
  const parsed = await fetchJsonStrict(url);
  return validateRegistryIndexPayload(parsed, url);
}

async function loadRegistryItem(reg, name) {
  assertValidComponentId(name);
  if (reg.kind === 'local') {
    const itemsRoot = resolve(reg.dir, 'items');
    const itemPath = assertSafeTargetPath(itemsRoot, resolve(itemsRoot, `${name}.json`));
    if (!existsSync(itemPath)) {
      throw new Error(`Registry item "${name}" not found at "${itemPath}".`);
    }
    const parsed = JSON.parse(readFileSync(itemPath, 'utf8'));
    return validateRegistryItemPayload(parsed, name, itemPath);
  }
  const url = `${reg.baseUrl}/items/${name}.json`;
  const parsed = await fetchJsonStrict(url);
  return validateRegistryItemPayload(parsed, name, url);
}

function readLocalConfig(cwd) {
  const cfgPath = resolve(cwd, 'm3x.json');
  if (!existsSync(cfgPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(cfgPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function resolveTargetDir(flags, cwd, localCfg) {
  if (flags.dir) {
    assertNoNullByte(flags.dir, '--dir');
    return resolve(cwd, flags.dir);
  }
  if (localCfg?.output?.componentsDir) {
    const compDir = resolve(cwd, String(localCfg.output.componentsDir));
    if (posix.basename(compDir.replace(/\\/g, '/')) === 'components') {
      return dirname(compDir);
    }
  }
  return resolve(cwd, 'm3x');
}

function resolveRegistrySource(flags, cwd, localCfg) {
  if (flags.registry) {
    return validateRegistryLocation(flags.registry, cwd);
  }
  if (localCfg?.registry) {
    const candidate = String(localCfg.registry);
    try {
      return validateRegistryLocation(candidate, cwd);
    } catch {
      // Fallback to built-in CLI registry if local config points to non-existent relative dir
    }
  }
  return validateRegistryLocation(DEFAULT_BUILTIN_REGISTRY, cwd);
}

function writeManagedFile(baseRoot, relTarget, content, { overwrite = false, dryRun = false }) {
  assertSafeTargetRelPath(relTarget);
  const destPath = assertSafeTargetPath(baseRoot, resolve(baseRoot, relTarget));
  const existed = existsSync(destPath);

  if (existed) {
    const current = readFileSync(destPath, 'utf8');
    if (current === content) {
      return { status: 'unchanged', target: relTarget, path: destPath };
    }
    if (!overwrite) {
      return { status: 'skipped', target: relTarget, path: destPath };
    }
    if (!dryRun) {
      writeFileSync(destPath, content, 'utf8');
    }
    return { status: dryRun ? 'would-overwrite' : 'overwritten', target: relTarget, path: destPath };
  }

  if (!dryRun) {
    mkdirSync(dirname(destPath), { recursive: true });
    writeFileSync(destPath, content, 'utf8');
  }
  return { status: dryRun ? 'would-create' : 'created', target: relTarget, path: destPath };
}

function formatRelPosix(fromDir, toPath) {
  const rel = relative(fromDir, toPath).replace(/\\/g, '/');
  if (!rel || rel === '.') return '.';
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {
    dir: null,
    registry: null,
    category: null,
    overwrite: false,
    dryRun: false,
    yes: false,
    json: false,
    all: false,
    help: false,
  };

  const valueFlags = new Set(['dir', 'registry', 'category']);
  const boolFlags = new Map([
    ['overwrite', 'overwrite'],
    ['dry-run', 'dryRun'],
    ['yes', 'yes'],
    ['y', 'yes'],
    ['json', 'json'],
    ['all', 'all'],
    ['help', 'help'],
    ['h', 'help'],
  ]);

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    assertNoNullByte(token, 'argument');

    if (token === '-h') {
      flags.help = true;
      continue;
    }
    if (token === '-y') {
      flags.yes = true;
      continue;
    }

    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      const rawKey = eqIdx === -1 ? token.slice(2) : token.slice(2, eqIdx);
      const inlineVal = eqIdx === -1 ? null : token.slice(eqIdx + 1);

      if (valueFlags.has(rawKey)) {
        if (inlineVal !== null) {
          if (!inlineVal) throw new Error(`Flag "--${rawKey}" requires a non-empty value.`);
          flags[rawKey] = inlineVal;
        } else {
          const next = argv[++i];
          if (!next || next.startsWith('--')) {
            throw new Error(`Flag "--${rawKey}" requires a value.`);
          }
          flags[rawKey] = next;
        }
        continue;
      }

      if (boolFlags.has(rawKey)) {
        if (inlineVal !== null) {
          throw new Error(`Boolean flag "--${rawKey}" does not take a value.`);
        }
        flags[boolFlags.get(rawKey)] = true;
        continue;
      }

      throw new Error(`Unknown flag "--${rawKey}". Run "m3x help" for usage.`);
    }

    if (token.startsWith('-') && token.length > 1) {
      throw new Error(`Unknown short flag "${token}". Run "m3x help" for usage.`);
    }

    positionals.push(token);
  }

  return { command: positionals[0] || 'help', args: positionals.slice(1), flags };
}

function printHelp() {
  console.log(`M3X UI CLI — Material 3 Expressive Vanilla Component Registry

Usage:
  m3x init [--dir <path>] [--registry <pathOrHttpsUrl>] [--overwrite] [--dry-run] [--yes]
  m3x list [--category <name>] [--registry <pathOrHttpsUrl>] [--json]
  m3x add <names...> [--all] [--dir <path>] [--registry <pathOrHttpsUrl>] [--overwrite] [--dry-run]
  m3x diff <name> [--dir <path>] [--registry <pathOrHttpsUrl>]
  m3x theme <hex> [--dir <path>] [--dry-run]
  m3x help

Examples:
  m3x init --dir ./m3x
  m3x list --category "Actions"
  m3x add button dialog snackbar --dir ./m3x
  m3x add --all --dir ./m3x
  m3x diff button --dir ./m3x
  m3x theme "#006A6A" --dir ./m3x
`);
}

async function handleInit(flags, cwd) {
  const localCfg = readLocalConfig(cwd);
  const targetDir = resolveTargetDir(flags, cwd, localCfg);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const index = await loadRegistryIndex(reg);

  const tokensItem = await loadRegistryItem(reg, 'tokens');
  const coreItem = await loadRegistryItem(reg, 'core');

  const cwdConfigPath = resolve(cwd, 'm3x.json');
  const defaultProjectTarget = resolve(cwd, 'm3x');
  const writeConfigInsideTarget =
    existsSync(cwdConfigPath) && flags.dir && targetDir !== defaultProjectTarget;

  const configBaseDir = writeConfigInsideTarget ? targetDir : cwd;
  const configFileName = 'm3x.json';
  const configDest = assertSafeTargetPath(configBaseDir, resolve(configBaseDir, configFileName));

  const registryField =
    reg.kind === 'remote' ? reg.baseUrl : formatRelPosix(configBaseDir, reg.dir);

  const configPayload = {
    $schema: './registry/m3x.schema.json',
    name: 'm3x-ui-project',
    registry: registryField,
    output: {
      tokensDir: formatRelPosix(configBaseDir, resolve(targetDir, 'tokens')),
      coreDir: formatRelPosix(configBaseDir, resolve(targetDir, 'core')),
      componentsDir: formatRelPosix(configBaseDir, resolve(targetDir, 'components')),
    },
    theme: {
      mode: 'light',
      scheme: 'baseline',
      seedColor: '#6750A4',
      motion: 'expressive',
    },
  };

  const results = [];
  results.push(
    writeManagedFile(configBaseDir, configFileName, `${JSON.stringify(configPayload, null, 2)}\n`, {
      overwrite: flags.overwrite,
      dryRun: flags.dryRun,
    }),
  );

  for (const file of [...tokensItem.files, ...coreItem.files]) {
    results.push(
      writeManagedFile(targetDir, file.target, file.content, {
        overwrite: flags.overwrite,
        dryRun: flags.dryRun,
      }),
    );
  }

  const modeTag = flags.dryRun ? ' [dry-run]' : '';
  console.log(`[m3x init${modeTag}] Registry "${index.name}" v${index.version || '1.0.0'} -> ${targetDir}`);
  console.log(`  config: ${configDest} (${results[0].status})`);

  const counts = summarizeStatuses(results.slice(1));
  console.log(`  files: ${formatCounts(counts)}`);
  if (counts.skipped > 0 && !flags.overwrite) {
    console.log('  note: existing modified files were skipped (pass --overwrite to replace).');
  }
}

async function handleList(flags, cwd) {
  const localCfg = readLocalConfig(cwd);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const index = await loadRegistryIndex(reg);

  const categories = Array.isArray(index.categories) && index.categories.length > 0
    ? index.categories
    : OFFICIAL_CATEGORIES;

  let components = index.items.filter((item) => item.type === 'registry:component');

  let matchedCategory = null;
  if (flags.category) {
    const needle = flags.category.trim().toLowerCase();
    matchedCategory = categories.find((cat) => cat.toLowerCase() === needle) || null;
    if (!matchedCategory) {
      throw new Error(
        `Unknown category "${flags.category}". Valid categories: ${categories.join(', ')}.`,
      );
    }
    components = components.filter((c) => c.category === matchedCategory);
  }

  if (flags.json) {
    console.log(
      JSON.stringify(
        {
          name: index.name,
          version: index.version || '1.0.0',
          categories: matchedCategory ? [matchedCategory] : categories,
          total: components.length,
          components: components.map((c) => ({
            name: c.name,
            title: c.title,
            category: c.category,
            interactive: Boolean(c.interactive),
            registryDependencies: c.registryDependencies ?? [],
            coreDependencies: c.coreDependencies ?? [],
            description: c.description,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(
    `M3X UI Registry (${components.length} component${components.length === 1 ? '' : 's'}):`,
  );
  const activeCategories = matchedCategory ? [matchedCategory] : categories;
  for (const cat of activeCategories) {
    const group = components.filter((c) => c.category === cat);
    if (group.length === 0) continue;
    console.log(`\n${cat} (${group.length}):`);
    for (const item of group) {
      const kind = item.interactive ? 'interactive' : 'css';
      const deps =
        item.registryDependencies && item.registryDependencies.length > 0
          ? ` [deps: ${item.registryDependencies.join(', ')}]`
          : '';
      console.log(`  - ${item.name.padEnd(20)} (${kind})  ${item.title || ''}${deps}`);
    }
  }
}

async function resolveAddQueue(reg, index, requestedNames) {
  const indexByName = new Map(index.items.map((item) => [item.name, item]));
  const loadedItems = new Map();
  const visiting = new Set();
  const visited = new Set();
  const ordered = [];

  async function visit(name, stack = []) {
    assertValidComponentId(name);
    if (visited.has(name)) return;
    if (visiting.has(name)) {
      const cycle = [...stack, name].join(' -> ');
      throw new Error(`Circular dependency detected in registry: ${cycle}`);
    }

    const summary = indexByName.get(name);
    if (!summary || summary.type !== 'registry:component') {
      throw new Error(`Unknown component "${name}". Run "m3x list" to see available components.`);
    }

    visiting.add(name);
    const item = await loadRegistryItem(reg, name);
    loadedItems.set(name, item);

    for (const dep of item.registryDependencies ?? []) {
      await visit(dep, [...stack, name]);
    }

    visiting.delete(name);
    visited.add(name);
    ordered.push(item);
  }

  for (const name of requestedNames) {
    await visit(name, []);
  }

  return ordered;
}

async function handleAdd(args, flags, cwd) {
  const localCfg = readLocalConfig(cwd);
  const targetDir = resolveTargetDir(flags, cwd, localCfg);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const index = await loadRegistryIndex(reg);

  let requestedNames;
  if (flags.all) {
    requestedNames = index.items
      .filter((item) => item.type === 'registry:component')
      .map((item) => item.name);
  } else {
    if (args.length === 0) {
      throw new Error('Specify at least one component name or pass --all. Usage: m3x add <names...>');
    }
    requestedNames = args.map((name) => assertValidComponentId(name));
  }

  const orderedComponents = await resolveAddQueue(reg, index, requestedNames);
  const requestedSet = new Set(requestedNames);
  const dependencyNames = orderedComponents
    .map((c) => c.name)
    .filter((name) => !requestedSet.has(name));

  // Ensure tokens & core prerequisites exist if missing
  const tokensItem = await loadRegistryItem(reg, 'tokens');
  const coreItem = await loadRegistryItem(reg, 'core');

  const prereqResults = [];
  for (const file of [...tokensItem.files, ...coreItem.files]) {
    const dest = assertSafeTargetPath(targetDir, resolve(targetDir, file.target));
    if (!existsSync(dest)) {
      prereqResults.push(
        writeManagedFile(targetDir, file.target, file.content, {
          overwrite: false,
          dryRun: flags.dryRun,
        }),
      );
    }
  }

  const compResults = [];
  for (const item of orderedComponents) {
    for (const file of item.files) {
      compResults.push(
        writeManagedFile(targetDir, file.target, file.content, {
          overwrite: flags.overwrite,
          dryRun: flags.dryRun,
        }),
      );
    }
  }

  const modeTag = flags.dryRun ? ' [dry-run]' : '';
  console.log(
    `[m3x add${modeTag}] Target: ${targetDir} | Components: ${orderedComponents.map((c) => c.name).join(', ')}`,
  );
  if (dependencyNames.length > 0) {
    console.log(`  resolved registryDependencies: ${dependencyNames.join(', ')}`);
  }
  if (prereqResults.length > 0) {
    console.log(`  prerequisites (tokens/core): ${formatCounts(summarizeStatuses(prereqResults))}`);
  }
  const compCounts = summarizeStatuses(compResults);
  console.log(`  component files: ${formatCounts(compCounts)}`);
  for (const r of compResults) {
    if (r.status !== 'unchanged') {
      console.log(`    [${r.status}] ${r.target}`);
    }
  }
  if (compCounts.skipped > 0 && !flags.overwrite) {
    console.log('  note: existing modified files were skipped (pass --overwrite to replace).');
  }
}

function summarizeLineDiff(localText, registryText) {
  const localLines = localText.split(/\r?\n/);
  const regLines = registryText.split(/\r?\n/);

  const localSet = new Set(localLines);
  const regSet = new Set(regLines);

  const preview = [];
  const maxLen = Math.max(localLines.length, regLines.length);
  let changedLines = 0;

  for (let i = 0; i < maxLen; i++) {
    const l = localLines[i];
    const r = regLines[i];
    if (l === r) continue;
    changedLines++;
    if (preview.length < 16) {
      if (r !== undefined && !localSet.has(r)) preview.push(`  L${i + 1} - (registry) ${r}`);
      if (l !== undefined && !regSet.has(l)) preview.push(`  L${i + 1} + (local)    ${l}`);
    }
  }

  return {
    localLineCount: localLines.length,
    registryLineCount: regLines.length,
    changedLines,
    preview,
  };
}

async function handleDiff(args, flags, cwd) {
  if (args.length !== 1) {
    throw new Error('Usage: m3x diff <component-name> [--dir <path>]');
  }
  const name = assertValidComponentId(args[0]);
  const localCfg = readLocalConfig(cwd);
  const targetDir = resolveTargetDir(flags, cwd, localCfg);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const item = await loadRegistryItem(reg, name);

  console.log(`[m3x diff] Component "${name}" in ${targetDir}`);
  let anyDiff = false;

  for (const file of item.files) {
    assertSafeTargetRelPath(file.target);
    const localPath = assertSafeTargetPath(targetDir, resolve(targetDir, file.target));
    if (!existsSync(localPath)) {
      anyDiff = true;
      console.log(`  [MISSING]   ${file.target} (not installed locally)`);
      continue;
    }

    const localContent = readFileSync(localPath, 'utf8');
    if (sha256(localContent) === sha256(file.content)) {
      console.log(`  [UNCHANGED] ${file.target}`);
      continue;
    }

    anyDiff = true;
    const summary = summarizeLineDiff(localContent, file.content);
    console.log(
      `  [MODIFIED]  ${file.target} (${summary.changedLines} differing line position(s); local ${summary.localLineCount} lines vs registry ${summary.registryLineCount} lines)`,
    );
    for (const line of summary.preview) {
      console.log(`  ${line}`);
    }
    if (summary.changedLines > summary.preview.length) {
      console.log('    ... (diff preview truncated)');
    }
  }

  if (!anyDiff) {
    console.log('All files match registry exactly.');
  }
}

function handleTheme(args, flags, cwd) {
  if (args.length !== 1) {
    throw new Error('Usage: m3x theme <6-digit-hex> [--dir <path>] [--dry-run]');
  }
  const rawHex = args[0];
  const normalized = normalizeHex(rawHex);
  if (!normalized) {
    throw new Error(
      `Invalid hex color "${String(rawHex)}". Expected a 6-digit hex color like "#6750A4" or "006A6A".`,
    );
  }

  const theme = generateThemeFromSeed(normalized);
  if (!theme) {
    throw new Error(`Failed to generate theme from seed "${normalized}".`);
  }

  const lightPrimaryRatio = contrastRatio(theme.light['on-primary'], theme.light.primary);
  const lightSurfaceRatio = contrastRatio(theme.light['on-surface'], theme.light.surface);
  const darkPrimaryRatio = contrastRatio(theme.dark['on-primary'], theme.dark.primary);
  const darkSurfaceRatio = contrastRatio(theme.dark['on-surface'], theme.dark.surface);

  const localCfg = readLocalConfig(cwd);
  const targetDir = resolveTargetDir(flags, cwd, localCfg);
  const relTarget = 'tokens/colors.css';
  const destPath = assertSafeTargetPath(targetDir, resolve(targetDir, relTarget));

  if (!flags.dryRun) {
    mkdirSync(dirname(destPath), { recursive: true });
    writeFileSync(destPath, theme.cssText, 'utf8');
  }

  const modeTag = flags.dryRun ? ' [dry-run]' : '';
  console.log(`[m3x theme${modeTag}] Seed: ${theme.seed}`);
  console.log(
    `  Light Primary Contrast: ${lightPrimaryRatio.toFixed(2)}:1 (${wcagLevel(lightPrimaryRatio)}) | ` +
      `Surface: ${lightSurfaceRatio.toFixed(2)}:1 (${wcagLevel(lightSurfaceRatio)})`,
  );
  console.log(
    `  Dark  Primary Contrast: ${darkPrimaryRatio.toFixed(2)}:1 (${wcagLevel(darkPrimaryRatio)}) | ` +
      `Surface: ${darkSurfaceRatio.toFixed(2)}:1 (${wcagLevel(darkSurfaceRatio)})`,
  );
  console.log(
    `  ${flags.dryRun ? 'Would write' : 'Wrote'}: ${destPath} (${Buffer.byteLength(theme.cssText, 'utf8')} bytes)`,
  );

  if (flags.dryRun) {
    const previewLines = theme.cssText.split('\n').slice(0, 14).join('\n');
    console.log('--- Preview ---\n' + previewLines + '\n... (truncated)');
  }
}

function summarizeStatuses(results) {
  const counts = {
    created: 0,
    overwritten: 0,
    skipped: 0,
    unchanged: 0,
    wouldCreate: 0,
    wouldOverwrite: 0,
  };
  for (const r of results) {
    if (r.status === 'created') counts.created++;
    else if (r.status === 'overwritten') counts.overwritten++;
    else if (r.status === 'skipped') counts.skipped++;
    else if (r.status === 'unchanged') counts.unchanged++;
    else if (r.status === 'would-create') counts.wouldCreate++;
    else if (r.status === 'would-overwrite') counts.wouldOverwrite++;
  }
  return counts;
}

function formatCounts(c) {
  const parts = [];
  if (c.created) parts.push(`${c.created} created`);
  if (c.overwritten) parts.push(`${c.overwritten} overwritten`);
  if (c.wouldCreate) parts.push(`${c.wouldCreate} would-create`);
  if (c.wouldOverwrite) parts.push(`${c.wouldOverwrite} would-overwrite`);
  if (c.unchanged) parts.push(`${c.unchanged} unchanged`);
  if (c.skipped) parts.push(`${c.skipped} skipped`);
  return parts.length > 0 ? parts.join(', ') : 'none';
}

export async function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  const { command, args, flags } = parseCliArgs(argv);

  if (flags.help || command === 'help') {
    printHelp();
    return;
  }

  switch (command) {
    case 'init':
      await handleInit(flags, cwd);
      return;
    case 'list':
      await handleList(flags, cwd);
      return;
    case 'add':
      await handleAdd(args, flags, cwd);
      return;
    case 'diff':
      await handleDiff(args, flags, cwd);
      return;
    case 'theme':
      handleTheme(args, flags, cwd);
      return;
    default:
      throw new Error(`Unknown command "${command}". Run "m3x help" for available commands.`);
  }
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  runCli().catch((err) => {
    console.error(`[m3x error] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
