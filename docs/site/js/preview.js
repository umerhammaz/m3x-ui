/**
 * M3X UI Live Interactive Preview Workbench
 * Safely parses trusted catalog demo HTML via <template>, strips active vectors,
 * mounts cloned nodes, initializes M3X components, and supports scoped
 * Light/Dark theme, Full/Tablet/Mobile viewports, and per-demo Preview | HTML tabs.
 */

import { destroyAll, el, getInstance, initAllComponents, showSnackbar } from './m3x-shell.js';
import { createCopyButton, createIconSvg, createSegGroup } from './icons.js';
import { createCodeBlock } from './code-viewer.js';

const FORBIDDEN_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);
const BLOCKED_ATTRS = new Set(['srcdoc']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;
const URI_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'srcset']);
const GLASS_ELIGIBLE_COMPONENTS = new Set([
  'app-bar',
  'navigation-bar',
  'navigation-rail',
  'navigation-drawer',
  'floating-toolbar',
  'fab',
  'fab-menu',
  'search-bar',
  'dialog',
  'sheet',
  'menu',
  'popover',
  'tooltip',
  'snackbar',
  'slider',
  'switch',
  'tabs',
  'button-group',
  'split-button',
  'theme-controller',
]);

/**
 * Cleanly destroys all initialized M3X component instances (via WeakRef registry)
 * and any body-portaled shorthand tooltips inside `root` before tearing down or resetting.
 * @param {ParentNode | null} root
 */
export function destroyPreviewInstances(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  for (const trigger of root.querySelectorAll('[data-m3-tooltip]')) {
    const tipId = trigger.getAttribute('aria-describedby');
    if (tipId) {
      const tipEl = document.getElementById(tipId);
      if (tipEl && tipEl.classList.contains('m3-tooltip') && tipEl.parentNode === document.body) {
        try {
          getInstance(tipEl, 'tooltip')?.destroy?.();
        } catch {
          // ignore
        }
        tipEl.remove();
      }
    }
  }

  destroyAll(root);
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
 * @param {{ init?: boolean }} [options]
 */
export function mountTrustedDemoHtml(stageEl, demoHtml, { init = true } = {}) {
  const tpl = document.createElement('template');
  // Trusted local catalog demo markup parsed in an inert <template> and stripped defensively
  tpl.innerHTML = String(demoHtml ?? '');
  sanitizeSubtree(tpl.content);
  stageEl.replaceChildren(tpl.content.cloneNode(true));
  if (init) {
    initAllComponents(stageEl);
  }
}

/**
 * Builds the Live Interactive Preview Workbench for a catalog component.
 * @param {object} component
 */
export function createPreviewWorkbench(component) {
  const demos = Array.isArray(component.demos) ? component.demos : [];
  const isGlassEligible = GLASS_ELIGIBLE_COMPONENTS.has(component.name || '');
  let previewTheme = 'match';
  let previewViewport = 'full';
  let previewMaterial = 'match';

  const stageEntries = [];
  const blockCleanups = [];
  const root = el('div', { class: 'docs-workbench' });

  const themeSeg = createSegGroup(
    'Preview theme',
    [
      { id: 'match', label: 'Match Site' },
      { id: 'light', label: 'Light' },
      { id: 'dark', label: 'Dark' },
    ],
    previewTheme,
    (mode) => {
      previewTheme = mode;
      syncAllStagesTheme();
    },
  );

  const viewportSeg = createSegGroup(
    'Preview viewport width',
    [
      { id: 'full', label: 'Full' },
      { id: 'tablet', label: '768px' },
      { id: 'mobile', label: '375px' },
    ],
    previewViewport,
    (vp) => {
      previewViewport = vp;
      for (const entry of stageEntries) {
        entry.stage.setAttribute('data-viewport', previewViewport);
      }
    },
  );

  const materialControl = isGlassEligible
    ? (() => {
        const seg = createSegGroup(
          'Preview material surface',
          [
            { id: 'match', label: 'Match' },
            { id: 'glass', label: 'Glass' },
            { id: 'solid', label: 'Solid' },
          ],
          previewMaterial,
          (mat) => {
            previewMaterial = mat;
            syncAllStagesMaterial();
          },
        );
        return el('div', { class: 'docs-workbench__mat-control' }, [
          el('span', { class: 'docs-workbench__label', 'aria-hidden': 'true' }, ['Material']),
          seg.root,
        ]);
      })()
    : null;

  const resetBtn = el(
    'button',
    {
      type: 'button',
      class: 'docs-action-pill m3-state-layer',
      title: 'Reset all demos in this preview workbench',
    },
    [createIconSvg('reset', { size: 15 }), 'Reset'],
  );

  resetBtn.addEventListener('click', () => {
    for (const entry of stageEntries) {
      destroyPreviewInstances(entry.stage);
      mountTrustedDemoHtml(entry.stage, entry.demo.html);
    }
    showSnackbar({ message: `Reset ${component.title} interactive demos` });
  });

  const toolbar = el('div', { class: 'docs-workbench__toolbar' }, [
    el('div', { class: 'docs-workbench__controls' }, [
      themeSeg.root,
      viewportSeg.root,
      ...(materialControl ? [materialControl] : []),
    ]),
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
    mountTrustedDemoHtml(stage, demo.html, { init: false });
    stageEntries.push({ demo, stage });

    const codeWrap = el('div', { class: 'docs-demo-code-host', hidden: '' });
    let codeMounted = false;

    const modeSeg = createSegGroup(
      `${demo.title || 'Demo'} view mode`,
      [
        { id: 'preview', label: 'Preview' },
        { id: 'html', label: 'HTML', icon: 'code' },
      ],
      'preview',
      (mode) => {
        const showCode = mode === 'html';
        stage.hidden = showCode;
        codeWrap.hidden = !showCode;
        if (showCode && !codeMounted) {
          codeMounted = true;
          const block = createCodeBlock({
            code: demo.html || '',
            lang: 'html',
            title: 'HTML',
            showHeader: false,
            collapsible: true,
            maxCollapsedLines: 20,
          });
          if (typeof block._m3xCleanup === 'function') {
            blockCleanups.push(block._m3xCleanup);
          }
          codeWrap.replaceChildren(block);
        }
      },
      { className: 'docs-seg-group docs-demo-card__mode' },
    );

    const copyDemoBtn = createCopyButton({
      getText: () => String(demo.html || '').trimEnd(),
      label: 'Copy',
      copiedLabel: 'Copied',
      iconSize: 14,
      className: 'docs-action-pill docs-demo-card__copy m3-state-layer',
      ariaLabel: `Copy HTML for ${demo.title || 'demo'}`,
      snackbarMessage: `Copied ${demo.title || 'demo'} HTML`,
    });
    blockCleanups.push(copyDemoBtn._m3xCleanup);

    const card = el('section', { class: 'docs-demo-card', 'aria-label': demo.title || component.title }, [
      el('div', { class: 'docs-demo-card__head' }, [
        el('div', { class: 'docs-demo-card__meta' }, [
          el('h3', { class: 'docs-demo-card__title' }, [demo.title || 'Live Demo']),
          ...(demo.description ? [el('p', { class: 'docs-demo-card__desc' }, [demo.description])] : []),
        ]),
        el('div', { class: 'docs-demo-card__actions' }, [copyDemoBtn, modeSeg.root]),
      ]),
      el('div', { class: 'docs-demo-card__surface' }, [stage, codeWrap]),
    ]);

    demosStack.appendChild(card);
  }

  function syncAllStagesMaterial() {
    if (!isGlassEligible) return;
    for (const entry of stageEntries) {
      if (previewMaterial === 'match') {
        entry.stage.removeAttribute('data-m3-material');
      } else {
        entry.stage.setAttribute('data-m3-material', previewMaterial);
      }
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

  root._m3xCleanup = () => {
    document.removeEventListener('m3x:docs-theme-updated', onThemeUpdated);
    for (const fn of blockCleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    blockCleanups.length = 0;
  };

  syncAllStagesTheme();
  syncAllStagesMaterial();
  root.append(toolbar, demosStack);
  return root;
}
