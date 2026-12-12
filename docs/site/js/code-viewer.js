/**
 * M3X UI Source Code Viewer & ReDoS-Proof Syntax Highlighter
 * Single-pass O(n) character scanner emitting pure DOM nodes (zero innerHTML).
 */

import { el, showSnackbar } from './m3x-bundle.js';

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
 * Copies text safely to clipboard with fallback for restricted contexts.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextToClipboard(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;inset-block-start:-9999px;opacity:0;';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function buildCopyIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  );
  svg.appendChild(path);
  return svg;
}

/**
 * Creates a standalone highlighted code block with header and Copy button.
 * @param {{ code: string, lang?: string, title?: string, showHeader?: boolean, onCopy?: (label: string) => void }} opts
 */
export function createCodeBlock({
  code,
  lang = 'html',
  title = '',
  showHeader = true,
  onCopy = null,
}) {
  const source = String(code ?? '').trimEnd();
  const lines = source ? source.split('\n').length : 0;

  const wrapper = el('div', { class: 'docs-code-block' });

  if (showHeader) {
    const copyBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-action-pill m3-state-layer',
        'aria-label': `Copy ${title || lang.toUpperCase()} code`,
      },
      [buildCopyIcon(), 'Copy'],
    );

    copyBtn.addEventListener('click', async () => {
      const ok = await copyTextToClipboard(source);
      if (ok) {
        if (typeof onCopy === 'function') {
          onCopy(title || lang.toUpperCase());
        } else {
          showSnackbar({ message: `Copied ${title || lang.toUpperCase()} source to clipboard` });
        }
      }
    });

    const head = el('div', { class: 'docs-code-block__head' }, [
      el('span', {}, [`${title || lang.toUpperCase()} · ${lines} line${lines === 1 ? '' : 's'}`]),
      copyBtn,
    ]);
    wrapper.appendChild(head);
  }

  const codeEl = el('code', { class: `language-${lang}` });
  codeEl.appendChild(highlightCode(source, lang, document));

  const pre = el('pre', { class: 'docs-code-pre', tabindex: '0' }, [codeEl]);
  wrapper.appendChild(pre);
  return wrapper;
}

/**
 * Builds a tabbed HTML / CSS / JavaScript / CLI source viewer for a catalog component.
 * @param {object} component
 */
export function createTabbedCodeViewer(component) {
  const name = component.name;
  const isPureCss = component.code?.js === null || component.interactive === false;
  const depsList = component.registryDependencies?.length
    ? ` # automatically installs: ${component.registryDependencies.join(', ')}`
    : '';

  const cliSnippet = [
    `# Install ${component.title} source files directly into your project`,
    `bun cli/m3x.mjs add ${name}${depsList}`,
    ``,
    `# Preview file writes without touching disk`,
    `bun cli/m3x.mjs add ${name} --dry-run`,
    ``,
    `# Compare your customized local copy against upstream`,
    `bun cli/m3x.mjs diff ${name}`,
    ``,
    `<!-- Include in plain HTML5 page -->`,
    `<link rel="stylesheet" href="./m3x/tokens/index.css">`,
    `<link rel="stylesheet" href="./m3x/components/${name}/${name}.css">`,
    ...(isPureCss
      ? [`<!-- Pure CSS component: zero JavaScript import needed -->`]
      : [
          `<script type="module">`,
          `  import { initAll } from './m3x/core/m3x.js';`,
          `  import './m3x/components/${name}/${name}.js';`,
          `  initAll(document);`,
          `</script>`,
        ]),
  ].join('\n');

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
      code: component.code?.js || `// ${component.title} is a Pure CSS component — zero JS required!\n// Just link tokens/index.css and components/${name}/${name}.css.`,
      tag: isPureCss ? 'Pure CSS' : null,
      isZeroJsNotice: isPureCss,
    },
    {
      id: 'cli',
      label: 'CLI',
      lang: 'bash',
      code: cliSnippet,
      tag: null,
    },
  ];

  let activeIndex = 0;
  const root = el('div', { class: 'docs-code-tabs' });
  const tabList = el('div', {
    class: 'docs-code-tabs__list',
    role: 'tablist',
    'aria-label': `${component.title} source files`,
  });

  const copyActiveBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer' },
    [buildCopyIcon(), 'Copy HTML'],
  );

  const lineBadge = el('span', { class: 'docs-pill docs-pill--outline' });

  const barRight = el('div', { class: 'docs-pill-row' }, [lineBadge, copyActiveBtn]);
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
        'aria-controls': panelId,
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

  function selectTab(idx) {
    activeIndex = idx;
    const activeTab = tabs[idx];
    tabButtons.forEach((b, i) => {
      const selected = i === idx;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.setAttribute('tabindex', selected ? '0' : '-1');
    });

    panelHost.setAttribute('aria-labelledby', tabButtons[idx].id);
    const trimmed = String(activeTab.code || '').trimEnd();
    const lines = trimmed ? trimmed.split('\n').length : 0;
    lineBadge.textContent = `${lines} line${lines === 1 ? '' : 's'}`;
    copyActiveBtn.replaceChildren(buildCopyIcon(), `Copy ${activeTab.label}`);

    let cachedContent = tabPanelCache.get(idx);
    if (!cachedContent) {
      const box = el('div');
      if (activeTab.isZeroJsNotice) {
        box.appendChild(
          el('div', { class: 'docs-pure-css-banner' }, [
            el('strong', {}, ['Pure CSS — zero JS required:']),
            ` ${component.title} operates cleanly with HTML5 + CSS3 tokens alone.`,
          ]),
        );
      }
      box.appendChild(
        createCodeBlock({
          code: trimmed,
          lang: activeTab.lang,
          title: activeTab.label,
          showHeader: false,
        }),
      );
      cachedContent = box;
      tabPanelCache.set(idx, cachedContent);
    }

    panelHost.replaceChildren(cachedContent);
  }

  copyActiveBtn.addEventListener('click', async () => {
    const activeTab = tabs[activeIndex];
    const ok = await copyTextToClipboard(String(activeTab.code || '').trimEnd());
    if (ok) {
      showSnackbar({ message: `Copied ${activeTab.label} source to clipboard` });
    }
  });

  selectTab(0);
  root.append(bar, panelHost);
  return root;
}
