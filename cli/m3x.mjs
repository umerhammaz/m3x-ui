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
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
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
const DEFAULT_SCHEMA_URL = 'https://m3x.umer.ai/registry/m3x.schema.json';
const MAX_REMOTE_PAYLOAD_BYTES = 5 * 1024 * 1024;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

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

function normalizePathForCompare(pathValue) {
  return process.platform === 'win32' ? pathValue.toLowerCase() : pathValue;
}

function isPathContained(basePath, targetPath) {
  const normBase = normalizePathForCompare(basePath);
  const normTarget = normalizePathForCompare(targetPath);
  const prefix = normBase.endsWith(sep) ? normBase : normBase + sep;
  return normTarget === normBase || normTarget.startsWith(prefix);
}

function resolveNearestExistingRealpath(pathToCheck) {
  let cur = resolve(pathToCheck);
  while (true) {
    let st = null;
    try {
      st = lstatSync(cur);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        const parent = dirname(cur);
        if (parent === cur) return null;
        cur = parent;
        continue;
      }
      throw err;
    }
    if (st.isSymbolicLink() && !existsSync(cur)) {
      throw new Error(`Security error: dangling symlink detected at "${cur}".`);
    }
    return realpathSync(cur);
  }
}

export function assertSafeTargetPath(baseRoot, targetPath) {
  assertNoNullByte(baseRoot, 'base root');
  assertNoNullByte(targetPath, 'target path');
  const resolvedBase = resolve(baseRoot);
  const resolvedTarget = resolve(targetPath);

  if (!isPathContained(resolvedBase, resolvedTarget)) {
    throw new Error(
      `Security error: target path "${resolvedTarget}" escapes project root "${resolvedBase}".`,
    );
  }

  let baseExists = false;
  try {
    const baseStat = lstatSync(resolvedBase);
    if (baseStat.isSymbolicLink() && !existsSync(resolvedBase)) {
      throw new Error(`Security error: dangling symlink at base root "${resolvedBase}".`);
    }
    baseExists = true;
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }

  const realBase = baseExists
    ? realpathSync(resolvedBase)
    : resolveNearestExistingRealpath(resolvedBase);

  let cur = resolvedTarget;
  while (true) {
    let st = null;
    try {
      st = lstatSync(cur);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        if (normalizePathForCompare(cur) === normalizePathForCompare(resolvedBase)) break;
        const parent = dirname(cur);
        if (parent === cur) break;
        cur = parent;
        continue;
      }
      throw err;
    }

    if (st.isSymbolicLink() && !existsSync(cur)) {
      throw new Error(`Security error: dangling symlink detected at "${cur}".`);
    }

    const realCur = realpathSync(cur);
    if (realBase && !isPathContained(realBase, realCur)) {
      throw new Error(
        `Security error: symlink at "${cur}" resolves to "${realCur}", escaping "${realBase}".`,
      );
    }

    if (normalizePathForCompare(cur) === normalizePathForCompare(resolvedBase)) break;
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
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
    const isHttps = url.protocol === 'https:';
    const isLocalHttp =
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]');
    if (!isHttps && !isLocalHttp) {
      throw new Error(
        `Insecure remote registry URL "${input}". Remote registries must use https:// (http:// is allowed only for localhost / 127.0.0.1).`,
      );
    }

    url.search = '';
    url.hash = '';
    let pathname = url.pathname || '/';
    if (pathname.toLowerCase().endsWith('/registry.json')) {
      pathname = pathname.slice(0, -'/registry.json'.length) || '/';
    }
    pathname = pathname.replace(/\/+$/, '');
    url.pathname = pathname || '/';
    const baseUrl = pathname ? url.href.replace(/\/+$/, '') : url.origin;
    const dirHref = `${baseUrl}/`;
    return { kind: 'remote', baseUrl, dirHref };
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

function validateRegistryItemPayload(data, expectedName, sourceLabel, { requireSha256 = false } = {}) {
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
    if (requireSha256 && (typeof file.sha256 !== 'string' || !SHA256_HEX_RE.test(file.sha256))) {
      throw new Error(
        `Integrity check failed: missing or invalid SHA-256 checksum for "${file.target}" in "${expectedName}" from ${sourceLabel}.`,
      );
    }
    if (file.sha256 !== undefined) {
      if (typeof file.sha256 !== 'string' || !SHA256_HEX_RE.test(file.sha256)) {
        throw new Error(
          `Integrity check failed: invalid SHA-256 checksum format for "${file.target}" in "${expectedName}".`,
        );
      }
      if (sha256(file.content) !== file.sha256) {
        throw new Error(
          `Integrity check failed (SHA-256 mismatch) for "${file.target}" in "${expectedName}".`,
        );
      }
    }
  }
  return data;
}

function resolveRemoteRegistryUrl(reg, relPath) {
  const base = new URL(reg.dirHref || `${String(reg.baseUrl).replace(/\/+$/, '')}/`);
  const resolved = new URL(relPath, base);
  if (resolved.origin !== base.origin || !resolved.pathname.startsWith(base.pathname)) {
    throw new Error(
      `Security error: resolved registry URL "${resolved.href}" escapes registry base "${base.href}".`,
    );
  }
  return resolved.href;
}

async function fetchJsonStrict(url) {
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(15000)
    : undefined;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal,
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch "${url}": HTTP ${response.status} ${response.statusText}`);
  }

  const contentLength = response.headers?.get?.('content-length');
  if (contentLength !== null && contentLength !== undefined) {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REMOTE_PAYLOAD_BYTES) {
      throw new Error(
        `Remote registry payload "${url}" exceeds ${MAX_REMOTE_PAYLOAD_BYTES} byte limit (${declaredBytes} bytes).`,
      );
    }
  }

  let rawText;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
        totalBytes += chunk.byteLength;
        if (totalBytes > MAX_REMOTE_PAYLOAD_BYTES) {
          if (typeof reader.cancel === 'function') {
            await reader.cancel().catch(() => {});
          }
          throw new Error(
            `Remote registry payload "${url}" exceeds ${MAX_REMOTE_PAYLOAD_BYTES} byte limit.`,
          );
        }
        chunks.push(chunk);
      }
    } finally {
      reader.releaseLock?.();
    }
    rawText = Buffer.concat(
      chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)),
    ).toString('utf8');
  } else {
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.byteLength > MAX_REMOTE_PAYLOAD_BYTES) {
      throw new Error(
        `Remote registry payload "${url}" exceeds ${MAX_REMOTE_PAYLOAD_BYTES} byte limit (${buf.byteLength} bytes).`,
      );
    }
    rawText = buf.toString('utf8');
  }

  try {
    return JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Invalid JSON in remote registry payload "${url}": ${err.message}`);
  }
}

async function loadRegistryIndex(reg) {
  if (reg.kind === 'local') {
    const indexPath = assertSafeTargetPath(reg.dir, resolve(reg.dir, 'registry.json'));
    if (!existsSync(indexPath)) {
      throw new Error(`Registry index not found at "${indexPath}". Run "build-registry.mjs" first.`);
    }
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(indexPath, 'utf8'));
    } catch (err) {
      throw new Error(`Invalid JSON in registry index "${indexPath}": ${err.message}`);
    }
    return validateRegistryIndexPayload(parsed, indexPath);
  }
  const url = resolveRemoteRegistryUrl(reg, 'registry.json');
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
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(itemPath, 'utf8'));
    } catch (err) {
      throw new Error(`Invalid JSON in registry item "${itemPath}": ${err.message}`);
    }
    return validateRegistryItemPayload(parsed, name, itemPath, { requireSha256: false });
  }
  const url = resolveRemoteRegistryUrl(reg, `items/${encodeURIComponent(name)}.json`);
  const parsed = await fetchJsonStrict(url);
  return validateRegistryItemPayload(parsed, name, url, { requireSha256: true });
}

function readLocalConfig(cwd) {
  const cfgPath = resolve(cwd, 'm3x.json');
  if (!existsSync(cfgPath)) return null;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch (err) {
    throw new Error(`Malformed m3x.json at "${cfgPath}": ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid m3x.json at "${cfgPath}": expected a JSON object.`);
  }
  return parsed;
}

function validateOutputDirField(cwd, rawValue, label) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    throw new Error(`Invalid "${label}" in m3x.json: expected a non-empty path string.`);
  }
  assertNoNullByte(rawValue, label);
  return assertSafeTargetPath(cwd, resolve(cwd, rawValue.trim()));
}

function resolveOutputDirs(flags, cwd, localCfg) {
  if (flags.dir) {
    assertNoNullByte(flags.dir, '--dir');
    const baseDir = resolve(cwd, flags.dir);
    return {
      baseDir,
      tokensDir: resolve(baseDir, 'tokens'),
      coreDir: resolve(baseDir, 'core'),
      componentsDir: resolve(baseDir, 'components'),
    };
  }

  if (localCfg !== null && localCfg.output !== undefined) {
    if (!localCfg.output || typeof localCfg.output !== 'object' || Array.isArray(localCfg.output)) {
      throw new Error('Invalid "output" in m3x.json: expected an object.');
    }
    const out = localCfg.output;
    const hasTokens = out.tokensDir !== undefined;
    const hasCore = out.coreDir !== undefined;
    const hasComps = out.componentsDir !== undefined;

    const defaultBase = resolve(cwd, 'm3x');
    const componentsDir = hasComps
      ? validateOutputDirField(cwd, out.componentsDir, 'output.componentsDir')
      : resolve(defaultBase, 'components');

    const inferredBase = hasComps && posix.basename(componentsDir.replace(/\\/g, '/')) === 'components'
      ? dirname(componentsDir)
      : defaultBase;

    const tokensDir = hasTokens
      ? validateOutputDirField(cwd, out.tokensDir, 'output.tokensDir')
      : resolve(inferredBase, 'tokens');
    const coreDir = hasCore
      ? validateOutputDirField(cwd, out.coreDir, 'output.coreDir')
      : resolve(inferredBase, 'core');

    const baseDir = hasComps && posix.basename(componentsDir.replace(/\\/g, '/')) === 'components'
      ? dirname(componentsDir)
      : inferredBase;

    return { baseDir, tokensDir, coreDir, componentsDir };
  }

  const defaultBase = resolve(cwd, 'm3x');
  return {
    baseDir: defaultBase,
    tokensDir: resolve(defaultBase, 'tokens'),
    coreDir: resolve(defaultBase, 'core'),
    componentsDir: resolve(defaultBase, 'components'),
  };
}

function resolveTargetFileDestination(dirs, relTarget) {
  assertSafeTargetRelPath(relTarget);
  if (relTarget.startsWith('tokens/')) {
    return { baseDir: dirs.tokensDir, relPath: relTarget.slice('tokens/'.length) };
  }
  if (relTarget.startsWith('core/')) {
    return { baseDir: dirs.coreDir, relPath: relTarget.slice('core/'.length) };
  }
  if (relTarget.startsWith('components/')) {
    return { baseDir: dirs.componentsDir, relPath: relTarget.slice('components/'.length) };
  }
  return { baseDir: dirs.baseDir, relPath: relTarget };
}

function resolveRegistrySource(flags, cwd, localCfg) {
  if (flags.registry) {
    return validateRegistryLocation(flags.registry, cwd);
  }
  if (localCfg !== null && Object.prototype.hasOwnProperty.call(localCfg, 'registry')) {
    if (typeof localCfg.registry !== 'string' || !localCfg.registry.trim()) {
      throw new Error('Invalid "registry" field in m3x.json: must be a non-empty path or URL.');
    }
    return validateRegistryLocation(localCfg.registry, cwd);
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
    monochrome: false,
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
    ['monochrome', 'monochrome'],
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
          if (!next || next.startsWith('-')) {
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
  m3x init [--dir <path>] [--registry <pathOrHttpsUrl>] [--overwrite] [--dry-run] [--yes|-y]
  m3x list [--category <name>] [--registry <pathOrHttpsUrl>] [--json]
  m3x add <names...> [--all] [--dir <path>] [--registry <pathOrHttpsUrl>] [--overwrite] [--dry-run] [--yes|-y]
  m3x diff <name> [--dir <path>] [--registry <pathOrHttpsUrl>]
  m3x theme <hex> [--monochrome] [--dir <path>] [--overwrite] [--dry-run] [--yes|-y]
  m3x help

Examples:
  m3x init --dir ./m3x
  m3x list --category "Actions"
  m3x add button dialog snackbar --dir ./m3x
  m3x add --all --dir ./m3x
  m3x diff button --dir ./m3x
  m3x theme "#006A6A" --dir ./m3x
  m3x theme "#111111" --monochrome --dir ./m3x
`);
}

async function handleInit(flags, cwd) {
  const localCfg = readLocalConfig(cwd);
  const dirs = resolveOutputDirs(flags, cwd, localCfg);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const index = await loadRegistryIndex(reg);

  const tokensItem = await loadRegistryItem(reg, 'tokens');
  const coreItem = await loadRegistryItem(reg, 'core');

  const configBaseDir = cwd;
  const configFileName = 'm3x.json';
  const configDest = assertSafeTargetPath(configBaseDir, resolve(configBaseDir, configFileName));

  const registryField =
    reg.kind === 'remote' ? reg.baseUrl : formatRelPosix(configBaseDir, reg.dir);

  const existingTheme =
    localCfg?.theme && typeof localCfg.theme === 'object' && !Array.isArray(localCfg.theme)
      ? localCfg.theme
      : {};

  const configPayload = {
    $schema: DEFAULT_SCHEMA_URL,
    name:
      typeof localCfg?.name === 'string' && localCfg.name.trim()
        ? localCfg.name.trim()
        : 'm3x-ui-project',
    registry: registryField,
    output: {
      tokensDir: formatRelPosix(configBaseDir, dirs.tokensDir),
      coreDir: formatRelPosix(configBaseDir, dirs.coreDir),
      componentsDir: formatRelPosix(configBaseDir, dirs.componentsDir),
    },
    theme: {
      mode: existingTheme.mode || 'light',
      scheme: existingTheme.scheme || 'baseline',
      seedColor: existingTheme.seedColor || '#6750A4',
      motion: existingTheme.motion || 'expressive',
      material: existingTheme.material || 'glass',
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
    const dest = resolveTargetFileDestination(dirs, file.target);
    const res = writeManagedFile(dest.baseDir, dest.relPath, file.content, {
      overwrite: flags.overwrite,
      dryRun: flags.dryRun,
    });
    results.push({ ...res, target: file.target });
  }

  const modeTag = `${flags.dryRun ? ' [dry-run]' : ''}${flags.yes ? ' [yes]' : ''}`;
  console.log(`[m3x init${modeTag}] Registry "${index.name}" v${index.version || '1.0.0'} -> ${dirs.baseDir}`);
  console.log(`  config: ${configDest} (${results[0].status})`);

  const counts = summarizeStatuses(results.slice(1));
  console.log(`  files: ${formatCounts(counts)}`);
  if ((results[0].status === 'skipped' || counts.skipped > 0) && !flags.overwrite) {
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
  const dirs = resolveOutputDirs(flags, cwd, localCfg);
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

  // Ensure tokens & core prerequisites exist (and allow --overwrite to update them)
  const tokensItem = await loadRegistryItem(reg, 'tokens');
  const coreItem = await loadRegistryItem(reg, 'core');

  const prereqResults = [];
  for (const file of [...tokensItem.files, ...coreItem.files]) {
    const dest = resolveTargetFileDestination(dirs, file.target);
    const res = writeManagedFile(dest.baseDir, dest.relPath, file.content, {
      overwrite: flags.overwrite,
      dryRun: flags.dryRun,
    });
    if (res.status !== 'unchanged') {
      prereqResults.push({ ...res, target: file.target });
    }
  }

  const compResults = [];
  for (const item of orderedComponents) {
    for (const file of item.files) {
      const dest = resolveTargetFileDestination(dirs, file.target);
      const res = writeManagedFile(dest.baseDir, dest.relPath, file.content, {
        overwrite: flags.overwrite,
        dryRun: flags.dryRun,
      });
      compResults.push({ ...res, target: file.target });
    }
  }

  const modeTag = `${flags.dryRun ? ' [dry-run]' : ''}${flags.yes ? ' [yes]' : ''}`;
  console.log(
    `[m3x add${modeTag}] Target: ${dirs.componentsDir} | Components: ${orderedComponents.map((c) => c.name).join(', ')}`,
  );
  if (dependencyNames.length > 0) {
    console.log(
      `  resolved registryDependencies${flags.yes ? ' (auto-confirmed)' : ''}: ${dependencyNames.join(', ')}`,
    );
  }
  const prereqCounts = summarizeStatuses(prereqResults);
  if (prereqResults.length > 0) {
    console.log(`  prerequisites (tokens/core): ${formatCounts(prereqCounts)}`);
  }
  const compCounts = summarizeStatuses(compResults);
  console.log(`  component files: ${formatCounts(compCounts)}`);
  for (const r of compResults) {
    if (r.status !== 'unchanged') {
      console.log(`    [${r.status}] ${r.target}`);
    }
  }
  if ((compCounts.skipped > 0 || prereqCounts.skipped > 0) && !flags.overwrite) {
    console.log('  note: existing modified files were skipped (pass --overwrite to replace).');
  }
}

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function summarizeLineDiff(localText, registryText) {
  const localLines = normalizeLineEndings(localText).split('\n');
  const regLines = normalizeLineEndings(registryText).split('\n');

  let prefix = 0;
  const minLen = Math.min(localLines.length, regLines.length);
  while (prefix < minLen && localLines[prefix] === regLines[prefix]) {
    prefix++;
  }

  let localEnd = localLines.length;
  let regEnd = regLines.length;
  while (
    localEnd > prefix &&
    regEnd > prefix &&
    localLines[localEnd - 1] === regLines[regEnd - 1]
  ) {
    localEnd--;
    regEnd--;
  }

  const midLocal = localLines.slice(prefix, localEnd);
  const midReg = regLines.slice(prefix, regEnd);
  const preview = [];
  let addedLines = 0;
  let removedLines = 0;

  if (midReg.length * midLocal.length <= 250000) {
    const m = midReg.length;
    const n = midLocal.length;
    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midReg[i] === midLocal[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m || j < n) {
      if (i < m && j < n && midReg[i] === midLocal[j]) {
        i++;
        j++;
      } else if (j < n && (i === m || dp[i][j + 1] >= dp[i + 1][j])) {
        addedLines++;
        if (preview.length < 20) {
          preview.push(`  L${prefix + j + 1} + (local)    ${midLocal[j]}`);
        }
        j++;
      } else {
        removedLines++;
        if (preview.length < 20) {
          preview.push(`  R${prefix + i + 1} - (registry) ${midReg[i]}`);
        }
        i++;
      }
    }
  } else {
    const midMax = Math.max(midLocal.length, midReg.length);
    for (let k = 0; k < midMax; k++) {
      if (k < midReg.length) {
        removedLines++;
        if (preview.length < 20) {
          preview.push(`  R${prefix + k + 1} - (registry) ${midReg[k]}`);
        }
      }
      if (k < midLocal.length) {
        addedLines++;
        if (preview.length < 20) {
          preview.push(`  L${prefix + k + 1} + (local)    ${midLocal[k]}`);
        }
      }
    }
  }

  return {
    localLineCount: localLines.length,
    registryLineCount: regLines.length,
    addedLines,
    removedLines,
    changedLines: addedLines + removedLines,
    preview,
  };
}

async function handleDiff(args, flags, cwd) {
  if (args.length !== 1) {
    throw new Error('Usage: m3x diff <component-name> [--dir <path>]');
  }
  const name = assertValidComponentId(args[0]);
  const localCfg = readLocalConfig(cwd);
  const dirs = resolveOutputDirs(flags, cwd, localCfg);
  const reg = resolveRegistrySource(flags, cwd, localCfg);
  const item = await loadRegistryItem(reg, name);

  console.log(`[m3x diff] Component "${name}" in ${dirs.componentsDir}`);
  let anyDiff = false;

  for (const file of item.files) {
    const dest = resolveTargetFileDestination(dirs, file.target);
    const localPath = assertSafeTargetPath(dest.baseDir, resolve(dest.baseDir, dest.relPath));
    if (!existsSync(localPath)) {
      anyDiff = true;
      console.log(`  [MISSING]   ${file.target} (not installed locally)`);
      continue;
    }

    const localContent = readFileSync(localPath, 'utf8');
    if (sha256(normalizeLineEndings(localContent)) === sha256(normalizeLineEndings(file.content))) {
      console.log(`  [UNCHANGED] ${file.target}`);
      continue;
    }

    anyDiff = true;
    const summary = summarizeLineDiff(localContent, file.content);
    console.log(
      `  [MODIFIED]  ${file.target} (+${summary.addedLines}/-${summary.removedLines} differing lines; local ${summary.localLineCount} lines vs registry ${summary.registryLineCount} lines)`,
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

function isUntouchedManagedColorsCss(currentContent, localRegDir = null) {
  const norm = normalizeLineEndings(currentContent);
  const candidates = [resolve(CLI_REPO_ROOT, 'src', 'tokens', 'colors.css')];
  for (const regDir of [localRegDir, DEFAULT_BUILTIN_REGISTRY]) {
    if (!regDir) continue;
    const regTokensPath = resolve(regDir, 'items', 'tokens.json');
    if (existsSync(regTokensPath)) {
      try {
        const item = JSON.parse(readFileSync(regTokensPath, 'utf8'));
        const entry = Array.isArray(item?.files)
          ? item.files.find((f) => f?.target === 'tokens/colors.css' && typeof f.content === 'string')
          : null;
        if (entry && normalizeLineEndings(entry.content) === norm) {
          return true;
        }
      } catch {
        // Ignore malformed fallback registry check
      }
    }
  }
  for (const pathCandidate of candidates) {
    if (existsSync(pathCandidate)) {
      const baseline = normalizeLineEndings(readFileSync(pathCandidate, 'utf8'));
      if (norm === baseline) return true;
    }
  }
  const seedMatch = /^\/\* M3X UI Custom Color Theme — Seed: (#[0-9A-Fa-f]{6}) \*\//.exec(norm);
  if (seedMatch) {
    for (const opts of [{}, { variant: 'monochrome' }]) {
      const expected = generateThemeFromSeed(seedMatch[1], opts);
      if (expected && normalizeLineEndings(expected.cssText) === norm) {
        return true;
      }
    }
  }
  return false;
}

function handleTheme(args, flags, cwd) {
  if (args.length !== 1) {
    throw new Error('Usage: m3x theme <6-digit-hex> [--monochrome] [--dir <path>] [--overwrite] [--dry-run] [--yes|-y]');
  }
  const rawHex = args[0];
  const normalized = normalizeHex(rawHex);
  if (!normalized) {
    throw new Error(
      `Invalid hex color "${String(rawHex)}". Expected a 6-digit hex color like "#6750A4" or "006A6A".`,
    );
  }

  const theme = generateThemeFromSeed(normalized, flags.monochrome ? { variant: 'monochrome' } : {});
  if (!theme) {
    throw new Error(`Failed to generate theme from seed "${normalized}".`);
  }

  const lightPrimaryRatio = contrastRatio(theme.light['on-primary'], theme.light.primary);
  const lightSurfaceRatio = contrastRatio(theme.light['on-surface'], theme.light.surface);
  const darkPrimaryRatio = contrastRatio(theme.dark['on-primary'], theme.dark.primary);
  const darkSurfaceRatio = contrastRatio(theme.dark['on-surface'], theme.dark.surface);

  const localCfg = readLocalConfig(cwd);
  const dirs = resolveOutputDirs(flags, cwd, localCfg);
  const relFile = 'colors.css';
  const destPath = assertSafeTargetPath(dirs.tokensDir, resolve(dirs.tokensDir, relFile));

  let localRegDir = null;
  if (localCfg?.registry && typeof localCfg.registry === 'string') {
    try {
      const reg = validateRegistryLocation(localCfg.registry, cwd);
      if (reg.kind === 'local') localRegDir = reg.dir;
    } catch {
      // Ignore invalid registry during local baseline comparison
    }
  }

  let allowOverwrite = Boolean(flags.overwrite || flags.yes);
  if (!allowOverwrite && existsSync(destPath)) {
    allowOverwrite = isUntouchedManagedColorsCss(readFileSync(destPath, 'utf8'), localRegDir);
  }

  const writeRes = writeManagedFile(dirs.tokensDir, relFile, theme.cssText, {
    overwrite: allowOverwrite,
    dryRun: flags.dryRun,
  });

  let cfgResult = null;
  if (localCfg !== null && writeRes.status !== 'skipped') {
    const existingTheme =
      localCfg.theme && typeof localCfg.theme === 'object' && !Array.isArray(localCfg.theme)
        ? localCfg.theme
        : {};
    const updatedCfg = {
      ...localCfg,
      theme: {
        ...existingTheme,
        scheme: 'custom',
        seedColor: theme.seed,
      },
    };
    cfgResult = writeManagedFile(cwd, 'm3x.json', `${JSON.stringify(updatedCfg, null, 2)}\n`, {
      overwrite: true,
      dryRun: flags.dryRun,
    });
  }

  const modeTag = `${flags.dryRun ? ' [dry-run]' : ''}${flags.yes ? ' [yes]' : ''}`;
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
    `  [${writeRes.status}] ${destPath} (${Buffer.byteLength(theme.cssText, 'utf8')} bytes)`,
  );
  if (writeRes.status === 'skipped') {
    console.log('  note: existing customized colors.css was skipped (pass --overwrite to replace).');
  }
  if (cfgResult && cfgResult.status !== 'unchanged') {
    console.log(`  config: ${cfgResult.path} (${cfgResult.status})`);
  }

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

function isCliEntrypoint() {
  if (!process.argv?.[1]) return false;
  try {
    return (
      normalizePathForCompare(realpathSync(process.argv[1])) ===
      normalizePathForCompare(realpathSync(fileURLToPath(import.meta.url)))
    );
  } catch {
    return false;
  }
}

if (isCliEntrypoint()) {
  runCli().catch((err) => {
    console.error(`[m3x error] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
