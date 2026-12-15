#!/usr/bin/env node
/**
 * M3X UI Registry Compiler & Bundle Generator
 *
 * Validates all tokens, core modules, and components under `src/`, verifies
 * security invariants (zero <script>, zero inline on* handlers, valid dependency
 * graph with zero cycles), normalizes documentation metadata, and generates:
 *   - registry/registry.schema.json
 *   - registry/m3x.schema.json
 *   - registry/registry.json
 *   - registry/items/{tokens,core,<component>}.json
 *   - docs/site/data/catalog.json
 *   - docs/site/css/m3x-all.css
 *   - docs/site/css/m3x-core.css
 *   - docs/site/css/m3x-rest.css
 *   - docs/site/js/m3x-all.js
 *   - docs/site/js/m3x-bundle.js
 *   - docs/site/js/m3x-shell.js
 *   - docs/site/js/m3x-extended.js
 *
 * Zero npm dependencies: uses only node:* standard built-ins.
 */

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

const SRC_DIR = resolve(ROOT_DIR, 'src');
const TOKENS_DIR = resolve(SRC_DIR, 'tokens');
const CORE_DIR = resolve(SRC_DIR, 'core');
const COMPONENTS_DIR = resolve(SRC_DIR, 'components');

const REGISTRY_DIR = resolve(ROOT_DIR, 'registry');
const REGISTRY_ITEMS_DIR = resolve(REGISTRY_DIR, 'items');
const DOCS_SITE_DIR = resolve(ROOT_DIR, 'docs', 'site');

export const OFFICIAL_CATEGORIES = Object.freeze([
  'Actions',
  'Forms and Inputs',
  'Navigation',
  'Surfaces and Containers',
  'Feedback and Notifications',
  'Overlays',
  'Data Display',
  'Layout and Structure',
  'Utilities',
]);

const CATEGORY_SET = new Set(OFFICIAL_CATEGORIES);

export const OVERVIEW_COMPONENTS = Object.freeze([
  'badge',
  'button',
  'button-group',
  'chip',
  'dialog',
  'icon-button',
  'loading-indicator',
  'navigation-drawer',
  'popover',
  'progress-indicator',
  'slider',
  'snackbar',
  'split-button',
  'switch',
]);

const OVERVIEW_COMPONENT_SET = new Set(OVERVIEW_COMPONENTS);

const TOKEN_INLINE_ORDER = [
  'colors.css',
  'typography.css',
  'shapes.css',
  'motion.css',
  'elevation.css',
  'state-layers.css',
  'spacing.css',
  'materials.css',
];

const CORE_FILES_ORDER = ['m3x.js', 'spring.js', 'theme.js'];

const COMPONENT_ID_RE = /^[a-z0-9-]+$/;
const SAFE_FILENAME_RE = /^[a-z0-9.-]+$/;
const SCRIPT_TAG_RE = /<\s*script\b/i;
const INLINE_EVENT_RE = /\bon[a-z]{2,}\s*=/i;
const UNSAFE_URI_ATTR_RE = /\b(?:href|src|action|formaction)\s*=\s*['"]?\s*(?:javascript|vbscript):/i;
const CORE_IMPORT_RE = /from\s+['"]\.\.\/\.\.\/core\/([a-zA-Z0-9._-]+)['"]/g;
const EXPORTED_IDENT_RE = /export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;

function sha256(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function assertSafeInside(baseDir, targetPath) {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const prefix = resolvedBase.endsWith(sep) ? resolvedBase : resolvedBase + sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`Security boundary violation: "${resolvedTarget}" escapes "${resolvedBase}".`);
  }
}

function writeTextSafe(baseDir, targetPath, text) {
  assertSafeInside(baseDir, targetPath);
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, text, 'utf8');
}

function writeJsonSafe(baseDir, targetPath, data) {
  writeTextSafe(baseDir, targetPath, `${JSON.stringify(data, null, 2)}\n`);
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'demo';
}

function validateHtmlSafety(html, label) {
  if (typeof html !== 'string') {
    throw new Error(`[validate] ${label}: HTML content must be a string.`);
  }
  if (SCRIPT_TAG_RE.test(html)) {
    throw new Error(`[security] ${label}: Forbidden <script> tag detected.`);
  }
  if (INLINE_EVENT_RE.test(html)) {
    throw new Error(`[security] ${label}: Forbidden inline event handler (on*=) detected.`);
  }
  if (UNSAFE_URI_ATTR_RE.test(html)) {
    throw new Error(`[security] ${label}: Forbidden unsafe URI (javascript:/vbscript:) detected.`);
  }
}

function parseExportedNames(jsText) {
  const names = new Set();
  for (const match of jsText.matchAll(EXPORTED_IDENT_RE)) {
    names.add(match[1]);
  }
  return names;
}

function detectCoreDependencies(jsText, availableCoreFiles, compName) {
  const deps = new Set();
  for (const match of jsText.matchAll(CORE_IMPORT_RE)) {
    const coreFile = match[1];
    if (!availableCoreFiles.has(coreFile)) {
      throw new Error(`[validate] Component "${compName}" imports unknown core file "../../core/${coreFile}".`);
    }
    deps.add(coreFile);
  }
  return Array.from(deps).sort();
}

function resolveVariantSelector(compName, variantName, cssText, htmlText) {
  const candidates = [
    `.m3-${compName}--${variantName}`,
    `.m3-${compName}-${variantName}`,
    `.m3-${compName}-group--${variantName}`,
    `.m3-${compName}__${variantName}`,
  ];

  for (const sel of candidates) {
    if (cssText.includes(sel)) {
      return sel;
    }
  }

  if (variantName === 'large-expressive' && cssText.includes(`.m3-${compName}--large`)) {
    return `.m3-${compName}--large`;
  }
  if (variantName === 'with-icons' && cssText.includes(`.m3-${compName}__icon`)) {
    return `.m3-${compName}__icon`;
  }
  if (variantName === 'expandable-view' && cssText.includes(`.m3-${compName}__view`)) {
    return `.m3-${compName}__view`;
  }
  if (variantName === 'pill-bar' && cssText.includes(`.m3-${compName}__bar`)) {
    return `.m3-${compName}__bar`;
  }
  if (variantName === 'textarea' && htmlText.includes(`<textarea`)) {
    return `textarea.m3-${compName}__field`;
  }

  const baseDefaults = new Set([
    'default',
    'standard',
    'filled',
    'inline',
    'continuous',
    'vertical',
    'none',
    'horizontal',
  ]);
  if (baseDefaults.has(variantName) && cssText.includes(`.m3-${compName}`)) {
    return `.m3-${compName}`;
  }

  return `.m3-${compName}--${variantName}`;
}

function normalizeVariants(compName, rawVariants, cssText, htmlText) {
  const normalized = [];

  if (Array.isArray(rawVariants)) {
    for (const entry of rawVariants) {
      if (typeof entry === 'string') {
        const name = entry.trim();
        normalized.push({
          group: 'variant',
          name,
          label: name,
          selector: resolveVariantSelector(compName, name, cssText, htmlText),
          description: '',
        });
      } else if (entry && typeof entry === 'object') {
        const name = String(entry.name ?? entry.label ?? '').trim();
        const label = String(entry.label ?? entry.name ?? '').trim();
        const explicitSelector = entry.selector ?? entry.class ?? entry.classOrAttr ?? '';
        const selector = String(explicitSelector).trim() || resolveVariantSelector(compName, name, cssText, htmlText);
        normalized.push({
          group: String(entry.group ?? 'variant').trim() || 'variant',
          name,
          label: label || name,
          selector,
          description: String(entry.description ?? '').trim(),
        });
      }
    }
    return normalized;
  }

  if (rawVariants && typeof rawVariants === 'object') {
    for (const [group, values] of Object.entries(rawVariants)) {
      const list = Array.isArray(values) ? values : [values];
      for (const rawVal of list) {
        const name = String(rawVal).trim();
        normalized.push({
          group: String(group).trim(),
          name,
          label: name,
          selector: resolveVariantSelector(compName, name, cssText, htmlText),
          description: `${group} variant`,
        });
      }
    }
  }

  return normalized;
}

function normalizeStates(rawStates) {
  if (!Array.isArray(rawStates)) return [];
  const seen = new Set();
  const out = [];
  for (const state of rawStates) {
    const val = String(state ?? '').trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

function normalizeTokens(rawTokens) {
  if (!Array.isArray(rawTokens)) return [];
  const seen = new Set();
  const out = [];
  for (const tok of rawTokens) {
    const val = String(tok ?? '').trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

function normalizeAccessibility(rawA11y) {
  const a = rawA11y && typeof rawA11y === 'object' ? rawA11y : {};

  const roles = Array.isArray(a.roles)
    ? a.roles.map((r) => String(r).trim()).filter(Boolean)
    : typeof a.role === 'string' && a.role.trim()
      ? [a.role.trim()]
      : [];

  const role =
    typeof a.role === 'string' && a.role.trim()
      ? a.role.trim()
      : roles.join('; ');

  const keyboard = Array.isArray(a.keyboard)
    ? a.keyboard.map((k) => String(k).trim()).filter(Boolean)
    : [];

  const aria = [
    ...(Array.isArray(a.aria) ? a.aria.map((x) => String(x).trim()).filter(Boolean) : []),
    ...(Array.isArray(a.attributes) ? a.attributes.map((x) => String(x).trim()).filter(Boolean) : []),
  ];

  const notes = [
    ...(typeof a.notes === 'string' && a.notes.trim() ? [a.notes.trim()] : []),
    ...(Array.isArray(a.notes) ? a.notes.map((n) => String(n).trim()).filter(Boolean) : []),
    ...(typeof a.reducedMotion === 'string' && a.reducedMotion.trim()
      ? [`Reduced motion: ${a.reducedMotion.trim()}`]
      : []),
  ];

  const reducedMotion =
    typeof a.reducedMotion === 'string' && a.reducedMotion.trim()
      ? a.reducedMotion.trim()
      : null;

  return {
    role,
    roles,
    keyboard,
    aria,
    notes,
    reducedMotion,
  };
}

function normalizeDemos(compName, rawDemos) {
  if (!Array.isArray(rawDemos)) return [];
  return rawDemos.map((demo, idx) => {
    if (!demo || typeof demo !== 'object') {
      throw new Error(`[validate] Component "${compName}" demo[${idx}] must be an object.`);
    }
    const title = String(demo.title ?? `Demo ${idx + 1}`).trim();
    const id = String(demo.id ?? `${compName}-${slugify(title)}`).trim();
    const description = String(demo.description ?? '').trim();
    const html = String(demo.html ?? '');
    validateHtmlSafety(html, `src/components/${compName}/meta.json demos[${idx}] (${id})`);
    return { id, title, description, html };
  });
}

function validateNoCircularDependencies(componentMap) {
  const state = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = visited
  const stack = [];

  function dfs(name) {
    const s = state.get(name) ?? 0;
    if (s === 2) return;
    if (s === 1) {
      const cycleStart = stack.indexOf(name);
      const cyclePath = [...stack.slice(cycleStart), name].join(' -> ');
      throw new Error(`[validate] Circular registryDependencies detected: ${cyclePath}`);
    }

    state.set(name, 1);
    stack.push(name);

    const comp = componentMap.get(name);
    for (const dep of comp.registryDependencies) {
      if (!componentMap.has(dep)) {
        throw new Error(`[validate] Component "${name}" references unknown registryDependency "${dep}".`);
      }
      dfs(dep);
    }

    stack.pop();
    state.set(name, 2);
  }

  for (const name of componentMap.keys()) {
    dfs(name);
  }
}

function buildRegistrySchema() {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: 'https://m3x-ui.local/schemas/registry.schema.json',
    title: 'M3X UI Component Registry Schema',
    description: 'Schema for M3X UI registry.json index and registry item manifests.',
    type: 'object',
    required: ['name', 'items'],
    properties: {
      $schema: { type: 'string' },
      name: { type: 'string', minLength: 1 },
      version: { type: 'string', minLength: 1 },
      generatedAt: { type: 'string' },
      categories: {
        type: 'array',
        items: { type: 'string', enum: OFFICIAL_CATEGORIES },
      },
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: ['name', 'type', 'files'],
          properties: {
            name: { type: 'string', pattern: '^[a-z0-9-]+$' },
            type: { type: 'string', enum: ['registry:style', 'registry:lib', 'registry:component'] },
            title: { type: 'string' },
            category: { type: 'string', enum: OFFICIAL_CATEGORIES },
            description: { type: 'string' },
            interactive: { type: 'boolean' },
            registryDependencies: {
              type: 'array',
              items: { type: 'string', pattern: '^[a-z0-9-]+$' },
            },
            coreDependencies: {
              type: 'array',
              items: { type: 'string' },
            },
            sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
            files: {
              type: 'array',
              items: {
                type: 'object',
                required: ['path', 'target', 'sha256'],
                properties: {
                  path: { type: 'string' },
                  target: { type: 'string', pattern: '^[a-zA-Z0-9._/-]+$' },
                  type: { type: 'string', enum: ['registry:style', 'registry:lib', 'registry:component'] },
                  content: { type: 'string' },
                  sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                },
              },
            },
          },
        },
      },
    },
  };
}

function buildM3xConfigSchema() {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: 'https://m3x-ui.local/schemas/m3x.schema.json',
    title: 'M3X UI Project Configuration Schema',
    description: 'Schema for m3x.json project configuration files.',
    type: 'object',
    required: ['name', 'registry', 'output'],
    properties: {
      $schema: { type: 'string' },
      name: { type: 'string', minLength: 1 },
      registry: { type: 'string', minLength: 1 },
      output: {
        type: 'object',
        required: ['tokensDir', 'coreDir', 'componentsDir'],
        properties: {
          tokensDir: { type: 'string', minLength: 1 },
          coreDir: { type: 'string', minLength: 1 },
          componentsDir: { type: 'string', minLength: 1 },
        },
      },
      theme: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['light', 'dark', 'system'] },
          scheme: { type: 'string', enum: ['baseline', 'berry', 'ocean', 'forest', 'monochrome', 'custom'] },
          seedColor: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
          motion: { type: 'string', enum: ['expressive', 'standard'] },
          material: { type: 'string', enum: ['glass', 'solid'] },
        },
      },
    },
  };
}

function collectTokenFiles() {
  if (!existsSync(TOKENS_DIR)) {
    throw new Error(`[validate] Missing tokens directory: ${TOKENS_DIR}`);
  }
  const actual = readdirSync(TOKENS_DIR).filter((f) => f.endsWith('.css')).sort();
  const ordered = [];
  for (const name of TOKEN_INLINE_ORDER) {
    if (!actual.includes(name)) {
      throw new Error(`[validate] Missing required token CSS file: src/tokens/${name}`);
    }
    ordered.push(name);
  }
  if (!actual.includes('index.css')) {
    throw new Error('[validate] Missing required token entry file: src/tokens/index.css');
  }
  ordered.push('index.css');
  for (const name of actual) {
    if (!ordered.includes(name)) ordered.push(name);
  }

  return ordered.map((file) => {
    const absPath = resolve(TOKENS_DIR, file);
    const content = readFileSync(absPath, 'utf8');
    if (!content.trim()) {
      throw new Error(`[validate] Token file src/tokens/${file} is empty.`);
    }
    return {
      file,
      path: posix.join('src', 'tokens', file),
      target: posix.join('tokens', file),
      type: 'registry:style',
      content,
      sha256: sha256(content),
    };
  });
}

function collectCoreFiles() {
  if (!existsSync(CORE_DIR)) {
    throw new Error(`[validate] Missing core directory: ${CORE_DIR}`);
  }
  const actual = readdirSync(CORE_DIR).filter((f) => f.endsWith('.js')).sort();
  for (const required of CORE_FILES_ORDER) {
    if (!actual.includes(required)) {
      throw new Error(`[validate] Missing required core file: src/core/${required}`);
    }
  }

  return actual.map((file) => {
    const absPath = resolve(CORE_DIR, file);
    const content = readFileSync(absPath, 'utf8');
    if (!content.trim()) {
      throw new Error(`[validate] Core file src/core/${file} is empty.`);
    }
    return {
      file,
      path: posix.join('src', 'core', file),
      target: posix.join('core', file),
      type: 'registry:lib',
      content,
      sha256: sha256(content),
      exports: parseExportedNames(content),
    };
  });
}

function collectComponents(availableCoreSet) {
  if (!existsSync(COMPONENTS_DIR)) {
    throw new Error(`[validate] Missing components directory: ${COMPONENTS_DIR}`);
  }
  const dirs = readdirSync(COMPONENTS_DIR)
    .filter((entry) => statSync(resolve(COMPONENTS_DIR, entry)).isDirectory())
    .sort();

  if (dirs.length === 0) {
    throw new Error('[validate] No components found under src/components/.');
  }

  const componentMap = new Map();

  for (const dirName of dirs) {
    if (!COMPONENT_ID_RE.test(dirName)) {
      throw new Error(`[validate] Invalid component directory name "${dirName}" (must match /^[a-z0-9-]+$/).`);
    }

    const compDir = resolve(COMPONENTS_DIR, dirName);
    const metaPath = resolve(compDir, 'meta.json');
    if (!existsSync(metaPath)) {
      throw new Error(`[validate] Component "${dirName}" is missing meta.json.`);
    }

    let meta;
    try {
      meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    } catch (err) {
      throw new Error(`[validate] Component "${dirName}" has invalid meta.json: ${err.message}`);
    }

    if (!meta || typeof meta !== 'object') {
      throw new Error(`[validate] Component "${dirName}" meta.json must be a JSON object.`);
    }
    if (meta.name !== dirName) {
      throw new Error(`[validate] Component "${dirName}" meta.name "${meta.name}" does not match folder name.`);
    }
    if (!CATEGORY_SET.has(meta.category)) {
      throw new Error(
        `[validate] Component "${dirName}" has invalid category "${meta.category}". Expected one of: ${OFFICIAL_CATEGORIES.join(', ')}`,
      );
    }
    if (typeof meta.title !== 'string' || !meta.title.trim()) {
      throw new Error(`[validate] Component "${dirName}" is missing non-empty meta.title.`);
    }
    if (typeof meta.description !== 'string' || !meta.description.trim()) {
      throw new Error(`[validate] Component "${dirName}" is missing non-empty meta.description.`);
    }
    if (!meta.files || typeof meta.files !== 'object') {
      throw new Error(`[validate] Component "${dirName}" is missing meta.files object.`);
    }

    const htmlFile = meta.files.html;
    const cssFile = meta.files.css;
    const jsFile = meta.files.js ?? null;

    if (typeof htmlFile !== 'string' || !SAFE_FILENAME_RE.test(htmlFile)) {
      throw new Error(`[validate] Component "${dirName}" invalid meta.files.html "${htmlFile}".`);
    }
    if (typeof cssFile !== 'string' || !SAFE_FILENAME_RE.test(cssFile)) {
      throw new Error(`[validate] Component "${dirName}" invalid meta.files.css "${cssFile}".`);
    }
    if (jsFile !== null && (typeof jsFile !== 'string' || !SAFE_FILENAME_RE.test(jsFile))) {
      throw new Error(`[validate] Component "${dirName}" invalid meta.files.js "${jsFile}".`);
    }

    const htmlPath = resolve(compDir, htmlFile);
    const cssPath = resolve(compDir, cssFile);
    assertSafeInside(compDir, htmlPath);
    assertSafeInside(compDir, cssPath);

    if (!existsSync(htmlPath)) {
      throw new Error(`[validate] Component "${dirName}" referenced HTML missing: ${htmlFile}`);
    }
    if (!existsSync(cssPath)) {
      throw new Error(`[validate] Component "${dirName}" referenced CSS missing: ${cssFile}`);
    }

    const htmlContent = readFileSync(htmlPath, 'utf8');
    const cssContent = readFileSync(cssPath, 'utf8');
    validateHtmlSafety(htmlContent, `src/components/${dirName}/${htmlFile}`);

    let jsContent = null;
    let jsExports = new Set();
    let coreDependencies = [];
    if (jsFile) {
      const jsPath = resolve(compDir, jsFile);
      assertSafeInside(compDir, jsPath);
      if (!existsSync(jsPath)) {
        throw new Error(`[validate] Component "${dirName}" referenced JS missing: ${jsFile}`);
      }
      jsContent = readFileSync(jsPath, 'utf8');
      jsExports = parseExportedNames(jsContent);
      coreDependencies = detectCoreDependencies(jsContent, availableCoreSet, dirName);
    }

    const rawRegDeps = meta.registryDependencies ?? [];
    if (!Array.isArray(rawRegDeps)) {
      throw new Error(`[validate] Component "${dirName}" registryDependencies must be an array.`);
    }
    const registryDependencies = rawRegDeps.map((dep) => {
      const id = String(dep);
      if (!COMPONENT_ID_RE.test(id)) {
        throw new Error(`[validate] Component "${dirName}" has invalid dependency name "${id}".`);
      }
      return id;
    });

    const files = [
      {
        file: htmlFile,
        path: posix.join('src', 'components', dirName, htmlFile),
        target: posix.join('components', dirName, htmlFile),
        type: 'registry:component',
        content: htmlContent,
        sha256: sha256(htmlContent),
      },
      {
        file: cssFile,
        path: posix.join('src', 'components', dirName, cssFile),
        target: posix.join('components', dirName, cssFile),
        type: 'registry:component',
        content: cssContent,
        sha256: sha256(cssContent),
      },
    ];
    if (jsFile && jsContent !== null) {
      files.push({
        file: jsFile,
        path: posix.join('src', 'components', dirName, jsFile),
        target: posix.join('components', dirName, jsFile),
        type: 'registry:component',
        content: jsContent,
        sha256: sha256(jsContent),
      });
    }

    const itemHash = sha256(files.map((f) => `${f.target}:${f.sha256}`).join('\n'));
    const normalizedVariants = normalizeVariants(dirName, meta.variants, cssContent, htmlContent);
    const normalizedStates = normalizeStates(meta.states);
    const normalizedTokens = normalizeTokens(meta.tokens);
    const normalizedA11y = normalizeAccessibility(meta.accessibility);
    const normalizedDemos = normalizeDemos(dirName, meta.demos);

    componentMap.set(dirName, {
      name: dirName,
      title: meta.title.trim(),
      category: meta.category,
      description: meta.description.trim(),
      interactive: Boolean(jsFile),
      expressiveFeatures: Array.isArray(meta.expressiveFeatures)
        ? meta.expressiveFeatures.map((x) => String(x).trim()).filter(Boolean)
        : [],
      registryDependencies,
      coreDependencies,
      variants: normalizedVariants,
      states: normalizedStates,
      accessibility: normalizedA11y,
      tokens: normalizedTokens,
      demos: normalizedDemos,
      fileNames: { html: htmlFile, css: cssFile, js: jsFile },
      files,
      code: {
        html: htmlContent,
        css: cssContent,
        js: jsContent,
      },
      jsExports,
      sha256: itemHash,
    });
  }

  validateNoCircularDependencies(componentMap);
  return componentMap;
}

function toImportPath(absPath) {
  return resolve(absPath).split(sep).join('/');
}

function normalizePathKey(absPath) {
  const norm = toImportPath(absPath);
  return process.platform === 'win32' ? norm.toLowerCase() : norm;
}

function splitTokenLayeredCss(cssText) {
  const len = cssText.length;
  const layered = [];
  const utilities = [];
  let start = 0;
  let i = 0;
  const pushItem = (raw, isBlock, prelude) => {
    const t = raw.trim();
    if (!t) return;
    if (isBlock) {
      const m = /^@layer\s+(m3\.tokens|m3\.base)\b/i.exec(prelude);
      if (m) layered.push(t);
      else utilities.push(t);
    } else if (!t.startsWith('@import ') && !/^@layer\s+[A-Za-z0-9_.,\s-]+;$/i.test(t)) {
      utilities.push(t);
    }
  };
  while (i < len) {
    const ch = cssText[i];
    if (ch === '"' || ch === "'") {
      const q = ch; i += 1;
      while (i < len) { if (cssText[i] === '\\') { i += 2; continue; } if (cssText[i] === q) { i += 1; break; } i += 1; }
      continue;
    }
    if (ch === '/' && cssText[i + 1] === '*') {
      const end = cssText.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (ch === '{') {
      const prelude = cssText.slice(start, i).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      let depth = 1; i += 1;
      while (i < len && depth > 0) {
        const c = cssText[i];
        if (c === '"' || c === "'") {
          const q = c; i += 1;
          while (i < len) { if (cssText[i] === '\\') { i += 2; continue; } if (cssText[i] === q) { i += 1; break; } i += 1; }
          continue;
        }
        if (c === '/' && cssText[i + 1] === '*') {
          const end = cssText.indexOf('*/', i + 2);
          i = end === -1 ? len : end + 2;
          continue;
        }
        if (c === '{') depth += 1;
        else if (c === '}') depth -= 1;
        i += 1;
      }
      pushItem(cssText.slice(start, i), true, prelude);
      start = i;
      continue;
    }
    if (ch === ';') {
      pushItem(cssText.slice(start, i + 1), false, '');
      i += 1; start = i;
      continue;
    }
    i += 1;
  }
  if (start < len) pushItem(cssText.slice(start), false, '');
  return { layered: layered.join('\n\n'), utilities: utilities.join('\n\n') };
}

function buildBundledCss(tokenFiles, components, { includeTokens = true, title = 'M3X UI Complete CSS Bundle (Tokens + Base + All Components)' } = {}) {
  const tokenMap = new Map(tokenFiles.map((t) => [t.file, t.content]));
  const chunks = [
    '/* ==========================================================================',
    ` * ${title}`,
    ' * AUTO-GENERATED by scripts/build-registry.mjs — DO NOT EDIT MANUALLY',
    ' * ========================================================================== */',
    '',
  ];
  const utilityChunks = [];

  if (includeTokens) {
    chunks.push('@layer m3.tokens, m3.base;');
    chunks.push('');

    for (const fileName of TOKEN_INLINE_ORDER) {
      const { layered, utilities } = splitTokenLayeredCss(tokenMap.get(fileName));
      if (layered) {
        chunks.push(`/* --- Tokens: src/tokens/${fileName} --- */`);
        chunks.push(layered);
        chunks.push('');
      }
      if (utilities) {
        utilityChunks.push(`/* --- Utilities: src/tokens/${fileName} --- */`);
        utilityChunks.push(utilities);
        utilityChunks.push('');
      }
    }

    const { layered: idxLayered, utilities: idxUtilities } = splitTokenLayeredCss(tokenMap.get('index.css'));
    if (idxLayered) {
      chunks.push('/* --- Base Layer: src/tokens/index.css --- */');
      chunks.push(idxLayered);
      chunks.push('');
    }
    if (idxUtilities) {
      chunks.push('/* --- Base Armor: src/tokens/index.css --- */');
      chunks.push(idxUtilities);
      chunks.push('');
    }
  }

  for (const comp of components) {
    chunks.push(`/* === Component: ${comp.name} (${comp.category}) === */`);
    chunks.push(comp.code.css.trimEnd());
    chunks.push('');
  }

  if (utilityChunks.length) {
    chunks.push(...utilityChunks);
  }

  return `${chunks.join('\n')}\n`;
}

export function buildShellEntrySource(coreFiles, components, { absolute = false } = {}) {
  const coreByName = new Map(coreFiles.map((c) => [c.file, c]));
  const m3xExports = Array.from(coreByName.get('m3x.js')?.exports ?? []);
  const springExports = Array.from(coreByName.get('spring.js')?.exports ?? []);
  const themeExports = Array.from(coreByName.get('theme.js')?.exports ?? []);

  const coreSpecifier = (file) =>
    absolute ? toImportPath(resolve(CORE_DIR, file)) : `../../../src/core/${file}`;
  const compSpecifier = (comp) =>
    absolute
      ? toImportPath(resolve(COMPONENTS_DIR, comp.name, comp.fileNames.js))
      : `../../../src/components/${comp.name}/${comp.fileNames.js}`;

  const shellInteractive = components.filter(
    (c) => OVERVIEW_COMPONENT_SET.has(c.name) && c.interactive && c.fileNames.js,
  );

  const lines = [
    '/**',
    ' * M3X UI Shell ES6+ Bundle (Core Runtime + Overview Interactive Components)',
    ' * AUTO-GENERATED by scripts/build-registry.mjs — DO NOT EDIT MANUALLY',
    ' */',
    '',
    `import { initAll } from ${JSON.stringify(coreSpecifier('m3x.js'))};`,
    '',
    'export {',
    ...m3xExports.map((s) => `  ${s},`),
    `} from ${JSON.stringify(coreSpecifier('m3x.js'))};`,
    '',
    'export {',
    ...springExports.map((s) => `  ${s},`),
    `} from ${JSON.stringify(coreSpecifier('spring.js'))};`,
    '',
    'export {',
    ...themeExports.map((s) => `  ${s},`),
    `} from ${JSON.stringify(coreSpecifier('theme.js'))};`,
    '',
  ];

  for (const comp of shellInteractive) {
    const spec = compSpecifier(comp);
    const exportsList = Array.from(comp.jsExports ?? []);
    if (exportsList.length > 0) {
      lines.push(`export { ${exportsList.join(', ')} } from ${JSON.stringify(spec)};`);
    } else {
      lines.push(`import ${JSON.stringify(spec)};`);
    }
  }

  lines.push('');
  lines.push('/**');
  lines.push(' * Initializes all registered M3X components inside `root`.');
  lines.push(' * @param {ParentNode} [root=document]');
  lines.push(' */');
  lines.push('export function initAllComponents(root = typeof document !== "undefined" ? document : null) {');
  lines.push('  return initAll(root);');
  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function buildExtendedEntrySource(components, { absolute = false } = {}) {
  const compSpecifier = (comp) =>
    absolute
      ? toImportPath(resolve(COMPONENTS_DIR, comp.name, comp.fileNames.js))
      : `../../../src/components/${comp.name}/${comp.fileNames.js}`;

  const extendedInteractive = components.filter(
    (c) => !OVERVIEW_COMPONENT_SET.has(c.name) && c.interactive && c.fileNames.js,
  );

  const lines = [
    '/**',
    ' * M3X UI Extended ES6+ Bundle (Remaining Interactive Components)',
    ' * AUTO-GENERATED by scripts/build-registry.mjs — DO NOT EDIT MANUALLY',
    ' * Imports core runtime singletons externally from ./m3x-shell.js when bundled.',
    ' */',
    '',
  ];

  for (const comp of extendedInteractive) {
    const spec = compSpecifier(comp);
    const exportsList = Array.from(comp.jsExports ?? []);
    if (exportsList.length > 0) {
      lines.push(`export { ${exportsList.join(', ')} } from ${JSON.stringify(spec)};`);
    } else {
      lines.push(`import ${JSON.stringify(spec)};`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

function buildBundledJs(coreFiles, components) {
  const coreByName = new Map(coreFiles.map((c) => [c.file, c]));
  const m3xExports = Array.from(coreByName.get('m3x.js')?.exports ?? []);
  const springExports = Array.from(coreByName.get('spring.js')?.exports ?? []);
  const themeExports = Array.from(coreByName.get('theme.js')?.exports ?? []);

  const lines = [
    '/**',
    ' * M3X UI Complete ES6+ Bundle (Core Runtime + All Interactive Components)',
    ' * AUTO-GENERATED by scripts/build-registry.mjs — DO NOT EDIT MANUALLY',
    ' */',
    '',
    `import { initAll } from '../../../src/core/m3x.js';`,
    '',
    'export {',
    ...m3xExports.map((s) => `  ${s},`),
    `} from '../../../src/core/m3x.js';`,
    '',
    'export {',
    ...springExports.map((s) => `  ${s},`),
    `} from '../../../src/core/spring.js';`,
    '',
    'export {',
    ...themeExports.map((s) => `  ${s},`),
    `} from '../../../src/core/theme.js';`,
    '',
  ];

  const interactiveComponents = components.filter((c) => c.interactive && c.fileNames.js);

  for (const comp of interactiveComponents) {
    const relImport = `../../../src/components/${comp.name}/${comp.fileNames.js}`;
    if (comp.name === 'snackbar') {
      const snackbarNamed = ['showSnackbar', 'dismissSnackbar', 'clearSnackbarQueue'].filter((sym) =>
        comp.jsExports.has(sym),
      );
      if (snackbarNamed.length > 0) {
        lines.push(`export { ${snackbarNamed.join(', ')} } from '${relImport}';`);
        continue;
      }
    }
    if (comp.name === 'expressive-shapes') {
      const shapeNamed = ['M3_SHAPES', 'M3_SHAPE_NAMES', 'createShapeSvg'].filter((sym) =>
        comp.jsExports.has(sym),
      );
      if (shapeNamed.length > 0) {
        lines.push(`export { ${shapeNamed.join(', ')} } from '${relImport}';`);
        continue;
      }
    }
    lines.push(`import '${relImport}';`);
  }

  lines.push('');
  lines.push('/**');
  lines.push(' * Initializes all registered M3X components inside `root`.');
  lines.push(' * @param {ParentNode} [root=document]');
  lines.push(' */');
  lines.push('export function initAllComponents(root = typeof document !== "undefined" ? document : null) {');
  lines.push('  return initAll(root);');
  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function buildRegistry() {
  const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'package.json'), 'utf8'));
  const version = String(pkg.version || '1.0.0');
  const generatedAt = new Date().toISOString();

  const tokenFiles = collectTokenFiles();
  const coreFiles = collectCoreFiles();
  const availableCoreSet = new Set(coreFiles.map((f) => f.file));
  const componentMap = collectComponents(availableCoreSet);
  for (const name of OVERVIEW_COMPONENTS) {
    if (!componentMap.has(name)) {
      throw new Error(`[validate] OVERVIEW_COMPONENTS references unknown component "${name}".`);
    }
  }
  const components = Array.from(componentMap.values());

  // Schemas
  writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_DIR, 'registry.schema.json'), buildRegistrySchema());
  writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_DIR, 'm3x.schema.json'), buildM3xConfigSchema());

  // Tokens item
  const tokensSha = sha256(tokenFiles.map((f) => `${f.target}:${f.sha256}`).join('\n'));
  const tokensItem = {
    $schema: '../registry.schema.json',
    name: 'tokens',
    type: 'registry:style',
    title: 'M3X Design Tokens',
    description:
      'Material 3 Expressive design tokens (colors, typography, shapes, analytical spring motion, elevation, state layers, spacing, materials, and base layer).',
    registryDependencies: [],
    sha256: tokensSha,
    files: tokenFiles.map(({ path, target, type, content, sha256: hash }) => ({
      path,
      target,
      type,
      content,
      sha256: hash,
    })),
  };
  writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_ITEMS_DIR, 'tokens.json'), tokensItem);

  // Core item
  const coreSha = sha256(coreFiles.map((f) => `${f.target}:${f.sha256}`).join('\n'));
  const coreItem = {
    $schema: '../registry.schema.json',
    name: 'core',
    type: 'registry:lib',
    title: 'M3X Core Runtime',
    description:
      'Zero-dependency vanilla ES6+ runtime utilities (component lifecycle, focus trap, roving tabindex, floating positioning, spring solver, OKLCH theme & WCAG contrast engine).',
    registryDependencies: [],
    sha256: coreSha,
    files: coreFiles.map(({ path, target, type, content, sha256: hash }) => ({
      path,
      target,
      type,
      content,
      sha256: hash,
    })),
  };
  writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_ITEMS_DIR, 'core.json'), coreItem);

  // Component items
  for (const comp of components) {
    const compItem = {
      $schema: '../registry.schema.json',
      name: comp.name,
      type: 'registry:component',
      title: comp.title,
      category: comp.category,
      description: comp.description,
      interactive: comp.interactive,
      registryDependencies: comp.registryDependencies,
      coreDependencies: comp.coreDependencies,
      sha256: comp.sha256,
      files: comp.files.map(({ path, target, type, content, sha256: hash }) => ({
        path,
        target,
        type,
        content,
        sha256: hash,
      })),
    };
    writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_ITEMS_DIR, `${comp.name}.json`), compItem);
  }

  // Registry index
  const registryIndex = {
    $schema: './registry.schema.json',
    name: 'm3x-ui',
    version,
    generatedAt,
    categories: OFFICIAL_CATEGORIES,
    items: [
      {
        name: tokensItem.name,
        type: tokensItem.type,
        title: tokensItem.title,
        description: tokensItem.description,
        registryDependencies: [],
        sha256: tokensItem.sha256,
        files: tokenFiles.map(({ path, target, type, sha256: hash }) => ({
          path,
          target,
          type,
          sha256: hash,
        })),
      },
      {
        name: coreItem.name,
        type: coreItem.type,
        title: coreItem.title,
        description: coreItem.description,
        registryDependencies: [],
        sha256: coreItem.sha256,
        files: coreFiles.map(({ path, target, type, sha256: hash }) => ({
          path,
          target,
          type,
          sha256: hash,
        })),
      },
      ...components.map((comp) => ({
        name: comp.name,
        type: 'registry:component',
        title: comp.title,
        category: comp.category,
        description: comp.description,
        interactive: comp.interactive,
        registryDependencies: comp.registryDependencies,
        coreDependencies: comp.coreDependencies,
        sha256: comp.sha256,
        files: comp.files.map(({ path, target, type, sha256: hash }) => ({
          path,
          target,
          type,
          sha256: hash,
        })),
      })),
    ],
  };
  writeJsonSafe(REGISTRY_DIR, resolve(REGISTRY_DIR, 'registry.json'), registryIndex);

  // Catalog for docs/site/data/catalog.json
  const interactiveCount = components.filter((c) => c.interactive).length;
  const pureCssCount = components.length - interactiveCount;
  const totalDemos = components.reduce((sum, c) => sum + c.demos.length, 0);
  const uniqueTokens = new Set(components.flatMap((c) => c.tokens));
  const catalogHash = sha256(
    [tokensSha, coreSha, ...components.map((c) => `${c.name}:${c.sha256}`)].join('\n'),
  );

  const categorySummary = OFFICIAL_CATEGORIES.map((category) => {
    const matching = components.filter((c) => c.category === category);
    return {
      name: category,
      slug: slugify(category),
      count: matching.length,
      components: matching.map((c) => c.name),
    };
  });

  const catalog = {
    name: 'm3x-ui',
    version,
    generatedAt,
    hash: catalogHash,
    categories: OFFICIAL_CATEGORIES,
    categorySummary,
    stats: {
      totalComponents: components.length,
      totalCategories: OFFICIAL_CATEGORIES.length,
      interactiveCount,
      pureCssCount,
      totalDemos,
      uniqueTokensReferenced: uniqueTokens.size,
      tokenFilesCount: tokenFiles.length,
      coreFilesCount: coreFiles.length,
      generatedAt,
      hash: catalogHash,
    },
    tokens: tokenFiles.map(({ file, path, sha256: hash }) => ({ file, path, sha256: hash })),
    core: coreFiles.map(({ file, path, sha256: hash }) => ({ file, path, sha256: hash })),
    components: components.map((comp) => ({
      name: comp.name,
      title: comp.title,
      category: comp.category,
      description: comp.description,
      interactive: comp.interactive,
      expressiveFeatures: comp.expressiveFeatures,
      registryDependencies: comp.registryDependencies,
      coreDependencies: comp.coreDependencies,
      variants: comp.variants,
      states: comp.states,
      accessibility: comp.accessibility,
      tokens: comp.tokens,
      demos: comp.demos,
      files: comp.fileNames,
      code: comp.code,
      sha256: comp.sha256,
    })),
  };

  writeJsonSafe(DOCS_SITE_DIR, resolve(DOCS_SITE_DIR, 'data', 'catalog.json'), catalog);

  // Split lightweight catalog index (~15 KB) + per-component JSONs for fast instant boot
  const catalogIndex = {
    name: catalog.name,
    version: catalog.version,
    generatedAt: catalog.generatedAt,
    hash: catalog.hash,
    categories: catalog.categories,
    categorySummary: catalog.categorySummary,
    stats: catalog.stats,
    components: catalog.components.map(({ name, title, category, description, interactive }) => ({
      name,
      title,
      category,
      description,
      interactive,
    })),
  };
  writeTextSafe(
    DOCS_SITE_DIR,
    resolve(DOCS_SITE_DIR, 'data', 'catalog-index.json'),
    JSON.stringify(catalogIndex),
  );

  const compDataDir = resolve(DOCS_SITE_DIR, 'data', 'components');
  mkdirSync(compDataDir, { recursive: true });
  for (const compEntry of catalog.components) {
    writeTextSafe(
      DOCS_SITE_DIR,
      resolve(compDataDir, `${compEntry.name}.json`),
      JSON.stringify(compEntry),
    );
  }

  // CSS & JS bundles (backward-compatible full bundles + overview/rest split CSS)
  const overviewComponentsList = components.filter((c) => OVERVIEW_COMPONENT_SET.has(c.name));
  const restComponentsList = components.filter((c) => !OVERVIEW_COMPONENT_SET.has(c.name));

  const bundledCss = buildBundledCss(tokenFiles, components, {
    includeTokens: true,
    title: 'M3X UI Complete CSS Bundle (Tokens + Base + All Components)',
  });
  writeTextSafe(DOCS_SITE_DIR, resolve(DOCS_SITE_DIR, 'css', 'm3x-all.css'), bundledCss);

  const coreCss = buildBundledCss(tokenFiles, overviewComponentsList, {
    includeTokens: true,
    title: `M3X UI Core CSS Bundle (Tokens + Base + ${overviewComponentsList.length} Overview Components)`,
  });
  const m3xCoreCssPath = resolve(DOCS_SITE_DIR, 'css', 'm3x-core.css');
  writeTextSafe(DOCS_SITE_DIR, m3xCoreCssPath, coreCss);

  const restCss = buildBundledCss(tokenFiles, restComponentsList, {
    includeTokens: false,
    title: `M3X UI Extended CSS Bundle (${restComponentsList.length} Remaining Components, No Tokens)`,
  });
  const m3xRestCssPath = resolve(DOCS_SITE_DIR, 'css', 'm3x-rest.css');
  writeTextSafe(DOCS_SITE_DIR, m3xRestCssPath, restCss);

  const m3xAllPath = resolve(DOCS_SITE_DIR, 'js', 'm3x-all.js');
  const bundledJs = buildBundledJs(coreFiles, components);
  writeTextSafe(DOCS_SITE_DIR, m3xAllPath, bundledJs);

  return {
    version,
    componentsCount: components.length,
    interactiveCount,
    pureCssCount,
    totalDemos,
    categoriesCount: OFFICIAL_CATEGORIES.length,
    tokenFilesCount: tokenFiles.length,
    coreFilesCount: coreFiles.length,
    catalogHash,
    m3xAllPath,
    m3xCoreCssPath,
    m3xRestCssPath,
    coreFiles,
    components,
  };
}

/**
 * Emits split Docs ES6+ bundles (`m3x-shell.js` and `m3x-extended.js`) into
 * `<outDocsSiteDir>/js/`. Under Bun, `m3x-extended.js` externalizes all core
 * (`src/core/{m3x,spring,theme}.js`) and overview-component imports to
 * `./m3x-shell.js` so there is strictly ONE shared singleton registry/store.
 * Under plain Node 18+, emits clean ESM entry files re-exporting `../../../src/...`.
 */
export async function buildSplitEsmBundles({
  coreFiles,
  components,
  outDocsSiteDir = DOCS_SITE_DIR,
  forceNodeFallback = false,
} = {}) {
  const resolvedCore = coreFiles ?? collectCoreFiles();
  const resolvedComponents =
    components ??
    Array.from(collectComponents(new Set(resolvedCore.map((f) => f.file))).values());

  const shellInteractive = resolvedComponents.filter(
    (c) => OVERVIEW_COMPONENT_SET.has(c.name) && c.interactive && c.fileNames.js,
  );
  const extendedInteractive = resolvedComponents.filter(
    (c) => !OVERVIEW_COMPONENT_SET.has(c.name) && c.interactive && c.fileNames.js,
  );

  const shellPath = resolve(outDocsSiteDir, 'js', 'm3x-shell.js');
  const extendedPath = resolve(outDocsSiteDir, 'js', 'm3x-extended.js');

  const canUseBun =
    !forceNodeFallback &&
    typeof globalThis.Bun !== 'undefined' &&
    typeof globalThis.Bun.build === 'function';

  if (canUseBun) {
    const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-split-'));
    try {
      const shellEntryPath = join(tmpDir, 'entry-shell.mjs');
      const extendedEntryPath = join(tmpDir, 'entry-extended.mjs');

      writeFileSync(
        shellEntryPath,
        buildShellEntrySource(resolvedCore, resolvedComponents, { absolute: true }),
        'utf8',
      );
      writeFileSync(
        extendedEntryPath,
        buildExtendedEntrySource(resolvedComponents, { absolute: true }),
        'utf8',
      );

      const shellAbsTargets = new Set([
        normalizePathKey(resolve(CORE_DIR, 'm3x.js')),
        normalizePathKey(resolve(CORE_DIR, 'spring.js')),
        normalizePathKey(resolve(CORE_DIR, 'theme.js')),
        ...shellInteractive.map((c) => normalizePathKey(resolve(COMPONENTS_DIR, c.name, c.fileNames.js))),
      ]);

      const shellReexports = Array.from(
        new Set([
          ...resolvedCore.flatMap((c) => Array.from(c.exports ?? [])),
          ...shellInteractive.flatMap((c) => Array.from(c.jsExports ?? [])),
        ]),
      );
      const shellShimPath = join(tmpDir, 'm3x-shell-shim.mjs');
      writeFileSync(
        shellShimPath,
        `export { ${shellReexports.join(', ')} } from './m3x-shell.js';\n`,
        'utf8',
      );

      const externalShellPlugin = {
        name: 'm3x-external-shell',
        setup(build) {
          build.onResolve({ filter: /^\.\.?\// }, (args) => {
            if (args.path === './m3x-shell.js') {
              return { path: './m3x-shell.js', external: true };
            }
            const targetKey = normalizePathKey(resolve(args.resolveDir, args.path));
            if (shellAbsTargets.has(targetKey)) {
              return { path: shellShimPath };
            }
            return null;
          });
        },
      };

      const [shellResult, extendedResult] = await Promise.all([
        globalThis.Bun.build({
          entrypoints: [shellEntryPath],
          format: 'esm',
          target: 'browser',
          minify: true,
        }),
        globalThis.Bun.build({
          entrypoints: [extendedEntryPath],
          format: 'esm',
          target: 'browser',
          minify: true,
          plugins: [externalShellPlugin],
        }),
      ]);

      if (!shellResult.success || !shellResult.outputs?.length) {
        const msgs = (shellResult.logs || []).map((l) => l.message || String(l)).join('; ');
        throw new Error(`[m3x build-registry] Failed to build m3x-shell.js: ${msgs}`);
      }
      if (!extendedResult.success || !extendedResult.outputs?.length) {
        const msgs = (extendedResult.logs || []).map((l) => l.message || String(l)).join('; ');
        throw new Error(`[m3x build-registry] Failed to build m3x-extended.js: ${msgs}`);
      }

      const shellText = `/* M3X UI Shell ES6+ Bundle (AUTO-GENERATED) */\n${await shellResult.outputs[0].text()}`;
      const extendedText = `/* M3X UI Extended ES6+ Bundle (AUTO-GENERATED) */\n${await extendedResult.outputs[0].text()}`;

      writeTextSafe(outDocsSiteDir, shellPath, shellText);
      writeTextSafe(outDocsSiteDir, extendedPath, extendedText);

      return {
        shellPath,
        extendedPath,
        shellBytes: Buffer.byteLength(shellText, 'utf8'),
        extendedBytes: Buffer.byteLength(extendedText, 'utf8'),
        shellComponents: shellInteractive.map((c) => c.name),
        extendedComponents: extendedInteractive.map((c) => c.name),
        bundled: true,
      };
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  // Fallback when invoked from plain Node 18+ without Bun
  const shellFallback = buildShellEntrySource(resolvedCore, resolvedComponents, { absolute: false });
  const extendedFallback = buildExtendedEntrySource(resolvedComponents, { absolute: false });
  writeTextSafe(outDocsSiteDir, shellPath, shellFallback);
  writeTextSafe(outDocsSiteDir, extendedPath, extendedFallback);

  return {
    shellPath,
    extendedPath,
    shellBytes: Buffer.byteLength(shellFallback, 'utf8'),
    extendedBytes: Buffer.byteLength(extendedFallback, 'utf8'),
    shellComponents: shellInteractive.map((c) => c.name),
    extendedComponents: extendedInteractive.map((c) => c.name),
    bundled: false,
  };
}

/**
 * Emits single-request zero-waterfall vanilla ES6+ bundle `docs/site/js/m3x-bundle.js`
 * when running under Bun (falls back cleanly to `m3x-all.js` re-export under Node).
 */
export async function buildSingleEsmBundle(m3xAllPath = resolve(DOCS_SITE_DIR, 'js', 'm3x-all.js')) {
  const outPath = resolve(DOCS_SITE_DIR, 'js', 'm3x-bundle.js');
  if (typeof globalThis.Bun !== 'undefined' && typeof globalThis.Bun.build === 'function') {
    const result = await globalThis.Bun.build({
      entrypoints: [m3xAllPath],
      format: 'esm',
      target: 'browser',
      minify: true,
    });
    if (!result.success || !result.outputs?.length) {
      const msgs = (result.logs || []).map((l) => l.message || String(l)).join('; ');
      throw new Error(`[m3x build-registry] Failed to build m3x-bundle.js: ${msgs}`);
    }
    const text = await result.outputs[0].text();
    writeTextSafe(DOCS_SITE_DIR, outPath, `/* M3X UI Single-File Vanilla ES6+ Bundle (AUTO-GENERATED) */\n${text}`);
    return { outPath, bytes: Buffer.byteLength(text, 'utf8'), bundled: true };
  }
  // Fallback when invoked from plain Node without Bun
  writeTextSafe(DOCS_SITE_DIR, outPath, `export * from './m3x-all.js';\n`);
  return { outPath, bytes: 0, bundled: false };
}

function isBuildRegistryEntrypoint() {
  if (!process.argv?.[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isBuildRegistryEntrypoint()) {
  try {
    const summary = buildRegistry();
    const bundleInfo = await buildSingleEsmBundle(summary.m3xAllPath);
    const splitInfo = await buildSplitEsmBundles({
      coreFiles: summary.coreFiles,
      components: summary.components,
    });
    console.log(
      `[m3x build-registry] Built ${summary.componentsCount} components ` +
        `(${summary.interactiveCount} interactive, ${summary.pureCssCount} pure CSS), ` +
        `${summary.totalDemos} demos across ${summary.categoriesCount} categories.`,
    );
    console.log(
      `[m3x build-registry] Generated registry/ (${summary.componentsCount + 2} items + 2 schemas + index), ` +
        `split docs/site/data/{catalog-index.json,components/*.json}, ` +
        `docs/site/css/{m3x-all,m3x-core,m3x-rest}.css, ` +
        `docs/site/js/m3x-bundle.js (${(bundleInfo.bytes / 1024).toFixed(1)} KiB), ` +
        `docs/site/js/m3x-shell.js (${(splitInfo.shellBytes / 1024).toFixed(1)} KiB, ${splitInfo.shellComponents.length} interactive), and ` +
        `docs/site/js/m3x-extended.js (${(splitInfo.extendedBytes / 1024).toFixed(1)} KiB, ${splitInfo.extendedComponents.length} interactive) ` +
        `[${summary.catalogHash.slice(0, 12)}].`,
    );
  } catch (err) {
    console.error(`[m3x build-registry] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
