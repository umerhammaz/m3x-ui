/**
 * Shared Safe-Cascade Split CSS Bundling & Scanning Helpers
 *
 * Used by both `scripts/build-registry.mjs` and `scripts/build-cdn.mjs` so that
 * `@layer m3.tokens, m3.base;` ordering, unlayered component CSS, and unlayered
 * utility hoisting remain 100% consistent across docs, registry, and CDN builds.
 *
 * Zero npm dependencies: uses only standard JavaScript.
 */

export const TOKEN_INLINE_ORDER = Object.freeze([
  'colors.css',
  'typography.css',
  'shapes.css',
  'motion.css',
  'elevation.css',
  'state-layers.css',
  'spacing.css',
  'materials.css',
]);

export const LAYER_ORDER_HEADER = '@layer m3.tokens, m3.base;';
export const LAYER_PRELUDE_RE = /^@layer\s+([A-Za-z0-9_.-]+)$/;
export const LAYER_ORDER_STMT_RE = /^@layer\s+([A-Za-z0-9_.,\s-]+);$/;

export function skipQuoted(text, startIdx) {
  const quote = text[startIdx];
  let i = startIdx + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    i += 1;
  }
  return text.length;
}

export function skipComment(text, startIdx) {
  const end = text.indexOf('*/', startIdx + 2);
  return end === -1 ? text.length : end + 2;
}

export function skipBalancedGroup(text, startIdx, openCh, closeCh) {
  let depth = 0;
  let i = startIdx;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipQuoted(text, i);
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      i = skipComment(text, i);
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  return text.length;
}

function isOnlyWhitespace(text, startIdx, endIdx) {
  for (let i = startIdx; i < endIdx; i++) {
    const ch = text[i];
    if (ch !== ' ' && ch !== '\t' && ch !== '\r' && ch !== '\n' && ch !== '\f') {
      return false;
    }
  }
  return true;
}

export function parseTopLevelCssNodes(css) {
  const nodes = [];
  let stmtStart = 0;
  let i = 0;
  const len = css.length;

  while (i < len) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      i = skipQuoted(css, i);
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = skipComment(css, i);
      if (stmtStart === i || isOnlyWhitespace(css, stmtStart, i)) {
        if (i > stmtStart) {
          nodes.push({ kind: 'ws', raw: css.slice(stmtStart, i) });
        }
        nodes.push({ kind: 'comment', raw: css.slice(i, end) });
        stmtStart = end;
      }
      i = end;
      continue;
    }
    if (ch === '(') {
      i = skipBalancedGroup(css, i, '(', ')');
      continue;
    }
    if (ch === ';') {
      nodes.push({ kind: 'stmt', raw: css.slice(stmtStart, i + 1) });
      i += 1;
      stmtStart = i;
      continue;
    }
    if (ch === '{') {
      const closeAfter = skipBalancedGroup(css, i, '{', '}');
      if (css[closeAfter - 1] !== '}') {
        nodes.push({ kind: 'raw', raw: css.slice(stmtStart, closeAfter) });
      } else {
        const preludeRaw = css.slice(stmtStart, i);
        nodes.push({
          kind: 'block',
          raw: css.slice(stmtStart, closeAfter),
          preludeRaw,
          prelude: preludeRaw.replace(/\/\*[\s\S]*?\*\//g, '').trim(),
          body: css.slice(i + 1, closeAfter - 1),
        });
      }
      i = closeAfter;
      stmtStart = i;
      continue;
    }
    i += 1;
  }

  if (stmtStart < len) {
    const tail = css.slice(stmtStart);
    nodes.push({ kind: isOnlyWhitespace(css, stmtStart, len) ? 'ws' : 'raw', raw: tail });
  }
  return nodes;
}

export function splitTokenLayeredCss(cssText) {
  const nodes = parseTopLevelCssNodes(cssText);
  const layered = [];
  const utilities = [];
  for (const node of nodes) {
    if (node.kind === 'block') {
      const m = LAYER_PRELUDE_RE.exec(node.prelude);
      if (m && (m[1] === 'm3.tokens' || m[1] === 'm3.base')) {
        layered.push(node.raw.trim());
      } else {
        utilities.push(node.raw.trim());
      }
    } else if (node.kind === 'stmt') {
      const trimmed = node.raw.trim();
      if (trimmed.startsWith('@import ') || LAYER_ORDER_STMT_RE.test(trimmed)) continue;
      utilities.push(trimmed);
    }
  }
  return { layered: layered.join('\n\n'), utilities: utilities.join('\n\n') };
}

function toTokenMap(tokenFiles) {
  if (tokenFiles instanceof Map) return tokenFiles;
  if (Array.isArray(tokenFiles)) {
    return new Map(tokenFiles.map((t) => [t.file, t.content]));
  }
  return new Map(Object.entries(tokenFiles || {}));
}

export function buildBundledCss(
  tokenFiles,
  components = [],
  {
    includeTokens = true,
    title = 'M3X UI Complete CSS Bundle (Tokens + Base + All Components)',
    banner = null,
    tokenMarkerPrefix = 'Tokens: ',
  } = {},
) {
  const tokenMap = toTokenMap(tokenFiles);
  const chunks = banner
    ? [...(Array.isArray(banner) ? banner : [banner])]
    : [
        '/* ==========================================================================',
        ` * ${title}`,
        ' * AUTO-GENERATED by scripts/build-registry.mjs — DO NOT EDIT MANUALLY',
        ' * ========================================================================== */',
        '',
      ];
  const utilityChunks = [];

  if (includeTokens) {
    chunks.push(LAYER_ORDER_HEADER);
    chunks.push('');

    for (const fileName of TOKEN_INLINE_ORDER) {
      const { layered, utilities } = splitTokenLayeredCss(tokenMap.get(fileName) || '');
      if (layered) {
        chunks.push(`/* --- ${tokenMarkerPrefix}src/tokens/${fileName} --- */`);
        chunks.push(layered);
        chunks.push('');
      }
      if (utilities) {
        utilityChunks.push(`/* --- Utilities: src/tokens/${fileName} --- */`);
        utilityChunks.push(utilities);
        utilityChunks.push('');
      }
    }

    const { layered: idxLayered, utilities: idxUtilities } = splitTokenLayeredCss(tokenMap.get('index.css') || '');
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
    const css = comp.cssContent ?? comp.code?.css ?? '';
    chunks.push(`/* === Component: ${comp.name} (${comp.category}) === */`);
    chunks.push(css.trimEnd());
    chunks.push('');
  }

  if (utilityChunks.length) {
    chunks.push(...utilityChunks);
  }

  return `${chunks.join('\n')}\n`;
}
