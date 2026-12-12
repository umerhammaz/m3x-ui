/**
 * M3X UI Documentation Playground Application
 * Zero-dependency vanilla ES6+ router, command palette, theme/motion controller,
 * responsive mobile navigation drawer, and catalog documentation renderer.
 */

import {
  createShapeSvg,
  el,
  getInstance,
  initAllComponents,
  initTheme,
  normalizeHex,
  showSnackbar,
} from './m3x-bundle.js';
import { copyTextToClipboard, createCodeBlock, createTabbedCodeViewer } from './code-viewer.js';
import { createPreviewWorkbench } from './preview.js';
import { renderTokenStudio } from './token-studio.js';

const GETTING_STARTED_ITEMS = [
  { id: 'overview', route: 'overview', label: 'Overview', keywords: 'home hero intro quickstart' },
  { id: 'installation', route: 'installation', label: 'Installation & CLI', keywords: 'cli init add diff theme m3x.json html setup' },
  { id: 'architecture', route: 'architecture', label: 'Architecture & Philosophy', keywords: 'light dom layer shadcn material-web springs' },
  { id: 'tokens', route: 'tokens', label: 'Design Tokens & Theme Studio', keywords: 'color oklch contrast typography shape spring elevation' },
];

function buildCopySvg() {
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

function createCliCopyBar(commandText) {
  const copyBtn = el(
    'button',
    {
      type: 'button',
      class: 'docs-action-pill m3-state-layer',
      'aria-label': `Copy command: ${commandText}`,
    },
    [buildCopySvg(), 'Copy'],
  );

  copyBtn.addEventListener('click', async () => {
    if (await copyTextToClipboard(commandText)) {
      showSnackbar({ message: `Copied: ${commandText}` });
    }
  });

  return el('div', { class: 'docs-cli-bar' }, [
    el('code', {}, [commandText]),
    copyBtn,
  ]);
}

function parseHashRoute() {
  const raw = (window.location.hash || '').replace(/^#\/?/, '').trim();
  if (!raw || raw === 'overview') return { view: 'overview' };
  if (raw === 'installation' || raw === 'install' || raw === 'cli') return { view: 'installation' };
  if (raw === 'architecture' || raw === 'philosophy') return { view: 'architecture' };
  if (raw === 'tokens' || raw === 'studio' || raw === 'token-studio') return { view: 'tokens' };
  if (raw.startsWith('component/')) {
    const name = raw.slice('component/'.length).trim();
    if (name) return { view: 'component', name };
  }
  return { view: 'overview' };
}

async function main() {
  const themeApi = initTheme({ storageKey: 'm3x-docs-theme' });

  // DOM References
  const viewHost = document.getElementById('docs-view');
  const sidebarNav = document.getElementById('sidebar-nav');
  const sidebarFilter = document.getElementById('sidebar-filter');
  const mobileDrawerEl = document.getElementById('mobile-nav-drawer');
  const mobileDrawerNav = document.getElementById('mobile-drawer-nav');

  const schemeSelect = document.getElementById('scheme-select');
  const topbarSeedInput = document.getElementById('topbar-seed-input');
  const motionToggleBtn = document.getElementById('motion-toggle-btn');
  const motionToggleLabel = document.getElementById('motion-toggle-label');
  const themeBtns = Array.from(document.querySelectorAll('[data-docs-theme]'));
  const topNavLinks = Array.from(document.querySelectorAll('[data-nav-route]'));

  const cmdDialog = document.getElementById('cmd-dialog');
  const cmdOpenBtn = document.getElementById('cmd-open-btn');
  const cmdCloseBtn = document.getElementById('cmd-close-btn');
  const cmdInput = document.getElementById('cmd-input');
  const cmdResults = document.getElementById('cmd-results');

  initAllComponents(document);

  let catalog = null;
  let componentByName = new Map();
  let componentDetailCache = new Map();
  let orderedComponents = [];
  let sidebarFilterQuery = '';
  let cmdActiveIndex = 0;
  let cmdItems = [];
  let routeRenderToken = 0;

  // Suspend CSS transitions for 1 frame during theme/scheme flips so toggles finish in <16ms
  function withInstantThemeSwap(fn) {
    const html = document.documentElement;
    html.classList.add('docs-theme-switching');
    try {
      fn();
    } finally {
      // Force style commit before removing guard on next animation frame
      void html.offsetHeight;
      requestAnimationFrame(() => {
        html.classList.remove('docs-theme-switching');
      });
    }
  }

  // Deterministic teardown of previous view's workbench listeners and active component loops
  const TEARDOWN_SELECTORS = [
    ['.m3-loading', 'loading-indicator'],
    ['.m3-progress', 'progress-indicator'],
    ['.m3-tabs', 'tabs'],
    ['.m3-carousel', 'carousel'],
    ['.m3-slider', 'slider'],
    ['[data-m3-theme-controller]', 'theme-controller'],
  ];

  function cleanupViewHost() {
    if (!viewHost) return;
    for (const node of viewHost.querySelectorAll('*')) {
      if (typeof node._m3xCleanup === 'function') {
        try {
          node._m3xCleanup();
        } catch {
          // ignore
        }
      }
    }
    for (const [selector, compName] of TEARDOWN_SELECTORS) {
      for (const elNode of viewHost.querySelectorAll(selector)) {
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

  function mountView(node) {
    cleanupViewHost();
    viewHost.replaceChildren(node);
  }

  function syncTopbarControls() {
    const st = themeApi.getState();

    if (schemeSelect) {
      schemeSelect.value = st.scheme;
    }
    if (topbarSeedInput) {
      const hex = normalizeHex(st.seedColor) || '#6750A4';
      topbarSeedInput.value = hex;
      topbarSeedInput.hidden = st.scheme !== 'custom';
    }
    if (motionToggleBtn && motionToggleLabel) {
      const isExpr = st.motion !== 'standard';
      motionToggleBtn.setAttribute('aria-pressed', isExpr ? 'true' : 'false');
      motionToggleLabel.textContent = isExpr ? 'Expressive' : 'Standard';
    }
    for (const btn of themeBtns) {
      const targetMode = btn.getAttribute('data-docs-theme');
      btn.setAttribute('aria-pressed', targetMode === st.mode ? 'true' : 'false');
    }

    document.dispatchEvent(new CustomEvent('m3x:docs-theme-updated', { detail: st }));
  }

  // Wire Top App Bar Theme, Scheme & Motion controls
  schemeSelect?.addEventListener('change', () => {
    const val = schemeSelect.value;
    withInstantThemeSwap(() => {
      if (val === 'custom') {
        const seed = normalizeHex(themeApi.getState().seedColor) || normalizeHex(topbarSeedInput?.value) || '#006874';
        themeApi.applySeedColor(seed);
      } else {
        themeApi.setScheme(val);
      }
      syncTopbarControls();
    });
  });

  topbarSeedInput?.addEventListener('input', () => {
    const hex = normalizeHex(topbarSeedInput.value);
    if (hex) {
      withInstantThemeSwap(() => {
        themeApi.applySeedColor(hex);
        syncTopbarControls();
      });
    }
  });

  motionToggleBtn?.addEventListener('click', () => {
    const current = themeApi.getState().motion;
    themeApi.setMotion(current === 'expressive' ? 'standard' : 'expressive');
    syncTopbarControls();
    showSnackbar({
      message: `Motion physics switched to ${themeApi.getState().motion === 'expressive' ? 'Expressive (overshoot springs)' : 'Standard'}`,
    });
  });

  for (const btn of themeBtns) {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-docs-theme');
      withInstantThemeSwap(() => {
        themeApi.setTheme(mode);
        syncTopbarControls();
      });
    });
  }

  // Wire Mobile Navigation Drawer close + route navigation
  if (mobileDrawerEl) {
    mobileDrawerEl.addEventListener('m3:navigation-drawer-change', (event) => {
      const val = event.detail?.value;
      if (val) {
        window.location.hash = val.startsWith('#') ? val : `#${val}`;
      }
      const inst = getInstance(mobileDrawerEl, 'navigation-drawer');
      inst?.close();
    });
  }

  function currentRouteKey() {
    const route = parseHashRoute();
    if (route.view === 'component') return `component/${route.name}`;
    return route.view;
  }

  function renderNavTree(targetEl, { isMobileDrawer = false, filterText = '' } = {}) {
    if (!targetEl || !catalog) return;
    const q = filterText.trim().toLowerCase();
    const activeKey = currentRouteKey();

    targetEl.replaceChildren();

    // Getting Started section
    const gsLinks = GETTING_STARTED_ITEMS.filter((item) => {
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.keywords.includes(q);
    });

    if (gsLinks.length > 0) {
      const gsList = el('ul', { class: isMobileDrawer ? 'm3-navigation-drawer__list' : 'docs-nav-list' });
      for (const item of gsLinks) {
        const isActive = activeKey === item.route;
        const link = el(
          'a',
          {
            href: `#${item.route}`,
            'data-value': item.route,
            class: `${isMobileDrawer ? 'm3-navigation-drawer__item m3-state-layer' : 'docs-nav-link'}${isActive ? ' is-active' : ''}`,
            ...(isActive ? { 'aria-current': 'page' } : {}),
          },
          [item.label],
        );
        gsList.appendChild(el('li', {}, [link]));
      }

      targetEl.appendChild(
        el('div', { class: isMobileDrawer ? 'm3-navigation-drawer__section' : 'docs-nav-section' }, [
          el('p', { class: isMobileDrawer ? 'm3-navigation-drawer__section-header' : 'docs-nav-heading' }, ['Getting Started']),
          gsList,
        ]),
      );
    }

    // All 9 Component Categories
    let totalMatched = 0;
    for (const cat of catalog.categorySummary) {
      const matchedNames = cat.components.filter((compName) => {
        if (!q) return true;
        const comp = componentByName.get(compName);
        if (!comp) return false;
        return (
          comp.name.toLowerCase().includes(q) ||
          comp.title.toLowerCase().includes(q) ||
          cat.name.toLowerCase().includes(q)
        );
      });

      if (matchedNames.length === 0) continue;
      totalMatched += matchedNames.length;

      const list = el('ul', { class: isMobileDrawer ? 'm3-navigation-drawer__list' : 'docs-nav-list' });
      for (const compName of matchedNames) {
        const comp = componentByName.get(compName);
        const routeVal = `component/${compName}`;
        const isActive = activeKey === routeVal;
        const linkChildren = [
          el('span', {}, [comp?.title || compName]),
          ...(!comp?.interactive ? [el('span', { class: 'docs-nav-tag' }, ['CSS'])] : []),
        ];
        const link = el(
          'a',
          {
            href: `#${routeVal}`,
            'data-value': routeVal,
            class: `${isMobileDrawer ? 'm3-navigation-drawer__item m3-state-layer' : 'docs-nav-link'}${isActive ? ' is-active' : ''}`,
            ...(isActive ? { 'aria-current': 'page' } : {}),
          },
          linkChildren,
        );
        list.appendChild(el('li', {}, [link]));
      }

      if (isMobileDrawer) {
        targetEl.appendChild(
          el('div', { class: 'm3-navigation-drawer__section' }, [
            el('h2', { class: 'm3-navigation-drawer__section-header' }, [`${cat.name} (${cat.count})`]),
            list,
          ]),
        );
      } else {
        const details = el('details', { class: 'docs-nav-group', open: '' }, [
          el('summary', { class: 'docs-nav-group__summary' }, [
            el('span', {}, [cat.name]),
            el('span', { class: 'docs-nav-group__meta' }, [
              el('span', { class: 'docs-nav-count' }, [String(cat.count)]),
            ]),
          ]),
          list,
        ]);
        targetEl.appendChild(details);
      }
    }

    if (q && gsLinks.length === 0 && totalMatched === 0) {
      targetEl.appendChild(
        el('p', { class: 'm3-body-small', style: 'padding:12px;color:var(--md-sys-color-on-surface-variant);' }, [
          `No components match "${filterText}".`,
        ]),
      );
    }
  }

  function syncNavHighlights() {
    const route = parseHashRoute();
    const activeKey = currentRouteKey();

    for (const link of topNavLinks) {
      const target = link.getAttribute('data-nav-route');
      const active =
        target === route.view ||
        (target === 'overview' && route.view === 'architecture');
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }

    for (const container of [sidebarNav, mobileDrawerNav]) {
      if (!container) continue;
      for (const link of container.querySelectorAll('[data-value]')) {
        const isActive = link.getAttribute('data-value') === activeKey;
        link.classList.toggle('is-active', isActive);
        if (isActive) {
          link.setAttribute('aria-current', 'page');
        } else {
          link.removeAttribute('aria-current');
        }
      }
    }
  }

  sidebarFilter?.addEventListener('input', () => {
    sidebarFilterQuery = sidebarFilter.value;
    renderNavTree(sidebarNav, { isMobileDrawer: false, filterText: sidebarFilterQuery });
  });

  // =========================================================================
  // Command Palette (Ctrl+K / /)
  // =========================================================================
  function getCommandMatches(query) {
    const q = query.trim().toLowerCase();
    const results = [];

    for (const gs of GETTING_STARTED_ITEMS) {
      if (!q || gs.label.toLowerCase().includes(q) || gs.keywords.includes(q)) {
        results.push({
          type: 'Docs',
          title: gs.label,
          subtitle: `#${gs.route}`,
          route: `#${gs.route}`,
          badge: 'Guide',
        });
      }
    }

    for (const comp of orderedComponents) {
      const hay = `${comp.name} ${comp.title} ${comp.category} ${comp.description}`.toLowerCase();
      if (!q || hay.includes(q)) {
        results.push({
          type: comp.category,
          title: comp.title,
          subtitle: comp.description,
          route: `#component/${comp.name}`,
          badge: comp.interactive ? 'ES6 Interactive' : 'Pure CSS',
        });
      }
    }

    return results.slice(0, 28);
  }

  function renderCommandResults() {
    if (!cmdResults || !cmdInput) return;
    cmdItems = getCommandMatches(cmdInput.value);
    if (cmdActiveIndex >= cmdItems.length) cmdActiveIndex = 0;

    cmdResults.replaceChildren();
    if (cmdItems.length === 0) {
      cmdInput.setAttribute('aria-expanded', 'false');
      cmdInput.removeAttribute('aria-activedescendant');
      cmdResults.appendChild(
        el('li', { class: 'docs-cmd__empty' }, [`No results found for "${cmdInput.value}".`]),
      );
      return;
    }
    cmdInput.setAttribute('aria-expanded', cmdDialog?.open ? 'true' : 'false');

    cmdItems.forEach((item, idx) => {
      const optionId = `cmd-opt-${idx}`;
      const selected = idx === cmdActiveIndex;
      const li = el(
        'li',
        {
          id: optionId,
          class: 'docs-cmd__item',
          role: 'option',
          'aria-selected': selected ? 'true' : 'false',
        },
        [
          el('div', { style: 'min-inline-size:0;flex:1 1 auto;' }, [
            el('div', { class: 'docs-cmd__item-title' }, [item.title]),
            el('div', { class: 'docs-cmd__item-sub', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' }, [
              `${item.type} · ${item.subtitle}`,
            ]),
          ]),
          el('span', { class: 'docs-pill docs-pill--outline' }, [item.badge]),
        ],
      );

      li.addEventListener('mouseenter', () => updateCommandSelection(idx));
      li.addEventListener('click', () => navigateFromCommand(idx));
      cmdResults.appendChild(li);
    });

    const activeOpt = cmdResults.children[cmdActiveIndex];
    if (activeOpt?.id) {
      cmdInput.setAttribute('aria-activedescendant', activeOpt.id);
    }
  }

  function updateCommandSelection(nextIndex) {
    if (cmdItems.length === 0) return;
    cmdActiveIndex = Math.max(0, Math.min(cmdItems.length - 1, nextIndex));
    const rows = Array.from(cmdResults.querySelectorAll('.docs-cmd__item'));
    rows.forEach((row, i) => {
      const active = i === cmdActiveIndex;
      row.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        cmdInput.setAttribute('aria-activedescendant', row.id);
        row.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function closeCommandPalette() {
    cmdInput?.setAttribute('aria-expanded', 'false');
    const inst = getInstance(cmdDialog, 'dialog');
    if (inst) inst.close('');
    else if (cmdDialog?.open) cmdDialog.close();
  }

  function navigateFromCommand(index) {
    const picked = cmdItems[index];
    if (!picked) return;
    closeCommandPalette();
    window.location.hash = picked.route;
  }

  function openCommandPalette(invoker = null) {
    if (!cmdDialog) return;
    cmdActiveIndex = 0;
    if (cmdInput) cmdInput.value = '';
    renderCommandResults();
    const inst = getInstance(cmdDialog, 'dialog');
    if (inst) {
      inst.open(invoker);
    } else if (!cmdDialog.open) {
      cmdDialog.showModal();
    }
    cmdInput?.setAttribute('aria-expanded', cmdItems.length > 0 ? 'true' : 'false');
    requestAnimationFrame(() => cmdInput?.focus());
  }

  cmdOpenBtn?.addEventListener('click', () => openCommandPalette(cmdOpenBtn));
  cmdCloseBtn?.addEventListener('click', closeCommandPalette);
  cmdDialog?.addEventListener('close', () => {
    cmdInput?.setAttribute('aria-expanded', 'false');
  });
  cmdInput?.addEventListener('input', () => {
    cmdActiveIndex = 0;
    renderCommandResults();
  });

  cmdInput?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateCommandSelection((cmdActiveIndex + 1) % Math.max(1, cmdItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateCommandSelection((cmdActiveIndex - 1 + Math.max(1, cmdItems.length)) % Math.max(1, cmdItems.length));
    } else if (e.key === 'Home') {
      e.preventDefault();
      updateCommandSelection(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      updateCommandSelection(cmdItems.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      navigateFromCommand(cmdActiveIndex);
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdDialog?.open) closeCommandPalette();
      else openCommandPalette(document.activeElement);
      return;
    }

    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const target = e.target;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isTyping && !cmdDialog?.open) {
        e.preventDefault();
        openCommandPalette(document.activeElement);
      }
    }
  });

  // =========================================================================
  // Page Renderers
  // =========================================================================
  function renderOverviewView() {
    const s = catalog.stats;
    const root = el('div');

    // Mini interactive showcase inside the Hero
    const svgNs = 'http://www.w3.org/2000/svg';
    const heroLoaderSvg = document.createElementNS(svgNs, 'svg');
    heroLoaderSvg.setAttribute('class', 'm3-loading__svg');
    heroLoaderSvg.setAttribute('viewBox', '0 0 48 48');
    heroLoaderSvg.setAttribute('aria-hidden', 'true');
    const heroLoaderPath = document.createElementNS(svgNs, 'path');
    heroLoaderPath.setAttribute('class', 'm3-loading__shape');
    heroLoaderPath.setAttribute(
      'd',
      'M 42.5 24.0 C 42.5 25.3 36.7 26.1 36.1 27.9 C 35.5 29.7 39.7 33.8 39.0 34.9 C 38.2 35.9 33.0 33.2 31.5 34.3 C 29.9 35.4 31.0 41.2 29.7 41.6 C 28.5 42.0 25.9 36.7 24.0 36.7 C 22.1 36.7 19.5 42.0 18.3 41.6 C 17.0 41.2 18.1 35.4 16.5 34.3 C 15.0 33.2 9.8 35.9 9.0 34.9 C 8.3 33.8 12.5 29.7 11.9 27.9 C 11.3 26.1 5.5 25.3 5.5 24.0 C 5.5 22.7 11.3 21.9 11.9 20.1 C 12.5 18.3 8.3 14.2 9.0 13.1 C 9.8 12.1 15.0 14.8 16.5 13.7 C 18.1 12.6 17.0 6.8 18.3 6.4 C 19.5 6.0 22.1 11.3 24.0 11.3 C 25.9 11.3 28.5 6.0 29.7 6.4 C 31.0 6.8 29.9 12.6 31.5 13.7 C 33.0 14.8 38.2 12.1 39.0 13.1 C 39.7 14.2 35.5 18.3 36.1 20.1 C 36.7 21.9 42.5 22.7 42.5 24.0 Z',
    );
    heroLoaderSvg.appendChild(heroLoaderPath);

    const heroWaveSvg = document.createElementNS(svgNs, 'svg');
    heroWaveSvg.setAttribute('class', 'm3-progress__wave-svg');
    heroWaveSvg.setAttribute('viewBox', '0 0 1600 12');
    heroWaveSvg.setAttribute('width', '1600');
    heroWaveSvg.setAttribute('height', '12');
    const heroWavePath = document.createElementNS(svgNs, 'path');
    heroWavePath.setAttribute('class', 'm3-progress__wave-path');
    heroWaveSvg.appendChild(heroWavePath);

    const showcase = el('div', { class: 'docs-hero__showcase' }, [
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:12px;' }, [
        el('div', { style: 'display:flex;align-items:center;gap:10px;min-inline-size:0;' }, [
          el('span', { style: 'display:inline-flex;inline-size:36px;block-size:36px;flex-shrink:0;' }, [
            createShapeSvg('soft-burst', { size: 36, fill: 'var(--md-sys-color-primary)' }),
          ]),
          el('div', {}, [
            el('div', { class: 'm3-title-small-emphasized' }, ['Live M3 Expressive Kit']),
            el('div', { class: 'm3-body-small', style: 'color:var(--md-sys-color-on-surface-variant);' }, ['Pure Light-DOM + CSS linear() springs']),
          ]),
        ]),
        el('div', { class: 'm3-loading m3-loading--contained', role: 'progressbar', 'aria-label': 'Sample expressive loading indicator' }, [
          heroLoaderSvg,
        ]),
      ]),
      el('div', { class: 'm3-button-group', role: 'radiogroup', 'aria-label': 'Preview density', 'data-selection': 'single' }, [
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'true', 'data-value': 'expressive' }, ['Expressive']),
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'false', 'data-value': 'compact' }, ['Balanced']),
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'false', 'data-value': 'dense' }, ['Dense']),
      ]),
      el('div', { class: 'm3-progress m3-progress--wavy', role: 'progressbar', 'aria-label': 'Spec fidelity', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '78' }, [
        el('div', { class: 'm3-progress__linear', 'aria-hidden': 'true' }, [
          el('div', { class: 'm3-progress__active' }, [heroWaveSvg]),
          el('div', { class: 'm3-progress__active-secondary' }),
          el('div', { class: 'm3-progress__track' }, [el('span', { class: 'm3-progress__stop' })]),
        ]),
      ]),
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:12px;' }, [
        el('span', { class: 'm3-body-medium' }, ['Copy-paste ownership · Zero npm lock-in']),
        el('div', { class: 'm3-switch', 'data-m3-switch': '' }, [
          el('span', { class: 'm3-switch__control' }, [
            el('input', { class: 'm3-switch__input', type: 'checkbox', role: 'switch', id: 'hero-demo-switch', checked: true, 'aria-checked': 'true', 'aria-label': 'Enable expressive mode' }),
            el('span', { class: 'm3-switch__track', 'aria-hidden': 'true' }, [
              el('span', { class: 'm3-switch__thumb-anchor' }, [
                el('span', { class: 'm3-switch__halo' }),
                el('span', { class: 'm3-switch__thumb' }),
              ]),
            ]),
          ]),
        ]),
      ]),
    ]);

    const hero = el('section', { class: 'docs-hero' }, [
      el('div', { class: 'docs-hero__grid' }, [
        el('div', {}, [
          el('span', { class: 'docs-pill docs-pill--primary' }, ['Material 3 Expressive · 100% Vanilla Web']),
          el('h1', { id: 'docs-main-heading', class: 'docs-hero__title', tabindex: '-1' }, [
            'Own every Material 3 Expressive component.',
          ]),
          el('p', { class: 'docs-hero__desc' }, [
            'A shadcn/ui-inspired copy-and-paste component ecosystem built strictly with semantic Light-DOM HTML5, layered CSS3 tokens, analytical linear() spring physics, and pure ES6+ modules. Zero frameworks, zero build step.',
          ]),
          el('div', { class: 'docs-hero__actions', style: 'margin-block-end: 16px;' }, [
            el('a', { href: '#component/button', class: 'm3-button m3-button--filled', style: 'text-decoration:none;' }, [
              el('span', { class: 'm3-button__label' }, ['Browse 43 Components']),
            ]),
            el('a', { href: '#tokens', class: 'm3-button m3-button--tonal', style: 'text-decoration:none;' }, [
              el('span', { class: 'm3-button__label' }, ['Open Token Studio']),
            ]),
            el('a', { href: '../../examples/starter-app/index.html', class: 'm3-button m3-button--outlined', style: 'text-decoration:none;' }, [
              el('span', { class: 'm3-button__label' }, ['Launch Starter App']),
            ]),
          ]),
          createCliCopyBar('bun cli/m3x.mjs init'),
        ]),
        showcase,
      ]),
    ]);

    const statsGrid = el('section', { class: 'docs-stats-grid', 'aria-label': 'Catalog metrics' }, [
      el('div', { class: 'docs-stat-card' }, [
        el('div', { class: 'docs-stat-card__value' }, [String(s.totalComponents)]),
        el('div', { class: 'docs-stat-card__label' }, [`Components (${s.interactiveCount} JS · ${s.pureCssCount} Pure CSS)`]),
      ]),
      el('div', { class: 'docs-stat-card' }, [
        el('div', { class: 'docs-stat-card__value' }, [String(s.totalCategories)]),
        el('div', { class: 'docs-stat-card__label' }, ['Official M3 Categories']),
      ]),
      el('div', { class: 'docs-stat-card' }, [
        el('div', { class: 'docs-stat-card__value' }, [String(s.totalDemos)]),
        el('div', { class: 'docs-stat-card__label' }, ['Live Interactive Demos']),
      ]),
      el('div', { class: 'docs-stat-card' }, [
        el('div', { class: 'docs-stat-card__value' }, [String(s.uniqueTokensReferenced)]),
        el('div', { class: 'docs-stat-card__label' }, [`Referenced Tokens · ${s.tokenFilesCount} Layers`]),
      ]),
    ]);

    const catGrid = el('div', { class: 'docs-category-grid' });
    for (const cat of catalog.categorySummary) {
      const links = el('div', { class: 'docs-cat-card__links' });
      for (const compName of cat.components) {
        const comp = componentByName.get(compName);
        links.appendChild(
          el('a', { href: `#component/${compName}`, class: 'docs-comp-chip' }, [comp?.title || compName]),
        );
      }
      catGrid.appendChild(
        el('article', { class: 'docs-cat-card' }, [
          el('div', { class: 'docs-cat-card__head' }, [
            el('h3', { class: 'docs-cat-card__title' }, [cat.name]),
            el('span', { class: 'docs-pill docs-pill--primary' }, [String(cat.count)]),
          ]),
          links,
        ]),
      );
    }

    root.append(
      hero,
      statsGrid,
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['Complete Component Catalog']),
        el('p', { class: 'docs-section__subtitle' }, ['Every component across all 9 categories is clickable below, inspectable in Light/Dark mode, and ready to copy or install via CLI.']),
        catGrid,
      ]),
    );

    mountView(root);
    initAllComponents(viewHost);
  }

  function renderInstallationView() {
    const htmlExample = `<!doctype html>
<html lang="en" data-m3-theme="light" data-m3-motion="expressive">
<head>
  <meta charset="utf-8">
  <meta name="color-scheme" content="light dark">
  <link rel="stylesheet" href="./m3x/tokens/index.css">
  <link rel="stylesheet" href="./m3x/components/button/button.css">
  <link rel="stylesheet" href="./m3x/components/dialog/dialog.css">
</head>
<body>
  <button type="button" class="m3-button m3-button--filled" data-m3-dialog-open="#welcome">
    <span class="m3-button__label">Open Dialog</span>
  </button>

  <dialog id="welcome" class="m3-dialog" closedby="any" aria-labelledby="welcome-title">
    <div class="m3-dialog__header"><h1 id="welcome-title" class="m3-dialog__title">Hello M3X!</h1></div>
    <div class="m3-dialog__content"><p>Zero frameworks. Pure Light-DOM HTML + CSS + ES6.</p></div>
    <div class="m3-dialog__actions">
      <button type="button" class="m3-dialog__action m3-dialog__action--filled" data-m3-dialog-close>Done</button>
    </div>
  </dialog>

  <script type="module">
    import { initAll } from './m3x/core/m3x.js';
    import './m3x/components/button/button.js';
    import './m3x/components/dialog/dialog.js';
    initAll(document);
  </script>
</body>
</html>`;

    const cliCommands = `# 1. Initialize m3x.json + copy tokens & core utilities
bun cli/m3x.mjs init --dir ./m3x

# 2. List all 43 components grouped across 9 categories
bun cli/m3x.mjs list

# 3. Add components (auto-resolves registryDependencies like fab & ripple)
bun cli/m3x.mjs add button split-button fab-menu dialog slider tabs

# 4. Preview changes safely without writing files
bun cli/m3x.mjs add sheet --dry-run

# 5. Diff your customized local files against upstream registry
bun cli/m3x.mjs diff button

# 6. Generate an accessible OKLCH colors.css from any brand hex seed
bun cli/m3x.mjs theme "#006874" --dir ./m3x`;

    const m3xJsonExample = `{
  "$schema": "./registry/m3x.schema.json",
  "name": "m3x-ui-project",
  "registry": "./registry",
  "output": {
    "tokensDir": "./m3x/tokens",
    "coreDir": "./m3x/core",
    "componentsDir": "./m3x/components"
  },
  "theme": {
    "mode": "light",
    "scheme": "baseline",
    "seedColor": "#6750A4",
    "motion": "expressive"
  }
}`;

    const root = el('div', {}, [
      el('header', { class: 'docs-page-header' }, [
        el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Installation & CLI']),
        el('p', { class: 'docs-page-lead' }, [
          'Install only the components you need directly into your codebase using the zero-dependency CLI (bun cli/m3x.mjs or node cli/m3x.mjs), or copy-paste HTML/CSS/JS directly from any component page.',
        ]),
      ]),
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['1. CLI Workflow (shadcn/ui Style Ownership)']),
        createCodeBlock({ code: cliCommands, lang: 'bash', title: 'M3X CLI Commands' }),
      ]),
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['2. Project Configuration (m3x.json)']),
        createCodeBlock({ code: m3xJsonExample, lang: 'json', title: 'm3x.json' }),
      ]),
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['3. Plain HTML5 Consumer Page']),
        createCodeBlock({ code: htmlExample, lang: 'html', title: 'index.html' }),
      ]),
      el('section', { class: 'docs-section' }, [
        el('div', { class: 'docs-info-card', style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;' }, [
          el('div', {}, [
            el('h3', {}, ['Explore the Real Standalone Starter App']),
            el('p', { style: 'margin:0;font-size:14px;color:var(--md-sys-color-on-surface-variant);' }, [
              'examples/starter-app/ was built cleanly using m3x init + m3x add and consumes only its own local ./m3x/ source files.',
            ]),
          ]),
          el('a', { href: '../../examples/starter-app/index.html', class: 'm3-button m3-button--filled', style: 'text-decoration:none;' }, [
            el('span', { class: 'm3-button__label' }, ['Open Starter App Demo']),
          ]),
        ]),
      ]),
    ]);

    mountView(root);
  }

  function renderArchitectureView() {
    const root = el('div', {}, [
      el('header', { class: 'docs-page-header' }, [
        el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Architecture & Philosophy']),
        el('p', { class: 'docs-page-lead' }, [
          'Why M3X UI chooses Semantic Light-DOM HTML5 + CSS @layer + analytical linear() springs instead of Shadow DOM packages or framework lock-in.',
        ]),
      ]),
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['Ecosystem Comparison']),
        el('div', { class: 'docs-table-wrap' }, [
          el('table', { class: 'docs-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { scope: 'col' }, ['Capability']),
                el('th', { scope: 'col' }, ['M3X UI (This Library)']),
                el('th', { scope: 'col' }, ['Official @material/web']),
                el('th', { scope: 'col' }, ['Typical npm UI Kit']),
              ]),
            ]),
            el('tbody', {}, [
              el('tr', {}, [
                el('td', {}, [el('strong', {}, ['Status & Spec'])]),
                el('td', {}, ['Active open-source Material 3 Expressive community kit']),
                el('td', {}, ['Maintenance mode; does not ship Material 3 Expressive']),
                el('td', {}, ['Often tied to React/Vue/Tailwind build chains']),
              ]),
              el('tr', {}, [
                el('td', {}, [el('strong', {}, ['Distribution'])]),
                el('td', {}, ['shadcn/ui-style source ownership via CLI or copy-paste']),
                el('td', {}, ['Compiled Lit packages in node_modules']),
                el('td', {}, ['Opaque bundled packages in node_modules']),
              ]),
              el('tr', {}, [
                el('td', {}, [el('strong', {}, ['DOM & Cascade'])]),
                el('td', {}, ['Light-DOM + @layer m3.tokens, m3.base, m3.components, m3.utilities']),
                el('td', {}, ['Shadow DOM encapsulation (blocks external CSS utilities & form ergonomics)']),
                el('td', {}, ['Often runtime CSS-in-JS or utility-class heavy']),
              ]),
              el('tr', {}, [
                el('td', {}, [el('strong', {}, ['Spring Physics'])]),
                el('td', {}, ['Precomputed ODE CSS linear() curves + lightweight JS gesture springs']),
                el('td', {}, ['Legacy cubic-bezier transitions']),
                el('td', {}, ['Heavy JS animation libraries']),
              ]),
            ]),
          ]),
        ]),
      ]),
      el('section', { class: 'docs-section' }, [
        el('h2', { class: 'docs-section__title' }, ['Core Architectural Pillars']),
        el('div', { class: 'docs-info-grid' }, [
          el('article', { class: 'docs-info-card' }, [
            el('h3', {}, ['Cascade Layer Predictability']),
            el('ul', {}, [
              el('li', {}, ['Declared order: @layer m3.tokens, m3.base, m3.components, m3.utilities.']),
              el('li', {}, ['Your own unlayered app styles always win cleanly without !important hacks.']),
              el('li', {}, ['Zero global * resets inside token or component stylesheets.']),
            ]),
          ]),
          el('article', { class: 'docs-info-card' }, [
            el('h3', {}, ['Idempotent Vanilla Lifecycle']),
            el('ul', {}, [
              el('li', {}, ['WeakMap instance tracking makes repeated initAll() calls safe.']),
              el('li', {}, ['AbortController-backed createScope() removes all listeners on destroy().']),
              el('li', {}, ['Native <dialog>, <details>, popover, and aria-live announcements built in.']),
            ]),
          ]),
          el('article', { class: 'docs-info-card' }, [
            el('h3', {}, ['Zero-Dependency OKLCH & ODE Math']),
            el('ul', {}, [
              el('li', {}, ['Pure sRGB <-> OKLab <-> OKLCH theme generator guaranteeing >= 4.5:1 WCAG AA contrast.']),
              el('li', {}, ['Closed-form harmonic oscillator solver precomputes 33–41 stop CSS linear() springs.']),
              el('li', {}, ['Automatic prefers-reduced-motion: reduce & forced-colors: active compliance.']),
            ]),
          ]),
        ]),
      ]),
    ]);

    mountView(root);
  }

  function renderTokensView() {
    cleanupViewHost();
    renderTokenStudio(viewHost, {
      themeApi,
      onThemeSync: () => withInstantThemeSwap(syncTopbarControls),
    });
  }

  async function loadComponentDetail(name) {
    if (componentDetailCache.has(name)) {
      return componentDetailCache.get(name);
    }
    const summary = componentByName.get(name);
    if (summary && summary.code && Array.isArray(summary.demos)) {
      componentDetailCache.set(name, summary);
      return summary;
    }
    if (!/^[a-z0-9-]+$/.test(name)) return null;
    try {
      const res = await fetch(`./data/components/${name}.json`);
      if (res.ok) {
        const detail = await res.json();
        componentDetailCache.set(name, detail);
        return detail;
      }
    } catch {
      // fallback below
    }
    // Fallback to monolithic catalog.json if per-component file is unavailable
    try {
      const fullRes = await fetch('./data/catalog.json');
      if (fullRes.ok) {
        const fullCat = await fullRes.json();
        for (const c of fullCat.components || []) {
          componentDetailCache.set(c.name, c);
        }
        return componentDetailCache.get(name) || null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  async function renderComponentView(name, token) {
    const comp = await loadComponentDetail(name);
    if (token !== routeRenderToken) return;
    if (!comp) {
      mountView(
        el('div', { class: 'docs-studio-card' }, [
          el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Component Not Found']),
          el('p', { class: 'docs-page-lead', style: 'margin-block:12px;' }, [
            `No component named "${name}" exists in catalog.json.`,
          ]),
          el('a', { href: '#overview', class: 'm3-button m3-button--filled', style: 'text-decoration:none;' }, [
            el('span', { class: 'm3-button__label' }, ['Return to Overview']),
          ]),
        ]),
      );
      return;
    }

    const root = el('article', { class: 'docs-component-page' });

    // Breadcrumbs
    root.appendChild(
      el('nav', { class: 'docs-breadcrumbs', 'aria-label': 'Breadcrumb' }, [
        el('a', { href: '#overview' }, ['Docs']),
        el('span', { 'aria-hidden': 'true' }, ['/']),
        el('span', {}, [comp.category]),
        el('span', { 'aria-hidden': 'true' }, ['/']),
        el('strong', {}, [comp.title]),
      ]),
    );

    // Header
    const cliCmd = `bun cli/m3x.mjs add ${comp.name}`;
    const header = el('header', { class: 'docs-page-header' }, [
      el('div', { class: 'docs-page-header__top' }, [
        el('div', { style: 'flex:1 1 360px;' }, [
          el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, [comp.title]),
          el('p', { class: 'docs-page-lead', style: 'margin-block-start:8px;' }, [comp.description]),
        ]),
        el('div', { class: 'docs-pill-row' }, [
          el('span', { class: 'docs-pill docs-pill--primary' }, [comp.category]),
          el('span', { class: comp.interactive ? 'docs-pill docs-pill--tertiary' : 'docs-pill' }, [
            comp.interactive ? 'ES6 Interactive' : 'Pure CSS',
          ]),
          el('span', { class: 'docs-pill docs-pill--outline' }, [
            `${comp.demos?.length || 0} Demo${comp.demos?.length === 1 ? '' : 's'}`,
          ]),
        ]),
      ]),
      createCliCopyBar(cliCmd),
    ]);

    if (comp.expressiveFeatures?.length) {
      const featList = el('ul', { class: 'docs-feature-list' });
      for (const feat of comp.expressiveFeatures) {
        featList.appendChild(el('li', {}, [el('span', { class: 'docs-feature-dot', 'aria-hidden': 'true' }), el('span', {}, [feat])]));
      }
      header.appendChild(featList);
    }

    root.appendChild(header);

    // 1. Live Interactive Preview Workbench
    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-preview-heading' }, [
        el('h2', { id: 'comp-preview-heading', class: 'docs-section__title' }, ['Live Preview Workbench']),
        createPreviewWorkbench(comp),
      ]),
    );

    // 2. Source Code Viewer
    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-code-heading' }, [
        el('h2', { id: 'comp-code-heading', class: 'docs-section__title' }, ['Source Code & CLI']),
        createTabbedCodeViewer(comp),
      ]),
    );

    // 3. Variants & States
    const variants = Array.isArray(comp.variants) ? comp.variants : [];
    const states = Array.isArray(comp.states) ? comp.states : [];

    if (variants.length > 0 || states.length > 0) {
      const varSection = el('section', { class: 'docs-section', 'aria-labelledby': 'comp-variants-heading' }, [
        el('h2', { id: 'comp-variants-heading', class: 'docs-section__title' }, ['Variants & Interaction States']),
      ]);

      if (variants.length > 0) {
        const tbody = el('tbody');
        for (const v of variants) {
          const selBtn = el('button', { type: 'button', class: 'docs-selector-btn', title: 'Click to copy selector' }, [
            v.selector,
          ]);
          selBtn.addEventListener('click', async () => {
            if (await copyTextToClipboard(v.selector)) {
              showSnackbar({ message: `Copied selector: ${v.selector}` });
            }
          });

          tbody.appendChild(
            el('tr', {}, [
              el('td', {}, [el('span', { class: 'docs-pill docs-pill--outline' }, [v.group || 'variant'])]),
              el('td', {}, [el('strong', {}, [v.label || v.name])]),
              el('td', {}, [selBtn]),
              el('td', {}, [v.description || '—']),
            ]),
          );
        }

        varSection.appendChild(
          el('div', { class: 'docs-table-wrap', style: 'margin-block-end: 14px;' }, [
            el('table', { class: 'docs-table' }, [
              el('thead', {}, [
                el('tr', {}, [
                  el('th', { scope: 'col' }, ['Group']),
                  el('th', { scope: 'col' }, ['Name']),
                  el('th', { scope: 'col' }, ['Selector / Class']),
                  el('th', { scope: 'col' }, ['Description']),
                ]),
              ]),
              tbody,
            ]),
          ]),
        );
      }

      if (states.length > 0) {
        const stateRow = el('div', { class: 'docs-pill-row' }, [
          el('span', { class: 'm3-label-large', style: 'margin-inline-end:4px;' }, ['Supported States:']),
          ...states.map((st) => el('span', { class: 'docs-pill' }, [st])),
        ]);
        varSection.appendChild(stateRow);
      }

      root.appendChild(varSection);
    }

    // 4. Accessibility & Keyboard + Dependencies
    const a11y = comp.accessibility || {};
    const a11yCards = el('div', { class: 'docs-info-grid' });

    const roleText = a11y.role || (Array.isArray(a11y.roles) ? a11y.roles.join(', ') : 'Semantic HTML5');
    const a11yBullets = [
      el('li', {}, [el('strong', {}, ['Role: ']), roleText]),
      ...(a11y.keyboard || []).map((k) => el('li', {}, [el('strong', {}, ['Keyboard: ']), k])),
      ...(a11y.aria || []).map((a) => el('li', {}, [el('strong', {}, ['ARIA: ']), a])),
      ...(a11y.notes || []).map((n) => el('li', {}, [n])),
      ...(a11y.reducedMotion ? [el('li', {}, [el('strong', {}, ['Reduced Motion: ']), a11y.reducedMotion])] : []),
    ];

    a11yCards.appendChild(
      el('div', { class: 'docs-info-card' }, [
        el('h3', {}, ['Accessibility & Keyboard']),
        el('ul', {}, a11yBullets),
      ]),
    );

    const regDeps = comp.registryDependencies || [];
    const coreDeps = comp.coreDependencies || [];
    const depChildren = [];

    if (regDeps.length > 0) {
      depChildren.push(
        el('div', { style: 'margin-block-end:10px;' }, [
          el('div', { class: 'm3-label-medium', style: 'margin-block-end:6px;' }, ['Registry Dependencies (auto-installed via CLI):']),
          el('div', { class: 'docs-pill-row' }, regDeps.map((dep) => {
            const depComp = componentByName.get(dep);
            return el('a', { href: `#component/${dep}`, class: 'docs-comp-chip' }, [depComp?.title || dep]);
          })),
        ]),
      );
    } else {
      depChildren.push(
        el('p', { class: 'm3-body-small', style: 'margin:0 0 10px;color:var(--md-sys-color-on-surface-variant);' }, [
          'No component dependencies — completely standalone.',
        ]),
      );
    }

    depChildren.push(
      el('div', {}, [
        el('div', { class: 'm3-label-medium', style: 'margin-block-end:6px;' }, ['Core Helpers Required:']),
        el('div', { class: 'docs-pill-row' }, coreDeps.length
          ? coreDeps.map((cd) => el('span', { class: 'docs-pill docs-pill--outline' }, [cd]))
          : [el('span', { class: 'docs-pill docs-pill--outline' }, ['None (CSS only)'])]),
      ]),
    );

    a11yCards.appendChild(
      el('div', { class: 'docs-info-card' }, [
        el('h3', {}, ['Composition & Dependencies']),
        ...depChildren,
      ]),
    );

    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-a11y-heading' }, [
        el('h2', { id: 'comp-a11y-heading', class: 'docs-section__title' }, ['Accessibility & Dependencies']),
        a11yCards,
      ]),
    );

    // 5. Design Tokens Referenced
    const tokens = Array.isArray(comp.tokens) ? comp.tokens : [];
    if (tokens.length > 0) {
      const tokenCloud = el('div', { class: 'docs-token-cloud' });
      for (const tok of tokens) {
        const ref = `var(${tok})`;
        const chip = el('button', { type: 'button', class: 'docs-selector-btn', title: `Copy ${ref}` }, [tok]);
        chip.addEventListener('click', async () => {
          if (await copyTextToClipboard(ref)) {
            showSnackbar({ message: `Copied ${ref}` });
          }
        });
        tokenCloud.appendChild(chip);
      }

      root.appendChild(
        el('section', { class: 'docs-section', 'aria-labelledby': 'comp-tokens-heading' }, [
          el('h2', { id: 'comp-tokens-heading', class: 'docs-section__title' }, [`Design Tokens (${tokens.length})`]),
          el('p', { class: 'docs-section__subtitle' }, ['Click any CSS custom property below to copy its var(...) reference.']),
          tokenCloud,
        ]),
      );
    }

    // 6. Prev / Next Component Navigation
    const idx = orderedComponents.findIndex((c) => c.name === comp.name);
    const prevComp = idx > 0 ? orderedComponents[idx - 1] : null;
    const nextComp = idx >= 0 && idx < orderedComponents.length - 1 ? orderedComponents[idx + 1] : null;

    const pager = el('nav', { class: 'docs-pager', 'aria-label': 'Component pagination' }, [
      prevComp
        ? el('a', { href: `#component/${prevComp.name}`, class: 'docs-pager__link' }, [
            el('span', { class: 'docs-pager__dir' }, ['Previous']),
            el('span', { class: 'docs-pager__title' }, [prevComp.title]),
          ])
        : el('span'),
      nextComp
        ? el('a', { href: `#component/${nextComp.name}`, class: 'docs-pager__link', style: 'text-align:end;align-items:flex-end;' }, [
            el('span', { class: 'docs-pager__dir' }, ['Next']),
            el('span', { class: 'docs-pager__title' }, [nextComp.title]),
          ])
        : el('span'),
    ]);

    root.appendChild(pager);
    mountView(root);
    // Single batched initialization pass across all mounted demos (5x fewer DOM queries!)
    initAllComponents(viewHost);
  }

  async function renderCurrentRoute({ scrollTop = true } = {}) {
    if (!catalog) return;
    const token = ++routeRenderToken;
    const route = parseHashRoute();

    if (route.view === 'overview') {
      renderOverviewView();
      document.title = 'M3X UI — Material 3 Expressive Vanilla Components & Token Studio';
    } else if (route.view === 'installation') {
      renderInstallationView();
      document.title = 'Installation & CLI — M3X UI';
    } else if (route.view === 'architecture') {
      renderArchitectureView();
      document.title = 'Architecture & Philosophy — M3X UI';
    } else if (route.view === 'tokens') {
      renderTokensView();
      document.title = 'Design Tokens & Theme Studio — M3X UI';
    } else if (route.view === 'component') {
      const compSummary = componentByName.get(route.name);
      document.title = compSummary ? `${compSummary.title} — M3X UI` : 'Component — M3X UI';
      await renderComponentView(route.name, token);
      if (token !== routeRenderToken) return;
    }

    syncNavHighlights();
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  window.addEventListener('hashchange', () => {
    void renderCurrentRoute({ scrollTop: true });
  });

  // Load lightweight catalog-index.json (~30 KB) first for instant boot; fallback to full catalog.json
  try {
    let response = await fetch('./data/catalog-index.json');
    if (!response.ok) {
      response = await fetch('./data/catalog.json');
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading catalog index`);
    }
    catalog = await response.json();
    orderedComponents = Array.isArray(catalog.components) ? catalog.components : [];
    componentByName = new Map(orderedComponents.map((c) => [c.name, c]));

    renderNavTree(sidebarNav, { isMobileDrawer: false, filterText: sidebarFilterQuery });
    renderNavTree(mobileDrawerNav, { isMobileDrawer: true, filterText: '' });
    syncTopbarControls();
    await renderCurrentRoute({ scrollTop: false });
  } catch (err) {
    mountView(
      el('div', { class: 'docs-studio-card' }, [
        el('h1', { id: 'docs-main-heading', class: 'docs-page-title' }, ['Failed to Load Catalog']),
        el('p', { class: 'docs-page-lead' }, [
          `Unable to fetch ./data/catalog-index.json (${err instanceof Error ? err.message : String(err)}). Make sure you serve the workspace over HTTP using bun scripts/serve.mjs.`,
        ]),
      ]),
    );
  }
}

main();
