/**
 * M3X UI Source Code Viewer & ReDoS-Proof Syntax Highlighter
 * Single-pass O(n) character scanner emitting pure DOM nodes (zero innerHTML).
 */

import { el, showSnackbar } from './m3x-shell.js';
import { createIconSvg, copyTextToClipboard } from './icons.js';

export { copyTextToClipboard };

export const CDN_ORIGIN = 'https://m3x.umer.ai';
export const CDN_BASE_URL = `${CDN_ORIGIN}/cdn/v1`;
export const AI_URLS = Object.freeze({
  llms: `${CDN_ORIGIN}/llms.txt`,
  llmsFull: `${CDN_ORIGIN}/llms-full.txt`,
  manifest: `${CDN_ORIGIN}/ai/manifest.json`,
});

export function getComponentAiUrl(name) {
  return `${CDN_ORIGIN}/ai/components/${encodeURIComponent(String(name || ''))}.md`;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
}

function normalizeIntegrity(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^sha(?:256|384|512)-/i.test(trimmed)) return trimmed;
  return `sha384-${trimmed}`;
}

function toInitFnName(componentName) {
  const pascal = String(componentName || '')
    .split('-')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  return `init${pascal}`;
}

function resolveAssetUrl(baseUrl, candidate, fallbackPath) {
  const path = typeof candidate === 'string' && candidate.trim() ? candidate.trim() : fallbackPath;
  if (/^https?:\/\//i.test(path)) return path;
  const cleanBase = String(baseUrl || CDN_BASE_URL).replace(/\/+$/, '');
  const cleanPath = path.replace(/^\.?\//, '').replace(/^cdn\/v1\//, '');
  return `${cleanBase}/${cleanPath}`;
}

function extractEntryMeta(entry, majorBaseUrl, fallbackPath) {
  const defaultUrl = resolveAssetUrl(majorBaseUrl, null, fallbackPath);
  if (!entry || typeof entry !== 'object') {
    return {
      url: defaultUrl,
      pinnedUrl: defaultUrl,
      bytes: null,
      gzipBytes: null,
      integrity: null,
    };
  }
  const bytes = Number(entry.bytes ?? entry.size ?? entry.rawBytes ?? NaN);
  const gzipBytes = Number(entry.gzipBytes ?? entry.gzip ?? entry.gzipSize ?? entry.sizeGzip ?? NaN);
  const majorUrl = resolveAssetUrl(majorBaseUrl, entry.majorUrl ?? entry.url ?? entry.path ?? entry.file, fallbackPath);
  const pinnedUrl = resolveAssetUrl(majorBaseUrl, entry.url ?? entry.majorUrl ?? entry.path ?? entry.file, fallbackPath);
  return {
    url: majorUrl,
    pinnedUrl,
    bytes: Number.isFinite(bytes) && bytes > 0 ? bytes : null,
    gzipBytes: Number.isFinite(gzipBytes) && gzipBytes > 0 ? gzipBytes : null,
    integrity: normalizeIntegrity(entry.integrity ?? entry.sri ?? entry.sha384 ?? null),
  };
}

function lookupManifestEntry(raw, candidates) {
  if (!raw || typeof raw !== 'object') return null;
  const pools = [raw.bundles, raw.tokens, raw.core, raw.files, raw.assets, raw.entries, raw];
  for (const pool of pools) {
    if (!pool) continue;
    if (Array.isArray(pool)) {
      for (const item of pool) {
        const key = String(item?.path ?? item?.file ?? item?.name ?? item?.id ?? '').replace(/^\.?\//, '');
        if (candidates.some((c) => key === c || key.endsWith(`/${c}`))) return item;
      }
    } else if (typeof pool === 'object') {
      for (const cand of candidates) {
        if (pool[cand] && typeof pool[cand] === 'object') return pool[cand];
      }
    }
  }
  return null;
}

function normalizeCdnManifest(raw) {
  const majorChannel = typeof raw?.major === 'string' && raw.major.trim() ? raw.major.trim() : 'v1';
  const rawBase =
    typeof raw?.baseUrl === 'string' && /^https?:\/\//i.test(raw.baseUrl)
      ? raw.baseUrl.replace(/\/+$/, '')
      : typeof raw?.cdnBase === 'string' && /^https?:\/\//i.test(raw.cdnBase)
        ? raw.cdnBase.replace(/\/+$/, '')
        : `${CDN_ORIGIN}/cdn`;
  const majorBaseUrl = rawBase.endsWith(`/${majorChannel}`) ? rawBase : `${rawBase}/${majorChannel}`;

  const fullCss = extractEntryMeta(
    lookupManifestEntry(raw, ['m3x.min.css', 'css', 'bundleCss', 'fullCss']),
    majorBaseUrl,
    'm3x.min.css',
  );
  const fullJs = extractEntryMeta(
    lookupManifestEntry(raw, ['m3x.min.js', 'js', 'classic', 'iife', 'umd', 'bundleJs']),
    majorBaseUrl,
    'm3x.min.js',
  );
  const fullEsm = extractEntryMeta(
    lookupManifestEntry(raw, ['m3x.esm.min.js', 'esm', 'module', 'bundleEsm']),
    majorBaseUrl,
    'm3x.esm.min.js',
  );
  const tokensCss = extractEntryMeta(
    lookupManifestEntry(raw, ['tokens.min.css', 'tokens/tokens.min.css', 'm3x-tokens.min.css', 'tokensCss']),
    majorBaseUrl,
    'tokens/tokens.min.css',
  );
  const coreJs = extractEntryMeta(
    raw?.core?.['m3x.min.js'] || lookupManifestEntry(raw, ['core/m3x.min.js']),
    majorBaseUrl,
    'core/m3x.min.js',
  );

  const compMap = new Map();
  const rawComponents = raw?.components;
  if (rawComponents && typeof rawComponents === 'object' && !Array.isArray(rawComponents)) {
    for (const [name, entry] of Object.entries(rawComponents)) {
      if (!entry || typeof entry !== 'object') continue;
      compMap.set(name, {
        css: entry.css ? extractEntryMeta(entry.css, majorBaseUrl, `components/${name}.min.css`) : null,
        js: entry.js ? extractEntryMeta(entry.js, majorBaseUrl, `components/${name}.min.js`) : null,
      });
    }
  }

  function getComponentAssets(name, isInteractive = true) {
    const fromCompMap = compMap.get(name);
    const cssFallback = `components/${name}.min.css`;
    const jsFallback = `components/${name}.min.js`;

    const cssEntry =
      fromCompMap?.css ||
      extractEntryMeta(lookupManifestEntry(raw, [cssFallback, `${name}.min.css`]), majorBaseUrl, cssFallback);
    const jsEntry = isInteractive
      ? fromCompMap?.js ||
        extractEntryMeta(lookupManifestEntry(raw, [jsFallback, `${name}.min.js`]), majorBaseUrl, jsFallback)
      : null;

    return { css: cssEntry, js: jsEntry };
  }

  let hasIntegrity = Boolean(fullCss.integrity || fullJs.integrity || fullEsm.integrity || tokensCss.integrity);
  if (!hasIntegrity) {
    for (const entry of compMap.values()) {
      if (entry.css?.integrity || entry.js?.integrity) {
        hasIntegrity = true;
        break;
      }
    }
  }

  return {
    loaded: Boolean(raw),
    version: typeof raw?.version === 'string' ? raw.version : '1.0.0',
    baseUrl: majorBaseUrl,
    fullCss,
    fullJs,
    fullEsm,
    tokensCss,
    coreJs,
    hasIntegrity,
    getComponentAssets,
  };
}

let cdnManifestPromise = null;
const FALLBACK_MANIFEST = normalizeCdnManifest(null);

/**
 * Lazily fetches `./cdn/manifest.json` (with dev fallback `../../cdn/manifest.json`) once
 * and caches the normalized result. Falls back cleanly to canonical URLs if unavailable.
 */
export function loadCdnManifest() {
  if (!cdnManifestPromise) {
    cdnManifestPromise = (async () => {
      for (const candidate of ['./cdn/manifest.json', '../../cdn/manifest.json']) {
        try {
          const res = await fetch(candidate);
          if (res.ok) {
            const raw = await res.json();
            if (raw && typeof raw === 'object') {
              return normalizeCdnManifest(raw);
            }
          }
        } catch {
          // Try next candidate
        }
      }
      return FALLBACK_MANIFEST;
    })();
  }
  return cdnManifestPromise;
}

export function getDefaultCdnManifest() {
  return FALLBACK_MANIFEST;
}

function pickUrl(asset, includeIntegrity) {
  return includeIntegrity && asset.integrity ? asset.pinnedUrl || asset.url : asset.url;
}

function formatLinkTag(asset, includeIntegrity, rel = 'stylesheet') {
  const href = pickUrl(asset, includeIntegrity);
  const sri =
    includeIntegrity && asset.integrity
      ? ` integrity="${asset.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer"`
      : '';
  return `<link rel="${rel}" href="${href}"${sri}>`;
}

function formatScriptTag(asset, { isModule = false, defer = false, includeIntegrity = false } = {}) {
  const src = pickUrl(asset, includeIntegrity);
  const typeAttr = isModule ? ' type="module"' : '';
  const deferAttr = !isModule && defer ? ' defer' : '';
  const sri =
    includeIntegrity && asset.integrity
      ? ` integrity="${asset.integrity}" crossorigin="anonymous" referrerpolicy="no-referrer"`
      : '';
  return `<script${typeAttr} src="${src}"${sri}${deferAttr}></script>`;
}

const KNOWN_COMPONENT_DEPS = Object.freeze({
  chip: ['ripple'],
  'fab-menu': ['fab'],
  'floating-toolbar': ['fab'],
  list: ['ripple'],
});

const KNOWN_PURE_CSS_DEPS = new Set(['fab', 'avatar', 'badge', 'breadcrumbs', 'card', 'divider', 'focus-ring', 'layout-grid']);

/**
 * Generates clean, copy-ready CDN snippet code for Classic, ES Module, or Modular per-component setups.
 */
export function buildCdnSnippet({
  mode = 'classic',
  components = [],
  manifest = FALLBACK_MANIFEST,
  includeIntegrity = false,
  allComponentsMap = null,
}) {
  const m = manifest || FALLBACK_MANIFEST;

  if (mode === 'classic') {
    const cssSize = formatBytes(m.fullCss.gzipBytes);
    const jsSize = formatBytes(m.fullJs.gzipBytes);
    const sizeNote = cssSize || jsSize
      ? ` (${[cssSize && `CSS ${cssSize} gzip`, jsSize && `JS ${jsSize} gzip`].filter(Boolean).join(' · ')})`
      : '';
    return [
      `<!-- M3X UI Classic Drop-In CDN${sizeNote} -->`,
      `<!-- Auto-initializes all 43 components on page load via window.M3X (zero build step) -->`,
      formatLinkTag(m.fullCss, includeIntegrity),
      formatScriptTag(m.fullJs, { defer: true, includeIntegrity }),
      ``,
      `<!-- Optional: call window.M3X.initTheme() or window.M3X.showSnackbar() anytime -->`,
    ].join('\n');
  }

  if (mode === 'esm') {
    const esmSize = formatBytes(m.fullEsm.gzipBytes);
    const sizeNote = esmSize ? ` (${esmSize} gzip)` : '';
    const esmUrl = pickUrl(m.fullEsm, includeIntegrity);
    return [
      `<!-- M3X UI ES Module CDN${sizeNote} -->`,
      formatLinkTag(m.fullCss, includeIntegrity),
      `<script type="module">`,
      `  import { initAll, initTheme, showSnackbar } from '${esmUrl}';`,
      ``,
      `  initTheme();`,
      `  initAll(document);`,
      `  showSnackbar({ message: 'M3X UI ready!' });`,
      `</script>`,
    ].join('\n');
  }

  // Modular / Per-Component mode (dependency-first topological expansion)
  const resolved = [];
  const seen = new Set();

  function visit(item) {
    const name = typeof item === 'string' ? item : item?.name;
    if (!name || seen.has(name)) return;
    seen.add(name);

    const lookup = allComponentsMap?.get?.(name) || (typeof item === 'object' ? item : null);
    const deps = Array.isArray(lookup?.registryDependencies) && lookup.registryDependencies.length > 0
      ? lookup.registryDependencies
      : KNOWN_COMPONENT_DEPS[name] || [];

    for (const dep of deps) {
      visit(dep);
    }

    const isInteractive = lookup
      ? lookup.interactive !== false && lookup.code?.js !== null
      : !KNOWN_PURE_CSS_DEPS.has(name);
    resolved.push({
      name,
      title: lookup?.title || name,
      interactive: isInteractive,
    });
  }

  for (const item of Array.isArray(components) ? components : []) {
    visit(item);
  }

  if (resolved.length === 0) {
    return `<!-- Select one or more components above to generate minimal modular CDN tags -->`;
  }

  const lines = [
    `<!-- 1. M3X Expressive Design Tokens (required once per page) -->`,
    formatLinkTag(m.tokensCss, includeIntegrity),
    ``,
    `<!-- 2. Minimal Component Styles (${resolved.length} component${resolved.length === 1 ? '' : 's'}) -->`,
  ];

  const interactiveItems = [];
  for (const item of resolved) {
    const assets = m.getComponentAssets(item.name, item.interactive);
    lines.push(formatLinkTag(assets.css, includeIntegrity));
    if (item.interactive && assets.js) {
      interactiveItems.push({ item, js: assets.js });
    }
  }

  if (interactiveItems.length > 0) {
    const coreGzip = formatBytes(m.coreJs?.gzipBytes || 8094);
    lines.push(
      ``,
      `<!-- 3. Shared Core Runtime (~${coreGzip} gzip, cached once) & Modular Component JS -->`,
      formatLinkTag(m.coreJs, includeIntegrity, 'modulepreload'),
      `<script type="module">`,
    );
    for (const { item, js } of interactiveItems) {
      const initFn = toInitFnName(item.name);
      lines.push(`  import { ${initFn} } from '${pickUrl(js, includeIntegrity)}';`);
    }
    lines.push(``);
    for (const { item } of interactiveItems) {
      lines.push(`  ${toInitFnName(item.name)}();`);
    }
    lines.push(`</script>`);
  } else {
    lines.push(``, `<!-- Pure CSS selection: zero JavaScript required! -->`);
  }

  return lines.join('\n');
}

/**
 * Generates combined Modular + Full-Bundle CDN tags for a single component's Code Viewer tab.
 */
export function buildComponentCdnSnippet(component, manifest = FALLBACK_MANIFEST, includeIntegrity = false) {
  const m = manifest || FALLBACK_MANIFEST;
  const name = component.name;
  const isPureCss = component.code?.js === null || component.interactive === false;
  const deps = Array.isArray(component.registryDependencies) && component.registryDependencies.length > 0
    ? component.registryDependencies
    : KNOWN_COMPONENT_DEPS[name] || [];
  const compAssets = m.getComponentAssets(name, !isPureCss);

  const sizeParts = [
    compAssets.css.gzipBytes ? `CSS ${formatBytes(compAssets.css.gzipBytes)} gzip` : '',
    compAssets.js?.gzipBytes ? `JS ${formatBytes(compAssets.js.gzipBytes)} gzip` : '',
  ].filter(Boolean);
  const sizeSuffix = sizeParts.length ? ` (${sizeParts.join(' · ')})` : '';

  const lines = [
    `<!-- Option A: Modular ${component.title} Only${sizeSuffix} -->`,
    formatLinkTag(m.tokensCss, includeIntegrity),
  ];

  const scriptImports = [];
  for (const dep of deps) {
    const depInteractive = !KNOWN_PURE_CSS_DEPS.has(dep);
    const depAssets = m.getComponentAssets(dep, depInteractive);
    lines.push(formatLinkTag(depAssets.css, includeIntegrity));
    if (depInteractive && depAssets.js) {
      scriptImports.push({ fn: toInitFnName(dep), url: pickUrl(depAssets.js, includeIntegrity) });
    }
  }

  lines.push(formatLinkTag(compAssets.css, includeIntegrity));
  if (!isPureCss && compAssets.js) {
    scriptImports.push({ fn: toInitFnName(name), url: pickUrl(compAssets.js, includeIntegrity) });
  }

  if (scriptImports.length === 0) {
    lines.push(`<!-- Pure CSS component: no JavaScript needed -->`);
  } else {
    const coreGzip = formatBytes(m.coreJs?.gzipBytes || 8094);
    lines.push(
      `<!-- Shared core runtime (~${coreGzip} gzip) imported automatically by component JS -->`,
      formatLinkTag(m.coreJs, includeIntegrity, 'modulepreload'),
      `<script type="module">`,
    );
    for (const entry of scriptImports) {
      lines.push(`  import { ${entry.fn} } from '${entry.url}';`);
    }
    for (const entry of scriptImports) {
      lines.push(`  ${entry.fn}();`);
    }
    lines.push(`</script>`);
  }

  lines.push(
    ``,
    `<!-- Option B: Full M3X Bundle Drop-In (all 43 components, auto-init via window.M3X) -->`,
    formatLinkTag(m.fullCss, includeIntegrity),
    formatScriptTag(m.fullJs, { defer: true, includeIntegrity }),
  );

  return lines.join('\n');
}

const MAX_HIGHLIGHT_CHARS = 28000;

const JS_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'as', 'const', 'let', 'var',
  'function', 'return', 'if', 'else', 'for', 'of', 'in', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw',
  'new', 'typeof', 'instanceof', 'await', 'async', 'class', 'extends',
  'true', 'false', 'null', 'undefined', 'void', 'this', 'super',
]);

const CSS_KEYWORDS = new Set([
  'important', 'transparent', 'currentcolor', 'inherit', 'initial', 'unset',
  'revert', 'auto', 'none', 'solid', 'flex', 'grid', 'block', 'inline',
  'inline-flex', 'relative', 'absolute', 'fixed', 'sticky', 'hidden', 'visible',
]);

function isWordStart(ch) {
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;
}

function isWordCont(ch) {
  const c = ch.charCodeAt(0);
  return isWordStart(ch) || (c >= 48 && c <= 57);
}

function isIdentCont(ch) {
  return isWordCont(ch) || ch === '-';
}

function isDigit(ch) {
  const c = ch.charCodeAt(0);
  return c >= 48 && c <= 57;
}

function isSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function pushTok(frag, doc, cls, text) {
  if (!text) return;
  // Coalesce plain & low-contrast punctuation runs into single TextNodes (slashes DOM node count ~60%)
  if (!cls || cls === 'tok-punct') {
    const last = frag.lastChild;
    if (last && last.nodeType === 3) {
      last.appendData(text);
    } else {
      frag.appendChild(doc.createTextNode(text));
    }
    return;
  }
  const span = doc.createElement('span');
  span.className = cls;
  span.textContent = text;
  frag.appendChild(span);
}

function scanQuoted(source, start, quote, allowEscape = true) {
  const len = source.length;
  let i = start + 1;
  while (i < len) {
    const ch = source[i];
    if (allowEscape && ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) {
      return i + 1;
    }
    i++;
  }
  return len;
}

function tokenizeHtml(source, frag, doc) {
  const len = source.length;
  let i = 0;

  while (i < len) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      const next = end === -1 ? len : end + 3;
      pushTok(frag, doc, 'tok-comment', source.slice(i, next));
      i = next;
      continue;
    }

    if (source[i] === '<') {
      const nextChar = source[i + 1] || '';
      if (nextChar === '!' || nextChar === '/' || isWordStart(nextChar)) {
        let j = i + 1;
        if (source[j] === '/' || source[j] === '!') j++;
        pushTok(frag, doc, 'tok-punct', source.slice(i, j));

        const nameStart = j;
        while (j < len && isIdentCont(source[j])) j++;
        if (j > nameStart) {
          pushTok(frag, doc, 'tok-tag', source.slice(nameStart, j));
        }

        while (j < len) {
          const ch = source[j];
          if (ch === '>' || (ch === '/' && source[j + 1] === '>')) {
            const closeEnd = ch === '/' ? j + 2 : j + 1;
            pushTok(frag, doc, 'tok-punct', source.slice(j, closeEnd));
            j = closeEnd;
            break;
          }
          if (isSpace(ch)) {
            let s = j + 1;
            while (s < len && isSpace(source[s])) s++;
            pushTok(frag, doc, '', source.slice(j, s));
            j = s;
            continue;
          }
          if (ch === '"' || ch === "'") {
            const endStr = scanQuoted(source, j, ch, false);
            pushTok(frag, doc, 'tok-string', source.slice(j, endStr));
            j = endStr;
            continue;
          }
          if (ch === '=') {
            pushTok(frag, doc, 'tok-punct', '=');
            j++;
            continue;
          }
          if (isWordStart(ch) || ch === '@' || ch === ':') {
            const attrStart = j;
            j++;
            while (j < len && (isIdentCont(source[j]) || source[j] === ':')) j++;
            pushTok(frag, doc, 'tok-attr', source.slice(attrStart, j));
            continue;
          }
          pushTok(frag, doc, '', ch);
          j++;
        }
        i = j;
        continue;
      }
    }

    const nextLt = source.indexOf('<', i + 1);
    const next = nextLt === -1 ? len : nextLt;
    pushTok(frag, doc, '', source.slice(i, next));
    i = next;
  }
}

function tokenizeCss(source, frag, doc) {
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];

    if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      const next = end === -1 ? len : end + 2;
      pushTok(frag, doc, 'tok-comment', source.slice(i, next));
      i = next;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const next = scanQuoted(source, i, ch, true);
      pushTok(frag, doc, 'tok-string', source.slice(i, next));
      i = next;
      continue;
    }

    if (ch === '@') {
      let j = i + 1;
      while (j < len && isIdentCont(source[j])) j++;
      pushTok(frag, doc, 'tok-keyword', source.slice(i, j));
      i = j;
      continue;
    }

    if (ch === '-' && source[i + 1] === '-') {
      let j = i + 2;
      while (j < len && isIdentCont(source[j])) j++;
      pushTok(frag, doc, 'tok-prop', source.slice(i, j));
      i = j;
      continue;
    }

    if (ch === '#' && i + 1 < len && (isDigit(source[i + 1]) || isWordStart(source[i + 1]))) {
      let j = i + 1;
      while (j < len && isIdentCont(source[j])) j++;
      const token = source.slice(i, j);
      const isHexColor = /^#[0-9a-fA-F]{3,8}$/.test(token);
      pushTok(frag, doc, isHexColor ? 'tok-number' : 'tok-tag', token);
      i = j;
      continue;
    }

    if (isDigit(ch) || (ch === '.' && i + 1 < len && isDigit(source[i + 1]))) {
      let j = i + 1;
      while (j < len && (isDigit(source[j]) || source[j] === '.')) j++;
      while (j < len && (isWordStart(source[j]) || source[j] === '%')) j++;
      pushTok(frag, doc, 'tok-number', source.slice(i, j));
      i = j;
      continue;
    }

    if (isWordStart(ch)) {
      let j = i + 1;
      while (j < len && isIdentCont(source[j])) j++;
      const word = source.slice(i, j);
      let k = j;
      while (k < len && isSpace(source[k])) k++;
      if (source[k] === '(') {
        pushTok(frag, doc, 'tok-fn', word);
      } else if (source[k] === ':') {
        pushTok(frag, doc, 'tok-prop', word);
      } else if (CSS_KEYWORDS.has(word.toLowerCase())) {
        pushTok(frag, doc, 'tok-keyword', word);
      } else {
        pushTok(frag, doc, '', word);
      }
      i = j;
      continue;
    }

    if (ch === '{' || ch === '}' || ch === '(' || ch === ')' || ch === ':' || ch === ';' || ch === ',') {
      pushTok(frag, doc, 'tok-punct', ch);
      i++;
      continue;
    }

    pushTok(frag, doc, '', ch);
    i++;
  }
}

function tokenizeJsOrJson(source, frag, doc, isJson = false) {
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];

    if (!isJson && source.startsWith('//', i)) {
      const nl = source.indexOf('\n', i + 2);
      const next = nl === -1 ? len : nl;
      pushTok(frag, doc, 'tok-comment', source.slice(i, next));
      i = next;
      continue;
    }

    if (!isJson && source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      const next = end === -1 ? len : end + 2;
      pushTok(frag, doc, 'tok-comment', source.slice(i, next));
      i = next;
      continue;
    }

    if (ch === '"' || ch === "'" || (!isJson && ch === '`')) {
      const next = scanQuoted(source, i, ch, true);
      const slice = source.slice(i, next);
      let k = next;
      while (k < len && isSpace(source[k])) k++;
      const cls = isJson && source[k] === ':' ? 'tok-prop' : 'tok-string';
      pushTok(frag, doc, cls, slice);
      i = next;
      continue;
    }

    if (isDigit(ch)) {
      let j = i + 1;
      while (
        j < len &&
        (isDigit(source[j]) || source[j] === '.' || source[j] === 'x' || source[j] === 'X' ||
          (source[j] >= 'a' && source[j] <= 'f') || (source[j] >= 'A' && source[j] <= 'F') ||
          source[j] === '_')
      ) {
        j++;
      }
      pushTok(frag, doc, 'tok-number', source.slice(i, j));
      i = j;
      continue;
    }

    if (isWordStart(ch)) {
      let j = i + 1;
      while (j < len && isWordCont(source[j])) j++;
      const word = source.slice(i, j);
      let k = j;
      while (k < len && (source[k] === ' ' || source[k] === '\t')) k++;

      if (JS_KEYWORDS.has(word)) {
        pushTok(frag, doc, 'tok-keyword', word);
      } else if (source[k] === '(') {
        pushTok(frag, doc, 'tok-fn', word);
      } else {
        pushTok(frag, doc, '', word);
      }
      i = j;
      continue;
    }

    if ('{}()[];,.+-*/=<>!&|?:'.includes(ch)) {
      pushTok(frag, doc, 'tok-punct', ch);
      i++;
      continue;
    }

    pushTok(frag, doc, '', ch);
    i++;
  }
}

function tokenizeBash(source, frag, doc) {
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];

    if (ch === '#') {
      const nl = source.indexOf('\n', i);
      const next = nl === -1 ? len : nl;
      pushTok(frag, doc, 'tok-comment', source.slice(i, next));
      i = next;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const next = scanQuoted(source, i, ch, ch === '"');
      pushTok(frag, doc, 'tok-string', source.slice(i, next));
      i = next;
      continue;
    }

    if (ch === '-' && i + 1 < len && (source[i + 1] === '-' || isWordStart(source[i + 1]))) {
      let j = i + 1;
      while (j < len && (isIdentCont(source[j]) || source[j] === '=')) j++;
      pushTok(frag, doc, 'tok-flag', source.slice(i, j));
      i = j;
      continue;
    }

    if (isWordStart(ch)) {
      let j = i + 1;
      while (j < len && (isIdentCont(source[j]) || source[j] === '/' || source[j] === '.')) j++;
      const word = source.slice(i, j);
      if (word === 'bun' || word === 'node' || word === 'npx' || word === 'm3x' || word === 'init' || word === 'add' || word === 'list' || word === 'diff' || word === 'theme') {
        pushTok(frag, doc, 'tok-keyword', word);
      } else {
        pushTok(frag, doc, '', word);
      }
      i = j;
      continue;
    }

    pushTok(frag, doc, '', ch);
    i++;
  }
}

/**
 * Highlights source code in a single linear O(n) pass into safe DOM nodes.
 * @param {string} source
 * @param {'html' | 'css' | 'js' | 'javascript' | 'bash' | 'cli' | 'json'} lang
 * @param {Document} [doc=document]
 * @returns {DocumentFragment}
 */
export function highlightCode(source, lang = 'html', doc = document) {
  const frag = doc.createDocumentFragment();
  const text = String(source ?? '');
  if (!text) return frag;
  if (text.length > MAX_HIGHLIGHT_CHARS) {
    frag.appendChild(doc.createTextNode(text));
    return frag;
  }

  const normalized = String(lang || 'html').toLowerCase();
  if (normalized === 'html' || normalized === 'xml' || normalized === 'svg') {
    tokenizeHtml(text, frag, doc);
  } else if (normalized === 'css') {
    tokenizeCss(text, frag, doc);
  } else if (normalized === 'js' || normalized === 'javascript') {
    tokenizeJsOrJson(text, frag, doc, false);
  } else if (normalized === 'json') {
    tokenizeJsOrJson(text, frag, doc, true);
  } else if (normalized === 'bash' || normalized === 'cli' || normalized === 'sh') {
    tokenizeBash(text, frag, doc);
  } else {
    frag.appendChild(doc.createTextNode(text));
  }
  return frag;
}

/**
 * Creates a standalone highlighted code block with optional header, copy button, and expand toggle.
 * @param {{ code: string, lang?: string, title?: string, showHeader?: boolean, onCopy?: (label: string) => void, collapsible?: boolean, maxCollapsedLines?: number }} opts
 */
export function createCodeBlock({
  code,
  lang = 'html',
  title = '',
  showHeader = true,
  onCopy = null,
  collapsible = true,
  maxCollapsedLines = 22,
}) {
  const source = String(code ?? '').trimEnd();
  const lines = source ? source.split('\n').length : 0;
  const canCollapse = collapsible && lines > maxCollapsedLines;
  let expanded = !canCollapse;
  let copyTimer = 0;

  const wrapper = el('div', { class: 'docs-code-block' });

  if (showHeader) {
    const copyBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-action-pill m3-state-layer',
        'aria-label': `Copy ${title || lang.toUpperCase()} code`,
      },
      [createIconSvg('copy', { size: 15 }), 'Copy'],
    );

    copyBtn.addEventListener('click', async () => {
      const ok = await copyTextToClipboard(source);
      if (ok) {
        copyBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied');
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          copyTimer = 0;
          copyBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy');
        }, 1600);
        if (typeof onCopy === 'function') {
          onCopy(title || lang.toUpperCase());
        } else {
          showSnackbar({ message: `Copied ${title || lang.toUpperCase()} source to clipboard` });
        }
      }
    });

    const head = el('div', { class: 'docs-code-block__head' }, [
      el('span', { class: 'docs-code-block__meta' }, [
        `${title || lang.toUpperCase()} · ${lines} line${lines === 1 ? '' : 's'}`,
      ]),
      copyBtn,
    ]);
    wrapper.appendChild(head);
  }

  const codeEl = el('code', { class: `language-${lang}` });
  codeEl.appendChild(highlightCode(source, lang, document));

  const pre = el(
    'pre',
    {
      class: canCollapse ? 'docs-code-pre docs-code-pre--collapsed' : 'docs-code-pre',
      tabindex: '0',
    },
    [codeEl],
  );
  wrapper.appendChild(pre);

  if (canCollapse) {
    const expandBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-code-expand-btn m3-state-layer',
        'aria-expanded': 'false',
      },
      [createIconSvg('expand', { size: 15 }), `Expand code (${lines} lines)`],
    );
    expandBtn.addEventListener('click', () => {
      expanded = !expanded;
      pre.classList.toggle('docs-code-pre--collapsed', !expanded);
      pre.classList.toggle('docs-code-pre--expanded', expanded);
      expandBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      expandBtn.replaceChildren(
        createIconSvg(expanded ? 'chevronDown' : 'expand', { size: 15 }),
        expanded ? 'Collapse code' : `Expand code (${lines} lines)`,
      );
    });
    wrapper.appendChild(el('div', { class: 'docs-code-block__footer' }, [expandBtn]));
  }

  wrapper._m3xCleanup = () => {
    if (copyTimer) {
      clearTimeout(copyTimer);
      copyTimer = 0;
    }
  };

  return wrapper;
}

/**
 * Builds a tabbed HTML / CSS / JavaScript / CDN / CLI source viewer for a catalog component.
 * @param {object} component
 */
export function createTabbedCodeViewer(component) {
  const name = component.name;
  const isPureCss = component.code?.js === null || component.interactive === false;
  const depsList = component.registryDependencies?.length
    ? `  # installs deps: ${component.registryDependencies.join(', ')}`
    : '';

  const cliInstallCode = [
    `# Copy ${component.title} source files into your project`,
    `npx m3x add ${name}${depsList}`,
    `bun cli/m3x.mjs add ${name}`,
    ``,
    `# Dry-run preview or diff local edits against upstream`,
    `npx m3x add ${name} --dry-run`,
    `npx m3x diff ${name}`,
  ].join('\n');

  const cliHtmlCode = [
    `<link rel="stylesheet" href="./m3x/tokens/index.css">`,
    `<link rel="stylesheet" href="./m3x/components/${name}/${name}.css">`,
    ...(isPureCss
      ? [`<!-- Pure CSS component: no JavaScript import needed -->`]
      : [
          `<script type="module">`,
          `  import { initAll } from './m3x/core/m3x.js';`,
          `  import './m3x/components/${name}/${name}.js';`,
          `  initAll(document);`,
          `</script>`,
        ]),
  ].join('\n');

  let cdnManifest = FALLBACK_MANIFEST;
  let cdnIncludeSri = false;
  let cdnManifestHydrated = false;

  const tabs = [
    {
      id: 'html',
      label: 'HTML',
      lang: 'html',
      code: component.code?.html || '',
      tag: null,
    },
    {
      id: 'css',
      label: 'CSS',
      lang: 'css',
      code: component.code?.css || '',
      tag: null,
    },
    {
      id: 'js',
      label: 'JavaScript',
      lang: 'js',
      code:
        component.code?.js ||
        `// ${component.title} is Pure CSS (no JavaScript required).\n// Link tokens/index.css and components/${name}/${name}.css.`,
      tag: isPureCss ? 'Pure CSS' : null,
      isZeroJsNotice: isPureCss,
    },
    {
      id: 'cdn',
      label: 'CDN',
      lang: 'html',
      code: buildComponentCdnSnippet(component, cdnManifest, cdnIncludeSri),
      tag: 'CDN',
      isCdnTab: true,
    },
    {
      id: 'cli',
      label: 'CLI',
      lang: 'bash',
      code: cliInstallCode,
      htmlCode: cliHtmlCode,
      isSplitCli: true,
      tag: null,
    },
  ];

  let activeIndex = 0;
  let copyResetTimer = 0;
  let copyExtraResetTimer = 0;
  const subCleanups = [];
  const root = el('div', { class: 'docs-code-tabs' });
  const tabList = el('div', {
    class: 'docs-code-tabs__list',
    role: 'tablist',
    'aria-label': `${component.title} source files`,
  });

  const copyActiveBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer' },
    [createIconSvg('copy', { size: 15 }), 'Copy HTML'],
  );

  const copyExtraBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer', hidden: '' },
    [createIconSvg('copy', { size: 15 }), 'Copy HTML'],
  );

  const lineBadge = el('span', { class: 'docs-code-line-count' });

  const barRight = el('div', { class: 'docs-pill-row' }, [lineBadge, copyActiveBtn, copyExtraBtn]);
  const bar = el('div', { class: 'docs-code-tabs__bar' }, [tabList, barRight]);
  const panelId = `code-panel-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const panelHost = el('div', { id: panelId, role: 'tabpanel', tabindex: '0' });

  const tabButtons = tabs.map((tab, idx) => {
    const tabId = `code-tab-${name}-${tab.id}`;
    const btn = el(
      'button',
      {
        type: 'button',
        id: tabId,
        class: 'docs-code-tab m3-state-layer',
        role: 'tab',
        'aria-selected': idx === 0 ? 'true' : 'false',
        tabindex: idx === 0 ? '0' : '-1',
      },
      [
        tab.label,
        ...(tab.tag ? [el('span', { class: 'docs-code-tab__tag' }, [tab.tag])] : []),
      ],
    );

    btn.addEventListener('click', () => selectTab(idx));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (idx + 1) % tabs.length;
        selectTab(next);
        tabButtons[next].focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        selectTab(prev);
        tabButtons[prev].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectTab(0);
        tabButtons[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        selectTab(tabs.length - 1);
        tabButtons[tabs.length - 1].focus();
      }
    });

    tabList.appendChild(btn);
    return btn;
  });

  const tabPanelCache = new Map();

  function trackBlock(block) {
    if (typeof block?._m3xCleanup === 'function') {
      subCleanups.push(block._m3xCleanup);
    }
    return block;
  }

  function buildCdnPanelBox(tab) {
    tab.code = buildComponentCdnSnippet(component, cdnManifest, cdnIncludeSri);
    const trimmed = tab.code.trimEnd();
    const box = el('div');

    const compAssets = cdnManifest.getComponentAssets(name, !isPureCss);
    const coreGzip = formatBytes(cdnManifest.coreJs?.gzipBytes || 8094);
    const sizeInfo = [
      compAssets.css.gzipBytes ? `CSS ${formatBytes(compAssets.css.gzipBytes)} gzip` : '',
      compAssets.js?.gzipBytes
        ? `JS ${formatBytes(compAssets.js.gzipBytes)} gzip (+ ${coreGzip} core)`
        : '',
    ].filter(Boolean);

    const metaRowChildren = [
      el('span', { class: 'docs-cdn-tab-banner__meta' }, [
        el('strong', {}, ['CDN Module:']),
        sizeInfo.length ? ` ${sizeInfo.join(' · ')}` : ' Direct <link> & <script> drop-in without a build step.',
      ]),
    ];

    const controls = el('div', { class: 'docs-pill-row' });
    if (cdnManifest.hasIntegrity) {
      const sriBtn = el(
        'button',
        {
          type: 'button',
          class: 'docs-action-pill docs-filter-pill m3-state-layer',
          'aria-pressed': cdnIncludeSri ? 'true' : 'false',
          title: 'Toggle SHA-384 Subresource Integrity attributes',
        },
        [cdnIncludeSri ? 'SRI SHA-384: On' : 'Add SRI SHA-384'],
      );
      sriBtn.addEventListener('click', () => {
        cdnIncludeSri = !cdnIncludeSri;
        tabPanelCache.delete(tabs.indexOf(tab));
        selectTab(tabs.indexOf(tab));
      });
      controls.appendChild(sriBtn);
    }

    controls.appendChild(
      el('a', { href: '#cdn', class: 'docs-action-pill m3-state-layer' }, [
        'CDN & AI Hub',
        createIconSvg('external', { size: 14 }),
      ]),
    );
    metaRowChildren.push(controls);

    box.appendChild(el('div', { class: 'docs-cdn-tab-banner' }, metaRowChildren));
    box.appendChild(
      trackBlock(
        createCodeBlock({
          code: trimmed,
          lang: 'html',
          title: 'CDN',
          showHeader: false,
        }),
      ),
    );
    return box;
  }

  function buildSplitCliBox(tab) {
    const box = el('div', { class: 'docs-cli-split' });
    box.appendChild(
      trackBlock(
        createCodeBlock({
          code: tab.code,
          lang: 'bash',
          title: 'Terminal (CLI)',
          showHeader: true,
          collapsible: false,
        }),
      ),
    );
    box.appendChild(
      trackBlock(
        createCodeBlock({
          code: tab.htmlCode,
          lang: 'html',
          title: 'HTML Integration',
          showHeader: true,
          collapsible: false,
        }),
      ),
    );
    return box;
  }

  function selectTab(idx) {
    activeIndex = idx;
    const activeTab = tabs[idx];
    tabButtons.forEach((b, i) => {
      const selected = i === idx;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected && typeof b.scrollIntoView === 'function') {
        try {
          b.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' });
        } catch {
          // ignore in non-browser envs
        }
      }
    });

    panelHost.setAttribute('aria-labelledby', tabButtons[idx].id);

    let cachedContent = tabPanelCache.get(idx);
    if (!cachedContent) {
      if (activeTab.isCdnTab) {
        cachedContent = buildCdnPanelBox(activeTab);
      } else if (activeTab.isSplitCli) {
        cachedContent = buildSplitCliBox(activeTab);
      } else {
        const trimmed = String(activeTab.code || '').trimEnd();
        const box = el('div');
        if (activeTab.isZeroJsNotice) {
          box.appendChild(
            el('div', { class: 'docs-pure-css-banner' }, [
              el('strong', {}, ['Pure CSS:']),
              ` ${component.title} operates with HTML and CSS tokens alone.`,
            ]),
          );
        }
        box.appendChild(
          trackBlock(
            createCodeBlock({
              code: trimmed,
              lang: activeTab.lang,
              title: activeTab.label,
              showHeader: false,
            }),
          ),
        );
        cachedContent = box;
      }
      tabPanelCache.set(idx, cachedContent);
    }

    const trimmed = String(activeTab.code || '').trimEnd();
    const lines = trimmed ? trimmed.split('\n').length : 0;
    const extraLines = activeTab.htmlCode ? String(activeTab.htmlCode).trimEnd().split('\n').length : 0;
    const totalLines = lines + extraLines;
    lineBadge.textContent = `${totalLines} line${totalLines === 1 ? '' : 's'}`;
    if (copyResetTimer) {
      clearTimeout(copyResetTimer);
      copyResetTimer = 0;
    }
    if (copyExtraResetTimer) {
      clearTimeout(copyExtraResetTimer);
      copyExtraResetTimer = 0;
    }
    copyActiveBtn.replaceChildren(createIconSvg('copy', { size: 15 }), `Copy ${activeTab.label}`);
    if (activeTab.htmlCode) {
      copyExtraBtn.hidden = false;
      copyExtraBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy HTML');
    } else {
      copyExtraBtn.hidden = true;
    }
    panelHost.replaceChildren(cachedContent);

    if (activeTab.isCdnTab && !cdnManifestHydrated) {
      cdnManifestHydrated = true;
      loadCdnManifest().then((loadedManifest) => {
        if (!loadedManifest?.loaded || !root.isConnected) return;
        cdnManifest = loadedManifest;
        tabPanelCache.delete(idx);
        if (activeIndex === idx) {
          selectTab(idx);
        }
      });
    }
  }

  copyActiveBtn.addEventListener('click', async () => {
    const activeTab = tabs[activeIndex];
    const ok = await copyTextToClipboard(String(activeTab.code || '').trimEnd());
    if (ok) {
      copyActiveBtn.replaceChildren(createIconSvg('check', { size: 15 }), `Copied ${activeTab.label}`);
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => {
        copyResetTimer = 0;
        const curr = tabs[activeIndex];
        if (copyActiveBtn.isConnected) {
          copyActiveBtn.replaceChildren(createIconSvg('copy', { size: 15 }), `Copy ${curr.label}`);
        }
      }, 1600);
      showSnackbar({
        message: activeTab.isSplitCli
          ? 'Copied CLI commands to clipboard'
          : `Copied ${activeTab.label} source to clipboard`,
      });
    }
  });

  copyExtraBtn.addEventListener('click', async () => {
    const activeTab = tabs[activeIndex];
    if (!activeTab.htmlCode) return;
    const ok = await copyTextToClipboard(String(activeTab.htmlCode).trimEnd());
    if (ok) {
      copyExtraBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied HTML');
      if (copyExtraResetTimer) clearTimeout(copyExtraResetTimer);
      copyExtraResetTimer = setTimeout(() => {
        copyExtraResetTimer = 0;
        if (copyExtraBtn.isConnected) {
          copyExtraBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy HTML');
        }
      }, 1600);
      showSnackbar({ message: 'Copied HTML integration snippet to clipboard' });
    }
  });

  root._m3xCleanup = () => {
    if (copyResetTimer) {
      clearTimeout(copyResetTimer);
      copyResetTimer = 0;
    }
    if (copyExtraResetTimer) {
      clearTimeout(copyExtraResetTimer);
      copyExtraResetTimer = 0;
    }
    for (const fn of subCleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    subCleanups.length = 0;
  };

  selectTab(0);
  root.append(bar, panelHost);
  return root;
}
