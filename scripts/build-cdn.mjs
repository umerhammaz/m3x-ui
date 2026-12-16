#!/usr/bin/env node
/**
 * M3X UI External Library CDN Builder
 *
 * Generates a complete, zero-dependency external CDN distribution designed to
 * be served from https://m3x.umer.ai/cdn/ (and mirrored via npm / jsDelivr / unpkg).
 *
 * Runs natively on BOTH Bun 1.x (using Bun.build for optimal AST minification
 * & tree-shaking) AND plain Node.js 18+ (using a built-in zero-dependency
 * scope-isolating ES module bundler & lexer minifier).
 *
 * Outputs under `<outDir>/` (default `cdn/`):
 *   - v<version>/ (immutable versioned snapshot)
 *   - v<major>/   (major channel mirror, zero redirect hops)
 *   - latest/     (latest channel mirror, zero redirect hops)
 *   - manifest.json (SHA-384 SRI hashes, raw/gzip byte sizes, ready-to-paste snippets)
 */

import { createHash } from 'node:crypto';
import {
  cpSync,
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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  LAYER_ORDER_HEADER,
  LAYER_ORDER_STMT_RE,
  LAYER_PRELUDE_RE,
  TOKEN_INLINE_ORDER,
  buildBundledCss,
  parseTopLevelCssNodes,
  skipBalancedGroup,
  skipComment,
  skipQuoted,
} from './lib/css-bundle.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = resolve(__dirname, '..');
const DEFAULT_CDN_BASE_URL = 'https://m3x.umer.ai/cdn';

const CORE_FILES_ORDER = Object.freeze(['m3x.js', 'spring.js', 'theme.js']);

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'in',
  'of',
  'instanceof',
  'typeof',
  'void',
  'delete',
  'new',
  'yield',
  'await',
  'else',
  'do',
  'export',
  'default',
]);

const REGEX_PRECEDING_PUNCT = new Set([
  '(',
  '[',
  '{',
  '}',
  ';',
  ',',
  ':',
  '?',
  '=',
  '!',
  '&',
  '|',
  '^',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '~',
  '=>',
]);

function assertSafeInside(baseDir, targetPath) {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const prefix = resolvedBase.endsWith(sep) ? resolvedBase : resolvedBase + sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    throw new Error(`[m3x build-cdn] Security boundary violation: "${resolvedTarget}" escapes "${resolvedBase}".`);
  }
}

function writeTextSafe(baseDir, targetPath, text) {
  assertSafeInside(baseDir, targetPath);
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, text, 'utf8');
}

function toImportPath(absPath) {
  return resolve(absPath).split(sep).join('/');
}

function isWordChar(ch) {
  return ch !== undefined && /[A-Za-z0-9_$]/.test(ch);
}

function isWhitespace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f';
}

function sha384Sri(bufferOrText) {
  const buf = typeof bufferOrText === 'string' ? Buffer.from(bufferOrText, 'utf8') : bufferOrText;
  return `sha384-${createHash('sha384').update(buf).digest('base64')}`;
}

function measureAsset(content, relPath, version, major, baseUrl) {
  const buf = Buffer.from(content, 'utf8');
  const gzipBuf = gzipSync(buf, { level: 9 });
  const normalizedRel = relPath.split(sep).join('/');
  return {
    path: `v${version}/${normalizedRel}`,
    url: `${baseUrl}/v${version}/${normalizedRel}`,
    majorUrl: `${baseUrl}/${major}/${normalizedRel}`,
    latestUrl: `${baseUrl}/latest/${normalizedRel}`,
    integrity: sha384Sri(buf),
    bytes: buf.length,
    gzipBytes: gzipBuf.length,
  };
}

// ============================================================================
// Safe Token-Aware CSS Minifier & Invariant Validator (Node 18+ & Bun 1.x)
// ============================================================================

const RESTRICTED_ASI_KEYWORDS = new Set(['return', 'throw', 'break', 'continue', 'yield']);
const SAFE_CONTINUATION_NEXT = new Set([')', ']', '}', ',', ';', ':', '?', '.']);
const MATH_FN_START_RE = /^(?:calc|min|max|clamp)\(/i;
const PROTECTED_FN_START_RE = /^(?:linear|var|env)\(/i;
const COLOR_FN_START_RE =
  /^(?:color-mix|linear-gradient|radial-gradient|conic-gradient|repeating-linear-gradient|repeating-radial-gradient|repeating-conic-gradient|drop-shadow)\(/i;
const KEYFRAMES_PRELUDE_RE = /^@(?:-webkit-)?keyframes\b/i;
const MEDIA_PRELUDE_RE = /^@media(?:\s|\()/i;
const ZERO_PX_SAFE_PROP_RE =
  /^(?:(?:scroll-)?(?:margin|padding)(?:-(?:top|right|bottom|left|inline|inline-start|inline-end|block|block-start|block-end))?|(?:row-|column-)?gap|inset(?:-(?:inline|inline-start|inline-end|block|block-start|block-end))?|top|right|bottom|left|(?:min-|max-)?(?:width|height|inline-size|block-size)|flex-basis|border(?:-(?:top|right|bottom|left|inline|inline-start|inline-end|block|block-start|block-end))?(?:-width)?|border-(?:top-left|top-right|bottom-right|bottom-left|start-start|start-end|end-start|end-end)-radius|border-radius|border-spacing|letter-spacing|outline(?:-width|-offset)?|stroke-dashoffset|background-position(?:-[xy])?|background-size|object-position|box-shadow|text-shadow|transform|translate|text-underline-offset|text-decoration-thickness)$/;
const ZERO_PX_TOKEN_RE = /^0(?:px|rem|em)(?![A-Za-z0-9_%-])/i;
const TRANSPARENT_COLOR_PROP_RE =
  /^(?:background(?:-color)?|border(?:-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end))?(?:-color)?|outline(?:-color)?|color|caret-color|fill|stroke|stop-color|flood-color|lighting-color|box-shadow|text-shadow|text-decoration-color|column-rule-color|-webkit-tap-highlight-color)$/;
const ATTR_IDENT_RE = /^\[\s*([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(["'])([A-Za-z_][A-Za-z0-9_-]*)\2(\s+[iIsS])?\s*\]/;
const HEX6_SHORTEN_RE = /^#([0-9a-fA-F])\1([0-9a-fA-F])\2([0-9a-fA-F])\3(?![0-9a-fA-F])/;

function classifyCssSegment(css, startIdx) {
  let i = startIdx;
  while (i < css.length && (css[i] === ' ' || (css[i] === '/' && css[i + 1] === '*'))) {
    if (css[i] === ' ') i += 1;
    else i = skipComment(css, i);
  }
  const isAt = css[i] === '@';
  while (i < css.length) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      i = skipQuoted(css, i);
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i);
      continue;
    }
    if (ch === '(') {
      i = skipBalancedGroup(css, i, '(', ')');
      continue;
    }
    if (ch === '[') {
      i = skipBalancedGroup(css, i, '[', ']');
      continue;
    }
    if (ch === '{') return isAt ? 'at-block' : 'selector';
    if (ch === ';' || ch === '}') return isAt ? 'at-stmt' : 'decl';
    i += 1;
  }
  return isAt ? 'at-stmt' : 'selector';
}

function applyCssMicroPasses(css) {
  const out = [];
  const len = css.length;
  let i = 0;
  let segKind = classifyCssSegment(css, 0);
  let segHeader = '';
  let currentDeclProp = '';
  let inDeclValue = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  const mathParenStack = [];
  const protectedFnParenStack = [];
  const colorFnParenStack = [];
  const blockKindStack = [];
  let keyframesDepth = 0;

  while (i < len) {
    const ch = css[i];

    if (ch === '"' || ch === "'") {
      const end = skipQuoted(css, i);
      const chunk = css.slice(i, end);
      out.push(chunk);
      if (!inDeclValue) segHeader += chunk;
      i = end;
      continue;
    }

    if (ch === '/' && css[i + 1] === '*') {
      const end = skipComment(css, i);
      out.push(css.slice(i, end));
      i = end;
      continue;
    }

    // Preserve url(...) verbatim so unquoted URLs are never altered
    if (
      (ch === 'u' || ch === 'U') &&
      css.slice(i, i + 4).toLowerCase() === 'url(' &&
      (i === 0 || !/[A-Za-z0-9_-]/.test(css[i - 1]))
    ) {
      const end = skipBalancedGroup(css, i + 3, '(', ')');
      out.push(css.slice(i, end));
      i = end;
      continue;
    }

    if (ch === '{') {
      const prelude = segHeader.trim();
      if (segKind === 'at-block' && KEYFRAMES_PRELUDE_RE.test(prelude)) {
        blockKindStack.push('keyframes');
        keyframesDepth += 1;
      } else {
        blockKindStack.push('other');
      }
      out.push('{');
      i += 1;
      segKind = classifyCssSegment(css, i);
      segHeader = '';
      currentDeclProp = '';
      inDeclValue = false;
      parenDepth = 0;
      bracketDepth = 0;
      mathParenStack.length = 0;
      protectedFnParenStack.length = 0;
      colorFnParenStack.length = 0;
      continue;
    }

    if (ch === '}') {
      const popped = blockKindStack.pop();
      if (popped === 'keyframes') {
        keyframesDepth = Math.max(0, keyframesDepth - 1);
      }
      out.push('}');
      i += 1;
      segKind = classifyCssSegment(css, i);
      segHeader = '';
      currentDeclProp = '';
      inDeclValue = false;
      parenDepth = 0;
      bracketDepth = 0;
      mathParenStack.length = 0;
      protectedFnParenStack.length = 0;
      colorFnParenStack.length = 0;
      continue;
    }

    if (ch === ';') {
      out.push(';');
      i += 1;
      segKind = classifyCssSegment(css, i);
      segHeader = '';
      currentDeclProp = '';
      inDeclValue = false;
      parenDepth = 0;
      bracketDepth = 0;
      mathParenStack.length = 0;
      protectedFnParenStack.length = 0;
      colorFnParenStack.length = 0;
      continue;
    }

    if (ch === ':' && segKind === 'decl' && !inDeclValue) {
      currentDeclProp = segHeader.trim().toLowerCase();
      inDeclValue = true;
      out.push(':');
      i += 1;
      continue;
    }

    if (!inDeclValue) {
      segHeader += ch;
    }

    // Unquote safe single-word attribute selectors: [attr="ident"] -> [attr=ident]
    if (ch === '[') {
      if (segKind === 'selector' || segKind === 'at-block') {
        const attrMatch = ATTR_IDENT_RE.exec(css.slice(i));
        if (attrMatch) {
          const mod = attrMatch[4] ? ` ${attrMatch[4].trim().toLowerCase()}` : '';
          out.push(`[${attrMatch[1]}=${attrMatch[3]}${mod}]`);
          i += attrMatch[0].length;
          continue;
        }
      }
      bracketDepth += 1;
      out.push('[');
      i += 1;
      continue;
    }

    if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      out.push(']');
      i += 1;
      continue;
    }

    // Track math functions calc()/min()/max()/clamp(), protected functions linear()/var()/env(),
    // and color functions color-mix()/linear-gradient()/radial-gradient()/conic-gradient()/drop-shadow()
    if ((segKind === 'decl' && inDeclValue) || segKind === 'at-block') {
      const lowerCh = ch.toLowerCase();
      if (
        (lowerCh === 'c' ||
          lowerCh === 'm' ||
          lowerCh === 'l' ||
          lowerCh === 'v' ||
          lowerCh === 'e' ||
          lowerCh === 'r' ||
          lowerCh === 'd') &&
        (i === 0 || !/[A-Za-z0-9_-]/.test(css[i - 1]))
      ) {
        const head = css.slice(i, i + 28);
        const mathMatch = MATH_FN_START_RE.exec(head);
        if (mathMatch) {
          out.push(mathMatch[0]);
          parenDepth += 1;
          mathParenStack.push(parenDepth);
          protectedFnParenStack.push(parenDepth);
          i += mathMatch[0].length;
          continue;
        }
        const protMatch = PROTECTED_FN_START_RE.exec(head);
        if (protMatch) {
          out.push(protMatch[0]);
          parenDepth += 1;
          protectedFnParenStack.push(parenDepth);
          i += protMatch[0].length;
          continue;
        }
        const colorMatch = COLOR_FN_START_RE.exec(head);
        if (colorMatch) {
          out.push(colorMatch[0]);
          parenDepth += 1;
          colorFnParenStack.push(parenDepth);
          i += colorMatch[0].length;
          continue;
        }
      }
    }

    if (ch === '(') {
      parenDepth += 1;
      out.push('(');
      i += 1;
      continue;
    }

    if (ch === ')') {
      if (mathParenStack.length > 0 && mathParenStack[mathParenStack.length - 1] === parenDepth) {
        mathParenStack.pop();
      }
      if (
        protectedFnParenStack.length > 0 &&
        protectedFnParenStack[protectedFnParenStack.length - 1] === parenDepth
      ) {
        protectedFnParenStack.pop();
      }
      if (
        colorFnParenStack.length > 0 &&
        colorFnParenStack[colorFnParenStack.length - 1] === parenDepth
      ) {
        colorFnParenStack.pop();
      }
      parenDepth = Math.max(0, parenDepth - 1);
      out.push(')');
      i += 1;
      continue;
    }

    // Trim spaces around top-level selector `+` combinator (outside parens/brackets/declarations)
    if (
      ch === ' ' &&
      segKind === 'selector' &&
      !inDeclValue &&
      parenDepth === 0 &&
      bracketDepth === 0
    ) {
      const prevChunk = out[out.length - 1];
      const prevChar = prevChunk ? prevChunk[prevChunk.length - 1] : '';
      const nextChar = css[i + 1] || '';
      if (nextChar === '+' || (prevChar === '+' && !prevChunk.endsWith('*/'))) {
        i += 1;
        continue;
      }
    }

    // Trim spaces around `/` in declaration values & at-conditions (plus `*` inside math fns; NEVER `+` or `-`)
    if (ch === ' ' && ((segKind === 'decl' && inDeclValue) || segKind === 'at-block')) {
      const prevChunk = out[out.length - 1];
      const prevChar = prevChunk ? prevChunk[prevChunk.length - 1] : '';
      const nextChar = css[i + 1] || '';
      const safeBeforeSlash =
        nextChar === '/' && css[i + 2] !== '*' && prevChar !== '/' && prevChar !== '*';
      const safeAfterSlash =
        prevChar === '/' &&
        !prevChunk.endsWith('*/') &&
        nextChar !== '*' &&
        nextChar !== '/';
      const safeAroundMul =
        mathParenStack.length > 0 &&
        ((nextChar === '*' && prevChar !== '/') || (prevChar === '*' && nextChar !== '/'));
      if (safeBeforeSlash || safeAfterSlash || safeAroundMul) {
        i += 1;
        continue;
      }
    }

    // Compact `transparent` -> `#0000` inside color functions and standard color properties (never `--*`)
    if (
      (ch === 't' || ch === 'T') &&
      segKind === 'decl' &&
      inDeclValue &&
      (colorFnParenStack.length > 0 ||
        (currentDeclProp &&
          !currentDeclProp.startsWith('--') &&
          TRANSPARENT_COLOR_PROP_RE.test(currentDeclProp)))
    ) {
      const prevChunk = out[out.length - 1];
      const prevChar = prevChunk ? prevChunk[prevChunk.length - 1] : '';
      if (
        (!prevChar || !/[A-Za-z0-9_-]/.test(prevChar)) &&
        css.slice(i, i + 11).toLowerCase() === 'transparent' &&
        !/[A-Za-z0-9_-]/.test(css[i + 11] || '')
      ) {
        out.push('#0000');
        i += 11;
        continue;
      }
    }

    // Safely compact redundant 0px/0rem/0em -> 0 on allowlisted length properties
    // strictly outside calc/min/max/clamp/linear/var/env, @keyframes, and custom properties (--*).
    if (
      ch === '0' &&
      segKind === 'decl' &&
      inDeclValue &&
      keyframesDepth === 0 &&
      protectedFnParenStack.length === 0 &&
      currentDeclProp &&
      !currentDeclProp.startsWith('--') &&
      ZERO_PX_SAFE_PROP_RE.test(currentDeclProp)
    ) {
      const prevChunk = out[out.length - 1];
      const prevChar = prevChunk ? prevChunk[prevChunk.length - 1] : '';
      if (!/[0-9A-Za-z_.]/.test(prevChar)) {
        const zeroPxMatch = ZERO_PX_TOKEN_RE.exec(css.slice(i, i + 6));
        if (zeroPxMatch) {
          out.push('0');
          i += zeroPxMatch[0].length;
          continue;
        }
      }
    }

    // Shorten 0.x -> .x in declaration values and @media/@supports conditions
    if (
      ch === '0' &&
      css[i + 1] === '.' &&
      /[0-9]/.test(css[i + 2] || '') &&
      ((segKind === 'decl' && inDeclValue) || segKind === 'at-block')
    ) {
      const prevChunk = out[out.length - 1];
      const prevChar = prevChunk ? prevChunk[prevChunk.length - 1] : '';
      if (!/[0-9A-Za-z_.]/.test(prevChar)) {
        i += 1;
        continue;
      }
    }

    // Shorten #RRGGBB -> #RGB strictly inside declaration values (never ID selectors)
    if (ch === '#' && segKind === 'decl' && inDeclValue) {
      const hexMatch = HEX6_SHORTEN_RE.exec(css.slice(i, i + 8));
      if (hexMatch) {
        out.push(`#${hexMatch[1]}${hexMatch[2]}${hexMatch[3]}`);
        i += 7;
        continue;
      }
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
}

const SAFE_COALESCE_MEDIA_KEYS = new Set([
  '@media(forced-colors:active)',
  '@media(prefers-reduced-motion:reduce)',
  '@media(prefers-reduced-motion:no-preference)',
  '@media(prefers-reduced-transparency:reduce)',
  '@media(pointer:coarse)',
  '@media(hover:hover)',
  '@media(hover:hover)and(pointer:fine)',
  '@supports(corner-shape:squircle)',
]);
const COALESCE_AT_PRELUDE_RE = /^@(?:media|supports)(?:\s|\()/i;
const COMPACT_AT_PAREN_RE = /(?:^|[^A-Za-z0-9_\\-])@(?:media|supports|container)$/i;

function endsWithCompactableAtRule(out) {
  let start = Math.max(0, out.length - 11);
  let tail = '';
  for (let i = start; i < out.length; i++) tail += out[i];
  return COMPACT_AT_PAREN_RE.test(tail);
}

function coalesceNamedLayers(css) {
  const nodes = parseTopLevelCssNodes(css);
  const declaredLayers = new Set();

  for (const node of nodes) {
    if (node.kind !== 'stmt') continue;
    const orderMatch = LAYER_ORDER_STMT_RE.exec(node.raw.trim());
    if (!orderMatch) continue;
    for (const part of orderMatch[1].split(',')) {
      const name = part.trim();
      if (/^[A-Za-z0-9_.-]+$/.test(name)) declaredLayers.add(name);
    }
  }

  const out = [];
  const firstByLayer = new Map();

  for (const node of nodes) {
    if (node.kind === 'block') {
      const layerMatch = LAYER_PRELUDE_RE.exec(node.prelude);
      if (layerMatch) {
        const layerName = layerMatch[1];
        const trimmedInner = node.body.trim();
        const canJoin = (group) =>
          group.parts.length === 0 || /[};]$/.test(group.parts[group.parts.length - 1]);

        if (declaredLayers.has(layerName)) {
          const existing = firstByLayer.get(layerName);
          if (existing && canJoin(existing)) {
            if (trimmedInner) existing.parts.push(trimmedInner);
            continue;
          }
          const group = {
            kind: 'layer-group',
            name: layerName,
            parts: trimmedInner ? [trimmedInner] : [],
          };
          if (!existing) firstByLayer.set(layerName, group);
          out.push(group);
          continue;
        }

        const prev = out[out.length - 1];
        if (prev && prev.kind === 'layer-group' && prev.name === layerName && canJoin(prev)) {
          if (trimmedInner) prev.parts.push(trimmedInner);
          continue;
        }
        out.push({
          kind: 'layer-group',
          name: layerName,
          parts: trimmedInner ? [trimmedInner] : [],
        });
        continue;
      }
    }
    out.push(node);
  }

  return out
    .map((entry) =>
      entry.kind === 'layer-group' ? `@layer ${entry.name}{${entry.parts.join('')}}` : entry.raw,
    )
    .join('');
}

function stripNegationPseudo(selector) {
  let out = '';
  let i = 0;
  const len = selector.length;
  while (i < len) {
    const ch = selector[i];
    if (ch === '"' || ch === "'") {
      const end = skipQuoted(selector, i);
      out += selector.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '/' && selector[i + 1] === '*') {
      i = skipComment(selector, i);
      continue;
    }
    if (ch === ':' && selector.slice(i, i + 5).toLowerCase() === ':not(') {
      i = skipBalancedGroup(selector, i + 4, '(', ')');
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function extractBemRoots(selector) {
  const cleanSelector = stripNegationPseudo(selector);
  const matches = cleanSelector.match(/\.m3-[a-z0-9-]+/g);
  if (!matches) return [];
  const roots = new Set();
  for (const m of matches) {
    roots.add(m.split('__')[0].split('--')[0]);
  }
  return Array.from(roots);
}

const PROP_ALIAS_GROUPS = new Map([
  ['top', 'inset'],
  ['right', 'inset'],
  ['bottom', 'inset'],
  ['left', 'inset'],
  ['inset', 'inset'],
  ['width', 'size'],
  ['height', 'size'],
  ['min-width', 'size'],
  ['min-height', 'size'],
  ['max-width', 'size'],
  ['max-height', 'size'],
  ['inline-size', 'size'],
  ['block-size', 'size'],
  ['min-inline-size', 'size'],
  ['min-block-size', 'size'],
  ['max-inline-size', 'size'],
  ['max-block-size', 'size'],
  ['row-gap', 'gap'],
  ['column-gap', 'gap'],
  ['gap', 'gap'],
  ['place-items', 'align'],
  ['place-content', 'align'],
  ['place-self', 'align'],
  ['align-items', 'align'],
  ['align-content', 'align'],
  ['align-self', 'align'],
  ['justify-items', 'align'],
  ['justify-content', 'align'],
  ['justify-self', 'align'],
  ['grid-template', 'grid'],
  ['grid-auto', 'grid'],
  ['flex-flow', 'flex'],
  ['flex-direction', 'flex'],
  ['flex-wrap', 'flex'],
  ['flex-grow', 'flex'],
  ['flex-shrink', 'flex'],
  ['flex-basis', 'flex'],
  ['scroll-margin', 'margin'],
  ['scroll-padding', 'padding'],
]);

function normalizePropGroup(raw) {
  if (raw.startsWith('--')) return raw;
  if (raw === 'all') return '*';
  const unprefixed = raw.replace(/^-(?:webkit|moz|ms|o)-/, '');
  if (PROP_ALIAS_GROUPS.has(unprefixed)) return PROP_ALIAS_GROUPS.get(unprefixed);
  const head = unprefixed.split('-')[0];
  return PROP_ALIAS_GROUPS.get(head) || head;
}

function extractDeclPropGroups(declBody) {
  const props = new Set();
  let start = 0;
  let parenDepth = 0;
  let i = 0;
  const len = declBody.length;

  const record = (seg) => {
    const colon = seg.indexOf(':');
    if (colon <= 0) return;
    const raw = seg.slice(0, colon).trim().toLowerCase();
    if (!raw) return;
    props.add(normalizePropGroup(raw));
  };

  while (i < len) {
    const ch = declBody[i];
    if (ch === '"' || ch === "'") {
      i = skipQuoted(declBody, i);
      continue;
    }
    if (ch === '/' && declBody[i + 1] === '*') {
      i = skipComment(declBody, i);
      continue;
    }
    if (
      (ch === 'u' || ch === 'U') &&
      declBody.slice(i, i + 4).toLowerCase() === 'url(' &&
      (i === 0 || !/[A-Za-z0-9_-]/.test(declBody[i - 1]))
    ) {
      i = skipBalancedGroup(declBody, i + 3, '(', ')');
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '{' && parenDepth === 0) {
      // Nested rule prelude (`&:hover { ... }`) is not a declaration
      start = i + 1;
    } else if ((ch === ';' || ch === '}') && parenDepth === 0) {
      record(declBody.slice(start, i));
      start = i + 1;
    }
    i += 1;
  }
  if (start < len) record(declBody.slice(start));
  return props;
}

function getSafeMediaRuleInfo(mediaBody) {
  const children = parseTopLevelCssNodes(mediaBody);
  const roots = new Set();
  const props = new Set();

  for (const child of children) {
    if (child.kind === 'ws') continue;
    if (child.kind !== 'block' || child.prelude.startsWith('@')) return null;
    const childRoots = extractBemRoots(child.prelude);
    if (childRoots.length === 0) return null;
    for (const r of childRoots) roots.add(r);
    for (const p of extractDeclPropGroups(child.body)) {
      if (p === '*') return null;
      props.add(p);
    }
  }
  return roots.size > 0 ? { roots, props } : null;
}

function collectEffectiveStyleRules(node, acc) {
  if (node.kind !== 'block') return;
  if (KEYFRAMES_PRELUDE_RE.test(node.prelude)) return;
  if (node.prelude.startsWith('@')) {
    for (const child of parseTopLevelCssNodes(node.body)) {
      collectEffectiveStyleRules(child, acc);
    }
    return;
  }
  acc.push(node);
}

function coalesceComponentMediaBlocks(innerCss) {
  const nodes = parseTopLevelCssNodes(innerCss);
  const effectiveAfter = new Array(nodes.length);
  const candidateKeys = new Array(nodes.length).fill(null);
  const candidateInfos = new Array(nodes.length).fill(null);

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const acc = [];
    collectEffectiveStyleRules(node, acc);
    effectiveAfter[i] = acc.map((r) => ({
      roots: extractBemRoots(r.prelude),
      props: extractDeclPropGroups(r.body),
    }));
    if (node.kind === 'block' && COALESCE_AT_PRELUDE_RE.test(node.prelude)) {
      const key = node.prelude.replace(/\s+/g, '').toLowerCase();
      if (SAFE_COALESCE_MEDIA_KEYS.has(key)) {
        candidateKeys[i] = key;
        candidateInfos[i] = getSafeMediaRuleInfo(node.body);
      }
    }
  }

  // Resolve hoistability right-to-left so a candidate only skips later same-key blocks
  // when those later blocks are themselves guaranteed to move into the same hoisted bucket.
  const willHoist = new Array(nodes.length).fill(false);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const key = candidateKeys[i];
    const info = candidateInfos[i];
    if (!key || !info) continue;
    let safe = true;
    for (let k = i + 1; k < nodes.length && safe; k++) {
      const later = nodes[k];
      if (later.kind !== 'block') continue;
      if (candidateKeys[k] === key && willHoist[k]) continue;
      for (const lr of effectiveAfter[k]) {
        const rootOverlap = lr.roots.length === 0 || lr.roots.some((r) => info.roots.has(r));
        if (!rootOverlap) continue;
        if (lr.props.has('*')) {
          safe = false;
          break;
        }
        for (const p of info.props) {
          if (lr.props.has(p)) {
            safe = false;
            break;
          }
        }
        if (!safe) break;
      }
    }
    willHoist[i] = safe;
  }

  const out = [];
  const hoisted = new Map();

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (willHoist[i]) {
      const key = candidateKeys[i];
      const trimmed = node.body.trim();
      let bucket = hoisted.get(key);
      if (!bucket) {
        bucket = { prelude: node.prelude, parts: [] };
        hoisted.set(key, bucket);
      }
      if (
        trimmed &&
        (bucket.parts.length === 0 || /[};]$/.test(bucket.parts[bucket.parts.length - 1]))
      ) {
        bucket.parts.push(trimmed);
        continue;
      }
      if (!trimmed) continue;
    }
    out.push(node.raw);
  }

  for (const bucket of hoisted.values()) {
    if (bucket.parts.length > 0) {
      out.push(`${bucket.prelude}{${bucket.parts.join('')}}`);
    }
  }

  return out.join('');
}

const SHARED_MIXIN_ROOTS = new Set([
  '.m3-state-layer',
  '.m3-glass',
  '.m3-glass-group',
  '.m3-ripple',
  '.m3-icon',
  '.m3-concentric',
  '.m3-stack',
  '.m3-row',
  '.m3-grid',
  '.m3-prose',
  '.m3-focus-ring',
  '.m3-pane',
]);
const COOCCURRING_ROOT_MAP = new Map([
  ['.m3-fab', new Set(['.m3-fab-menu'])],
  ['.m3-fab-menu', new Set(['.m3-fab'])],
  ['.m3-button', new Set(['.m3-banner', '.m3-card', '.m3-dialog', '.m3-snackbar'])],
  ['.m3-banner', new Set(['.m3-button'])],
  ['.m3-card', new Set(['.m3-button'])],
  ['.m3-dialog', new Set(['.m3-button'])],
  ['.m3-snackbar', new Set(['.m3-button'])],
]);
const UNSAFE_GROUP_SELECTOR_RE =
  /::?(?:-webkit-|-moz-|-ms-|details-content|picker|scroll-|popover-open|user-invalid|modal)/i;
const GROUP_AT_CONTAINER_RE = /^@(?:layer|media|supports|container|starting-style)(?:\s|\(|\{|$)/i;

function isMixinRoot(root) {
  return (
    SHARED_MIXIN_ROOTS.has(root) ||
    root.startsWith('.m3-col-span') ||
    root.startsWith('.m3-elevation') ||
    root.startsWith('.m3-shape')
  );
}

function propsOverlap(aProps, bProps) {
  if (aProps.has('*') || bProps.has('*')) return true;
  for (const p of aProps) {
    if (bProps.has(p)) return true;
  }
  return false;
}

function rootsOverlap(aRoots, bRoots) {
  if (aRoots.length === 0 || bRoots.length === 0) return true;
  for (const r of aRoots) {
    if (isMixinRoot(r)) return true;
  }
  for (const r of bRoots) {
    if (isMixinRoot(r)) return true;
  }
  const bSet = new Set(bRoots);
  for (const r of aRoots) {
    if (bSet.has(r)) return true;
    const co = COOCCURRING_ROOT_MAP.get(r);
    if (co) {
      for (const br of bRoots) {
        if (co.has(br)) return true;
      }
    }
  }
  return false;
}

function splitTopLevelSelectorList(selector) {
  const arms = [];
  let start = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '"' || ch === "'") {
      i = skipQuoted(selector, i) - 1;
      continue;
    }
    if (ch === '/' && selector[i + 1] === '*') {
      i = skipComment(selector, i) - 1;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const arm = selector.slice(start, i).trim();
      if (arm) arms.push(arm);
      start = i + 1;
    }
  }
  const tail = selector.slice(start).trim();
  if (tail) arms.push(tail);
  return arms;
}

function mergeSelectorLists(selA, selB) {
  const armsA = splitTopLevelSelectorList(selA);
  const armsB = splitTopLevelSelectorList(selB);
  const seen = new Set(armsA);
  const merged = [...armsA];
  for (const arm of armsB) {
    if (!seen.has(arm)) {
      seen.add(arm);
      merged.push(arm);
    }
  }
  return merged.join(',');
}

function groupNodeList(nodes) {
  // Bottom-up: optimize bodies of container at-rules (@layer/@media/@supports/@container/@starting-style)
  const working = nodes.map((node) => {
    if (node.kind === 'block' && GROUP_AT_CONTAINER_RE.test(node.prelude)) {
      const innerNodes = parseTopLevelCssNodes(node.body);
      const groupedBody = groupNodeList(innerNodes);
      if (groupedBody !== node.body) {
        return {
          ...node,
          body: groupedBody,
          raw: `${node.preludeRaw}{${groupedBody}}`,
        };
      }
    }
    return node;
  });

  const info = working.map((node) => {
    if (node.kind === 'ws') {
      return { kind: 'ws', mergeable: false, rules: [] };
    }
    if (node.kind !== 'block') {
      return { kind: 'barrier', mergeable: false, rules: [{ roots: [], props: new Set(['*']) }] };
    }
    if (node.prelude.startsWith('@')) {
      const acc = [];
      collectEffectiveStyleRules(node, acc);
      return {
        kind: 'at',
        mergeable: false,
        rules: acc.map((r) => ({
          roots: extractBemRoots(r.prelude),
          props: extractDeclPropGroups(r.body),
        })),
      };
    }
    const roots = extractBemRoots(node.prelude);
    const props = extractDeclPropGroups(node.body);
    const mergeable =
      !node.body.includes('{') &&
      node.body.length > 0 &&
      !UNSAFE_GROUP_SELECTOR_RE.test(node.prelude);
    const leadingWs = node.preludeRaw.slice(
      0,
      node.preludeRaw.length - node.preludeRaw.trimStart().length,
    );
    return {
      kind: 'rule',
      mergeable,
      roots,
      props,
      rules: [{ roots, props }],
      body: node.body,
      leadingWs,
    };
  });

  const removed = new Array(working.length).fill(false);
  const preludes = working.map((n) => (n.kind === 'block' ? n.prelude : ''));
  const mergedRoots = info.map((x) => (x.kind === 'rule' ? [...x.roots] : []));
  const byBody = new Map();

  const conflicts = (ruleRoots, ruleProps, targetIdx) => {
    const tInfo = info[targetIdx];
    if (tInfo.kind === 'ws') return false;
    const tRules =
      tInfo.kind === 'rule' ? [{ roots: mergedRoots[targetIdx], props: tInfo.props }] : tInfo.rules;
    for (const tr of tRules) {
      if (propsOverlap(ruleProps, tr.props) && rootsOverlap(ruleRoots, tr.roots)) {
        return true;
      }
    }
    return false;
  };

  for (let b = 0; b < working.length; b++) {
    const bInfo = info[b];
    if (!bInfo.mergeable) continue;
    let candidates = byBody.get(bInfo.body);
    if (!candidates) {
      candidates = [];
      byBody.set(bInfo.body, candidates);
    }

    let bRemoved = false;
    for (let c = candidates.length - 1; c >= 0; c--) {
      const a = candidates[c];
      if (removed[a]) continue;

      // Forward merge: move `b` earlier into `a` if no intervening rule conflicts with `b`.
      let fwdOk = true;
      for (let m = a + 1; m < b; m++) {
        if (removed[m]) continue;
        if (conflicts(bInfo.roots, bInfo.props, m)) {
          fwdOk = false;
          break;
        }
      }
      if (fwdOk) {
        preludes[a] = mergeSelectorLists(preludes[a], preludes[b]);
        for (const r of bInfo.roots) {
          if (!mergedRoots[a].includes(r)) mergedRoots[a].push(r);
        }
        removed[b] = true;
        bRemoved = true;
        break;
      }

      // Backward merge: move `a` later into `b` if no intervening rule conflicts with `a`.
      let bwdOk = true;
      for (let m = a + 1; m < b; m++) {
        if (removed[m]) continue;
        if (conflicts(mergedRoots[a], info[a].props, m)) {
          bwdOk = false;
          break;
        }
      }
      if (bwdOk) {
        preludes[b] = mergeSelectorLists(preludes[a], preludes[b]);
        for (const r of mergedRoots[a]) {
          if (!mergedRoots[b].includes(r)) mergedRoots[b].push(r);
        }
        removed[a] = true;
      }
    }

    if (!bRemoved) {
      candidates.push(b);
    }
  }

  const out = [];
  for (let i = 0; i < working.length; i++) {
    if (removed[i]) continue;
    if (info[i].kind === 'rule') {
      out.push(`${info[i].leadingWs}${preludes[i]}{${info[i].body}}`);
    } else {
      out.push(working[i].raw);
    }
  }
  return out.join('');
}

function groupIdenticalBodyRules(css) {
  return groupNodeList(parseTopLevelCssNodes(css));
}

function mergeAdjacentMediaBlocks(css) {
  const nodes = parseTopLevelCssNodes(css);
  const out = [];
  let pendingMedia = null;

  function flushPending() {
    if (!pendingMedia) return;
    out.push(`${pendingMedia.prelude}{${pendingMedia.parts.join('')}}`);
    pendingMedia = null;
  }

  for (const node of nodes) {
    if (node.kind === 'block') {
      if (MEDIA_PRELUDE_RE.test(node.prelude)) {
        const trimmedInner = node.body.trim();
        const canAppend =
          pendingMedia &&
          pendingMedia.prelude === node.prelude &&
          (pendingMedia.parts.length === 0 ||
            /[};]$/.test(pendingMedia.parts[pendingMedia.parts.length - 1]));
        if (canAppend) {
          if (trimmedInner) pendingMedia.parts.push(trimmedInner);
        } else {
          flushPending();
          pendingMedia = {
            prelude: node.prelude,
            parts: trimmedInner ? [trimmedInner] : [],
          };
        }
      } else {
        const layerMatch = LAYER_PRELUDE_RE.exec(node.prelude);
        if (layerMatch) {
          flushPending();
          const mergedInner = mergeAdjacentMediaBlocks(node.body);
          const finalInner =
            layerMatch[1] === 'm3.components'
              ? coalesceComponentMediaBlocks(mergedInner)
              : mergedInner;
          out.push(`${node.preludeRaw}{${finalInner}}`);
        } else {
          flushPending();
          out.push(node.raw);
        }
      }
      continue;
    }
    flushPending();
    out.push(node.raw);
  }

  flushPending();
  return out.join('');
}

/**
 * Grammar-safe finite-state CSS minifier.
 * Preserves quoted strings verbatim, spaces around +/- inside calc()/min()/max()/clamp(),
 * linear(...) spring stop pairs, `@supports not (...)`, descendant pseudo-selectors
 * (`.host :focus-visible`), and empty custom property declarations (`--x: ;`).
 * Safely applies micro-passes: comment stripping, `@layer` / `@media` / `@supports` coalescing,
 * conflict-safe identical-body selector grouping, safe `0px/0rem/0em -> 0` compaction on allowlisted
 * length properties outside math/var/env/linear/`@keyframes`/custom properties, `transparent -> #0000`
 * inside color functions and standard color properties, `0.x -> .x`, `#RRGGBB -> #RGB` in declaration
 * values, selector `+` combinator space trimming, `/` space trimming in declaration values & at-conditions,
 * calc `*` space trimming, and unquoting safe single-word `[attr="ident"]` selectors.
 *
 * @param {string} cssText
 * @param {{ label?: string }} [opts]
 * @returns {string}
 */
export function minifyCss(cssText, opts = {}) {
  const label = opts.label || 'css';
  const len = cssText.length;

  // Pass 1: Strip comments (preserving /*! ... */) and collapse whitespace outside strings.
  let pass1 = '';
  let i = 0;
  let quote = null;
  let pendingSpace = false;

  while (i < len) {
    const ch = cssText[i];

    if (quote) {
      pass1 += ch;
      if (ch === '\\' && i + 1 < len) {
        pass1 += cssText[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (pendingSpace) {
        if (pass1.length > 0) pass1 += ' ';
        pendingSpace = false;
      }
      quote = ch;
      pass1 += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && cssText[i + 1] === '*') {
      const keepBanner = cssText[i + 2] === '!';
      const endIdx = cssText.indexOf('*/', i + 2);
      if (endIdx === -1) {
        throw new Error(`[m3x build-cdn] Unterminated CSS comment in ${label}.`);
      }
      if (keepBanner) {
        if (pendingSpace) {
          if (pass1.length > 0) pass1 += ' ';
          pendingSpace = false;
        }
        pass1 += cssText.slice(i, endIdx + 2);
      } else {
        // Prevent merging adjacent tokens across a stripped comment (e.g., `10px/*c*/20px`)
        const prevCh = pass1[pass1.length - 1];
        const nextCh = cssText[endIdx + 2];
        if (
          prevCh &&
          nextCh &&
          !isWhitespace(prevCh) &&
          !isWhitespace(nextCh) &&
          !/[{};,:()>]/.test(prevCh) &&
          !/[{};,:()>]/.test(nextCh)
        ) {
          pendingSpace = true;
        }
      }
      i = endIdx + 2;
      continue;
    }

    if (isWhitespace(ch)) {
      pendingSpace = true;
      i += 1;
      continue;
    }

    if (pendingSpace) {
      if (pass1.length > 0) pass1 += ' ';
      pendingSpace = false;
    }
    pass1 += ch;
    i += 1;
  }

  // Pass 2: Trim redundant structural spaces while preserving all CSS semantics.
  const out = [];
  quote = null;
  const pLen = pass1.length;

  for (let idx = 0; idx < pLen; idx++) {
    const ch = pass1[idx];

    if (quote) {
      out.push(ch);
      if (ch === '\\' && idx + 1 < pLen) {
        out.push(pass1[idx + 1]);
        idx += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out.push(ch);
      continue;
    }

    if (ch === ' ') {
      const prev = out[out.length - 1];
      const next = pass1[idx + 1];

      if (!prev || !next) continue;

      // Preserve guaranteed space in empty custom property declarations (`--x: ;` or `--x: }`)
      if (prev === ':' && (next === ';' || next === '}')) {
        out.push(' ');
        continue;
      }

      if (
        next === '{' ||
        next === '}' ||
        next === ';' ||
        next === ',' ||
        next === ')' ||
        next === '>' ||
        next === '~'
      ) {
        continue;
      }

      if (
        prev === '{' ||
        prev === '}' ||
        prev === ';' ||
        prev === ',' ||
        prev === '(' ||
        prev === '>' ||
        prev === '~'
      ) {
        continue;
      }

      // Trim space after `:` unless value is empty (`--var: ;` or `--var: }`)
      if (prev === ':' && next !== ';' && next !== '}') {
        continue;
      }

      // Strip space between @media/@supports/@container and "(" (keeps spaces after not/and/or)
      if (next === '(' && endsWithCompactableAtRule(out)) {
        continue;
      }

      out.push(' ');
      continue;
    }

    if (ch === '}') {
      // Remove redundant trailing semicolon before `}` (unless preceded by `: `, i.e., empty custom prop)
      if (out[out.length - 1] === ';') {
        const beforeSemi = out[out.length - 2];
        const beforeThat = out[out.length - 3];
        if (!(beforeSemi === ' ' && beforeThat === ':')) {
          out.pop();
        }
      }
      out.push('}');
      continue;
    }

    out.push(ch);
  }

  // Pass 3, Pass 4, Pass 5 & Pass 6: Token-aware micro-passes, declared @layer coalescing,
  // safe @media/@supports coalescing, and conflict-safe identical-body selector grouping.
  const compacted = groupIdenticalBodyRules(
    coalesceComponentMediaBlocks(
      mergeAdjacentMediaBlocks(
        coalesceNamedLayers(applyCssMicroPasses(out.join('').trim())),
      ),
    ),
  );
  validateCssInvariants(compacted, label);
  return compacted;
}

export function validateCssInvariants(cssText, label = 'css') {
  let braces = 0;
  let parens = 0;
  let quote = null;

  for (let i = 0; i < cssText.length; i++) {
    const ch = cssText[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '/' && cssText[i + 1] === '*') {
      const end = cssText.indexOf('*/', i + 2);
      if (end === -1) throw new Error(`[m3x build-cdn] Unterminated comment in ${label}.`);
      i = end + 1;
      continue;
    }
    if (
      (ch === 'u' || ch === 'U') &&
      cssText.slice(i, i + 4).toLowerCase() === 'url(' &&
      (i === 0 || !/[A-Za-z0-9_-]/.test(cssText[i - 1]))
    ) {
      const end = skipBalancedGroup(cssText, i + 3, '(', ')');
      if (cssText[end - 1] !== ')') {
        throw new Error(`[m3x build-cdn] Unbalanced url(...) in ${label}.`);
      }
      i = end - 1;
      continue;
    }
    if (ch === '@' && cssText[i - 1] !== '\\' && cssText[i + 1] && isWhitespace(cssText[i + 1])) {
      let k = i + 1;
      while (k < cssText.length && isWhitespace(cssText[k])) k += 1;
      if (k < cssText.length && /[A-Za-z-]/.test(cssText[k])) {
        throw new Error(
          `[m3x build-cdn] Malformed CSS at-rule whitespace near "@ ${cssText.slice(k, k + 16)}" in ${label}.`,
        );
      }
    }
    if (ch === '{') braces += 1;
    else if (ch === '}') {
      braces -= 1;
      if (braces < 0) throw new Error(`[m3x build-cdn] Unbalanced "}" in ${label}.`);
    } else if (ch === '(') parens += 1;
    else if (ch === ')') {
      parens -= 1;
      if (parens < 0) throw new Error(`[m3x build-cdn] Unbalanced ")" in ${label}.`);
    }
  }

  if (quote !== null) {
    throw new Error(`[m3x build-cdn] Unterminated string literal in ${label}.`);
  }
  if (braces !== 0) {
    throw new Error(`[m3x build-cdn] Unbalanced CSS braces (delta=${braces}) in ${label}.`);
  }
  if (parens !== 0) {
    throw new Error(`[m3x build-cdn] Unbalanced CSS parentheses (delta=${parens}) in ${label}.`);
  }
}

// ============================================================================
// Safe Lexer-Based JS Minifier for Node.js 18+ Fallback (ASI-Safe)
// ============================================================================

/**
 * ASI-safe, regex/template-literal-aware zero-dependency JavaScript minifier.
 * Strips comments, indentation, blank lines, and safe horizontal spacing while
 * preserving newlines between statements so ASI never misfires.
 *
 * @param {string} source
 * @returns {string}
 */
export function minifyJsSafe(source) {
  const len = source.length;
  const out = [];
  let i = 0;
  let lastSigType = 'punct'; // 'word' | 'number' | 'value' | 'punct'
  let lastSigText = '';
  let pendingSpace = false;
  let pendingNewline = false;
  const templateBraceStack = [];

  function emitToken(text, type, sigText = text) {
    if (pendingNewline && out.length > 0) {
      const canDrop =
        (lastSigType === 'punct' && lastSigText !== '}') ||
        (lastSigType === 'word' && RESTRICTED_ASI_KEYWORDS.has(lastSigText)
          ? sigText === ';' || sigText === '}'
          : SAFE_CONTINUATION_NEXT.has(sigText) ||
            (lastSigText === '}' &&
              (sigText === 'else' || sigText === 'catch' || sigText === 'finally')));
      if (canDrop) {
        pendingNewline = false;
        pendingSpace = true;
      } else {
        out.push('\n');
        pendingNewline = false;
        pendingSpace = false;
      }
    }
    if (pendingSpace && out.length > 0) {
      const prevChunk = out[out.length - 1];
      const prevCh = prevChunk[prevChunk.length - 1];
      const nextCh = text[0];
      const needSpace =
        (isWordChar(prevCh) && isWordChar(nextCh)) ||
        (prevCh === '+' && nextCh === '+') ||
        (prevCh === '-' && nextCh === '-') ||
        (prevCh === '/' && (nextCh === '/' || nextCh === '*')) ||
        (prevCh === '<' && nextCh === '!') ||
        (prevCh === '-' && nextCh === '>') ||
        (lastSigType === 'number' && nextCh === '.') ||
        (type === 'regex' && lastSigType === 'word');
      if (needSpace) {
        out.push(' ');
      }
      pendingSpace = false;
    }
    out.push(text);
    lastSigType = type;
    lastSigText = sigText;
  }

  function canStartRegex() {
    if (out.length === 0) return true;
    if (lastSigType === 'word') {
      return REGEX_PRECEDING_KEYWORDS.has(lastSigText);
    }
    if (lastSigType === 'punct') {
      return REGEX_PRECEDING_PUNCT.has(lastSigText);
    }
    return false;
  }

  function readTemplateTail(startIndex) {
    let chunk = source[startIndex]; // '`' or '}'
    let pos = startIndex + 1;
    while (pos < len) {
      const c = source[pos];
      chunk += c;
      if (c === '\\' && pos + 1 < len) {
        chunk += source[pos + 1];
        pos += 2;
        continue;
      }
      if (c === '`') {
        return { text: chunk, nextIndex: pos + 1, entersExpr: false };
      }
      if (c === '$' && source[pos + 1] === '{') {
        chunk += '{';
        return { text: chunk, nextIndex: pos + 2, entersExpr: true };
      }
      pos += 1;
    }
    return { text: chunk, nextIndex: pos, entersExpr: false };
  }

  while (i < len) {
    const ch = source[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\v') {
      pendingSpace = true;
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      pendingNewline = true;
      if (ch === '\r' && source[i + 1] === '\n') i += 2;
      else i += 1;
      continue;
    }

    // Single-line comment
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < len && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }

    // Multi-line comment
    if (ch === '/' && source[i + 1] === '*') {
      const keepBanner = source[i + 2] === '!' && out.length === 0;
      const end = source.indexOf('*/', i + 2);
      if (end === -1) break;
      const commentBody = source.slice(i, end + 2);
      if (keepBanner) {
        out.push(commentBody);
        pendingNewline = true;
      } else if (commentBody.includes('\n') || commentBody.includes('\r')) {
        pendingNewline = true;
      } else {
        pendingSpace = true;
      }
      i = end + 2;
      continue;
    }

    // Quoted strings
    if (ch === '"' || ch === "'") {
      let pos = i + 1;
      while (pos < len) {
        const c = source[pos];
        if (c === '\\') {
          pos += 2;
          continue;
        }
        if (c === ch) {
          pos += 1;
          break;
        }
        pos += 1;
      }
      emitToken(source.slice(i, pos), 'value', 'string');
      i = pos;
      continue;
    }

    // Template literal start
    if (ch === '`') {
      const res = readTemplateTail(i);
      emitToken(res.text, res.entersExpr ? 'punct' : 'value', res.entersExpr ? '{' : 'template');
      if (res.entersExpr) {
        templateBraceStack.push(0);
      }
      i = res.nextIndex;
      continue;
    }

    // Template expression brace tracking
    if (templateBraceStack.length > 0) {
      if (ch === '{') {
        templateBraceStack[templateBraceStack.length - 1] += 1;
        emitToken('{', 'punct', '{');
        i += 1;
        continue;
      }
      if (ch === '}') {
        const depth = templateBraceStack[templateBraceStack.length - 1];
        if (depth === 0) {
          templateBraceStack.pop();
          const res = readTemplateTail(i);
          // Continuation of template literal must attach directly without injected newline/space
          pendingSpace = false;
          pendingNewline = false;
          emitToken(res.text, res.entersExpr ? 'punct' : 'value', res.entersExpr ? '{' : 'template');
          if (res.entersExpr) {
            templateBraceStack.push(0);
          }
          i = res.nextIndex;
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] = depth - 1;
        emitToken('}', 'punct', '}');
        i += 1;
        continue;
      }
    }

    // Regex literal vs division operator
    if (ch === '/' && canStartRegex()) {
      let pos = i + 1;
      let inCharClass = false;
      while (pos < len) {
        const c = source[pos];
        if (c === '\\') {
          pos += 2;
          continue;
        }
        if (c === '[') {
          inCharClass = true;
        } else if (c === ']') {
          inCharClass = false;
        } else if (c === '/' && !inCharClass) {
          pos += 1;
          break;
        }
        pos += 1;
      }
      while (pos < len && /[a-z]/i.test(source[pos])) pos += 1;
      emitToken(source.slice(i, pos), 'regex', 'regex');
      i = pos;
      continue;
    }

    // Identifiers / keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let pos = i + 1;
      while (pos < len && isWordChar(source[pos])) pos += 1;
      const word = source.slice(i, pos);
      emitToken(word, 'word', word);
      i = pos;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] || ''))) {
      let pos = i + 1;
      while (pos < len && /[0-9a-fA-FxXoObBn._]/.test(source[pos])) pos += 1;
      if ((source[pos] === 'e' || source[pos] === 'E') && /[0-9+-]/.test(source[pos + 1] || '')) {
        pos += 1;
        if (source[pos] === '+' || source[pos] === '-') pos += 1;
        while (pos < len && /[0-9_]/.test(source[pos])) pos += 1;
      }
      emitToken(source.slice(i, pos), 'number', 'number');
      i = pos;
      continue;
    }

    // Multi-character operators that affect regex disambiguation or spacing
    const two = source.slice(i, i + 2);
    if (two === '=>') {
      emitToken('=>', 'punct', '=>');
      i += 2;
      continue;
    }
    if (two === '++' || two === '--') {
      emitToken(two, 'value', two);
      i += 2;
      continue;
    }

    const punctType = ch === ')' || ch === ']' ? 'value' : 'punct';
    emitToken(ch, punctType, ch);
    i += 1;
  }

  return out.join('').trim();
}

// ============================================================================
// Source Inspection & Metadata Extraction
// ============================================================================

function parseExportedSymbols(jsText) {
  const names = [];
  const seen = new Set();
  const declRe = /^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm;
  for (const m of jsText.matchAll(declRe)) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      names.push(m[1]);
    }
  }
  const namedRe = /^export\s*\{([^}]+)\}\s*;?/gm;
  for (const m of jsText.matchAll(namedRe)) {
    for (const part of m[1].split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const asParts = cleaned.split(/\s+as\s+/);
      const exported = (asParts[1] || asParts[0]).trim();
      if (exported && !seen.has(exported)) {
        seen.add(exported);
        names.push(exported);
      }
    }
  }
  return names;
}

function parseCoreImports(jsText) {
  const imports = [];
  const importRe = /^import\s*\{([\s\S]*?)\}\s*from\s*['"](\.\.\/\.\.\/core\/|\.\/)([a-zA-Z0-9._-]+)['"]\s*;?/gm;
  for (const m of jsText.matchAll(importRe)) {
    const file = m[3];
    const bindings = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((spec) => {
        const parts = spec.split(/\s+as\s+/);
        return {
          imported: parts[0].trim(),
          local: (parts[1] || parts[0]).trim(),
        };
      });
    imports.push({ file, bindings });
  }
  return imports;
}

function extractInstanceKeys(components) {
  const keys = new Set();
  for (const comp of components) {
    if (!comp.jsContent) continue;
    for (const m of comp.jsContent.matchAll(
      /\bconst\s+(?:COMPONENT_NAME|[A-Z0-9_]*KEY|TRIGGER_SCOPE_NAME)\s*=\s*['"]([^'"]+)['"]/g,
    )) {
      keys.add(m[1]);
    }
    for (const m of comp.jsContent.matchAll(/\bsetInstance\(\s*[^,]+,\s*['"]([^'"]+)['"]/g)) {
      keys.add(m[1]);
    }
  }
  return Array.from(keys).sort();
}

function collectSources(rootDir) {
  const pkgPath = resolve(rootDir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const version = String(pkg.version || '1.0.0').trim();
  const majorMatch = /^(\d+)/.exec(version);
  const major = `v${majorMatch ? majorMatch[1] : '1'}`;

  const tokensDir = resolve(rootDir, 'src', 'tokens');
  const coreDir = resolve(rootDir, 'src', 'core');
  const componentsDir = resolve(rootDir, 'src', 'components');

  const tokenFiles = {};
  for (const file of [...TOKEN_INLINE_ORDER, 'index.css']) {
    const abs = resolve(tokensDir, file);
    if (!existsSync(abs)) {
      throw new Error(`[m3x build-cdn] Missing required token CSS: src/tokens/${file}`);
    }
    tokenFiles[file] = readFileSync(abs, 'utf8');
  }

  const coreModules = {};
  for (const file of CORE_FILES_ORDER) {
    const abs = resolve(coreDir, file);
    if (!existsSync(abs)) {
      throw new Error(`[m3x build-cdn] Missing required core JS: src/core/${file}`);
    }
    const content = readFileSync(abs, 'utf8');
    coreModules[file] = {
      file,
      absPath: abs,
      content,
      exports: parseExportedSymbols(content),
      imports: parseCoreImports(content),
    };
  }

  const compDirs = readdirSync(componentsDir)
    .filter((entry) => statSync(resolve(componentsDir, entry)).isDirectory())
    .sort();

  const components = compDirs.map((name) => {
    const compDir = resolve(componentsDir, name);
    const meta = JSON.parse(readFileSync(resolve(compDir, 'meta.json'), 'utf8'));
    const cssPath = resolve(compDir, meta.files.css);
    const cssContent = readFileSync(cssPath, 'utf8');
    let jsPath = null;
    let jsContent = null;
    let jsExports = [];
    let coreImports = [];

    if (meta.files.js) {
      jsPath = resolve(compDir, meta.files.js);
      jsContent = readFileSync(jsPath, 'utf8');
      jsExports = parseExportedSymbols(jsContent);
      coreImports = parseCoreImports(jsContent);
    }

    return {
      name,
      title: meta.title,
      category: meta.category,
      interactive: Boolean(jsPath),
      cssPath,
      cssContent,
      jsPath,
      jsContent,
      jsExports,
      coreImports,
    };
  });

  return {
    pkg,
    version,
    major,
    tokenFiles,
    coreModules,
    components,
    instanceKeys: extractInstanceKeys(components),
  };
}

// ============================================================================
// CSS Assembly
// ============================================================================

function buildTokensStandaloneCss(tokenFiles, version) {
  return buildBundledCss(tokenFiles, [], {
    includeTokens: true,
    banner: `/*! M3X UI Design Tokens v${version} | MIT License | https://m3x.umer.ai */`,
    tokenMarkerPrefix: '',
  });
}

function buildAllInOneCss(tokenFiles, components, version) {
  return buildBundledCss(tokenFiles, components, {
    includeTokens: true,
    banner: `/*! M3X UI v${version} Complete Stylesheet (Tokens + Base + ${components.length} Components) | MIT License | https://m3x.umer.ai */`,
  });
}

function adaptTokenIndexCssForCdn(indexCss) {
  return indexCss.replace(/@import\s+(['"])\.\/([a-z0-9-]+)\.css\1\s*;/gi, "@import './$2.min.css';");
}

// ============================================================================
// High-Level M3X Runtime Facade Code (Shared by Bun & Node Bundlers)
// ============================================================================

function buildM3xRuntimeFacadeSource({ version, instanceKeys, componentExportNames, coreExportLists }) {
  const hasDestroyAll = coreExportLists.m3x.includes('destroyAll');
  const destroyCode = hasDestroyAll
    ? `function destroy(root = typeof document !== 'undefined' ? document : null) {
  return destroyAll(root);
}`
    : `const STATIC_INSTANCE_KEYS = Object.freeze(${JSON.stringify(instanceKeys)});

function destroy(root = typeof document !== 'undefined' ? document : null) {
  if (!root || (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11)) {
    return { destroyed: 0 };
  }
  const allKeys = new Set([...STATIC_INSTANCE_KEYS, ...getRegisteredComponents()]);
  const targets = [root];
  if (typeof root.querySelectorAll === 'function') {
    for (const node of root.querySelectorAll('*')) {
      targets.push(node);
    }
  }
  let destroyed = 0;
  for (const node of targets) {
    for (const key of allKeys) {
      const inst = getInstance(node, key);
      if (!inst) continue;
      try {
        if (typeof inst.destroy === 'function') {
          inst.destroy();
        } else if (typeof inst.cleanup === 'function') {
          inst.cleanup();
        }
      } catch (err) {
        console.error('[m3x] Failed to destroy "' + key + '":', err);
      }
      deleteInstance(node, key);
      destroyed += 1;
    }
  }
  return { destroyed };
}`;

  return `
const VERSION = ${JSON.stringify(version)};

function resolveElement(selectorOrEl) {
  if (!selectorOrEl) return null;
  if (typeof selectorOrEl === 'string') {
    if (typeof document === 'undefined') return null;
    try {
      return document.querySelector(selectorOrEl);
    } catch {
      return null;
    }
  }
  return selectorOrEl.nodeType === 1 ? selectorOrEl : null;
}

function syncColorSchemeMeta(mode, targetEl) {
  if (typeof document === 'undefined' || targetEl !== document.documentElement) return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) return;
  meta.setAttribute('content', mode === 'light' || mode === 'dark' ? mode : 'light dark');
}

function init(root = typeof document !== 'undefined' ? document : null) {
  return initAll(root);
}

${destroyCode}

/**
 * Dual-mode theme setter supporting BOTH:
 *   - M3X.setTheme({ theme, scheme, seed, motion, material, target })
 *   - M3X.setTheme('light' | 'dark' | 'system', target?)
 */
function setTheme(optionsOrMode, targetArg) {
  const defaultTarget = typeof document !== 'undefined' ? document.documentElement : null;

  if (typeof optionsOrMode === 'string') {
    const targetEl = targetArg || defaultTarget;
    const resolved = _coreSetTheme(optionsOrMode, targetEl);
    if (resolved) syncColorSchemeMeta(optionsOrMode, targetEl);
    return resolved;
  }

  if (!optionsOrMode || typeof optionsOrMode !== 'object') {
    return null;
  }

  const opts = optionsOrMode;
  const targetEl = opts.target || targetArg || defaultTarget;
  if (!targetEl) return null;

  const modeInput = opts.theme ?? opts.mode;
  let resolvedTheme = targetEl.getAttribute('data-m3-theme') || 'light';
  let activeMode = targetEl.getAttribute('data-m3-theme-mode') || resolvedTheme;

  if (modeInput !== undefined) {
    const applied = _coreSetTheme(modeInput, targetEl);
    if (applied) {
      resolvedTheme = applied;
      activeMode = modeInput;
      syncColorSchemeMeta(modeInput, targetEl);
    }
  }

  const hasSeedProp = Object.prototype.hasOwnProperty.call(opts, 'seed') ||
    Object.prototype.hasOwnProperty.call(opts, 'seedColor');
  const seedInput = opts.seed !== undefined ? opts.seed : opts.seedColor;

  if (hasSeedProp && (seedInput === null || seedInput === '')) {
    clearSeedColor(targetEl);
    if (opts.scheme && opts.scheme !== 'custom') {
      setScheme(opts.scheme, targetEl);
    }
  } else if (typeof seedInput === 'string' && seedInput.trim() !== '') {
    applySeedColor(seedInput.trim(), targetEl);
  } else if (opts.scheme !== undefined) {
    if (opts.scheme !== 'custom' && targetEl.hasAttribute('data-m3-seed-color')) {
      clearSeedColor(targetEl);
    }
    setScheme(opts.scheme, targetEl);
  }

  if (opts.motion !== undefined) {
    setMotion(opts.motion, targetEl);
  }

  if (opts.material !== undefined) {
    setMaterial(opts.material, targetEl);
  }

  return {
    theme: targetEl.getAttribute('data-m3-theme') || resolvedTheme,
    mode: targetEl.getAttribute('data-m3-theme-mode') || activeMode,
    scheme: targetEl.getAttribute('data-m3-scheme') || 'baseline',
    seed: targetEl.getAttribute('data-m3-seed-color') || null,
    motion: targetEl.getAttribute('data-m3-motion') || 'expressive',
    material: targetEl.getAttribute('data-m3-material') || 'glass',
  };
}

function toast(options) {
  return showSnackbar(options);
}

function openDialog(selectorOrEl, invoker = null) {
  const elNode = resolveElement(selectorOrEl);
  if (!elNode) return null;
  const inst = getInstance(elNode, 'dialog') || createDialog(elNode);
  inst.open(invoker);
  return inst;
}

function closeDialog(selectorOrEl, returnValue = '') {
  const elNode = resolveElement(selectorOrEl);
  if (!elNode) return null;
  const inst = getInstance(elNode, 'dialog') || createDialog(elNode);
  inst.close(returnValue);
  return inst;
}

function openSheet(selectorOrEl, invoker = null) {
  const elNode = resolveElement(selectorOrEl);
  if (!elNode) return null;
  const inst = getInstance(elNode, 'sheet') || createSheet(elNode);
  inst.open(invoker);
  return inst;
}

function closeSheet(selectorOrEl) {
  const elNode = resolveElement(selectorOrEl);
  if (!elNode) return null;
  const inst = getInstance(elNode, 'sheet') || createSheet(elNode);
  inst.close();
  return inst;
}

const applyThemeFromSeed = applySeedColor;

const M3X = Object.freeze({
  version: VERSION,
  init,
  initAll,
  destroy,
  setTheme,
  toast,
  openDialog,
  closeDialog,
  openSheet,
  closeSheet,
  applyThemeFromSeed,
  ${coreExportLists.m3x.filter((n) => n !== 'initAll').join(',\n  ')},
  ${coreExportLists.spring.join(',\n  ')},
  ${coreExportLists.theme.filter((n) => n !== 'setTheme').join(',\n  ')},
  ${componentExportNames.join(',\n  ')},
});
`;
}

const AUTO_INIT_IIFE_TAIL = `
(function bootstrapM3xGlobal() {
  if (typeof globalThis !== 'undefined') {
    globalThis.M3X = M3X;
  }
  if (typeof window !== 'undefined') {
    window.M3X = M3X;
  }
  if (typeof document === 'undefined') return;
  const currentScript = document.currentScript;
  const autoInitAttr = currentScript && typeof currentScript.getAttribute === 'function'
    ? currentScript.getAttribute('data-m3-auto-init')
    : null;
  if (autoInitAttr === 'false') return;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      M3X.init(document);
    }, { once: true });
  } else {
    M3X.init(document);
  }
})();
`;

// ============================================================================
// Engine 1: Bun.build (Native AST Bundler & Minifier)
// ============================================================================

async function buildJsWithBun(sources) {
  const { version, coreModules, components, instanceKeys } = sources;
  const interactiveComponents = components.filter((c) => c.interactive);
  const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-cdn-bun-'));

  try {
    const coreExportLists = {
      m3x: coreModules['m3x.js'].exports,
      spring: coreModules['spring.js'].exports,
      theme: coreModules['theme.js'].exports,
    };

    const componentExportNames = [];
    const entryImports = [];

    // Core imports
    entryImports.push(`import { ${coreExportLists.m3x.join(', ')} } from ${JSON.stringify(toImportPath(coreModules['m3x.js'].absPath))};`);
    entryImports.push(`import { ${coreExportLists.spring.join(', ')} } from ${JSON.stringify(toImportPath(coreModules['spring.js'].absPath))};`);
    const themeBindings = coreExportLists.theme.map((sym) => (sym === 'setTheme' ? 'setTheme as _coreSetTheme' : sym));
    entryImports.push(`import { ${themeBindings.join(', ')} } from ${JSON.stringify(toImportPath(coreModules['theme.js'].absPath))};`);

    // Component imports
    for (const comp of interactiveComponents) {
      entryImports.push(`import { ${comp.jsExports.join(', ')} } from ${JSON.stringify(toImportPath(comp.jsPath))};`);
      componentExportNames.push(...comp.jsExports);
    }

    const facadeCode = buildM3xRuntimeFacadeSource({
      version,
      instanceKeys,
      componentExportNames,
      coreExportLists,
    });

    const esmExportSymbols = [
      'M3X',
      'VERSION as version',
      'init',
      'initAll',
      'destroy',
      'setTheme',
      'toast',
      'openDialog',
      'closeDialog',
      'openSheet',
      'closeSheet',
      'applyThemeFromSeed',
      ...coreExportLists.m3x.filter((n) => n !== 'initAll'),
      ...coreExportLists.spring,
      ...coreExportLists.theme.filter((n) => n !== 'setTheme'),
      ...componentExportNames,
    ];

    const iifeEntryPath = join(tmpDir, 'entry-iife.mjs');
    const esmEntryPath = join(tmpDir, 'entry-esm.mjs');

    writeFileSync(iifeEntryPath, `${entryImports.join('\n')}\n${facadeCode}\n${AUTO_INIT_IIFE_TAIL}\n`, 'utf8');
    writeFileSync(
      esmEntryPath,
      `${entryImports.join('\n')}\n${facadeCode}\nexport default M3X;\nexport {\n  ${esmExportSymbols.join(',\n  ')},\n};\n`,
      'utf8',
    );

    async function runBunBuild(
      entrypoint,
      { format, minify, externalRelative = [], externalCoreRelative = false, banner = '' },
    ) {
      const plugins = [];
      if (externalRelative.length > 0) {
        plugins.push({
          name: 'm3x-external-relative',
          setup(build) {
            for (const spec of externalRelative) {
              const escaped = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              build.onResolve({ filter: new RegExp(`^${escaped}$`) }, () => ({
                path: spec,
                external: true,
              }));
            }
          },
        });
      }
      if (externalCoreRelative) {
        plugins.push({
          name: 'm3x-external-core',
          setup(build) {
            build.onResolve({ filter: /^\.\.\/\.\.\/core\/(m3x|spring|theme)\.js$/ }, (args) => ({
              path: `../core/${args.path.slice('../../core/'.length).replace(/\.js$/, '.min.js')}`,
              external: true,
            }));
          },
        });
      }
      const result = await Bun.build({
        entrypoints: [entrypoint],
        format,
        target: 'browser',
        minify,
        plugins,
        banner,
      });
      if (!result.success) {
        const msg = result.logs.map((l) => l.message || String(l)).join('\n');
        throw new Error(`[m3x build-cdn] Bun.build failed for ${entrypoint}: ${msg}`);
      }
      return await result.outputs[0].text();
    }

    const banner = `/*! M3X UI v${version} | MIT License | https://m3x.umer.ai */`;

    const [iifeFull, iifeMin, esmFull, esmMin] = await Promise.all([
      runBunBuild(iifeEntryPath, { format: 'iife', minify: false, banner }),
      runBunBuild(iifeEntryPath, { format: 'iife', minify: true, banner }),
      runBunBuild(esmEntryPath, { format: 'esm', minify: false, banner }),
      runBunBuild(esmEntryPath, { format: 'esm', minify: true, banner }),
    ]);

    // Granular core ESM files (both unminified and minified; spring & theme reference ./m3x[.min].js)
    const coreOut = {};
    for (const file of CORE_FILES_ORDER) {
      const mod = coreModules[file];
      const coreBanner = `/*! M3X UI Core (${file}) v${version} | MIT */`;
      coreOut[file] = `${coreBanner}\n${mod.content.trimStart()}`;
      const adaptedPath = join(tmpDir, `core-${file}`);
      const adaptedSrc = file === 'm3x.js'
        ? mod.content
        : mod.content.replace(/from\s+['"]\.\/m3x\.js['"]/g, "from './m3x.min.js'");
      writeFileSync(adaptedPath, adaptedSrc, 'utf8');
      const minCode = await runBunBuild(adaptedPath, {
        format: 'esm',
        minify: true,
        externalRelative: file === 'm3x.js' ? [] : ['./m3x.min.js'],
        banner: coreBanner,
      });
      coreOut[file.replace(/\.js$/, '.min.js')] = minCode;
    }

    // Modular component ESM bundles externalizing ../core/{m3x,spring,theme}.min.js
    const componentsOut = {};
    for (const comp of interactiveComponents) {
      const compMin = await runBunBuild(comp.jsPath, {
        format: 'esm',
        minify: true,
        externalCoreRelative: true,
        banner: `/*! M3X UI Component (${comp.name}) v${version} | MIT */`,
      });
      componentsOut[`${comp.name}.min.js`] = compMin;
    }

    return {
      engineUsed: 'bun',
      'm3x.js': iifeFull,
      'm3x.min.js': iifeMin,
      'm3x.esm.js': esmFull,
      'm3x.esm.min.js': esmMin,
      core: coreOut,
      components: componentsOut,
    };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// Engine 2: Pure Node.js 18+ Zero-Dependency Scope-Isolating ES Module Bundler
// ============================================================================

function wrapModuleAsScopedIife(jsText, varName, coreVarMap) {
  const imports = parseCoreImports(jsText);
  const exportsList = parseExportedSymbols(jsText);

  // Strip top-level import declarations
  let body = jsText.replace(
    /^import\s*\{[\s\S]*?\}\s*from\s*['"](?:\.\.\/\.\.\/core\/|\.\/)[a-zA-Z0-9._-]+['"]\s*;?\r?\n?/gm,
    '',
  );

  // Strip `export ` prefix on top-level declarations
  body = body.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');

  // Strip top-level `export { ... };` re-export lists if present
  body = body.replace(/^export\s*\{[^}]+\}\s*;?\r?\n?/gm, '');

  const importLines = imports.map(({ file, bindings }) => {
    const depVar = coreVarMap[file];
    if (!depVar) {
      throw new Error(`[m3x build-cdn] Unknown core import "${file}" in ${varName}.`);
    }
    const destruct = bindings
      .map(({ imported, local }) => (imported === local ? imported : `${imported}: ${local}`))
      .join(', ');
    return `  const { ${destruct} } = ${depVar};`;
  });

  const returnBlock = `  return { ${exportsList.join(', ')} };`;
  return `const ${varName} = (() => {\n${importLines.join('\n')}\n${body.trim()}\n${returnBlock}\n})();`;
}

function buildJsWithNode(sources) {
  const { version, coreModules, components, instanceKeys } = sources;
  const interactiveComponents = components.filter((c) => c.interactive);

  const coreVarMap = {
    'm3x.js': '__m3x_core_m3x',
    'spring.js': '__m3x_core_spring',
    'theme.js': '__m3x_core_theme',
  };

  const coreExportLists = {
    m3x: coreModules['m3x.js'].exports,
    spring: coreModules['spring.js'].exports,
    theme: coreModules['theme.js'].exports,
  };

  const coreChunks = CORE_FILES_ORDER.map((file) =>
    wrapModuleAsScopedIife(coreModules[file].content, coreVarMap[file], coreVarMap),
  );

  const compChunks = [];
  const compDestructLines = [];
  const componentExportNames = [];

  for (const comp of interactiveComponents) {
    const safeVar = `__m3x_comp_${comp.name.replace(/-/g, '_')}`;
    compChunks.push(wrapModuleAsScopedIife(comp.jsContent, safeVar, coreVarMap));
    compDestructLines.push(`const { ${comp.jsExports.join(', ')} } = ${safeVar};`);
    componentExportNames.push(...comp.jsExports);
  }

  const themeDestruct = coreExportLists.theme
    .map((sym) => (sym === 'setTheme' ? 'setTheme: _coreSetTheme' : sym))
    .join(', ');

  const sharedBody = [
    ...coreChunks,
    `const { ${coreExportLists.m3x.join(', ')} } = ${coreVarMap['m3x.js']};`,
    `const { ${coreExportLists.spring.join(', ')} } = ${coreVarMap['spring.js']};`,
    `const { ${themeDestruct} } = ${coreVarMap['theme.js']};`,
    ...compChunks,
    ...compDestructLines,
    buildM3xRuntimeFacadeSource({
      version,
      instanceKeys,
      componentExportNames,
      coreExportLists,
    }),
  ].join('\n\n');

  const banner = `/*! M3X UI v${version} | MIT License | https://m3x.umer.ai */`;

  const iifeFull = `${banner}\n(() => {\n'use strict';\n${sharedBody}\n${AUTO_INIT_IIFE_TAIL}\n})();\n`;
  const iifeMin = `${banner}\n${minifyJsSafe(iifeFull.slice(banner.length))}\n`;

  const esmExportSymbols = [
    'M3X',
    'VERSION as version',
    'init',
    'initAll',
    'destroy',
    'setTheme',
    'toast',
    'openDialog',
    'closeDialog',
    'openSheet',
    'closeSheet',
    'applyThemeFromSeed',
    ...coreExportLists.m3x.filter((n) => n !== 'initAll'),
    ...coreExportLists.spring,
    ...coreExportLists.theme.filter((n) => n !== 'setTheme'),
    ...componentExportNames,
  ];

  const esmFull = `${banner}\n${sharedBody}\nexport default M3X;\nexport {\n  ${esmExportSymbols.join(',\n  ')},\n};\n`;
  const esmMin = `${banner}\n${minifyJsSafe(esmFull.slice(banner.length))}\n`;

  // Granular core ESM files (both unminified and minified)
  const coreOut = {};
  for (const file of CORE_FILES_ORDER) {
    const cBanner = `/*! M3X UI Core (${file}) v${version} | MIT */`;
    coreOut[file] = `${cBanner}\n${coreModules[file].content.trimStart()}`;
    const raw = file === 'm3x.js'
      ? coreModules[file].content
      : coreModules[file].content.replace(/from\s+(['"])\.\/m3x\.js\1/g, 'from $1./m3x.min.js$1');
    coreOut[file.replace(/\.js$/, '.min.js')] = `${cBanner}\n${minifyJsSafe(raw)}\n`;
  }

  // Modular component ESM bundles externalizing ../core/{m3x,spring,theme}.min.js
  const componentsOut = {};
  for (const comp of interactiveComponents) {
    const rewritten = comp.jsContent.replace(
      /from\s+(['"])\.\.\/\.\.\/core\/(m3x|spring|theme)\.js\1/g,
      'from $1../core/$2.min.js$1',
    );
    const compBanner = `/*! M3X UI Component (${comp.name}) v${version} | MIT */`;
    componentsOut[`${comp.name}.min.js`] = `${compBanner}\n${minifyJsSafe(rewritten)}\n`;
  }

  return {
    engineUsed: 'node',
    'm3x.js': iifeFull,
    'm3x.min.js': iifeMin,
    'm3x.esm.js': esmFull,
    'm3x.esm.min.js': esmMin,
    core: coreOut,
    components: componentsOut,
  };
}

// ============================================================================
// Main Build Orchestrator
// ============================================================================

/**
 * Builds the complete M3X UI external CDN distribution.
 *
 * @param {{
 *   rootDir?: string,
 *   outDir?: string,
 *   cdnBaseUrl?: string,
 *   engine?: 'auto' | 'bun' | 'node',
 *   generatedAt?: string,
 * }} [opts]
 */
export async function buildCdn(opts = {}) {
  const rootDir = resolve(opts.rootDir || DEFAULT_ROOT_DIR);
  const outDir = resolve(opts.outDir || join(rootDir, 'cdn'));
  const cdnBaseUrl = String(opts.cdnBaseUrl || DEFAULT_CDN_BASE_URL).replace(/\/+$/, '');
  const requestedEngine = opts.engine || 'auto';
  const generatedAt = opts.generatedAt || new Date().toISOString();

  const sources = collectSources(rootDir);
  const { version, major, tokenFiles, components } = sources;

  const useBun =
    requestedEngine === 'bun' ||
    (requestedEngine === 'auto' && typeof Bun !== 'undefined' && typeof Bun.build === 'function');

  if (requestedEngine === 'bun' && (typeof Bun === 'undefined' || typeof Bun.build !== 'function')) {
    throw new Error('[m3x build-cdn] Requested engine "bun" is unavailable in this runtime.');
  }

  // 1. Build CSS assets (identical across Node 18+ and Bun 1.x)
  const fullCss = buildAllInOneCss(tokenFiles, components, version);
  const minCss = `${minifyCss(fullCss, { label: 'm3x.min.css' })}\n`;

  const tokensAllCss = buildTokensStandaloneCss(tokenFiles, version);
  const tokensAllMinCss = `${minifyCss(tokensAllCss, { label: 'tokens/tokens.min.css' })}\n`;

  const tokenMinAssets = {
    'tokens.min.css': tokensAllMinCss,
  };
  for (const file of TOKEN_INLINE_ORDER) {
    const outName = file.replace(/\.css$/, '.min.css');
    tokenMinAssets[outName] = `${minifyCss(tokenFiles[file], { label: `tokens/${outName}` })}\n`;
  }
  tokenMinAssets['index.min.css'] = `${minifyCss(adaptTokenIndexCssForCdn(tokenFiles['index.css']), { label: 'tokens/index.min.css' })}\n`;

  const componentCssAssets = {};
  for (const comp of components) {
    const outName = `${comp.name}.min.css`;
    componentCssAssets[outName] = `${minifyCss(comp.cssContent, { label: `components/${outName}` })}\n`;
  }

  // 2. Build JS assets (Bun.build when on Bun, zero-dep Node bundler on Node 18+)
  const jsBundles = useBun ? await buildJsWithBun(sources) : buildJsWithNode(sources);

  // 3. Write canonical immutable snapshot under `<outDir>/v<version>/`
  rmSync(outDir, { recursive: true, force: true });
  const versionDir = resolve(outDir, `v${version}`);
  const majorDir = resolve(outDir, major);
  const latestDir = resolve(outDir, 'latest');
  mkdirSync(versionDir, { recursive: true });

  const manifestBundles = {};
  const manifestTokens = {};
  const manifestCore = {};
  const manifestComponents = {};

  let assetCount = 0;
  let totalBytes = 0;
  let totalGzipBytes = 0;

  function emitAsset(relPath, content) {
    const target = resolve(versionDir, relPath);
    writeTextSafe(outDir, target, content);
    const meta = measureAsset(content, relPath, version, major, cdnBaseUrl);
    assetCount += 1;
    totalBytes += meta.bytes;
    totalGzipBytes += meta.gzipBytes;
    return meta;
  }

  // All-in-one CSS & JS bundles
  manifestBundles['m3x.css'] = emitAsset('m3x.css', fullCss);
  manifestBundles['m3x.min.css'] = emitAsset('m3x.min.css', minCss);
  manifestBundles['m3x.js'] = emitAsset('m3x.js', jsBundles['m3x.js']);
  manifestBundles['m3x.min.js'] = emitAsset('m3x.min.js', jsBundles['m3x.min.js']);
  manifestBundles['m3x.esm.js'] = emitAsset('m3x.esm.js', jsBundles['m3x.esm.js']);
  manifestBundles['m3x.esm.min.js'] = emitAsset('m3x.esm.min.js', jsBundles['m3x.esm.min.js']);

  // Granular tokens CSS
  for (const [fileName, content] of Object.entries(tokenMinAssets)) {
    manifestTokens[fileName] = emitAsset(posix.join('tokens', fileName), content);
  }

  // Granular core JS
  for (const [fileName, content] of Object.entries(jsBundles.core)) {
    manifestCore[fileName] = emitAsset(posix.join('core', fileName), content);
  }

  // Granular per-component CSS & standalone JS
  let interactiveCount = 0;
  for (const comp of components) {
    const cssName = `${comp.name}.min.css`;
    const cssMeta = emitAsset(posix.join('components', cssName), componentCssAssets[cssName]);
    let jsMeta = null;
    if (comp.interactive) {
      interactiveCount += 1;
      const jsName = `${comp.name}.min.js`;
      jsMeta = emitAsset(posix.join('components', jsName), jsBundles.components[jsName]);
    }
    manifestComponents[comp.name] = {
      title: comp.title,
      category: comp.category,
      interactive: comp.interactive,
      css: cssMeta,
      js: jsMeta,
    };
  }

  // 4. Mirror immutable v<version>/ into v<major>/ and latest/ (zero redirect hops on Cloudflare Pages)
  cpSync(versionDir, majorDir, { recursive: true });
  cpSync(versionDir, latestDir, { recursive: true });

  // 5. Generate manifest.json with SHA-384 SRI, sizes, and secure HTML snippets
  const cssMinMeta = manifestBundles['m3x.min.css'];
  const jsMinMeta = manifestBundles['m3x.min.js'];
  const esmMinMeta = manifestBundles['m3x.esm.min.js'];
  const tokensMinMeta = manifestTokens['tokens.min.css'];
  const dialogComp = manifestComponents.dialog;

  const manifest = {
    name: sources.pkg.name || 'm3x-ui',
    version,
    major,
    baseUrl: cdnBaseUrl,
    engine: jsBundles.engineUsed,
    generatedAt,
    channels: {
      immutable: `v${version}`,
      major,
      latest: 'latest',
    },
    totals: {
      assetsPerChannel: assetCount,
      totalBytes,
      totalGzipBytes,
      componentsCount: components.length,
      interactiveComponentsCount: interactiveCount,
    },
    bundles: manifestBundles,
    tokens: manifestTokens,
    core: manifestCore,
    components: manifestComponents,
    snippets: {
      classic: [
        `<link rel="stylesheet" href="${cssMinMeta.url}" integrity="${cssMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
        `<script src="${jsMinMeta.url}" integrity="${jsMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer"></script>`,
      ].join('\n'),
      classicMajor: [
        `<link rel="stylesheet" href="${cssMinMeta.majorUrl}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
        `<script src="${jsMinMeta.majorUrl}" crossorigin="anonymous" referrerpolicy="no-referrer"></script>`,
      ].join('\n'),
      esm: [
        `<link rel="stylesheet" href="${cssMinMeta.url}" integrity="${cssMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
        `<link rel="modulepreload" href="${esmMinMeta.url}" integrity="${esmMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
        `<script type="module">`,
        `  import M3X from '${esmMinMeta.url}';`,
        `  M3X.init();`,
        `</script>`,
      ].join('\n'),
      tokensOnly: `<link rel="stylesheet" href="${tokensMinMeta.url}" integrity="${tokensMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
      singleComponent: dialogComp
        ? [
            `<link rel="stylesheet" href="${tokensMinMeta.url}" integrity="${tokensMinMeta.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
            `<link rel="stylesheet" href="${dialogComp.css.url}" integrity="${dialogComp.css.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer">`,
            `<script type="module">`,
            `  import { initDialog } from '${dialogComp.js.url}';`,
            `  initDialog();`,
            `</script>`,
          ].join('\n')
        : '',
    },
  };

  writeTextSafe(outDir, resolve(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  return {
    outDir,
    version,
    major,
    baseUrl: cdnBaseUrl,
    engine: jsBundles.engineUsed,
    assetsPerChannel: assetCount,
    totalBytes,
    totalGzipBytes,
    manifest,
  };
}

function isBuildCdnEntrypoint() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  }
}

if (isBuildCdnEntrypoint()) {
  const args = process.argv.slice(2);
  let outDir;
  let cdnBaseUrl;
  let engine = 'auto';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) {
      outDir = args[++i];
    } else if (args[i] === '--base-url' && args[i + 1]) {
      cdnBaseUrl = args[++i];
    } else if (args[i] === '--engine' && args[i + 1]) {
      engine = args[++i];
    }
  }

  const res = await buildCdn({ outDir, cdnBaseUrl, engine });
  const cssMin = res.manifest.bundles['m3x.min.css'];
  const jsMin = res.manifest.bundles['m3x.min.js'];
  const esmMin = res.manifest.bundles['m3x.esm.min.js'];
  console.log(
    `[m3x build-cdn] Built v${res.version} (${res.assetsPerChannel} assets x 3 channels, engine=${res.engine}) into ${res.outDir}`,
  );
  console.log(
    `  m3x.min.css:     ${(cssMin.bytes / 1024).toFixed(1)} KiB (${(cssMin.gzipBytes / 1024).toFixed(1)} KiB gzip)`,
  );
  console.log(
    `  m3x.min.js:      ${(jsMin.bytes / 1024).toFixed(1)} KiB (${(jsMin.gzipBytes / 1024).toFixed(1)} KiB gzip)`,
  );
  console.log(
    `  m3x.esm.min.js:  ${(esmMin.bytes / 1024).toFixed(1)} KiB (${(esmMin.gzipBytes / 1024).toFixed(1)} KiB gzip)`,
  );
}
