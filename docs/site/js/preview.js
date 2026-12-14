/**
 * M3X UI Live Interactive Preview Workbench
 * Safely parses trusted catalog demo HTML via <template>, strips active vectors,
 * mounts cloned nodes, initializes M3X components, and supports scoped
 * Light/Dark theme, Full/Tablet/Mobile viewports, and per-demo Preview | HTML tabs.
 */

import { destroyAll, el, getInstance, initAllComponents, showSnackbar } from './m3x-shell.js';
import { copyTextToClipboard, createIconSvg } from './icons.js';
import { createCodeBlock } from './code-viewer.js';

const FORBIDDEN_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);
const BLOCKED_ATTRS = new Set(['srcdoc']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;
const URI_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'srcset']);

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
  let previewTheme = 'match'; // 'match' | 'light' | 'dark'
  let previewViewport = 'full'; // 'full' | 'tablet' | 'mobile'

  const stageEntries = [];
  const blockCleanups = [];
  const root = el('div', { class: 'docs-workbench' });

  // Workbench toolbar (Theme · Viewport · Reset)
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
    { id: 'tablet', label: '768px' },
    { id: 'mobile', label: '375px' },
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

    const codeWrap = el('div', { class: 'docs-demo-code-host', hidden: '' });
    let codeMounted = false;
    let activeMode = 'preview';

    const previewTabBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': 'true',
      },
      ['Preview'],
    );
    const htmlTabBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': 'false',
      },
      [createIconSvg('code', { size: 14 }), 'HTML'],
    );

    function setDemoMode(mode) {
      activeMode = mode;
      const showCode = activeMode === 'html';
      previewTabBtn.setAttribute('aria-pressed', showCode ? 'false' : 'true');
      htmlTabBtn.setAttribute('aria-pressed', showCode ? 'true' : 'false');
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
    }

    previewTabBtn.addEventListener('click', () => setDemoMode('preview'));
    htmlTabBtn.addEventListener('click', () => setDemoMode('html'));

    let copyTimer = 0;
    const copyDemoBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-action-pill docs-demo-card__copy m3-state-layer',
        'aria-label': `Copy HTML for ${demo.title || 'demo'}`,
      },
      [createIconSvg('copy', { size: 14 }), 'Copy'],
    );
    copyDemoBtn.addEventListener('click', async () => {
      const htmlText = String(demo.html || '').trimEnd();
      if (await copyTextToClipboard(htmlText)) {
        copyDemoBtn.replaceChildren(createIconSvg('check', { size: 14 }), 'Copied');
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          copyTimer = 0;
          if (copyDemoBtn.isConnected) {
            copyDemoBtn.replaceChildren(createIconSvg('copy', { size: 14 }), 'Copy');
          }
        }, 1500);
        showSnackbar({ message: `Copied ${demo.title || 'demo'} HTML` });
      }
    });
    blockCleanups.push(() => {
      if (copyTimer) {
        clearTimeout(copyTimer);
        copyTimer = 0;
      }
    });

    const modeSwitch = el(
      'div',
      { class: 'docs-seg-group docs-demo-card__mode', role: 'group', 'aria-label': `${demo.title || 'Demo'} view mode` },
      [previewTabBtn, htmlTabBtn],
    );

    const cardActions = el('div', { class: 'docs-demo-card__actions' }, [copyDemoBtn, modeSwitch]);

    const titleBlock = el('div', { class: 'docs-demo-card__meta' }, [
      el('h3', { class: 'docs-demo-card__title' }, [demo.title || 'Live Demo']),
      ...(demo.description ? [el('p', { class: 'docs-demo-card__desc' }, [demo.description])] : []),
    ]);

    const card = el('section', { class: 'docs-demo-card', 'aria-label': demo.title || component.title }, [
      el('div', { class: 'docs-demo-card__head' }, [titleBlock, cardActions]),
      el('div', { class: 'docs-demo-card__surface' }, [stage, codeWrap]),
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
  root.append(toolbar, demosStack);
  return root;
}
