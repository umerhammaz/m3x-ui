/**
 * M3X UI Live Interactive Preview Workbench
 * Safely parses trusted catalog demo HTML via <template>, strips active vectors,
 * mounts cloned nodes, initializes M3X components, and supports scoped
 * Light/Dark theme + Full/Tablet/Mobile viewport inspection.
 */

import { el, initAllComponents, showSnackbar } from './m3x-all.js';

const FORBIDDEN_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);
const BLOCKED_ATTRS = new Set(['srcdoc']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;
const URI_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'srcset']);

function isUnsafeUri(raw) {
  const normalized = String(raw || '').replace(/[\u0000-\u0020]+/g, '');
  return UNSAFE_URI_RE.test(normalized);
}

function sanitizeSubtree(root) {
  const toRemove = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (FORBIDDEN_TAGS.has(node.tagName.toUpperCase())) {
      toRemove.push(node);
    } else {
      for (const attr of Array.from(node.attributes)) {
        const lower = attr.name.toLowerCase();
        if (lower.startsWith('on') || BLOCKED_ATTRS.has(lower)) {
          node.removeAttribute(attr.name);
        } else if (URI_ATTRS.has(lower) && isUnsafeUri(attr.value)) {
          node.removeAttribute(attr.name);
        }
      }
    }
    node = walker.nextNode();
  }
  for (const elNode of toRemove) {
    elNode.remove();
  }
}

/**
 * Safely mounts trusted catalog demo HTML into a preview stage via <template>
 * and initializes all M3X interactive components inside that stage.
 *
 * @param {HTMLElement} stageEl
 * @param {string} demoHtml
 */
export function mountTrustedDemoHtml(stageEl, demoHtml) {
  const tpl = document.createElement('template');
  // Trusted local catalog.json demo markup parsed in an inert <template> and stripped defensively
  tpl.innerHTML = String(demoHtml ?? '');
  sanitizeSubtree(tpl.content);
  stageEl.replaceChildren(tpl.content.cloneNode(true));
  initAllComponents(stageEl);
}

function createResetIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  );
  svg.appendChild(path);
  return svg;
}

/**
 * Builds the Live Interactive Preview Workbench for a catalog component.
 * @param {object} component
 */
export function createPreviewWorkbench(component) {
  const demos = Array.isArray(component.demos) ? component.demos : [];
  let previewTheme = 'match'; // 'match' | 'light' | 'dark'
  let previewViewport = 'full'; // 'full' | 'tablet' | 'mobile'

  const stageEntries = [];
  const root = el('div', { class: 'docs-workbench' });

  // Toolbar
  const themeGroup = el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Preview theme' });
  const themeModes = [
    { id: 'match', label: 'Match Site' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ];

  const themeBtns = themeModes.map((mode) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': mode.id === previewTheme ? 'true' : 'false',
      },
      [mode.label],
    );
    btn.addEventListener('click', () => {
      previewTheme = mode.id;
      syncToolbar();
      syncAllStagesTheme();
    });
    themeGroup.appendChild(btn);
    return { id: mode.id, btn };
  });

  const viewportGroup = el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Preview viewport width' });
  const viewportModes = [
    { id: 'full', label: 'Full' },
    { id: 'tablet', label: 'Tablet 768px' },
    { id: 'mobile', label: 'Mobile 375px' },
  ];

  const viewportBtns = viewportModes.map((vp) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': vp.id === previewViewport ? 'true' : 'false',
      },
      [vp.label],
    );
    btn.addEventListener('click', () => {
      previewViewport = vp.id;
      syncToolbar();
      for (const entry of stageEntries) {
        entry.stage.setAttribute('data-viewport', previewViewport);
      }
    });
    viewportGroup.appendChild(btn);
    return { id: vp.id, btn };
  });

  const resetBtn = el(
    'button',
    {
      type: 'button',
      class: 'docs-action-pill m3-state-layer',
      title: 'Reset all demos in this preview workbench',
    },
    [createResetIcon(), 'Reset Demo'],
  );

  resetBtn.addEventListener('click', () => {
    for (const entry of stageEntries) {
      mountTrustedDemoHtml(entry.stage, entry.demo.html);
    }
    showSnackbar({ message: `Reset ${component.title} interactive demos` });
  });

  const toolbar = el('div', { class: 'docs-workbench__toolbar' }, [
    el('div', { class: 'docs-workbench__controls' }, [themeGroup, viewportGroup]),
    resetBtn,
  ]);

  const demosStack = el('div', { class: 'docs-demos-stack' });

  for (const demo of demos) {
    const stage = el('div', {
      class: 'docs-preview-stage',
      'data-viewport': previewViewport,
    });
    mountTrustedDemoHtml(stage, demo.html);
    stageEntries.push({ demo, stage });

    const card = el('section', { class: 'docs-demo-card', 'aria-label': demo.title || component.title }, [
      el('div', { class: 'docs-demo-card__head' }, [
        el('div', {}, [
          el('h3', { class: 'docs-demo-card__title' }, [demo.title || 'Live Demo']),
          ...(demo.description
            ? [el('p', { class: 'docs-demo-card__desc' }, [demo.description])]
            : []),
        ]),
        el('span', { class: 'docs-pill docs-pill--outline' }, [demo.id]),
      ]),
      el('div', { class: 'docs-preview-frame' }, [stage]),
    ]);

    demosStack.appendChild(card);
  }

  function syncToolbar() {
    for (const item of themeBtns) {
      item.btn.setAttribute('aria-pressed', item.id === previewTheme ? 'true' : 'false');
    }
    for (const item of viewportBtns) {
      item.btn.setAttribute('aria-pressed', item.id === previewViewport ? 'true' : 'false');
    }
  }

  function syncAllStagesTheme() {
    const siteScheme = document.documentElement.getAttribute('data-m3-scheme') || 'baseline';
    for (const entry of stageEntries) {
      if (previewTheme === 'match') {
        entry.stage.removeAttribute('data-m3-theme');
        entry.stage.removeAttribute('data-m3-scheme');
        entry.stage.style.removeProperty('color-scheme');
      } else {
        entry.stage.setAttribute('data-m3-theme', previewTheme);
        entry.stage.setAttribute('data-m3-scheme', siteScheme);
        entry.stage.style.colorScheme = previewTheme;
      }
    }
  }

  const onThemeUpdated = () => syncAllStagesTheme();
  document.addEventListener('m3x:docs-theme-updated', onThemeUpdated);

  // Clean up listener automatically once workbench is removed from DOM on route change
  const observer = new MutationObserver(() => {
    if (!root.isConnected) {
      document.removeEventListener('m3x:docs-theme-updated', onThemeUpdated);
      observer.disconnect();
    }
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  syncAllStagesTheme();
  root.append(toolbar, demosStack);
  return root;
}
