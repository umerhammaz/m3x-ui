#!/usr/bin/env node
/**
 * M3X UI AI Documentation & llms.txt Generator
 *
 * Auto-extracts 100% ground-truth CSS classes, data-m3-* attributes, JS exports,
 * controller instance methods, custom DOM events, accessibility contracts, and
 * design tokens directly from `src/`, layers curated "Where to Use What"
 * architectural guidance + verified composition recipes on top, and emits:
 *   - <outDir>/llms.txt                  (compact llmstxt.org router)
 *   - <outDir>/llms-full.txt             (complete single-fetch AI context)
 *   - <outDir>/ai/manifest.json          (structured JSON index)
 *   - <outDir>/ai/components/<name>.md   (43 focused per-component specs)
 *
 * Pure Node 18+ & Bun 1.x built-ins only — ZERO third-party dependencies.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = resolve(__dirname, '..');
const DEFAULT_BASE_URL = 'https://m3x.umer.ai';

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

const COMPONENT_ID_RE = /^[a-z0-9-]+$/;
const DEMO_ONLY_CLASS_RE =
  /^\.m3-(?:app-bar-viewport(?:__[a-z0-9-]+)?|grid-bp-[a-z0-9_-]+|grid-ruler|grid-cell-demo(?:--[a-z0-9-]+)?|focus-ring-(?:group|surface(?:--[a-z0-9-]+)?|inverse-frame|clipped)|shape-(?:gallery|tile(?:__[a-z0-9-]+)?)|badge-(?:row|icon-btn)|ripple-demo(?:-[a-z0-9-]+)?)$/;
const INTERNAL_DATA_ATTRS = new Set([
  'data-active',
  'data-animating',
  'data-checked',
  'data-closing',
  'data-dragging',
  'data-entering',
  'data-interacted',
  'data-invalid',
  'data-m3-accordion-js',
  'data-m3-animated',
  'data-m3-animating',
  'data-m3-badge-count',
  'data-m3-banner-animating',
  'data-m3-breadcrumbs-status',
  'data-m3-checked',
  'data-m3-closing',
  'data-m3-dragging',
  'data-m3-loading-active',
  'data-m3-loading-managed',
  'data-m3-loading-static',
  'data-m3-measuring',
  'data-m3-notched',
  'data-m3-offscreen',
  'data-m3-orig-name',
  'data-m3-positioned',
  'data-m3-pressed',
  'data-m3-ready',
  'data-m3-ripple-ready',
  'data-m3-snackbar-singleton',
  'data-m3-view-animating',
  'data-m3-wave-prepared',
  'data-m3-wave-upgraded',
  'data-near-handle',
  'data-populated',
  'data-pressed',
  'data-pressed-feedback',
  'data-pressing',
  'data-scrolled',
  'data-state',
]);

// ============================================================================
// Security & Safe File Helpers
// ============================================================================

function assertSafeInside(baseDir, targetPath) {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const prefix = resolvedBase.endsWith(sep) ? resolvedBase : resolvedBase + sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`[m3x build-ai-docs] Security violation: "${resolvedTarget}" escapes "${resolvedBase}".`);
  }
  return resolvedTarget;
}

function writeTextSafe(baseDir, targetPath, content) {
  const safePath = assertSafeInside(baseDir, targetPath);
  mkdirSync(dirname(safePath), { recursive: true });
  writeFileSync(safePath, content, 'utf8');
  return Buffer.byteLength(content, 'utf8');
}

function normalizeBaseUrl(rawUrl) {
  const value = String(rawUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(value)) {
    throw new Error(`[m3x build-ai-docs] Invalid baseUrl "${value}". Expected http:// or https:// URL.`);
  }
  return value;
}

// ============================================================================
// Linear Lexer-Aware Ground-Truth Extractors (ReDoS-Free, Zero Deps)
// ============================================================================

function stripCssComments(cssText) {
  return cssText.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractCssClasses(cssText) {
  const cleaned = stripCssComments(cssText).replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');
  const allRaw = new Set();
  const stateClasses = new Set();

  let buf = '';
  const blockStack = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '{') {
      const header = buf.trim();
      if (header.startsWith('@')) {
        blockStack.push(header);
      } else {
        const skipAt = blockStack.some((rule) => /^@(?:keyframes|font-face|property)\b/i.test(rule));
        if (!skipAt) {
          for (const m of header.matchAll(/\.(m3-[a-z0-9_-]+|is-[a-z0-9_-]+)/g)) {
            const cls = `.${m[1]}`;
            if (m[1].startsWith('is-')) {
              stateClasses.add(cls);
            } else {
              allRaw.add(cls);
            }
          }
        }
        blockStack.push('RULE');
      }
      buf = '';
    } else if (ch === '}') {
      blockStack.pop();
      buf = '';
    } else if (ch === ';') {
      buf = '';
    } else {
      buf += ch;
    }
  }

  const filtered = [...allRaw]
    .filter((cls) => cls !== '.m3-icon' && !DEMO_ONLY_CLASS_RE.test(cls))
    .sort();

  const blocks = [];
  const modifiers = [];
  const elements = [];
  for (const cls of filtered) {
    if (cls.includes('__')) {
      elements.push(cls);
    } else if (cls.includes('--')) {
      modifiers.push(cls);
    } else {
      blocks.push(cls);
    }
  }

  return {
    blocks,
    modifiers,
    elements,
    states: [...stateClasses].sort(),
    all: filtered,
    allRaw: [...allRaw].sort(),
  };
}

function extractBalancedDelimited(code, openIdx, openCh, closeCh) {
  let depth = 0;
  let inStr = null;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inStr) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) return code.slice(openIdx + 1, i);
    }
  }
  return '';
}

function extractBalancedBlock(code, openBraceIdx) {
  return extractBalancedDelimited(code, openBraceIdx, '{', '}');
}

function extractBalancedParens(code, openParenIdx) {
  return extractBalancedDelimited(code, openParenIdx, '(', ')');
}

function extractTopLevelObjectMembers(objBody, fullJsText = '') {
  const segments = [];
  let depth = 0;
  let inStr = null;
  let inLineComment = false;
  let inBlockComment = false;
  let start = 0;

  for (let i = 0; i < objBody.length; i++) {
    const ch = objBody[i];
    const next = objBody[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inStr) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '{' || ch === '(' || ch === '[') {
      depth++;
    } else if (ch === '}' || ch === ')' || ch === ']') {
      depth--;
    } else if (ch === ',' && depth === 0) {
      segments.push(objBody.slice(start, i));
      start = i + 1;
    }
  }
  segments.push(objBody.slice(start));

  const declaredFns = new Set();
  if (fullJsText) {
    for (const m of fullJsText.matchAll(/\bfunction\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
      declaredFns.add(m[1]);
    }
    for (const m of fullJsText.matchAll(/\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>/g)) {
      declaredFns.add(m[1]);
    }
  }

  const members = [];
  for (const raw of segments) {
    const cleaned = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
    if (!cleaned) continue;
    const m = cleaned.match(/^(?:(get|set)\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:\(|:|$)/);
    if (!m) continue;
    const accessor = m[1];
    const key = m[2];
    if (key.startsWith('_')) continue;
    if (accessor) {
      members.push(`${accessor} ${key}`);
    } else if (
      /^[A-Za-z_$][A-Za-z0-9_$]*\s*\(/.test(cleaned) ||
      /:\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>/.test(cleaned)
    ) {
      members.push(`${key}()`);
    } else {
      const rhsMatch = cleaned.match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::\s*([A-Za-z_$][A-Za-z0-9_$]*))?$/);
      const refName = rhsMatch ? (rhsMatch[2] || rhsMatch[1]) : null;
      if (refName && declaredFns.has(refName)) {
        members.push(`${key}()`);
      } else {
        members.push(key);
      }
    }
  }
  return members;
}

function cleanParamList(rawParams) {
  return rawParams
    .replace(/\s+/g, ' ')
    .replace(/\(\s*typeof document !== ['"]undefined['"] \? document : null\s*\)/g, 'document')
    .replace(/typeof document !== ['"]undefined['"] \? document : null/g, 'document')
    .replace(/\(\s*typeof document !== ['"]undefined['"] \? document\.documentElement : null\s*\)/g, 'document.documentElement')
    .replace(/typeof document !== ['"]undefined['"] \? document\.documentElement : null/g, 'document.documentElement')
    .trim();
}

function extractJsApi(jsText) {
  if (!jsText) {
    return {
      registrationKey: null,
      exports: [],
      exportSignatures: [],
      instanceMethods: [],
      events: [],
      coreDependencies: [],
    };
  }

  const exports = [];
  const exportSignatures = [];
  for (const m of jsText.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
    const openParenIdx = m.index + m[0].length - 1;
    const rawParams = extractBalancedParens(jsText, openParenIdx);
    exports.push(m[1]);
    exportSignatures.push(`${m[1]}(${cleanParamList(rawParams)})`);
  }
  for (const m of jsText.matchAll(/export\s+const\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    exports.push(m[1]);
    exportSignatures.push(m[1]);
  }

  const compConst = jsText.match(/const\s+(?:COMPONENT_NAME|INSTANCE_KEY|NAME)\s*=\s*['"`]([^'"`]+)['"`]/);
  const directReg = jsText.match(/registerComponent\s*\(\s*['"`]([^'"`]+)['"`]/);
  const registrationKey = directReg?.[1] || compConst?.[1] || null;

  let instanceMethods = [];
  const objPatterns = [
    /const\s+(?:api|instance|controller)\s*=\s*\{/g,
    /setInstance\s*\([^,]+,\s*[^,]+,\s*\{/g,
  ];
  for (const re of objPatterns) {
    for (const m of jsText.matchAll(re)) {
      const braceIdx = m.index + m[0].length - 1;
      const body = extractBalancedBlock(jsText, braceIdx);
      const members = extractTopLevelObjectMembers(body, jsText);
      if (members.length > instanceMethods.length) {
        instanceMethods = members;
      }
    }
  }

  // Extract custom DOM events + detail payloads (resolving shorthand `detail` variables too)
  const eventMap = new Map();
  for (const m of jsText.matchAll(/new\s+CustomEvent\s*\(\s*['"`]([^'"`]+)['"`]\s*(?:,\s*\{([\s\S]{0,260}?)\}\s*)?\)/g)) {
    const name = m[1];
    const opts = (m[2] || '').replace(/\s+/g, ' ').trim();
    const detailMatch = opts.match(/\bdetail\s*:\s*(\{[^}]*\}|[A-Za-z_$][A-Za-z0-9_$.]*)/);
    let detail = detailMatch ? detailMatch[1].replace(/\s+/g, ' ').trim() : null;
    if (!detail && /\bdetail\b/.test(opts)) {
      const lookback = jsText.slice(Math.max(0, m.index - 420), m.index);
      const decls = [...lookback.matchAll(/const\s+detail\s*=\s*(\{[\s\S]*?\});/g)];
      if (decls.length > 0) {
        detail = decls[decls.length - 1][1].replace(/\s+/g, ' ').trim();
      }
    }
    if (!eventMap.has(name) || (!eventMap.get(name) && detail)) {
      eventMap.set(name, detail);
    }
  }
  for (const m of jsText.matchAll(/\bemit\s*\(\s*[^,]+,\s*['"`]([^'"`]+)['"`]\s*(?:,\s*(\{[^}]*\}|[A-Za-z_$][A-Za-z0-9_$.]*))?\s*\)/g)) {
    const name = m[1];
    const detail = m[2] ? m[2].replace(/\s+/g, ' ').trim() : null;
    if (!eventMap.has(name) || (!eventMap.get(name) && detail)) {
      eventMap.set(name, detail);
    }
  }
  const events = [...eventMap.entries()].map(([name, detail]) => ({ name, detail }));

  const coreDependencies = [
    ...new Set([...jsText.matchAll(/from\s+['"]\.\.\/\.\.\/core\/([a-zA-Z0-9._-]+)['"]/g)].map((m) => m[1])),
  ].sort();

  return {
    registrationKey,
    exports,
    exportSignatures,
    instanceMethods,
    events,
    coreDependencies,
  };
}

function extractDataAttributes(htmlText, cssText, jsText) {
  const combined = `${htmlText}\n${cssText}\n${jsText || ''}`;
  const literalAttrs = [...combined.matchAll(/\b(data-[a-z][a-z0-9-]*)\b/gi)].map((m) => m[1].toLowerCase());
  const datasetAttrs = (jsText ? [...jsText.matchAll(/\.dataset\.([a-zA-Z0-9]+)/g)] : []).map(
    (m) => `data-${m[1].replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`,
  );

  const unique = [...new Set([...literalAttrs, ...datasetAttrs])]
    .filter((attr) => !INTERNAL_DATA_ATTRS.has(attr))
    .sort();

  const m3 = unique.filter((a) => a.startsWith('data-m3'));
  const other = unique.filter((a) => !a.startsWith('data-m3'));
  return { m3, other, all: unique };
}

function extractExpressiveShapeNames(componentsDir) {
  const shapeJsPath = join(componentsDir, 'expressive-shapes', 'expressive-shapes.js');
  if (!existsSync(shapeJsPath)) return [];
  const code = readFileSync(shapeJsPath, 'utf8');
  const startMatch = code.match(/export\s+const\s+M3_SHAPES\s*=\s*Object\.freeze\s*\(\s*\{/);
  if (!startMatch) return [];
  const braceIdx = startMatch.index + startMatch[0].length - 1;
  const body = extractBalancedBlock(code, braceIdx);
  return [...body.matchAll(/name\s*:\s*['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]);
}

function extractTokens(tokensDir) {
  const readTok = (file) => readFileSync(join(tokensDir, file), 'utf8');
  const extractVars = (css) => [
    ...new Set([...stripCssComments(css).matchAll(/(--md-(?:sys|ref)-[a-z0-9-]+)\s*:/g)].map((m) => m[1])),
  ];

  const colorsCss = readTok('colors.css');
  const typographyCss = readTok('typography.css');
  const shapesCss = readTok('shapes.css');
  const motionCss = readTok('motion.css');
  const elevationCss = readTok('elevation.css');
  const stateCss = readTok('state-layers.css');
  const spacingCss = readTok('spacing.css');
  const materialsCss = readTok('materials.css');
  const indexCss = readTok('index.css');

  const schemes = [
    'baseline',
    ...[...new Set([...colorsCss.matchAll(/\[data-m3-scheme="([a-z0-9-]+)"\]/g)].map((m) => m[1]))].sort(),
    'custom',
  ];

  const allTokenUtilityClasses = [
    ...new Set([
      ...extractCssClasses(typographyCss).allRaw,
      ...extractCssClasses(shapesCss).allRaw,
      ...extractCssClasses(elevationCss).allRaw,
      ...extractCssClasses(stateCss).allRaw,
      ...extractCssClasses(spacingCss).allRaw.filter((cls) => !cls.includes('__') && cls !== '.m3-pane'),
      ...extractCssClasses(materialsCss).allRaw.filter((cls) => cls.startsWith('.m3-glass')),
      ...extractCssClasses(indexCss).allRaw,
    ]),
  ].sort();

  const shapeScale = [...stripCssComments(shapesCss).matchAll(/(--md-sys-shape-corner-[a-z-]+)\s*:\s*([^;]+);/g)]
    .map((m) => ({ token: m[1], value: m[2].trim() }));

  const stateValues = [...stripCssComments(stateCss).matchAll(/(--md-sys-state-[a-z-]+)\s*:\s*([^;]+);/g)]
    .map((m) => ({ token: m[1], value: m[2].trim() }));

  return {
    schemes,
    colorTokens: extractVars(colorsCss),
    typographyTokens: extractVars(typographyCss),
    shapeTokens: extractVars(shapesCss),
    shapeScale,
    motionTokens: extractVars(motionCss),
    elevationTokens: extractVars(elevationCss),
    stateLayerTokens: extractVars(stateCss),
    stateValues,
    spacingTokens: extractVars(spacingCss),
    materialTokens: extractVars(materialsCss),
    utilityClasses: allTokenUtilityClasses,
  };
}

function extractCoreApi(coreDir) {
  const parseCore = (file) => {
    const code = readFileSync(join(coreDir, file), 'utf8');
    return extractJsApi(code);
  };
  const m3x = parseCore('m3x.js');
  const theme = parseCore('theme.js');
  const spring = parseCore('spring.js');

  const springCode = readFileSync(join(coreDir, 'spring.js'), 'utf8');
  const springPresets = [...springCode.matchAll(/([a-zA-Z]+(?:Spatial|Effects))\s*:\s*Object\.freeze\(\{\s*stiffness:\s*(\d+),\s*damping:\s*([\d.]+)\s*\}\)/g)]
    .map((m) => ({ name: m[1], stiffness: Number(m[2]), damping: Number(m[3]) }));

  return {
    m3x: m3x.exportSignatures,
    theme: theme.exportSignatures,
    spring: spring.exportSignatures,
    springPresets,
  };
}

function normalizeAccessibility(rawA11y) {
  const a = rawA11y && typeof rawA11y === 'object' ? rawA11y : {};
  const roles = Array.isArray(a.roles)
    ? a.roles.map((r) => String(r).trim()).filter(Boolean)
    : typeof a.role === 'string' && a.role.trim()
      ? [a.role.trim()]
      : [];
  const keyboard = Array.isArray(a.keyboard) ? a.keyboard.map((k) => String(k).trim()).filter(Boolean) : [];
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
  return { roles, keyboard, aria, notes };
}

// ============================================================================
// Curated Decision Guidance for ALL 43 Components (Validated Against src/)
// ============================================================================

const COMPONENT_GUIDANCE = Object.freeze({
  // --- Actions (7) ---
  button: {
    oneLiner: 'Labeled primary, secondary, or toggle actions and form submit.',
    useWhen: 'Labeled actions, form submit/cancel buttons, CTAs, or binary toggle buttons (`data-m3-toggle`) across 5 emphasis styles (`filled`, `tonal`, `elevated`, `outlined`, `text`) and 5 Expressive sizes (`xs`–`xl`).',
    avoidWhen: 'Icon-only toolbar controls (`icon-button`), single floating screen creation CTA (`fab`), or primary action paired with dropdown variants (`split-button`).',
    alternatives: ['icon-button', 'fab', 'split-button', 'button-group'],
    pairWith: ['dialog', 'card', 'text-field', 'snackbar'],
  },
  'icon-button': {
    oneLiner: 'Compact icon-only actions or icon toggles (always set `aria-label`).',
    useWhen: 'Compact icon-only actions in app bars, cards, list trailing slots, or binary icon toggles (favorite, bookmark, mute) with `data-m3-toggle`. Always supply `aria-label`.',
    avoidWhen: 'The action meaning is ambiguous without text (`button`) or it is the screen-level primary creation CTA (`fab`).',
    alternatives: ['button', 'fab', 'floating-toolbar'],
    pairWith: ['app-bar', 'tooltip', 'badge', 'menu'],
  },
  'button-group': {
    oneLiner: 'Grouped actions or `--connected` segmented single/multi selection.',
    useWhen: '2–5 closely related actions or segmented single/multi-choice controls (`--connected`, `data-selection="single"|"multi"`), e.g., view switchers, alignment controls, or filter scopes.',
    avoidWhen: 'Switching top-level page tabs with tabpanels (`tabs`), choosing from 6+ options (`select`), or displaying removable filter tags (`chip`).',
    alternatives: ['tabs', 'chip', 'radio', 'floating-toolbar'],
    pairWith: ['card', 'table', 'list', 'app-bar'],
  },
  'split-button': {
    oneLiner: 'One dominant primary action paired with a secondary options menu.',
    useWhen: 'One clear default action plus related alternatives (e.g., "Publish" + "Save Draft / Schedule / Export") so users click once for the 90% case.',
    avoidWhen: 'All options have equal weight (`button` + `menu`) or the control picks a form field value (`select`).',
    alternatives: ['menu', 'button', 'button-group', 'select'],
    pairWith: ['app-bar', 'card', 'snackbar', 'table'],
  },
  fab: {
    oneLiner: 'Single highest-emphasis floating primary creation CTA (max 1/screen).',
    useWhen: 'One primary constructive screen action (Compose, Create, Add) floating above content (`--standard`, `--medium`, `--large`, `--extended`). Use at most one FAB per view.',
    avoidWhen: 'Destructive actions, multiple peer actions (`fab-menu` or `floating-toolbar`), or inline form submission (`button`).',
    alternatives: ['fab-menu', 'button', 'floating-toolbar'],
    pairWith: ['navigation-rail', 'navigation-bar', 'dialog', 'sheet'],
  },
  'fab-menu': {
    oneLiner: 'Expandable FAB revealing 2–6 staggered creation sub-actions.',
    useWhen: 'A single creation entry point expands into 2–6 contextual sub-actions (e.g., New Task, New Doc, Upload) with staggered spring reveal.',
    avoidWhen: 'Only 1 action exists (`fab`), >6 actions exist (`sheet` or `menu`), or actions belong in an inline contextual bar (`floating-toolbar`).',
    alternatives: ['fab', 'floating-toolbar', 'menu', 'sheet'],
    pairWith: ['fab', 'dialog', 'sheet', 'snackbar'],
  },
  'floating-toolbar': {
    oneLiner: 'Floating contextual pill bar of 3–6 frequent editor or page tools.',
    useWhen: 'Floating contextual tools (rich text formatting, media/canvas controls, bulk selection bar) in `--standard` or `--vibrant` styling with optional scroll auto-hide (`data-m3-scroll-target`).',
    avoidWhen: 'Top-level app destination switching (`navigation-bar` / `navigation-rail`) or single-choice segmented controls (`button-group`).',
    alternatives: ['button-group', 'app-bar', 'fab-menu', 'navigation-bar'],
    pairWith: ['fab', 'tooltip', 'menu', 'snackbar'],
  },

  // --- Forms and Inputs (7) ---
  'text-field': {
    oneLiner: 'Single-line or `--textarea` text, email, password, and numeric inputs.',
    useWhen: 'Standard text entry (`filled` default or `--outlined`), multi-line prose (`--textarea`), prefixed/suffixed inputs, clearable fields (`data-m3-clear`), character counters, and inline validation.',
    avoidWhen: 'Global search with live suggestion view (`search-bar`) or choosing from a fixed closed list (`select` / `radio`).',
    alternatives: ['search-bar', 'select', 'slider'],
    pairWith: ['button', 'select', 'checkbox', 'dialog'],
  },
  checkbox: {
    oneLiner: 'Multi-select form options, consent, or select-all groups.',
    useWhen: 'Selecting 0, 1, or multiple independent items inside a form, accepting terms, or hierarchical select-all with indeterminate state (`data-m3-checkbox-group`, `data-m3-select-all`).',
    avoidWhen: 'Immediate on/off preference toggles without a Save step (`switch`) or mutually exclusive choices (`radio`).',
    alternatives: ['switch', 'radio', 'chip'],
    pairWith: ['button', 'list', 'table', 'card'],
  },
  radio: {
    oneLiner: 'Mutually exclusive single choice from 2–5 visible options.',
    useWhen: 'Choosing exactly 1 option from 2–5 short choices where comparing all options side-by-side matters (`m3-radio-group`, optional `--horizontal`).',
    avoidWhen: 'More than 5 options (`select`), multiple selections (`checkbox`), or compact segmented toolbar switches (`button-group`).',
    alternatives: ['select', 'button-group', 'checkbox', 'chip'],
    pairWith: ['card', 'button', 'dialog', 'text-field'],
  },
  switch: {
    oneLiner: 'Immediate on/off binary preference toggle (no submit step).',
    useWhen: 'Binary preference or feature toggles (Dark Mode, Wi-Fi, Auto-sync, Notifications) whose effect is immediate.',
    avoidWhen: 'Multi-item selection lists or terms-of-service checkboxes inside a submitted form (`checkbox`).',
    alternatives: ['checkbox', 'button', 'icon-button'],
    pairWith: ['list', 'card', 'sheet', 'snackbar'],
  },
  slider: {
    oneLiner: 'Continuous, stepped (`data-discrete`), or min–max `--range` numeric input.',
    useWhen: 'Adjusting numeric scales (volume, brightness, price range `--range`, stepped story points `data-discrete`) with live value tooltips and keyboard arrow stepping.',
    avoidWhen: 'Users need to type exact arbitrary numbers (`text-field`) or pick named non-numeric presets (`radio` / `select`).',
    alternatives: ['text-field', 'radio', 'button-group'],
    pairWith: ['card', 'switch', 'dialog', 'sheet'],
  },
  select: {
    oneLiner: 'Accessible form dropdown combobox for 1 choice from 5+ options.',
    useWhen: 'Choosing 1 option from 5+ choices in a form (`filled` default or `--outlined`), backed by a hidden `<input>` for native `<form>` submission and accessible combobox/listbox keyboard navigation.',
    avoidWhen: 'Only 2–4 always-visible options (`radio` / `button-group`), multi-select filters (`chip`), or executing commands (`menu`).',
    alternatives: ['radio', 'menu', 'chip', 'button-group'],
    pairWith: ['text-field', 'button', 'dialog', 'card'],
  },
  'search-bar': {
    oneLiner: 'Pill search entry with optional expandable suggestion view.',
    useWhen: 'Global or catalog search with leading search/back icons, clear action, and optional expandable suggestion dropdown (`data-m3-search-view`, `data-m3-search-item`).',
    avoidWhen: 'Regular form text fields (`text-field`) or picking from a short static list (`select`).',
    alternatives: ['text-field', 'select', 'chip'],
    pairWith: ['app-bar', 'chip', 'list', 'table'],
  },

  // --- Navigation (6) ---
  'app-bar': {
    oneLiner: 'Top page header with title, nav trigger, actions, and scroll state.',
    useWhen: 'Screen header bar (`small` default, `--center`, `--medium`, `--large`) with `--sticky` scroll elevation transition (`m3:app-bar-scroll`).',
    avoidWhen: 'Switching between top-level app sections (`navigation-bar` / `navigation-rail` / `navigation-drawer`) or peer content tabs (`tabs`).',
    alternatives: ['tabs', 'breadcrumbs', 'floating-toolbar'],
    pairWith: ['navigation-rail', 'navigation-drawer', 'icon-button', 'search-bar'],
  },
  'navigation-bar': {
    oneLiner: 'Compact/mobile bottom bar for 3–5 top-level destinations.',
    useWhen: 'Mobile/compact bottom bar switching between 3–5 primary app destinations (`--adaptive`, `--horizontal`) with active indicator pill and badges.',
    avoidWhen: 'Desktop/wide layouts alone (pair with `navigation-rail` or `navigation-drawer`), >5 destinations (`navigation-drawer`), or in-page views (`tabs`).',
    alternatives: ['navigation-rail', 'navigation-drawer', 'tabs'],
    pairWith: ['app-bar', 'navigation-rail', 'badge', 'fab'],
  },
  'navigation-rail': {
    oneLiner: 'Tablet/desktop left rail (3–7 routes) with expandable labels.',
    useWhen: 'Medium/expanded screen vertical left navigation for 3–7 top-level destinations, optional embedded FAB, and toggleable expanded drawer-style labels (`data-expanded`, `data-m3-rail-toggle`).',
    avoidWhen: 'Compact mobile viewports (`navigation-bar`) or deep multi-section hierarchies with 10+ routes (`navigation-drawer`).',
    alternatives: ['navigation-bar', 'navigation-drawer', 'tabs'],
    pairWith: ['app-bar', 'navigation-bar', 'layout-grid', 'badge'],
  },
  'navigation-drawer': {
    oneLiner: 'Permanent or `--modal` slide-out side nav for 5+ grouped routes.',
    useWhen: 'Complex apps with 5+ destinations, grouped section headers, dividers, badges, or mobile slide-out modal drawer (`--modal`, `data-m3-drawer-open`).',
    avoidWhen: 'Simple 3–5 destination apps (`navigation-rail` + `navigation-bar`) or non-navigation side inspectors/forms (`sheet --side`).',
    alternatives: ['navigation-rail', 'navigation-bar', 'sheet'],
    pairWith: ['app-bar', 'icon-button', 'divider', 'badge'],
  },
  tabs: {
    oneLiner: 'Switch between 2–5 peer views within the same screen.',
    useWhen: 'Peer views on one page (`primary` default, `--secondary`, `--scrollable`) with spring-sliding active indicator and full WAI-ARIA `tablist`/`tabpanel` keyboard navigation.',
    avoidWhen: 'Global top-level app navigation (`navigation-bar`/`navigation-rail`) or collapsible vertical FAQ sections (`accordion`).',
    alternatives: ['button-group', 'navigation-bar', 'accordion'],
    pairWith: ['app-bar', 'card', 'list', 'table'],
  },
  breadcrumbs: {
    oneLiner: 'Hierarchical location trail with top-layer popover overflow menu.',
    useWhen: 'Showing ancestry (`Home > Catalog > Audio > Studio Mic`) in docs, file browsers, or e-commerce with a viewport-clamped `popover` overflow ellipsis menu (`createBreadcrumbs`).',
    avoidWhen: 'Flat apps with ≤2 levels or primary destination navigation (`navigation-rail`/`tabs`).',
    alternatives: ['app-bar', 'tabs', 'navigation-drawer'],
    pairWith: ['app-bar', 'layout-grid', 'card'],
  },

  // --- Surfaces and Containers (4) ---
  card: {
    oneLiner: 'Elevated, filled, or outlined surface grouping related content.',
    useWhen: 'Self-contained heterogeneous units (dashboard KPIs, articles, auth forms, product tiles) in `--elevated`, `--filled`, or `--outlined` styles (add `--interactive` for clickable cards).',
    avoidWhen: 'Dense repetitive uniform rows (`list`) or sortable multi-column datasets (`table`).',
    alternatives: ['list', 'table', 'accordion', 'sheet'],
    pairWith: ['layout-grid', 'button', 'badge', 'avatar'],
  },
  divider: {
    oneLiner: 'Subtle 1px horizontal, inset, or `--vertical` section separator.',
    useWhen: 'Separating sections in menus, drawers, cards, or toolbars (`--inset`, `--middle-inset`, `--vertical`).',
    avoidWhen: 'Tonal surface containers (`surface-container-*`) or spacing already provide clear visual separation.',
    alternatives: ['card', 'list'],
    pairWith: ['list', 'navigation-drawer', 'card', 'menu'],
  },
  accordion: {
    oneLiner: 'Collapsible FAQ or detail panels built on native `<details>`.',
    useWhen: 'Expandable stacked panels (FAQs, advanced settings, filter facets) built on zero-JS-required native `<details>` enhanced with optional single-open mode (`data-m3-accordion="single"`).',
    avoidWhen: 'Switching mutually exclusive peer views horizontally (`tabs`) or small hover explanations (`tooltip`).',
    alternatives: ['tabs', 'card', 'sheet'],
    pairWith: ['card', 'list', 'switch', 'checkbox'],
  },
  carousel: {
    oneLiner: 'Horizontal scroll-snap visual media gallery with markers.',
    useWhen: 'Browsing image/media cards (`--multi-browse`, `--hero`, `--uncontained`, `--full`) with prev/next buttons, keyboard arrows, and dot markers.',
    avoidWhen: 'Critical textual information users must read without scrolling (`layout-grid` + `card`) or navigation.',
    alternatives: ['card', 'layout-grid', 'tabs'],
    pairWith: ['card', 'icon-button', 'badge'],
  },

  // --- Feedback and Notifications (4) ---
  'progress-indicator': {
    oneLiner: 'Determinate 0–100% or `--wavy` linear/circular progress bar.',
    useWhen: 'Showing measurable completion percentage (`aria-valuenow="0..100"`) or sustained linear/circular progress (`--circular`, `--wavy`, `--indeterminate`) for uploads, downloads, or multi-step completion.',
    avoidWhen: 'Playful short indeterminate loading states under 5 seconds where expressive polygon morphing fits better (`loading-indicator`).',
    alternatives: ['loading-indicator', 'banner'],
    pairWith: ['card', 'button', 'dialog', 'snackbar'],
  },
  'loading-indicator': {
    oneLiner: 'Morphing polygon indeterminate busy indicator for short waits (<5s).',
    useWhen: 'Indeterminate short loading, live sync states, or pull-to-refresh feedback using morphing organic shapes (`--contained`, `--sm`, `--lg`).',
    avoidWhen: 'Percentage progress is known (`progress-indicator`) or inside inline button loading (`button` with `data-loading="true"`).',
    alternatives: ['progress-indicator', 'button'],
    pairWith: ['card', 'app-bar', 'dialog', 'sheet'],
  },
  snackbar: {
    oneLiner: 'Queued non-blocking auto-dismiss toast with optional Undo action.',
    useWhen: 'Ephemeral feedback at viewport bottom (`M3X.toast()` / `showSnackbar()` or `data-m3-snackbar-trigger`) confirming completed actions with at most 1 short action like "Undo".',
    avoidWhen: 'Persistent errors or critical warnings users must address (`banner` or `dialog`).',
    alternatives: ['banner', 'dialog', 'popover'],
    pairWith: ['button', 'dialog', 'list', 'table'],
  },
  banner: {
    oneLiner: 'Persistent inline top-of-page alert with 1–2 resolution actions.',
    useWhen: 'Important non-blocking app or section status (offline mode, trial expiring, sync error `--error`, info `--tonal`) with 1–2 inline actions that remain visible until resolved or dismissed.',
    avoidWhen: 'Brief auto-dismissing confirmations (`snackbar`) or urgent blocking confirmations (`dialog`).',
    alternatives: ['snackbar', 'dialog', 'card'],
    pairWith: ['app-bar', 'button', 'layout-grid'],
  },

  // --- Overlays (5) ---
  dialog: {
    oneLiner: 'Blocking modal (`<dialog>`) for confirmations or short forms.',
    useWhen: 'Interrupting the user for an explicit decision (Delete confirmation, Discard draft) or short focused modal form using native `<dialog class="m3-dialog">` (`--centered`, `--fullscreen`, `data-m3-dialog-open`).',
    avoidWhen: 'Non-blocking supporting panels (`sheet`), anchored info popups (`popover`), or command lists (`menu`).',
    alternatives: ['sheet', 'popover', 'banner', 'snackbar'],
    pairWith: ['button', 'text-field', 'select', 'snackbar'],
  },
  sheet: {
    oneLiner: 'Draggable bottom sheet or `--side` panel for secondary workflows.',
    useWhen: 'Rich supplementary workflows (filters, share targets, detail inspectors, theme studios) via bottom sheet (default) or side sheet (`--side --trailing` / `--leading`) without leaving the current route.',
    avoidWhen: 'Simple urgent yes/no confirmation (`dialog`), short anchored action list (`menu`), or primary app navigation (`navigation-drawer`).',
    alternatives: ['dialog', 'popover', 'navigation-drawer', 'menu'],
    pairWith: ['app-bar', 'theme-controller', 'list', 'button'],
  },
  menu: {
    oneLiner: 'Anchored command list with groups, shortcuts, checks, and submenus.',
    useWhen: 'Contextual command lists triggered by a button/icon (`data-m3-menu-trigger`), supporting `--grouped` sections, `--vibrant` styling, `menuitemcheckbox`/`menuitemradio`, keyboard shortcuts, and submenus (`data-m3-menu-submenu`).',
    avoidWhen: 'Selecting a form field value (`select`), showing arbitrary cards/forms (`popover`), or hovering hints (`tooltip`).',
    alternatives: ['select', 'popover', 'split-button', 'sheet'],
    pairWith: ['icon-button', 'button', 'app-bar', 'table'],
  },
  tooltip: {
    oneLiner: 'Plain hover/focus label or `--rich` explanatory hint.',
    useWhen: 'Short hover/focus labels on icon buttons (`data-m3-tooltip="Duplicate"`) or rich multi-line feature explanations with optional learn-more link (`--rich`, `data-m3-tooltip-target`).',
    avoidWhen: 'Interactive controls/forms (`popover`), critical validation messages (`text-field` supporting/error text), or action menus (`menu`).',
    alternatives: ['popover', 'menu', 'banner'],
    pairWith: ['icon-button', 'button', 'floating-toolbar', 'badge'],
  },
  popover: {
    oneLiner: 'Non-blocking anchored floating card (`popover="auto"`) for mini-UI.',
    useWhen: 'Non-blocking contextual floating panels (`popover="auto"`, `data-m3-popover-target`, `--vibrant`) for share access panels, quick user cards, date/color pickers, or inline mini-forms.',
    avoidWhen: 'Pure lists of executable commands (`menu`), blocking confirmations (`dialog`), full-height side inspectors (`sheet`), or passive hover hints (`tooltip`).',
    alternatives: ['menu', 'tooltip', 'dialog', 'sheet'],
    pairWith: ['button', 'icon-button', 'avatar', 'switch'],
  },

  // --- Data Display (5) ---
  badge: {
    oneLiner: 'Status dot (`--small`) or unread counter (`--large`) on icons.',
    useWhen: 'Status dot (`--small`) or compact count/tag (`--large`, `--primary`, `--tonal`) anchored via `.m3-badge-anchor` on icon buttons or navigation items.',
    avoidWhen: 'Clickable filters, removable tags, or interactive actions (`chip`).',
    alternatives: ['chip', 'avatar', 'banner'],
    pairWith: ['icon-button', 'navigation-bar', 'navigation-rail', 'card'],
  },
  chip: {
    oneLiner: 'Interactive filter, removable input, assist, or suggestion pills.',
    useWhen: 'Compact interactive pills: `--filter` (toggleable search/table filters), `--input` (removable tags/recipients with `data-m3-chip-remove`), `--assist` (smart contextual actions), `--suggestion` (quick replies).',
    avoidWhen: 'Primary page CTAs (`button`), static status counts (`badge`), or connected toolbar segments (`button-group`).',
    alternatives: ['badge', 'button-group', 'button', 'select'],
    pairWith: ['search-bar', 'table', 'list', 'ripple'],
  },
  list: {
    oneLiner: 'Scannable 1–3 line rows and `--segmented` selectable list cards.',
    useWhen: 'Vertical feeds, settings rows, contact/inbox lists, or M3 Expressive `--segmented` rounded card lists with optional single/multi selection (`data-m3-selection`) and leading/trailing slots.',
    avoidWhen: 'Multi-column sortable tabular data (`table`) or visually rich media grids (`card`).',
    alternatives: ['table', 'card', 'menu', 'accordion'],
    pairWith: ['avatar', 'checkbox', 'switch', 'divider', 'ripple'],
  },
  avatar: {
    oneLiner: 'User/entity photos or initials with expressive shapes and presence.',
    useWhen: 'Representing people, teams, or workspaces (`--xs`–`--xl`) with photos, initials, presence dots (`--online`/`--away`/`--busy`/`--offline`), expressive polygon shapes (`--cookie`/`--clover`/`--squircle`), or stacked `.m3-avatar-group`.',
    avoidWhen: 'Decorative brand shapes without entity identity (`expressive-shapes`) or unread numeric counts (`badge`).',
    alternatives: ['expressive-shapes', 'badge'],
    pairWith: ['list', 'card', 'app-bar', 'chip', 'popover'],
  },
  table: {
    oneLiner: 'Sortable, selectable multi-column data table with sticky headers.',
    useWhen: 'Comparing structured records across 3+ columns with sortable headers (`data-m3-sort`), row checkboxes (`data-m3-table-select-row`), numeric alignment, sticky headers (`--sticky-header`), and density modes (`--compact`, `--comfortable`, `--spacious`).',
    avoidWhen: 'Simple 1–2 field vertical lists (`list`) or mobile-first visual browsing (`card`).',
    alternatives: ['list', 'card'],
    pairWith: ['search-bar', 'chip', 'split-button', 'checkbox', 'snackbar'],
  },

  // --- Layout and Structure (2) ---
  'layout-grid': {
    oneLiner: 'Responsive 4/8/12-col Window Size Class grid and multi-pane layouts.',
    useWhen: 'Structuring responsive pages using official M3 breakpoints (4 cols <600px, 8 cols 600–839px, 12 cols ≥840px), container-query grids (`--container`), or canonical `.m3-pane-layout--list-detail` / `--supporting` layouts.',
    avoidWhen: 'Simple single-row button clusters (use standard CSS flexbox with `--md-sys-spacing-*` tokens).',
    alternatives: ['card', 'divider'],
    pairWith: ['card', 'navigation-rail', 'app-bar', 'table'],
  },
  'expressive-shapes': {
    oneLiner: '35 official Material 3 Expressive SVG shapes with smooth path morphing and image masking.',
    useWhen: 'Decorative brand accents, hero illustrations, organic icon containers, smooth path hover morphing (`data-m3-shape-hover`), or polygon-clipped media (`data-m3-src`).',
    avoidWhen: 'Interactive text buttons (`button`) or user presence avatars (`avatar`).',
    alternatives: ['avatar', 'loading-indicator', 'card'],
    pairWith: ['card', 'app-bar', 'badge', 'layout-grid'],
  },

  // --- Utilities (3) ---
  ripple: {
    oneLiner: 'Tactile pointer-originated ink wave (`data-m3-ripple`).',
    useWhen: 'Enhancing chips, list actions, interactive cards, or custom tiles with `data-m3-ripple` (or `data-m3-ripple-centered` for circular controls).',
    avoidWhen: 'Non-interactive decorative containers or components that already rely strictly on subtle state layers (`.m3-state-layer`).',
    alternatives: ['focus-ring'],
    pairWith: ['chip', 'list', 'card'],
  },
  'theme-controller': {
    oneLiner: 'Drop-in Light/Dark, scheme, motion, and seed color switcher UI.',
    useWhen: 'Settings pages, preference side sheets, or app headers (`--compact`) where users toggle Light/Dark/System, curated schemes (`baseline`/`berry`/`ocean`/`forest`/`monochrome`), Expressive/Standard springs, or seed hex.',
    avoidWhen: 'You only need programmatic theming without a UI panel (call `M3X.setTheme()` / `M3X.applySeedColor()` directly).',
    alternatives: ['button-group', 'switch'],
    pairWith: ['sheet', 'popover', 'card', 'app-bar'],
  },
  'focus-ring': {
    oneLiner: 'Explicit 3px high-visibility keyboard focus ring (`.m3-focus-ring`).',
    useWhen: 'Custom interactive surfaces, composite containers (`--within`), dark/inverted surfaces (`--inverse`), or clipped containers needing `--inward` 3px focus indicators.',
    avoidWhen: 'Native buttons/links/inputs whose default M3 `:focus-visible` ring from `tokens/index.css` already suffices.',
    alternatives: ['ripple'],
    pairWith: ['card', 'list', 'button'],
  },
});

// ============================================================================
// Curated 9-Category "Where to Use What" Decision Matrix
// ============================================================================

const DECISION_MATRIX = Object.freeze([
  {
    id: 'overlays',
    category: 'Overlays',
    question: 'Dialog vs Sheet vs Popover vs Menu vs Tooltip',
    rows: [
      { component: 'dialog', chooseWhen: 'Blocking modal requiring explicit user decision, destructive confirmation, or short focused form', modal: 'Yes (native `<dialog>`)', trigger: 'Click (`data-m3-dialog-open`)' },
      { component: 'sheet', chooseWhen: 'Rich secondary task, filters, share drawer, or side inspector while keeping page context', modal: 'Modal w/ drag/scrim', trigger: 'Click (`data-m3-sheet-open`)' },
      { component: 'popover', chooseWhen: 'Lightweight anchored floating card with interactive mini-controls or info (non-blocking)', modal: 'No (`popover="auto"`)', trigger: 'Click (`data-m3-popover-target`)' },
      { component: 'menu', chooseWhen: 'Anchored dropdown list of executable commands, submenus, or checkable view options', modal: 'Light-dismiss', trigger: 'Click (`data-m3-menu-trigger`)' },
      { component: 'tooltip', chooseWhen: 'Brief hover/focus explanation of an icon or control (plain 1-line or rich 2–3 line hint)', modal: 'No', trigger: 'Hover/Focus (`data-m3-tooltip`)' },
    ],
  },
  {
    id: 'feedback',
    category: 'Feedback and Notifications',
    question: 'Snackbar vs Banner & Loading Indicator vs Progress Indicator',
    rows: [
      { component: 'snackbar', chooseWhen: 'Brief auto-dismissing confirmation toast at viewport edge with optional single Undo action', modal: 'Non-blocking transient', trigger: '`M3X.toast()` / `data-m3-snackbar-trigger`' },
      { component: 'banner', chooseWhen: 'Persistent inline top-of-page warning/status that stays until resolved or dismissed', modal: 'Non-blocking persistent', trigger: 'Inline visible / `data-m3-banner-show`' },
      { component: 'loading-indicator', chooseWhen: 'Short (<5s) indeterminate wait or live sync using M3 Expressive morphing polygon', modal: 'Inline', trigger: 'Presence / `pause()` / `resume()`' },
      { component: 'progress-indicator', chooseWhen: 'Determinate 0–100% completion bar/ring or linear/circular wavy progress', modal: 'Inline', trigger: '`setValue(0..100)` / `--wavy` / `--indeterminate`' },
    ],
  },
  {
    id: 'navigation',
    category: 'Navigation',
    question: 'Navigation Bar vs Navigation Rail vs Navigation Drawer vs Tabs vs App Bar vs Breadcrumbs',
    rows: [
      { component: 'navigation-bar', chooseWhen: 'Compact/mobile bottom bar for 3–5 top-level app destinations', modal: 'Fixed bottom', trigger: 'Tap / Arrow keys' },
      { component: 'navigation-rail', chooseWhen: 'Tablet/desktop left rail for 3–7 top-level destinations (collapsible/expandable)', modal: 'Persistent left', trigger: 'Click / `data-m3-rail-toggle`' },
      { component: 'navigation-drawer', chooseWhen: '5+ destinations, grouped sections, or mobile slide-out `--modal` navigation', modal: 'Persistent or modal', trigger: '`data-m3-drawer-open`' },
      { component: 'tabs', chooseWhen: '2–5 peer views within the SAME screen/route', modal: 'In-page', trigger: 'Click / Left-Right arrows' },
      { component: 'app-bar', chooseWhen: 'Top page title bar, menu/back trigger, and trailing screen actions', modal: 'Sticky top', trigger: 'Scroll auto-elevation' },
      { component: 'breadcrumbs', chooseWhen: 'Deep hierarchical ancestry trail (`Home > Section > Item`)', modal: 'In-page + popover', trigger: 'Links + overflow `popovertarget`' },
    ],
  },
  {
    id: 'actions',
    category: 'Actions',
    question: 'Button vs Icon Button vs FAB vs FAB Menu vs Split Button vs Button Group vs Floating Toolbar',
    rows: [
      { component: 'button', chooseWhen: 'Labeled CTA, form submit, secondary action, or labeled toggle (`filled`/`tonal`/`outlined`/`text`)', modal: 'Inline', trigger: 'Click / Enter / Space' },
      { component: 'icon-button', chooseWhen: 'Compact icon-only control or icon toggle inside bars, cards, or toolbars (needs `aria-label`)', modal: 'Inline', trigger: 'Click / `data-m3-toggle`' },
      { component: 'fab', chooseWhen: 'Single highest-emphasis primary creation action floating on screen (max 1 per screen)', modal: 'Floating', trigger: 'Click' },
      { component: 'fab-menu', chooseWhen: 'Primary FAB expanding into 2–6 staggered creation sub-actions', modal: 'Floating overlay', trigger: 'Click trigger' },
      { component: 'split-button', chooseWhen: '1 dominant primary action + dropdown arrow for secondary variants', modal: 'Inline + menu', trigger: 'Primary click or chevron' },
      { component: 'button-group', chooseWhen: '2–5 related actions or `--connected` segmented single/multi selection', modal: 'Inline', trigger: 'Click / Arrow keys' },
      { component: 'floating-toolbar', chooseWhen: 'Floating contextual pill bar of 3–6 editor/canvas/selection tools', modal: 'Floating', trigger: 'Click / scroll auto-hide' },
    ],
  },
  {
    id: 'forms',
    category: 'Forms and Inputs',
    question: 'Select vs Radio vs Chip vs Switch vs Checkbox vs Slider vs Text Field vs Search Bar',
    rows: [
      { component: 'select', chooseWhen: 'Single choice from 5+ options inside a form (combobox + hidden input)', modal: 'Anchored listbox', trigger: 'Click / Arrow / Typeahead' },
      { component: 'radio', chooseWhen: 'Mutually exclusive single choice from 2–5 always-visible options in a form', modal: 'Inline', trigger: 'Click / Arrow keys' },
      { component: 'checkbox', chooseWhen: 'Multi-select options, consent, or select-all hierarchy submitted with a form', modal: 'Inline', trigger: 'Click / Space' },
      { component: 'switch', chooseWhen: 'Immediate on/off binary preference or feature setting (no Submit needed)', modal: 'Inline', trigger: 'Click / Space' },
      { component: 'chip', chooseWhen: 'Compact interactive filters (`--filter`), removable tokens (`--input`), or suggestions', modal: 'Inline', trigger: 'Click / Backspace' },
      { component: 'slider', chooseWhen: 'Continuous, stepped (`data-discrete`), or min–max `--range` numeric value', modal: 'Inline', trigger: 'Drag / Arrow keys' },
      { component: 'text-field', chooseWhen: 'Single-line or `--textarea` text/email/password/number input with floating label', modal: 'Inline', trigger: 'Typing' },
      { component: 'search-bar', chooseWhen: 'Dedicated search pill with optional expandable suggestion view', modal: 'Inline / Expandable', trigger: 'Focus / Typing' },
    ],
  },
  {
    id: 'surfaces',
    category: 'Surfaces and Containers',
    question: 'Card vs Accordion vs Carousel vs Divider',
    rows: [
      { component: 'card', chooseWhen: 'Grouping related content, media, and actions (`--elevated`/`--filled`/`--outlined`)', modal: 'Static / Interactive', trigger: 'N/A or click' },
      { component: 'accordion', chooseWhen: 'Collapsible progressive-disclosure sections or FAQs (native `<details>`)', modal: 'Inline', trigger: 'Click `<summary>`' },
      { component: 'carousel', chooseWhen: 'Horizontal scroll-snap browsing of visual media slides (`--multi-browse`/`--hero`)', modal: 'Inline', trigger: 'Swipe / Prev-Next / Arrows' },
      { component: 'divider', chooseWhen: 'Subtle 1px visual separator (`--inset`, `--middle-inset`, `--vertical`)', modal: 'Decorative', trigger: 'N/A' },
    ],
  },
  {
    id: 'data-display',
    category: 'Data Display',
    question: 'Table vs List vs Badge vs Chip vs Avatar',
    rows: [
      { component: 'table', chooseWhen: 'Multi-column comparable records needing sorting, sticky headers, and row selection', modal: 'Scrollable region', trigger: '`data-m3-sort` / checkboxes' },
      { component: 'list', chooseWhen: 'Scannable 1–3 line vertical rows or M3 Expressive `--segmented` selectable cards', modal: 'Inline', trigger: 'Click / Arrow roving' },
      { component: 'badge', chooseWhen: 'Non-interactive status dot (`--small`) or numeric count (`--large`) on an icon', modal: 'Anchored overlay', trigger: 'N/A' },
      { component: 'chip', chooseWhen: 'Interactive filter tags, removable tokens, or assist actions', modal: 'Inline', trigger: 'Click / Remove' },
      { component: 'avatar', chooseWhen: 'User/team identity image or initials with presence status & expressive shape', modal: 'Inline', trigger: 'N/A' },
    ],
  },
  {
    id: 'layout',
    category: 'Layout and Structure',
    question: 'Layout Grid vs Multi-Pane Layouts vs Expressive Shapes',
    rows: [
      { component: 'layout-grid', chooseWhen: 'Responsive 4/8/12-col Window Size Class grid or canonical list-detail/supporting panes', modal: 'Structural', trigger: 'Viewport or `@container`' },
      { component: 'expressive-shapes', chooseWhen: '35 official M3 Expressive SVG containers, smooth path hover morphs, or clipped imagery', modal: 'Decorative', trigger: 'Hover (`data-m3-shape-hover`)' },
    ],
  },
  {
    id: 'utilities',
    category: 'Utilities',
    question: 'Theme Controller vs Ripple vs Focus Ring',
    rows: [
      { component: 'theme-controller', chooseWhen: 'Drop-in UI panel to switch Light/Dark/System, color scheme, motion, and custom seed', modal: 'Inline / Sheet', trigger: 'Click buttons' },
      { component: 'ripple', chooseWhen: 'Pointer-originated ink wave feedback on interactive surfaces (`data-m3-ripple`)', modal: 'Behavioral', trigger: 'Pointer down / Space / Enter' },
      { component: 'focus-ring', chooseWhen: 'Explicit 3px high-visibility keyboard focus ring on custom widgets (`.m3-focus-ring`)', modal: 'Visual a11y', trigger: '`:focus-visible`' },
    ],
  },
]);

// ============================================================================
// 5 Verified Copy-Paste Composition Recipes (Auto-Checked Against Real CSS!)
// ============================================================================

function buildCompositionRecipes(baseUrl, major) {
  return [
  {
    id: 'app-shell',
    title: 'Recipe 1: Responsive App Shell (App Bar + Navigation Rail + Mobile Bar + Theme Side Sheet)',
    summary: 'Full M3 Expressive responsive layout with sticky scroll-reactive App Bar, expandable desktop Navigation Rail, mobile Navigation Bar, 12-column Layout Grid, and a trailing Theme Studio Sheet.',
    html: `<html lang="en" data-m3-theme="light" data-m3-scheme="baseline" data-m3-motion="expressive">
<head>
  <link rel="stylesheet" href="${baseUrl}/cdn/${major}/m3x.min.css">
</head>
<body>
  <div style="display:grid;grid-template-columns:auto 1fr;min-block-size:100dvh;">
    <nav class="m3-navigation-rail m3-hide-compact" id="main-rail" aria-label="Primary navigation" data-expanded="false">
      <div class="m3-navigation-rail__header">
        <button type="button" class="m3-navigation-rail__toggle m3-state-layer" data-m3-rail-toggle aria-expanded="false" aria-label="Toggle navigation rail">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/></svg>
        </button>
      </div>
      <ul class="m3-navigation-rail__list">
        <li>
          <a href="#home" class="m3-navigation-rail__item is-active" aria-current="page" data-value="home">
            <span class="m3-navigation-rail__pill">
              <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
            </span>
            <span class="m3-navigation-rail__label">Home</span>
          </a>
        </li>
        <li>
          <a href="#projects" class="m3-navigation-rail__item" data-value="projects">
            <span class="m3-navigation-rail__pill">
              <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>
              <span class="m3-navigation-rail__badge">4</span>
            </span>
            <span class="m3-navigation-rail__label">Projects</span>
          </a>
        </li>
      </ul>
    </nav>

    <div style="display:grid;grid-template-rows:auto 1fr auto;min-block-size:100dvh;">
      <header class="m3-app-bar m3-app-bar--sticky">
        <div class="m3-app-bar__row">
          <h1 class="m3-app-bar__title">Workspace</h1>
          <div class="m3-app-bar__trailing">
            <button type="button" class="m3-icon-button m3-icon-button--tonal" data-m3-sheet-open="#appearance-sheet" aria-label="Appearance settings">
              <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"/></svg>
            </button>
          </div>
        </div>
      </header>

      <main class="m3-layout-grid" style="padding-block:var(--md-sys-spacing-6);">
        <article class="m3-card m3-card--elevated m3-col-span-4 m3-col-span-lg-8">
          <header class="m3-card__header">
            <h2 class="m3-card__title">Overview</h2>
            <p class="m3-card__subtitle">Responsive 12-column M3 Window Size Class grid</p>
          </header>
          <div class="m3-card__body"><p>Primary workspace content lives here.</p></div>
        </article>
        <article class="m3-card m3-card--filled m3-col-span-4">
          <header class="m3-card__header"><h2 class="m3-card__title">Activity</h2></header>
          <div class="m3-card__body"><p>Supporting metrics and recent events.</p></div>
        </article>
      </main>

      <!-- Compact / Mobile Bottom Navigation Bar -->
      <nav class="m3-navigation-bar m3-navigation-bar--adaptive m3-only-compact" aria-label="Mobile navigation">
        <ul class="m3-navigation-bar__list">
          <li class="m3-navigation-bar__entry">
            <a href="#home" class="m3-navigation-bar__item is-active" aria-current="page" data-value="home">
              <span class="m3-navigation-bar__icon-wrap">
                <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
              </span>
              <span class="m3-navigation-bar__label">Home</span>
            </a>
          </li>
          <li class="m3-navigation-bar__entry">
            <a href="#projects" class="m3-navigation-bar__item" data-value="projects">
              <span class="m3-navigation-bar__icon-wrap">
                <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/></svg>
                <span class="m3-navigation-bar__badge">4</span>
              </span>
              <span class="m3-navigation-bar__label">Projects</span>
            </a>
          </li>
        </ul>
      </nav>
    </div>
  </div>

  <!-- Trailing Theme Side Sheet -->
  <div id="appearance-sheet" class="m3-sheet m3-sheet--side m3-sheet--trailing" role="dialog" aria-modal="true" aria-labelledby="sheet-title" hidden>
    <div class="m3-sheet__scrim" aria-hidden="true"></div>
    <div class="m3-sheet__panel">
      <div class="m3-sheet__header">
        <h2 id="sheet-title" class="m3-sheet__title">Appearance</h2>
        <button type="button" class="m3-sheet__close" aria-label="Close" data-m3-sheet-close>✕</button>
      </div>
      <div class="m3-sheet__body">
        <section class="m3-theme-controller" data-m3-theme-controller aria-label="Theme settings"></section>
      </div>
    </div>
  </div>

  <script src="${baseUrl}/cdn/${major}/m3x.min.js"></script>
  <script>
    M3X.initTheme();
    M3X.init();
  </script>
</body>
</html>`,
  },
  {
    id: 'auth-card',
    title: 'Recipe 2: Sign-In Auth Card (Card + Outlined Text Fields + Checkbox + Buttons + Toast)',
    summary: 'Accessible login card using floating-label outlined text fields (with mandatory `placeholder=" "` and `<label>` after `<input>`), remember-me checkbox, primary submit button, and snackbar feedback.',
    html: `<article class="m3-card m3-card--elevated m3-card--large" style="max-inline-size:420px;margin-inline:auto;">
  <header class="m3-card__header">
    <h1 class="m3-card__title m3-headline-small-emphasized">Sign in</h1>
    <p class="m3-card__subtitle">Use your workspace account to continue</p>
  </header>
  <form id="auth-form" class="m3-card__body m3-stack">
    <div class="m3-text-field m3-text-field--outlined" data-m3-text-field>
      <div class="m3-text-field__container">
        <div class="m3-text-field__field">
          <input class="m3-text-field__input" id="auth-email" name="email" type="email" required placeholder=" " autocomplete="email">
          <label class="m3-text-field__label" for="auth-email">Email address</label>
        </div>
      </div>
      <div class="m3-text-field__supporting">
        <span class="m3-text-field__error-text">Enter a valid email address.</span>
      </div>
    </div>

    <div class="m3-text-field m3-text-field--outlined" data-m3-text-field>
      <div class="m3-text-field__container">
        <div class="m3-text-field__field">
          <input class="m3-text-field__input" id="auth-pass" name="password" type="password" required minlength="8" placeholder=" " autocomplete="current-password">
          <label class="m3-text-field__label" for="auth-pass">Password</label>
        </div>
      </div>
      <div class="m3-text-field__supporting">
        <span class="m3-text-field__supporting-text">At least 8 characters</span>
      </div>
    </div>

    <div class="m3-checkbox" data-m3-checkbox>
      <span class="m3-checkbox__control">
        <input class="m3-checkbox__input" type="checkbox" id="auth-remember" name="remember" checked>
        <span class="m3-checkbox__box" aria-hidden="true">
          <svg class="m3-checkbox__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path class="m3-checkbox__checkmark" d="M3.75 9.25L7.25 12.75L14.25 5.75"/>
          </svg>
        </span>
      </span>
      <label class="m3-checkbox__label" for="auth-remember">Keep me signed in</label>
    </div>

    <button type="submit" class="m3-button m3-button--filled m3-button--md">
      <span class="m3-button__label">Sign in</span>
    </button>
    <hr class="m3-divider">
    <button type="button" class="m3-button m3-button--outlined m3-button--md">
      <span class="m3-button__label">Continue with Passkey</span>
    </button>
  </form>
</article>
<script>
  document.getElementById('auth-form').addEventListener('submit', (e) => {
    e.preventDefault();
    M3X.toast({ message: 'Signed in successfully.' });
  });
</script>`,
  },
  {
    id: 'settings-form',
    title: 'Recipe 3: Settings Form (Banner + Switches + Radio Group + Outlined Select + Slider + Connected Button Group)',
    summary: 'Demonstrates proper form control selection: Switches for instant toggles, Radio Group for 2–3 exclusive choices, Outlined Select for 5+ choices, Discrete Slider for numeric scale, and Connected Button Group for density.',
    html: `<section style="max-inline-size:680px;display:grid;gap:var(--md-sys-spacing-4);">
  <div class="m3-banner m3-banner--tonal" role="region" aria-label="Sync status">
    <div class="m3-banner__content">
      <p class="m3-banner__message">Preferences sync automatically across devices.</p>
    </div>
    <div class="m3-banner__actions">
      <button type="button" class="m3-banner__action" data-m3-banner-dismiss>Dismiss</button>
    </div>
  </div>

  <article class="m3-card m3-card--outlined">
    <header class="m3-card__header">
      <h2 class="m3-card__title">Workspace Preferences</h2>
    </header>
    <div class="m3-card__body m3-stack" style="--m3-gap:var(--md-sys-spacing-5);">
      <div class="m3-switch" data-m3-switch>
        <span class="m3-switch__control">
          <input class="m3-switch__input" type="checkbox" role="switch" id="set-autosave" checked aria-checked="true">
          <span class="m3-switch__track" aria-hidden="true">
            <span class="m3-switch__thumb-anchor"><span class="m3-switch__halo"></span><span class="m3-switch__thumb"></span></span>
          </span>
        </span>
        <label class="m3-switch__label" for="set-autosave">Enable live autosave</label>
      </div>

      <fieldset class="m3-radio-group m3-radio-group--horizontal" data-m3-radio-group>
        <legend class="m3-title-small">Digest cadence</legend>
        <div class="m3-radio">
          <span class="m3-radio__control">
            <input class="m3-radio__input" type="radio" id="cad-daily" name="cadence" value="daily" checked>
            <span class="m3-radio__circle" aria-hidden="true"><span class="m3-radio__dot"></span></span>
          </span>
          <label class="m3-radio__label" for="cad-daily">Daily</label>
        </div>
        <div class="m3-radio">
          <span class="m3-radio__control">
            <input class="m3-radio__input" type="radio" id="cad-weekly" name="cadence" value="weekly">
            <span class="m3-radio__circle" aria-hidden="true"><span class="m3-radio__dot"></span></span>
          </span>
          <label class="m3-radio__label" for="cad-weekly">Weekly</label>
        </div>
      </fieldset>

      <div class="m3-select m3-select--outlined" data-m3-select>
        <input type="hidden" name="timezone" value="utc">
        <div class="m3-select__control">
          <button class="m3-select__trigger" type="button" id="tz-trig" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="tz-list" aria-labelledby="tz-lbl tz-val">
            <span class="m3-select__field">
              <span id="tz-val" class="m3-select__value">UTC (Coordinated Universal)</span>
              <label id="tz-lbl" class="m3-select__label" for="tz-trig">Timezone</label>
            </span>
            <span class="m3-select__arrow" aria-hidden="true"><svg class="m3-icon" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5z"/></svg></span>
          </button>
        </div>
        <ul id="tz-list" class="m3-select__listbox" role="listbox" aria-labelledby="tz-lbl" hidden>
          <li class="m3-select__option" role="option" data-value="utc" aria-selected="true"><span class="m3-select__option-text">UTC (Coordinated Universal)</span></li>
          <li class="m3-select__option" role="option" data-value="est" aria-selected="false"><span class="m3-select__option-text">America/New_York</span></li>
          <li class="m3-select__option" role="option" data-value="pst" aria-selected="false"><span class="m3-select__option-text">America/Los_Angeles</span></li>
          <li class="m3-select__option" role="option" data-value="cet" aria-selected="false"><span class="m3-select__option-text">Europe/Berlin</span></li>
          <li class="m3-select__option" role="option" data-value="jst" aria-selected="false"><span class="m3-select__option-text">Asia/Tokyo</span></li>
        </ul>
      </div>

      <div class="m3-slider" data-m3-slider data-discrete data-unit=" min">
        <div class="m3-slider__header">
          <label class="m3-slider__label" for="set-interval">Snapshot interval</label>
          <span class="m3-slider__output" aria-hidden="true">10 min</span>
        </div>
        <div class="m3-slider__control">
          <input class="m3-slider__native" id="set-interval" type="range" min="5" max="30" step="5" value="10">
          <div class="m3-slider__track-wrap" aria-hidden="true">
            <div class="m3-slider__track m3-slider__active"></div>
            <div class="m3-slider__track m3-slider__inactive--end"></div>
            <div class="m3-slider__thumb"><span class="m3-slider__handle"></span><span class="m3-slider__value-label">10 min</span></div>
          </div>
        </div>
      </div>

      <div class="m3-button-group m3-button-group--connected" role="radiogroup" aria-label="UI Density" data-selection="single">
        <button type="button" class="m3-button-group__item" role="radio" aria-checked="false" data-value="compact">Compact</button>
        <button type="button" class="m3-button-group__item" role="radio" aria-checked="true" data-value="comfortable">Comfortable</button>
        <button type="button" class="m3-button-group__item" role="radio" aria-checked="false" data-value="spacious">Spacious</button>
      </div>
    </div>
    <div class="m3-card__actions">
      <button type="button" class="m3-button m3-button--filled" data-m3-snackbar-trigger data-m3-snackbar-message="Preferences saved.">
        <span class="m3-button__label">Save changes</span>
      </button>
    </div>
  </article>
</section>`,
  },
  {
    id: 'data-table-dashboard',
    title: 'Recipe 4: Data Table Dashboard (KPI Cards + Wavy Progress + Filter Chips + Sortable Table + Split Button)',
    summary: 'Analytics dashboard combining M3 Layout Grid KPI cards, wavy linear progress, filter chips, a sortable/selectable sticky-header Data Table, and a Split Button for primary + bulk export actions.',
    html: `<section class="m3-layout-grid" style="row-gap:var(--md-sys-spacing-6);">
  <article class="m3-card m3-card--filled m3-col-span-4">
    <header class="m3-card__header">
      <span class="m3-badge m3-badge--text m3-badge--primary">Q4 Goal</span>
      <h2 class="m3-card__title">Release Readiness</h2>
    </header>
    <div class="m3-card__body">
      <div class="m3-progress m3-progress--wavy" role="progressbar" aria-label="Release readiness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="78">
        <div class="m3-progress__linear" aria-hidden="true">
          <div class="m3-progress__active"><svg class="m3-progress__wave-svg" viewBox="0 0 1600 12" width="1600" height="12"><path class="m3-progress__wave-path"/></svg></div>
          <div class="m3-progress__active-secondary"></div>
          <div class="m3-progress__track"><span class="m3-progress__stop"></span></div>
        </div>
      </div>
    </div>
  </article>

  <div class="m3-col-span-full m3-row m3-row--between" style="--m3-gap:12px;">
    <div class="m3-chip-group" role="group" aria-label="Filter status">
      <button type="button" class="m3-chip m3-chip--filter is-selected m3-state-layer" data-m3-chip="filter" data-m3-ripple aria-pressed="true">
        <span class="m3-chip__check" aria-hidden="true"><svg class="m3-icon" viewBox="0 0 24 24" data-m3-stroke="true"><path d="M5 12.5 9.5 17 19 7"/></svg></span>
        <span class="m3-chip__label">Active</span>
      </button>
      <button type="button" class="m3-chip m3-chip--filter m3-state-layer" data-m3-chip="filter" data-m3-ripple aria-pressed="false">
        <span class="m3-chip__check" aria-hidden="true"><svg class="m3-icon" viewBox="0 0 24 24" data-m3-stroke="true"><path d="M5 12.5 9.5 17 19 7"/></svg></span>
        <span class="m3-chip__label">Draft</span>
      </button>
    </div>

    <div class="m3-split-button m3-split-button--filled" id="export-split">
      <button type="button" class="m3-split-button__action"><span class="m3-split-button__label">Export CSV</span></button>
      <button type="button" class="m3-split-button__trigger" aria-label="More export options" aria-haspopup="menu" aria-expanded="false">
        <svg class="m3-split-button__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5z"/></svg>
      </button>
      <div class="m3-split-button__menu" role="menu" hidden>
        <button type="button" class="m3-split-button__menuitem" role="menuitem" data-value="json">Export JSON</button>
        <button type="button" class="m3-split-button__menuitem" role="menuitem" data-value="pdf">Download PDF</button>
      </div>
    </div>
  </div>

  <div class="m3-table-container m3-table-container--sticky m3-col-span-full" tabindex="0" role="region" aria-labelledby="dash-tbl-cap">
    <table class="m3-table m3-table--sticky-header" data-m3-table id="deployments-table">
      <caption id="dash-tbl-cap" class="m3-table__caption">Recent Deployments</caption>
      <thead>
        <tr>
          <th scope="col" class="m3-table__cell--checkbox"><input type="checkbox" class="m3-table__checkbox" data-m3-table-select-all aria-label="Select all"></th>
          <th scope="col" data-m3-sort data-type="text" aria-sort="ascending"><button type="button" class="m3-table__sort-btn">Service</button></th>
          <th scope="col" class="m3-table__cell--numeric" data-m3-sort data-type="number"><button type="button" class="m3-table__sort-btn">Latency (ms)</button></th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="m3-table__cell--checkbox"><input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Edge CDN"></td>
          <th scope="row">Edge CDN</th>
          <td class="m3-table__cell--numeric" data-value="18">18 ms</td>
          <td>Healthy</td>
        </tr>
        <tr>
          <td class="m3-table__cell--checkbox"><input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Auth API"></td>
          <th scope="row">Auth API</th>
          <td class="m3-table__cell--numeric" data-value="42">42 ms</td>
          <td>Healthy</td>
        </tr>
      </tbody>
    </table>
    <div class="m3-table__status" role="status" aria-live="polite"></div>
  </div>
</section>`,
  },
  {
    id: 'modal-workflow',
    title: 'Recipe 5: Modal Workflow (Declarative Dialog Trigger + Native `<dialog>` Form + `m3x:dialog-close` + Undo Toast)',
    summary: 'Complete create/delete modal workflow combining declarative `data-m3-dialog-open`, native `<dialog class="m3-dialog">`, programmatic `M3X.getInstance(el, "dialog")`, `m3x:dialog-close`, and an Undo Snackbar.',
    html: `<button type="button" class="m3-button m3-button--filled" data-m3-dialog-open="#create-item-dialog">
  <span class="m3-button__label">New Project</span>
</button>

<dialog id="create-item-dialog" class="m3-dialog" closedby="any" aria-labelledby="create-item-title">
  <div class="m3-dialog__header">
    <h2 id="create-item-title" class="m3-dialog__title">Create project</h2>
  </div>
  <form id="create-item-form" class="m3-dialog__content" style="display:grid;gap:var(--md-sys-spacing-4);">
    <div class="m3-text-field m3-text-field--outlined" data-m3-text-field>
      <div class="m3-text-field__container">
        <div class="m3-text-field__field">
          <input class="m3-text-field__input" id="proj-name" name="name" type="text" required placeholder=" " autofocus>
          <label class="m3-text-field__label" for="proj-name">Project name</label>
        </div>
      </div>
    </div>
  </form>
  <div class="m3-dialog__actions">
    <button type="button" class="m3-dialog__action" data-m3-dialog-close data-m3-dialog-value="cancel">Cancel</button>
    <button type="submit" form="create-item-form" class="m3-dialog__action m3-dialog__action--filled">Create</button>
  </div>
</dialog>

<script>
  const dlg = document.getElementById('create-item-dialog');
  const form = document.getElementById('create-item-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = new FormData(form).get('name');
    form.reset();
    M3X.getInstance(dlg, 'dialog')?.close('created');
    M3X.toast({
      message: \`Created "\${name}"\`,
      actionLabel: 'Undo',
      onAction: () => M3X.toast({ message: \`Removed "\${name}"\` }),
    });
  });
  dlg.addEventListener('m3x:dialog-close', (e) => {
    console.log('Dialog closed with:', e.detail.returnValue);
  });
</script>`,
  },
];
}

const GLOBAL_PITFALLS = Object.freeze([
  {
    do: 'Always set `placeholder=" "` (single space) on `.m3-text-field__input` and place `<label class="m3-text-field__label">` AFTER `<input>` inside `.m3-text-field__field`.',
    dont: 'Do not omit `placeholder=" "` or place `<label>` before `<input>` — the pure-CSS floating label relies on `:not(:placeholder-shown) + .m3-text-field__label`.',
  },
  {
    do: 'Always call `M3X.init(container)` (or `initAll(container)`) after dynamically inserting M3X HTML into the DOM. Initialization is WeakMap-guarded and idempotent.',
    dont: 'Do not assume innerHTML-injected components auto-bind without calling `M3X.init(container)` (or `create*()`).',
  },
  {
    do: 'Use native `<dialog class="m3-dialog">` for dialogs and native `<details class="m3-accordion__item">` + `<summary class="m3-accordion__trigger">` for accordions.',
    dont: 'Do not use `<div class="m3-dialog">` — `createDialog` expects native `HTMLDialogElement` (`showModal()`, `close()`, top-layer backdrop).',
  },
  {
    do: 'Use the exact custom event prefix documented per component: `m3:*` (buttons, navigation, tabs, select, slider, search-bar, accordion, carousel), `m3x:*` (dialog, sheet, popover, menu, tooltip, banner, snackbar), or `m3-<name>:*` (chip, list, table, theme-controller).',
    dont: 'Do not guess event names like `m3-dialog-close` or `change` on custom widgets — always verify against the per-component event table.',
  },
  {
    do: 'Always add `aria-label` to `.m3-icon-button`, icon-only `.m3-fab`, and icon-only `.m3-floating-toolbar__button`, and `aria-hidden="true"` to decorative `<svg class="m3-icon">`.',
    dont: 'Do not ship icon-only buttons without an accessible name.',
  },
  {
    do: 'Set `data-m3-theme="light|dark"`, `data-m3-scheme="baseline|berry|ocean|forest|monochrome|custom"`, `data-m3-motion="expressive|standard"`, `data-m3-material="glass|solid"` (default `glass`), and optional `data-m3-density="compact|comfortable"` on `<html>` (or call `M3X.initTheme()`), and compose layouts with `.m3-stack`, `.m3-row`, `.m3-row--form`, `.m3-grid`, and `.m3-prose`.',
    dont: 'Do not hardcode `#fff` / `#000` backgrounds or hex colors — hardcoded values break dark mode and custom OKLCH seed themes.',
  },
  {
    do: 'Match component semantics to intent: `snackbar` for transient toasts, `banner` for persistent inline alerts, `dialog` for blocking decisions, `sheet` for rich secondary panels, `select` for form values, `menu` for commands, `switch` for immediate settings, `checkbox` for submitted multi-select.',
    dont: 'Do not build dropdown form selects with `menu`, toasts with `dialog`, or instant settings with `checkbox`.',
  },
  {
    do: 'When using modular per-component CDN files or CLI, include dependencies: `chip` & `list` require `ripple`; `fab-menu` & `floating-toolbar` require `fab`; all components require M3X tokens CSS.',
    dont: 'Do not load a single component CSS without loading M3X design tokens first (`m3x.min.css` already bundles everything).',
  },
  {
    do: '**Tonal Earth / Liquid Sky:** Apply Liquid Glass (`.m3-glass`, `.m3-glass--clear`, `.m3-glass--tinted`, `.m3-glass-group`, `.m3-glass-group--docked`, `data-m3-glass="regular|clear|solid"`) only to floating chrome, overlays, and transient active controls; switch app-wide via `data-m3-material="glass|solid"` (default `glass`) or `M3X.setMaterial()`.',
    dont: 'Never apply glass to content surfaces (`card`, `list`, `table`, `accordion`, `text-field`, `banner`), never nest glass-on-glass, never use SVG `backdrop-filter: url(...)`, and never use blur radii `> 18px`.',
  },
  {
    do: 'Use `addEventListener` and `M3X.el()` / `textContent` when building dynamic UI.',
    dont: 'Do not emit inline `on*` event handler attributes or unescaped `innerHTML` strings.',
  },
  {
    do: 'M3X uses a **Safe-Cascade Split**: tokens and `:where()` base defaults live in `@layer m3.tokens, m3.base;`, while components and tail utilities are unlayered at `(0,1,0)` so host `* { margin: 0; padding: 0; }` resets and Tailwind Preflight never wipe component spacing. For Tailwind v4 utilities to override M3X directly, use `@import "https://m3x.umer.ai/cdn/v1/m3x.min.css" layer(components);`. Always load `m3x.min.css` **before** your application stylesheet so consumer single-class overrides win cleanly by source order.',
    dont: 'Do not load `m3x.min.css` after your app overrides, fight specificity with `!important`, or wrap every override in deeply nested selectors.',
  },
  {
    do: 'Stroke SVGs (`fill="none" stroke="currentColor"`, e.g. Lucide/Tabler) work natively with `.m3-icon` without being filled solid; filled Material SVGs omit `fill`/`stroke` and auto-inherit `fill: currentColor`.',
    dont: 'Do not put bare stroke paths without `fill="none"`/`stroke`/`data-m3-stroke="true"` inside `.m3-icon`.',
  },
  {
    do: 'Use `.m3-hide-compact` on desktop `navigation-rail`/`navigation-drawer` and `.m3-only-compact` on mobile `navigation-bar` so both never appear simultaneously; use `.m3-badge--text` for word/status pills and `.m3-badge--large` only for numeric counters inside `.m3-badge-anchor`.',
    dont: 'Do not render `.m3-navigation-bar` and `.m3-navigation-rail` simultaneously on desktop, or put multi-word text inside `.m3-badge--large`.',
  },
]);

// ============================================================================
// Component Collection & Self-Verification
// ============================================================================

function buildMinimalExample(comp, shapeNames) {
  if (comp.name === 'expressive-shapes') {
    const sample = shapeNames.slice(0, 4);
    const hoverTargets = ['very-sunny', 'cookie-12', 'clover-8', 'burst'];
    const lines = [
      '<div class="m3-row m3-row--relaxed" role="group" aria-label="Expressive shapes">',
      ...sample.map(
        (s, idx) =>
          `  <div class="m3-shape m3-shape--interactive m3-shape--primary" data-m3-shape="${s}" data-m3-shape-hover="${hoverTargets[idx] || 'sunny'}"></div>`,
      ),
      '</div>',
      `<!-- All ${shapeNames.length} built-in shapes: ${shapeNames.join(', ')} -->`,
    ];
    return lines.join('\n');
  }
  if (comp.name === 'theme-controller') {
    return `<section class="m3-theme-controller" data-m3-theme-controller aria-label="Theme and motion settings"></section>\n<!-- Empty container auto-renders Light/Dark/System, Baseline/Berry/Ocean/Forest/Monochrome, Expressive/Standard, and Glass/Solid controls. -->`;
  }
  return comp.rawHtml.trim();
}

function collectAllComponents(rootDir, baseUrl, major, shapeNames) {
  const componentsDir = join(rootDir, 'src', 'components');
  if (!existsSync(componentsDir)) {
    throw new Error(`[m3x build-ai-docs] Missing components directory: ${componentsDir}`);
  }

  const dirNames = readdirSync(componentsDir)
    .filter((entry) => statSync(join(componentsDir, entry)).isDirectory())
    .sort();

  const dirSet = new Set(dirNames);

  // Strict coverage check: every src/components/* MUST have curated guidance and vice versa
  for (const name of dirNames) {
    if (!COMPONENT_ID_RE.test(name)) {
      throw new Error(`[m3x build-ai-docs] Invalid component folder name "${name}".`);
    }
    if (!COMPONENT_GUIDANCE[name]) {
      throw new Error(`[m3x build-ai-docs] Missing COMPONENT_GUIDANCE entry for "${name}".`);
    }
  }
  for (const key of Object.keys(COMPONENT_GUIDANCE)) {
    if (!dirSet.has(key)) {
      throw new Error(`[m3x build-ai-docs] Stale COMPONENT_GUIDANCE entry "${key}" not found in src/components/.`);
    }
    for (const alt of [...COMPONENT_GUIDANCE[key].alternatives, ...COMPONENT_GUIDANCE[key].pairWith]) {
      if (!dirSet.has(alt)) {
        throw new Error(`[m3x build-ai-docs] COMPONENT_GUIDANCE["${key}"] references unknown component "${alt}".`);
      }
    }
  }

  const allRealClasses = new Set();
  const components = [];

  for (const name of dirNames) {
    const compDir = join(componentsDir, name);
    const meta = JSON.parse(readFileSync(join(compDir, 'meta.json'), 'utf8'));
    const htmlFile = meta.files.html;
    const cssFile = meta.files.css;
    const jsFile = meta.files.js ?? null;

    const rawHtml = readFileSync(join(compDir, htmlFile), 'utf8');
    const rawCss = readFileSync(join(compDir, cssFile), 'utf8');
    const rawJs = jsFile ? readFileSync(join(compDir, jsFile), 'utf8') : null;

    const classes = extractCssClasses(rawCss);
    for (const cls of classes.allRaw) allRealClasses.add(cls);
    // Also record real component-owned class hooks from <name>.html (e.g. .m3-progress__wave-path, .m3-select__option-text)
    const ownPrefixes = new Set([`.m3-${name}`]);
    if (name === 'progress-indicator') ownPrefixes.add('.m3-progress');
    if (name === 'loading-indicator') ownPrefixes.add('.m3-loading');
    if (name === 'expressive-shapes') ownPrefixes.add('.m3-shape');
    for (const m of rawHtml.matchAll(/class\s*=\s*"([^"]+)"/g)) {
      for (const tok of m[1].split(/\s+/).filter(Boolean)) {
        if (!tok.startsWith('m3-')) continue;
        const sel = `.${tok}`;
        allRealClasses.add(sel);
        const isOwnHook = [...ownPrefixes].some((p) => sel.startsWith(`${p}__`));
        if (isOwnHook && !DEMO_ONLY_CLASS_RE.test(sel) && !classes.elements.includes(sel)) {
          classes.elements.push(sel);
          classes.elements.sort();
        }
      }
    }

    const jsApi = extractJsApi(rawJs);
    const dataAttrs = extractDataAttributes(rawHtml, rawCss, rawJs);
    const accessibility = normalizeAccessibility(meta.accessibility);
    const guidance = COMPONENT_GUIDANCE[name];

    const comp = {
      name,
      title: String(meta.title || name).trim(),
      category: meta.category,
      description: String(meta.description || '').trim(),
      interactive: Boolean(jsFile),
      oneLiner: guidance.oneLiner,
      useWhen: guidance.useWhen,
      avoidWhen: guidance.avoidWhen,
      alternatives: [...guidance.alternatives],
      pairWith: [...guidance.pairWith],
      registryDependencies: Array.isArray(meta.registryDependencies) ? [...meta.registryDependencies] : [],
      coreDependencies: jsApi.coreDependencies,
      cdnCss: `${baseUrl}/cdn/${major}/components/${name}.min.css`,
      cdnJs: jsFile ? `${baseUrl}/cdn/${major}/components/${name}.min.js` : null,
      specUrl: `${baseUrl}/ai/components/${name}.md`,
      classes: {
        blocks: classes.blocks,
        modifiers: classes.modifiers,
        elements: classes.elements,
        states: classes.states,
      },
      dataAttributes: {
        m3: dataAttrs.m3,
        other: dataAttrs.other,
      },
      registrationKey: jsApi.registrationKey,
      exports: jsApi.exportSignatures,
      exportNames: jsApi.exports,
      instanceMethods: jsApi.instanceMethods,
      events: jsApi.events,
      tokens: Array.isArray(meta.tokens) ? meta.tokens : [],
      expressiveFeatures: Array.isArray(meta.expressiveFeatures) ? meta.expressiveFeatures : [],
      accessibility,
      rawHtml,
      minimalHtml: '',
    };
    comp.minimalHtml = buildMinimalExample(comp, shapeNames);
    components.push(comp);
  }

  return { components, allRealClasses };
}

function verifyRecipeClasses(recipes, validClassesSet) {
  const missing = [];
  for (const recipe of recipes) {
    for (const m of recipe.html.matchAll(/class\s*=\s*"([^"]+)"/g)) {
      for (const token of m[1].split(/\s+/).filter(Boolean)) {
        if (token.startsWith('m3-') && token !== 'm3-icon') {
          const sel = `.${token}`;
          if (!validClassesSet.has(sel)) {
            missing.push(`${recipe.id}: ${sel}`);
          }
        }
      }
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `[m3x build-ai-docs] Hallucinated or unknown CSS class(es) in COMPOSITION_RECIPES:\n  - ${missing.join('\n  - ')}`,
    );
  }
}

function readOptionalCdnManifest(rootDir, outDir) {
  const candidates = [
    join(outDir, 'cdn', 'manifest.json'),
    join(rootDir, 'cdn', 'manifest.json'),
  ];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      return JSON.parse(readFileSync(candidate, 'utf8'));
    } catch {
      // Ignore malformed manifest
    }
  }
  return null;
}

// ============================================================================
// Document Renderers
// ============================================================================

function formatInlineCodeList(items, fallback = 'None') {
  if (!items || items.length === 0) return fallback;
  return items.map((item) => `\`${item}\``).join(', ');
}

function renderLlmsTxt({ baseUrl, version, major, components, tokens }) {
  const byCategory = new Map(OFFICIAL_CATEGORIES.map((cat) => [cat, []]));
  for (const comp of components) {
    byCategory.get(comp.category)?.push(comp);
  }

  const lines = [
    '# M3X UI',
    '',
    `> Zero-dependency Material 3 Expressive UI library for vanilla HTML5, Safe-Cascade Split (\`@layer m3.tokens, m3.base\` + unlayered components), and ES6+ JS (${components.length} components, ${OFFICIAL_CATEGORIES.length} categories, v${version}). Drop-in CDN or copy-paste CLI.`,
    '',
    '## Quick CDN & CLI',
    '',
    '```html',
    `<link rel="stylesheet" href="${baseUrl}/cdn/${major}/m3x.min.css">`,
    `<script src="${baseUrl}/cdn/${major}/m3x.min.js"></script>`,
    '<!-- Auto-inits on DOMContentLoaded (pass data-m3-auto-init="false" to disable) -->',
    '```',
    '',
    `- **ESM:** \`${baseUrl}/cdn/${major}/m3x.esm.min.js\` | **Modular:** \`${baseUrl}/cdn/${major}/tokens/tokens.min.css\` + \`components/<name>.min.{css,js}\` (imports shared \`../core/m3x.min.js\`)`,
    `- **CLI:** \`npx m3x add <name> --registry ${baseUrl}/registry\``,
    `- **\`window.M3X\`:** \`init(root?)\`, \`destroy(root?)\`, \`getInstance(el, name)\`, \`setTheme({ theme, scheme, seed, motion, material })\`, \`setMaterial('glass'|'solid', target?)\`, \`toast(opts)\`, \`openDialog(sel)\`, \`closeDialog(sel)\`, \`openSheet(sel)\`, \`closeSheet(sel)\`, \`applySeedColor('#hex')\``,
    `- **Root Attrs:** \`data-m3-theme\`, \`data-m3-scheme="${tokens.schemes.join('|')}"\`, \`data-m3-motion="expressive|standard"\`, \`data-m3-material="glass|solid"\` (default \`glass\`), \`data-m3-seed-color\``,
    `- **Glass Utilities (floating chrome/overlays only, never content surfaces or nested glass):** \`data-m3-glass="regular|clear|solid"\`, \`.m3-glass\`, \`.m3-glass--clear\`, \`.m3-glass--tinted\`, \`.m3-glass-group\`, \`.m3-glass-group--docked\``,
    '',
    '## Where to Use What',
    '',
    '| Category | Decision Rule |',
    '| :--- | :--- |',
    '| **Overlays** | Blocking decision/form: `dialog`; bottom/side panel: `sheet`; anchored card: `popover`; command list: `menu`; hover hint: `tooltip` |',
    '| **Feedback** | Auto-dismiss toast: `snackbar`; persistent alert: `banner`; short busy morph: `loading-indicator`; 0–100% bar/ring: `progress-indicator` |',
    '| **Navigation** | Mobile bottom (3–5): `navigation-bar`; desktop left (3–7): `navigation-rail`; deep/modal side: `navigation-drawer`; in-page: `tabs`; header: `app-bar`; trail: `breadcrumbs` |',
    '| **Actions** | Labeled CTA: `button`; icon-only: `icon-button`; primary create: `fab` (`fab-menu` 2–6); primary+menu: `split-button`; segmented: `button-group`; floating tools: `floating-toolbar` |',
    '| **Forms** | Text: `text-field`; search: `search-bar`; 5+ options: `select`; 2–5 visible: `radio`; instant toggle: `switch`; form multi-select: `checkbox`; range: `slider` |',
    '| **Surfaces** | Grouped unit: `card`; collapsible details: `accordion`; media strip: `carousel`; 1px rule: `divider` |',
    '| **Data Display** | Sortable/selectable grid: `table`; 1–3 line/segmented rows: `list`; filter/input pills: `chip`; count/dot: `badge`; identity: `avatar` |',
    '| **Layout** | 4/8/12-col responsive grid & panes: `layout-grid`; 35 official M3 Expressive SVG shapes (smooth path morphing): `expressive-shapes` |',
    '| **Utilities** | Theme switcher UI: `theme-controller`; ink wave: `ripple`; 3px focus ring: `focus-ring` |',
    '',
    '## Docs & Indexes',
    '',
    `- [Complete Single-URL AI Reference](${baseUrl}/llms-full.txt): Full CDN/CLI, tokens, decision trees, 5 recipes, pitfalls, and all ${components.length} specs.`,
    `- [AI Manifest JSON](${baseUrl}/ai/manifest.json): Machine-readable classes, \`data-m3-*\`, exports, events, and tokens.`,
    `- [CDN Manifest](${baseUrl}/cdn/manifest.json) | [CLI Registry](${baseUrl}/registry/registry.json)`,
    '',
    `## Components (${components.length})`,
    '',
  ];

  for (const cat of OFFICIAL_CATEGORIES) {
    const group = byCategory.get(cat) || [];
    lines.push(`### ${cat}`);
    for (const comp of group) {
      const modeTag = comp.interactive ? '' : ' (CSS-only)';
      lines.push(`- [${comp.title}](${comp.specUrl}): ${comp.oneLiner}${modeTag}`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

function renderComponentMarkdown(comp, { fullHtml = true, shapeNames = [], baseUrl }) {
  const lines = [];
  if (fullHtml) {
    lines.push(`# ${comp.title} (\`${comp.name}\`)`);
    lines.push('');
    lines.push(`> ${comp.description}`);
    lines.push('');
    lines.push(`- **Category:** ${comp.category}`);
    lines.push(`- **Runtime:** ${comp.interactive ? 'Interactive (CSS + JS)' : 'CSS-only (no JS required)'}`);
    lines.push(`- **CDN CSS:** \`${comp.cdnCss}\``);
    lines.push(`- **CDN JS:** ${comp.cdnJs ? `\`${comp.cdnJs}\`` : 'None (CSS-only)'}`);
    lines.push(`- **CLI Install:** \`npx m3x add ${comp.name} --registry ${baseUrl}/registry\``);
    if (comp.registryDependencies.length > 0) {
      lines.push(`- **Component Dependencies:** ${formatInlineCodeList(comp.registryDependencies)}`);
    }
    if (comp.coreDependencies.length > 0) {
      lines.push(`- **Core Dependencies:** ${formatInlineCodeList(comp.coreDependencies)}`);
    }
    lines.push('');
    lines.push('## When to Use');
    lines.push('');
    lines.push(`- **Use when:** ${comp.useWhen}`);
    lines.push(`- **Avoid when:** ${comp.avoidWhen}`);
    lines.push(`- **Alternatives:** ${formatInlineCodeList(comp.alternatives)}`);
    lines.push(`- **Pairs well with:** ${formatInlineCodeList(comp.pairWith)}`);
    lines.push('');
    lines.push('## CSS Classes');
    lines.push('');
    lines.push(`- **Root / Containers:** ${formatInlineCodeList(comp.classes.blocks)}`);
    lines.push(`- **Modifiers:** ${formatInlineCodeList(comp.classes.modifiers)}`);
    lines.push(`- **Elements:** ${formatInlineCodeList(comp.classes.elements)}`);
    if (comp.classes.states.length > 0) {
      lines.push(`- **State Classes:** ${formatInlineCodeList(comp.classes.states)}`);
    }
    lines.push('');
    lines.push('## Attributes (`data-m3-*` & `data-*`)');
    lines.push('');
    lines.push(`- **\`data-m3-*\`:** ${formatInlineCodeList(comp.dataAttributes.m3)}`);
    if (comp.dataAttributes.other.length > 0) {
      lines.push(`- **Other \`data-*\`:** ${formatInlineCodeList(comp.dataAttributes.other)}`);
    }
    if (comp.name === 'expressive-shapes' && shapeNames.length > 0) {
      lines.push(`- **Valid \`data-m3-shape\` values (${shapeNames.length}):** ${formatInlineCodeList(shapeNames)}`);
    }
    lines.push('');
    lines.push('## JavaScript API & Events');
    lines.push('');
    if (comp.interactive) {
      lines.push(`- **Exports:** ${formatInlineCodeList(comp.exports)}`);
      if (comp.registrationKey) {
        lines.push(`- **Instance Lookup:** \`M3X.getInstance(el, '${comp.registrationKey}')\``);
      }
      lines.push(`- **Controller Methods / Props:** ${formatInlineCodeList(comp.instanceMethods)}`);
      if (comp.events.length > 0) {
        lines.push(
          `- **Custom Events:** ${comp.events
            .map((ev) => (ev.detail ? `\`${ev.name}\` (\`detail: ${ev.detail}\`)` : `\`${ev.name}\``))
            .join('; ')}`,
        );
      } else {
        lines.push('- **Custom Events:** Native DOM events (`change`, `input`, `click`)');
      }
    } else {
      lines.push('- Pure CSS component — no JavaScript initialization required.');
    }
    lines.push('');
    lines.push('## Minimal Working HTML');
    lines.push('');
    lines.push('```html');
    lines.push(comp.rawHtml.trim());
    lines.push('```');
    lines.push('');
    lines.push('## Accessibility');
    lines.push('');
    if (comp.accessibility.roles.length > 0) {
      lines.push(`- **Roles:** ${comp.accessibility.roles.join('; ')}`);
    }
    if (comp.accessibility.keyboard.length > 0) {
      lines.push(`- **Keyboard:** ${comp.accessibility.keyboard.join('; ')}`);
    }
    if (comp.accessibility.aria.length > 0) {
      lines.push(`- **ARIA:** ${comp.accessibility.aria.join('; ')}`);
    }
    if (comp.accessibility.notes.length > 0) {
      lines.push(`- **Notes:** ${comp.accessibility.notes.join(' ')}`);
    }
    if (comp.tokens.length > 0) {
      lines.push('');
      lines.push('## Design Tokens Used');
      lines.push('');
      lines.push(formatInlineCodeList(comp.tokens));
    }
    return `${lines.join('\n').trimEnd()}\n`;
  }

  // Compact high-signal section inside llms-full.txt
  lines.push(`### ${comp.title} (\`${comp.name}\`)`);
  lines.push('');
  lines.push(`- **Purpose:** ${comp.description}`);
  lines.push(`- **Use when:** ${comp.useWhen}`);
  lines.push(`- **Avoid when:** ${comp.avoidWhen} (Alternatives: ${formatInlineCodeList(comp.alternatives)})`);
  lines.push(
    `- **CDN:** CSS \`${comp.cdnCss}\`${comp.cdnJs ? ` | JS \`${comp.cdnJs}\`` : ' | CSS-only'}${
      comp.registryDependencies.length > 0 ? ` | Deps: ${formatInlineCodeList(comp.registryDependencies)}` : ''
    }`,
  );
  lines.push(
    `- **CSS Classes:** Root ${formatInlineCodeList(comp.classes.blocks)} | Modifiers ${formatInlineCodeList(
      comp.classes.modifiers,
    )} | Elements ${formatInlineCodeList(comp.classes.elements)}${
      comp.classes.states.length > 0 ? ` | States ${formatInlineCodeList(comp.classes.states)}` : ''
    }`,
  );
  if (comp.dataAttributes.m3.length > 0 || comp.dataAttributes.other.length > 0) {
    const parts = [];
    if (comp.dataAttributes.m3.length > 0) parts.push(`\`data-m3-*\`: ${formatInlineCodeList(comp.dataAttributes.m3)}`);
    if (comp.dataAttributes.other.length > 0) parts.push(`other: ${formatInlineCodeList(comp.dataAttributes.other)}`);
    lines.push(`- **Attributes:** ${parts.join(' | ')}`);
  }
  if (comp.interactive) {
    const evStr =
      comp.events.length > 0
        ? comp.events
            .map((ev) => (ev.detail ? `\`${ev.name}\` (${ev.detail})` : `\`${ev.name}\``))
            .join(', ')
        : 'native DOM events';
    lines.push(
      `- **JS API:** Exports ${formatInlineCodeList(comp.exports)} | Instance (\`M3X.getInstance(el, '${comp.registrationKey}')\`): ${formatInlineCodeList(
        comp.instanceMethods,
      )} | Events: ${evStr}`,
    );
  }
  const a11yBits = [];
  if (comp.accessibility.roles.length > 0) a11yBits.push(`Roles: ${comp.accessibility.roles.join(', ')}`);
  if (comp.accessibility.keyboard.length > 0) a11yBits.push(`Keys: ${comp.accessibility.keyboard.slice(0, 4).join('; ')}`);
  if (comp.accessibility.notes.length > 0) a11yBits.push(comp.accessibility.notes[0]);
  if (a11yBits.length > 0) {
    lines.push(`- **Accessibility:** ${a11yBits.join(' | ')}`);
  }
  lines.push('');
  lines.push('```html');
  lines.push(comp.minimalHtml);
  lines.push('```');
  lines.push('');
  return lines.join('\n');
}

function renderLlmsFullTxt({ baseUrl, version, major, components, tokens, coreApi, shapeNames, cdnManifest, recipes }) {
  const byCategory = new Map(OFFICIAL_CATEGORIES.map((cat) => [cat, []]));
  for (const comp of components) {
    byCategory.get(comp.category)?.push(comp);
  }

  const tokensCdnHint = cdnManifest?.tokens?.['tokens.min.css']?.majorUrl
    ? cdnManifest.tokens['tokens.min.css'].majorUrl
    : `${baseUrl}/cdn/${major}/tokens/tokens.min.css`;
  const coreCdnHint = cdnManifest?.core?.['m3x.min.js']?.majorUrl
    ? cdnManifest.core['m3x.min.js'].majorUrl
    : `${baseUrl}/cdn/${major}/core/m3x.min.js`;

  const lines = [
    '# M3X UI — Complete AI Reference (`llms-full.txt`)',
    '',
    `> Version ${version} | ${components.length} Material 3 Expressive Vanilla Web Components | Zero Frameworks | Light-DOM HTML5 + Safe-Cascade Split (\`@layer m3.tokens, m3.base\` + unlayered components) + ES6+ JS | Base URL: ${baseUrl}`,
    '',
    'This single document contains 100% ground-truth markup, CSS classes, `data-m3-*` attributes, JavaScript APIs, custom DOM events, design tokens, component selection trees, verified composition recipes, and pitfalls extracted directly from the M3X UI codebase.',
    '',
    '---',
    '',
    '## 1. Loading M3X UI (CDN & Copy-Paste CLI)',
    '',
    '### Option A: Classic Drop-In CDN (Fastest — Auto-Inits & Exposes `window.M3X`)',
    '',
    '```html',
    '<!doctype html>',
    '<html lang="en" data-m3-theme="light" data-m3-scheme="baseline" data-m3-motion="expressive">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `  <link rel="stylesheet" href="${baseUrl}/cdn/${major}/m3x.min.css">`,
    '</head>',
    '<body>',
    '  <button type="button" class="m3-button m3-button--filled" data-m3-snackbar-trigger data-m3-snackbar-message="Hello from M3X UI!">',
    '    <span class="m3-button__label">Say Hello</span>',
    '  </button>',
    `  <script src="${baseUrl}/cdn/${major}/m3x.min.js"></script>`,
    '  <!-- Automatically runs M3X.init(document) on DOMContentLoaded. Add data-m3-auto-init="false" to opt out. -->',
    '</body>',
    '</html>',
    '```',
    '',
    '### Option B: ES Module CDN (`m3x.esm.min.js`)',
    '',
    '```html',
    `<link rel="stylesheet" href="${baseUrl}/cdn/${major}/m3x.min.css">`,
    '<script type="module">',
    `  import M3X from '${baseUrl}/cdn/${major}/m3x.esm.min.js';`,
    '  M3X.initTheme();',
    '  M3X.init();',
    '  M3X.toast({ message: "M3X ESM ready!" });',
    '</script>',
    '```',
    '',
    '### Option C: Modular Per-Component CDN',
    '',
    `- Standalone design tokens CSS: \`${tokensCdnHint}\` (individual token layers also available at \`${baseUrl}/cdn/${major}/tokens/{colors,typography,shapes,motion,elevation,state-layers,spacing,materials}.min.css\`)`,
    `- Core JS helpers: \`${coreCdnHint}\` (plus \`spring.min.js\` and \`theme.min.js\`)`,
    `- Component CSS: \`${baseUrl}/cdn/${major}/components/<name>.min.css\``,
    `- Component JS (interactive components only): \`${baseUrl}/cdn/${major}/components/<name>.min.js\``,
    `- Shared Core Singletons: Interactive \`components/<name>.min.js\` ESM bundles automatically import shared \`../core/m3x.min.js\` (and \`../core/spring.min.js\` / \`../core/theme.min.js\` when needed) so \`escapeStack\`, focus traps, live announcer, and \`instanceStore\` singletons stay shared across modular components with zero core duplication. Preload with \`<link rel="modulepreload" href="${coreCdnHint}">\` for zero-waterfall loading.`,
    `- Channels & Integrity: \`/cdn/${major}/\` (major), \`/cdn/v${version}/\` (immutable w/ SHA-384 SRI hashes in \`${baseUrl}/cdn/manifest.json\`), \`/cdn/latest/\`.`,
    '- Dependency notes: `chip` & `list` depend on `ripple`; `fab-menu` & `floating-toolbar` depend on `fab`.',
    '',
    '### Option D: Copy-Paste Source Ownership via Zero-Dependency CLI',
    '',
    '```bash',
    `npx m3x init --registry ${baseUrl}/registry`,
    `npx m3x add button dialog snackbar text-field --registry ${baseUrl}/registry`,
    'npx m3x theme "#006874"   # Generate accessible OKLCH custom color tokens',
    'npx m3x diff button       # Inspect local customizations vs registry',
    '```',
    '',
    '---',
    '',
    '## 2. Global JavaScript API (`window.M3X` & Core Runtime)',
    '',
    '### Classic Drop-In & Bundle Helpers (`window.M3X` / default export of `m3x.esm.min.js`)',
    '- `M3X.version` — Library semver string.',
    '- `M3X.init(root = document)` / `M3X.initAll(root = document)` — Initializes all registered components inside `root` (WeakMap-guarded, idempotent, per-component error isolation). Classic `m3x.min.js` calls `M3X.init(document)` automatically unless `data-m3-auto-init="false"` is set.',
    '- `M3X.destroy(root = document)` — Tears down all active component instances inside `root` cleanly (leak-free `AbortController` cleanup).',
    '- `M3X.getInstance(el, componentName)` — Returns the live controller instance for an initialized DOM element (e.g. `M3X.getInstance(dialogEl, "dialog").open()`).',
    '- `M3X.toast(messageOrOptions)` / `M3X.showSnackbar({ message, actionLabel?, onAction?, dismissible?, duration?, multiline?, politeness? })` — Queued accessible toast notification.',
    '- `M3X.dismissSnackbar(reason?)` / `M3X.clearSnackbarQueue()`',
    '- `M3X.openDialog(selectorOrEl, invoker?)` / `M3X.closeDialog(selectorOrEl, returnValue?)` — Convenience modal dialog controls.',
    '- `M3X.openSheet(selectorOrEl, invoker?)` / `M3X.closeSheet(selectorOrEl)` — Convenience bottom/side sheet controls.',
    '- `M3X.initTheme({ storageKey?, target? })` — Restores/syncs theme, scheme, motion, custom seed, and OS `prefers-color-scheme`.',
    `- \`M3X.setTheme({ theme?, scheme?, seed?, motion?, material?, target? })\` OR \`M3X.setTheme("light" | "dark" | "system", target?)\` — Dual-mode theme setter.`,
    `- \`M3X.setScheme("${tokens.schemes.join('" | "')}", target?)\` | \`M3X.setMotion("expressive" | "standard", target?)\` | \`M3X.setMaterial("glass" | "solid", target?)\``,
    '- `M3X.applySeedColor("#RRGGBB", target?)` / `M3X.applyThemeFromSeed("#RRGGBB", target?)` / `M3X.clearSeedColor(target?)` / `M3X.generateThemeFromSeed("#RRGGBB", { variant?: "expressive" | "monochrome" })`',
    '- Plus every interactive component\'s `init<Name>(root)` and `create<Name>(el, opts)` functions.',
    '',
    '### Core Module Exports (`src/core/`)',
    `- **Runtime (\`m3x.js\`):** ${formatInlineCodeList(coreApi.m3x)}`,
    `- **Theme Engine (\`theme.js\`):** ${formatInlineCodeList(coreApi.theme)}`,
    `- **Spring Engine (\`spring.js\`):** ${formatInlineCodeList(coreApi.spring)}`,
    `- **Spring Presets (\`M3_SPRINGS\`):** ${coreApi.springPresets.map((p) => `\`${p.name}\` (stiffness:${p.stiffness}, damping:${p.damping})`).join(', ')}`,
    '',
    '---',
    '',
    '## 3. Theming, Attributes & Design Tokens Quick Reference',
    '',
    '### Global HTML Attributes (set on `<html>` or any scoped container)',
    '- `data-m3-theme="light" | "dark"` (omit or use `data-m3-theme-mode="system"` to follow OS preference)',
    `- \`data-m3-scheme="${tokens.schemes.join('" | "')}"\``,
    '- `data-m3-motion="expressive" | "standard"` (default: `expressive`; auto-disabled when `prefers-reduced-motion: reduce`)',
    '- `data-m3-material="glass" | "solid"` (default: `glass`; toggles Liquid Glass on floating chrome/overlays and auto-falls back under `prefers-reduced-transparency: reduce`, `prefers-contrast: more`, and `forced-colors: active`)',
    '- `data-m3-glass="regular" | "clear" | "solid"` (per-surface glass override on floating chrome/overlays only — ignored on content surfaces such as `card`, `list`, `table`, `accordion`, `text-field`, `banner`)',
    '- `data-m3-density="compact" | "comfortable"` (optional integer spacing density; `48px` touch targets stay immutable)',
    '- `data-m3-seed-color="#RRGGBB"` (when using `data-m3-scheme="custom"`)',
    '',
    '### Layout & Spacing Primitives (`src/tokens/spacing.css`)',
    '- `.m3-stack` (`--tight`, `--relaxed`, `--flush`), `.m3-row` (`--tight`, `--relaxed`, `--between`, `--end`, `--start`, `--nowrap`, `--form`), `.m3-grid` (`--m3-grid-min: 260px`), `.m3-prose` (`65ch` editorial rhythm)',
    '',
    '### CSS Cascade Architecture (Safe-Cascade Split)',
    '`@layer m3.tokens, m3.base;` + unlayered `(0,1,0)` components + tail-hoisted unlayered utilities (Tailwind v4 opt-in: `@import "https://m3x.umer.ai/cdn/v1/m3x.min.css" layer(components);`)',
    '',
    '### Core Design Tokens',
    `- **Color Roles (${tokens.colorTokens.length}):** Primary/Secondary/Tertiary/Error + \`on-*\` + \`*-container\` + \`on-*-container\`, Surface hierarchy (\`--md-sys-color-surface\`, \`surface-container-lowest\` → \`surface-container-highest\`, \`surface-dim\`, \`surface-bright\`, \`on-surface\`, \`on-surface-variant\`), Outlines (\`outline\`, \`outline-variant\`), Inverse (\`inverse-surface\`, \`inverse-on-surface\`, \`inverse-primary\`), Fixed accents (\`*-fixed\`, \`*-fixed-dim\`).`,
    '- **Typography (30 Styles = 15 Baseline + 15 Emphasized):** Utility classes `.m3-{display|headline|title|body|label}-{large|medium|small}` and `*-emphasized` (e.g. `.m3-headline-medium-emphasized`, `.m3-body-medium`, `.m3-label-large`). Tokens: `--md-sys-typescale-<role>-{font|size|line-height|weight|tracking|emphasized-weight}`.',
    `- **Shape Corners (10 Levels):** ${tokens.shapeScale.map((s) => `\`${s.token.replace('--md-sys-shape-corner-', '')}\`=${s.value}`).join(', ')}. Utility classes: \`.m3-shape-none\` → \`.m3-shape-full\`.`,
    '- **Motion Physics:** Exact CSS `linear(...)` harmonic oscillator springs: `--md-sys-motion-easing-{fast|default|slow}-{spatial|effects}` and `--md-sys-motion-duration-{fast|default|slow}-{spatial|effects}`.',
    '- **Elevation:** `--md-sys-elevation-level0` through `--md-sys-elevation-level5` (utilities `.m3-elevation-0`..`5` and `.m3-elevation-tint-0`..`5`).',
    `- **State Layers:** ${tokens.stateValues.map((s) => `\`${s.token.replace('--md-sys-state-', '')}\`=${s.value}`).join(', ')}. Pure-CSS helper class: \`.m3-state-layer\` (customizable via \`--m3-state-color\`).`,
    '- **Spacing & A11y:** 4px grid `--md-sys-spacing-0` (0px) through `--md-sys-spacing-24` (96px), `--md-sys-touch-target: 48px`, `--md-sys-focus-ring-width: 3px`, `--md-sys-focus-ring-offset: 2px`.',
    `- **Materials & Liquid Sky (${tokens.materialTokens.length}):** \`--md-sys-material-*\` tokens for floating chrome, overlays, and transient active controls (blur radii \`sm\`=10px, \`md\`=12px, \`lg\`=16px — never \`> 18px\` or SVG \`backdrop-filter: url(...)\`). Utilities: \`.m3-glass\`, \`.m3-glass--clear\`, \`.m3-glass--tinted\`, \`.m3-glass-group\`, \`.m3-glass-group--docked\`.`,
    '',
    '---',
    '',
    '## 4. Where to Use What — Complete 9-Category Decision Matrix',
    '',
  ];

  for (const group of DECISION_MATRIX) {
    lines.push(`### ${group.category}: ${group.question}`);
    lines.push('');
    lines.push('| Component | Choose When | Behavior / Scope | Trigger / Control |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const row of group.rows) {
      lines.push(`| \`${row.component}\` | ${row.chooseWhen} | ${row.modal} | ${row.trigger} |`);
    }
    lines.push('');
  }

  lines.push('---', '', '## 5. Complete Copy-Paste Composition Recipes (Verified Markup)', '');
  for (const recipe of recipes) {
    lines.push(`### ${recipe.title}`);
    lines.push('');
    lines.push(recipe.summary);
    lines.push('');
    lines.push('```html');
    lines.push(recipe.html.trim());
    lines.push('```');
    lines.push('');
  }

  lines.push('---', '', '## 6. Global Rules & Common Pitfalls (DO / DON\'T)', '');
  lines.push('| DO | DON\'T |');
  lines.push('| :--- | :--- |');
  for (const item of GLOBAL_PITFALLS) {
    lines.push(`| ${item.do} | ${item.dont} |`);
  }
  lines.push('');

  lines.push('---', '', `## 7. Complete Component Reference (All ${components.length} Components)`, '');
  for (const cat of OFFICIAL_CATEGORIES) {
    const group = byCategory.get(cat) || [];
    lines.push(`## Category: ${cat} (${group.length})`, '');
    for (const comp of group) {
      lines.push(renderComponentMarkdown(comp, { fullHtml: false, shapeNames, baseUrl }));
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

function buildManifestJson({ baseUrl, version, major, components, tokens, coreApi, shapeNames, cdnManifest }) {
  return {
    name: 'm3x-ui',
    version,
    generatedAt: new Date().toISOString(),
    baseUrl,
    cdnBaseUrl: `${baseUrl}/cdn/${major}`,
    llmsTxtUrl: `${baseUrl}/llms.txt`,
    llmsFullTxtUrl: `${baseUrl}/llms-full.txt`,
    cdnManifestUrl: `${baseUrl}/cdn/manifest.json`,
    registryUrl: `${baseUrl}/registry/registry.json`,
    componentCount: components.length,
    categories: [...OFFICIAL_CATEGORIES],
    cdnBundles: {
      css: `${baseUrl}/cdn/${major}/m3x.min.css`,
      jsClassic: `${baseUrl}/cdn/${major}/m3x.min.js`,
      jsEsm: `${baseUrl}/cdn/${major}/m3x.esm.min.js`,
      tokensCss: `${baseUrl}/cdn/${major}/tokens/tokens.min.css`,
      coreJs: `${baseUrl}/cdn/${major}/core/m3x.min.js`,
      ...(cdnManifest?.bundles
        ? {
            sizes: {
              cssBytes: cdnManifest.bundles['m3x.min.css']?.bytes ?? null,
              cssGzipBytes: cdnManifest.bundles['m3x.min.css']?.gzipBytes ?? null,
              jsClassicBytes: cdnManifest.bundles['m3x.min.js']?.bytes ?? null,
              jsClassicGzipBytes: cdnManifest.bundles['m3x.min.js']?.gzipBytes ?? null,
              jsEsmBytes: cdnManifest.bundles['m3x.esm.min.js']?.bytes ?? null,
              jsEsmGzipBytes: cdnManifest.bundles['m3x.esm.min.js']?.gzipBytes ?? null,
            },
          }
        : {}),
    },
    globalApi: {
      globalName: 'M3X',
      autoInit: 'Classic m3x.min.js auto-runs M3X.init(document) on DOMContentLoaded unless data-m3-auto-init="false" is set on the <script> tag.',
      classicShortcuts: [
        'M3X.version',
        'M3X.init(root?)',
        'M3X.initAll(root?)',
        'M3X.destroy(root?)',
        'M3X.getInstance(el, name)',
        'M3X.initTheme(options?)',
        'M3X.setTheme(modeOrOptions, target?)',
        'M3X.setScheme(scheme, target?)',
        'M3X.setMotion(motion, target?)',
        'M3X.setMaterial(material, target?)',
        'M3X.applySeedColor(hex, target?)',
        'M3X.applyThemeFromSeed(hex, target?)',
        'M3X.clearSeedColor(target?)',
        'M3X.toast(messageOrOptions)',
        'M3X.showSnackbar(options)',
        'M3X.dismissSnackbar(reason?)',
        'M3X.clearSnackbarQueue()',
        'M3X.openDialog(selectorOrEl, invoker?)',
        'M3X.closeDialog(selectorOrEl, returnValue?)',
        'M3X.openSheet(selectorOrEl, invoker?)',
        'M3X.closeSheet(selectorOrEl)',
      ],
      coreExports: coreApi,
      htmlAttributes: {
        theme: ['light', 'dark'],
        themeMode: ['light', 'dark', 'system'],
        scheme: tokens.schemes,
        motion: ['expressive', 'standard'],
        material: ['glass', 'solid'],
        defaultMaterial: 'glass',
        glass: ['regular', 'clear', 'solid'],
        seedColor: '#RRGGBB',
      },
    },
    tokens: {
      schemes: tokens.schemes,
      colorRolesCount: tokens.colorTokens.length,
      colorRoles: tokens.colorTokens,
      shapeScale: tokens.shapeScale,
      stateLayers: tokens.stateValues,
      materials: tokens.materialTokens,
      materialUtilities: [
        '.m3-glass',
        '.m3-glass--clear',
        '.m3-glass--tinted',
        '.m3-glass-group',
        '.m3-glass-group--docked',
      ],
      utilityClasses: tokens.utilityClasses,
      expressiveShapes: shapeNames,
    },
    decisionMatrix: DECISION_MATRIX,
    pitfalls: GLOBAL_PITFALLS,
    components: components.map((comp) => ({
      name: comp.name,
      title: comp.title,
      category: comp.category,
      interactive: comp.interactive,
      description: comp.description,
      oneLiner: comp.oneLiner,
      useWhen: comp.useWhen,
      avoidWhen: comp.avoidWhen,
      alternatives: comp.alternatives,
      pairWith: comp.pairWith,
      registryDependencies: comp.registryDependencies,
      coreDependencies: comp.coreDependencies,
      cdnCss: comp.cdnCss,
      cdnJs: comp.cdnJs,
      specUrl: comp.specUrl,
      registrationKey: comp.registrationKey,
      classes: comp.classes,
      dataAttributes: comp.dataAttributes,
      exports: comp.exports,
      instanceMethods: comp.instanceMethods,
      events: comp.events,
      accessibility: comp.accessibility,
      tokens: comp.tokens,
    })),
  };
}

// ============================================================================
// Public Build Entrypoint
// ============================================================================

/**
 * Generates AI-ready M3X UI documentation files (`llms.txt`, `llms-full.txt`,
 * `ai/manifest.json`, and 43 `ai/components/<name>.md` specs) extracted directly
 * from `src/`.
 *
 * @param {{
 *   rootDir?: string,
 *   outDir?: string,
 *   baseUrl?: string,
 * }} [options]
 */
export function buildAiDocs({
  rootDir = DEFAULT_ROOT_DIR,
  outDir,
  baseUrl = DEFAULT_BASE_URL,
} = {}) {
  const resolvedRoot = resolve(rootDir);
  const resolvedOut = resolve(outDir || join(resolvedRoot, 'docs', 'site'));
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  const pkg = JSON.parse(readFileSync(join(resolvedRoot, 'package.json'), 'utf8'));
  const version = String(pkg.version || '1.0.0').trim();
  const majorMatch = /^(\d+)/.exec(version);
  const major = `v${majorMatch ? majorMatch[1] : '1'}`;

  const tokens = extractTokens(join(resolvedRoot, 'src', 'tokens'));
  const coreApi = extractCoreApi(join(resolvedRoot, 'src', 'core'));
  const shapeNames = extractExpressiveShapeNames(join(resolvedRoot, 'src', 'components'));
  const { components, allRealClasses } = collectAllComponents(resolvedRoot, normalizedBaseUrl, major, shapeNames);

  // Merge token utility classes + component CSS classes and verify every recipe class!
  const recipes = buildCompositionRecipes(normalizedBaseUrl, major);
  const validClassesSet = new Set([...allRealClasses, ...tokens.utilityClasses]);
  verifyRecipeClasses(recipes, validClassesSet);

  const cdnManifest = readOptionalCdnManifest(resolvedRoot, resolvedOut);

  // 1. Write llms.txt
  const llmsTxtContent = renderLlmsTxt({ baseUrl: normalizedBaseUrl, version, major, components, tokens });
  const llmsTxtPath = join(resolvedOut, 'llms.txt');
  const llmsTxtBytes = writeTextSafe(resolvedOut, llmsTxtPath, llmsTxtContent);

  // 2. Write llms-full.txt
  const llmsFullContent = renderLlmsFullTxt({
    baseUrl: normalizedBaseUrl,
    version,
    major,
    components,
    tokens,
    coreApi,
    shapeNames,
    cdnManifest,
    recipes,
  });
  const llmsFullPath = join(resolvedOut, 'llms-full.txt');
  const llmsFullBytes = writeTextSafe(resolvedOut, llmsFullPath, llmsFullContent);

  // 3. Write ai/components/<name>.md (43 files)
  const aiCompDir = join(resolvedOut, 'ai', 'components');
  let specsTotalBytes = 0;
  for (const comp of components) {
    const md = renderComponentMarkdown(comp, { fullHtml: true, shapeNames, baseUrl: normalizedBaseUrl });
    const specPath = join(aiCompDir, `${comp.name}.md`);
    specsTotalBytes += writeTextSafe(resolvedOut, specPath, md);
  }

  // 4. Write ai/manifest.json
  const manifestObj = buildManifestJson({
    baseUrl: normalizedBaseUrl,
    version,
    major,
    components,
    tokens,
    coreApi,
    shapeNames,
    cdnManifest,
  });
  const manifestJson = `${JSON.stringify(manifestObj, null, 2)}\n`;
  const manifestPath = join(resolvedOut, 'ai', 'manifest.json');
  const manifestBytes = writeTextSafe(resolvedOut, manifestPath, manifestJson);

  return {
    rootDir: resolvedRoot,
    outDir: resolvedOut,
    baseUrl: normalizedBaseUrl,
    version,
    componentCount: components.length,
    totalFiles: 3 + components.length,
    totalBytes: llmsTxtBytes + llmsFullBytes + manifestBytes + specsTotalBytes,
    files: {
      llmsTxt: { path: llmsTxtPath, bytes: llmsTxtBytes },
      llmsFullTxt: { path: llmsFullPath, bytes: llmsFullBytes },
      manifest: { path: manifestPath, bytes: manifestBytes },
      componentSpecs: { dir: aiCompDir, count: components.length, bytes: specsTotalBytes },
    },
  };
}

// ============================================================================
// Direct CLI Execution
// ============================================================================

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      opts.outDir = argv[++i];
    } else if (arg.startsWith('--out=')) {
      opts.outDir = arg.slice('--out='.length);
    } else if (arg === '--base-url' && argv[i + 1]) {
      opts.baseUrl = argv[++i];
    } else if (arg.startsWith('--base-url=')) {
      opts.baseUrl = arg.slice('--base-url='.length);
    } else if (arg === '--root' && argv[i + 1]) {
      opts.rootDir = argv[++i];
    } else if (arg.startsWith('--root=')) {
      opts.rootDir = arg.slice('--root='.length);
    }
  }
  return opts;
}

function isBuildAiDocsEntrypoint() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  }
}

if (isBuildAiDocsEntrypoint()) {
  const opts = parseCliArgs(process.argv.slice(2));
  const result = buildAiDocs(opts);
  const fmtKb = (b) => `${(b / 1024).toFixed(1)} KiB`;
  console.log(
    `[m3x build-ai-docs] Built ${result.totalFiles} files (${fmtKb(result.totalBytes)}) into ${result.outDir}`,
  );
  console.log(`  - llms.txt:        ${fmtKb(result.files.llmsTxt.bytes)}`);
  console.log(`  - llms-full.txt:   ${fmtKb(result.files.llmsFullTxt.bytes)}`);
  console.log(`  - ai/manifest.json:${fmtKb(result.files.manifest.bytes)}`);
  console.log(
    `  - ai/components/:  ${result.files.componentSpecs.count} specs (${fmtKb(result.files.componentSpecs.bytes)})`,
  );
}
