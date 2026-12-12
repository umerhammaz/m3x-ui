/**
 * M3X UI Live Interactive Preview Workbench
 * Safely parses trusted catalog demo HTML via <template>, strips active vectors,
 * mounts cloned nodes, initializes M3X components, and supports scoped
 * Light/Dark theme + Full/Tablet/Mobile viewport inspection.
 */

import { el, getInstance, initAllComponents, showSnackbar } from './m3x-bundle.js';

const FORBIDDEN_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);
const BLOCKED_ATTRS = new Set(['srcdoc']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;
const URI_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'srcset']);

/**
 * Deterministic teardown pairs for every stateful/overlay M3X component.
 * Keeps route transitions and preview resets 100% leak-free without MutationObservers.
 */
const TEARDOWN_PAIRS = [
  ['.m3-loading', 'loading-indicator'],
  ['.m3-progress', 'progress-indicator'],
  ['.m3-tabs', 'tabs'],
  ['.m3-carousel', 'carousel'],
  ['.m3-slider', 'slider'],
  ['[data-m3-theme-controller]', 'theme-controller'],
  ['.m3-menu', 'menu'],
  ['[data-m3-menu-trigger], [aria-haspopup="menu"]', 'menu-trigger'],
  ['.m3-popover', 'popover'],
  ['[data-m3-popover-target], [popovertarget]', 'popover-trigger'],
  ['.m3-select, [data-m3-select]', 'select'],
  ['.m3-split-button', 'split-button'],
  ['.m3-fab-menu', 'fab-menu'],
  ['.m3-floating-toolbar', 'floating-toolbar'],
  ['.m3-sheet', 'sheet'],
  ['[data-m3-sheet-open]', 'sheet-open-trigger'],
  ['[data-m3-sheet-close]', 'sheet-close-trigger'],
  ['.m3-dialog', 'dialog'],
  ['.m3-tooltip', 'tooltip'],
  ['[data-m3-tooltip], [data-m3-tooltip-target]', 'tooltip-trigger'],
  ['.m3-search-bar, [data-m3-search-bar]', 'search-bar'],
  ['.m3-app-bar', 'app-bar'],
  ['.m3-breadcrumbs', 'breadcrumbs'],
  ['.m3-navigation-drawer', 'navigation-drawer'],
  ['.m3-navigation-rail', 'navigation-rail'],
  ['.m3-navigation-bar', 'navigation-bar'],
];

/**
 * Cleanly destroys all initialized M3X component instances (and body-portaled shorthand tooltips)
 * inside `root` before tearing down or resetting a view.
 * @param {ParentNode | null} root
 */
export function destroyPreviewInstances(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  // Clean up shorthand [data-m3-tooltip] elements appended directly to document.body
  for (const trigger of root.querySelectorAll('[data-m3-tooltip]')) {
    const tipId = trigger.getAttribute('aria-describedby');
    if (tipId) {
      const tipEl = document.getElementById(tipId);
      if (tipEl && tipEl.classList.contains('m3-tooltip') && tipEl.parentNode === document.body) {
        const tipInst = getInstance(tipEl, 'tooltip');
        try {
          tipInst?.destroy?.();
        } catch {
          // ignore
        }
        tipEl.remove();
      }
    }
  }

  for (const [selector, compName] of TEARDOWN_PAIRS) {
    for (const elNode of root.querySelectorAll(selector)) {
      const inst = getInstance(elNode, compName);
      if (inst && typeof inst.destroy === 'function') {
        try {
          inst.destroy();
        } catch {
          // ignore
        }
      }
    }
  }
}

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
export function mountTrustedDemoHtml(stageEl, demoHtml, { init = true } = {}) {
  const tpl = document.createElement('template');
  // Trusted local catalog.json demo markup parsed in an inert <template> and stripped defensively
  tpl.innerHTML = String(demoHtml ?? '');
  sanitizeSubtree(tpl.content);
  stageEl.replaceChildren(tpl.content.cloneNode(true));
  if (init) {
    initAllComponents(stageEl);
  }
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
      destroyPreviewInstances(entry.stage);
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
      'data-component': component.name || '',
      'data-demo-id': demo.id || '',
    });
    // Defer component init so caller initializes the entire page in a single pass
    mountTrustedDemoHtml(stage, demo.html, { init: false });
    stageEntries.push({ demo, stage });

    const headChildren = [
      el('div', { class: 'docs-demo-card__title-row' }, [
        el('h3', { class: 'docs-demo-card__title' }, [demo.title || 'Live Demo']),
        el('span', { class: 'docs-pill docs-pill--outline docs-demo-card__slug' }, [demo.id]),
      ]),
    ];
    if (demo.description) {
      headChildren.push(el('p', { class: 'docs-demo-card__desc' }, [demo.description]));
    }

    const card = el('section', { class: 'docs-demo-card', 'aria-label': demo.title || component.title }, [
      el('div', { class: 'docs-demo-card__head' }, headChildren),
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

  // Explicit teardown hook invoked by router before replacing view (zero body MutationObserver!)
  root._m3xCleanup = () => {
    document.removeEventListener('m3x:docs-theme-updated', onThemeUpdated);
  };

  syncAllStagesTheme();
  root.append(toolbar, demosStack);
  return root;
}
