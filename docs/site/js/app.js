/**
 * M3X UI Documentation Playground Application
 * Lean boot router, command palette, appearance popover, theme/motion controller,
 * SSR-hydrated overview surface, and route-split lazy module loader.
 */

import {
  destroyAll,
  el,
  getInstance,
  initAllComponents,
  initTheme,
  normalizeHex,
  showSnackbar,
  STATIC_SOFT_BURST_PATH,
} from './m3x-shell.js';
import { copyTextToClipboard, createCliCopyBar, createIconSvg } from './icons.js';

const GETTING_STARTED_ITEMS = [
  { id: 'overview', route: 'overview', label: 'Overview', keywords: 'home hero intro quickstart' },
  { id: 'installation', route: 'installation', label: 'Installation & CLI', keywords: 'cli init add diff theme m3x.json html setup' },
  {
    id: 'cdn',
    route: 'cdn',
    label: 'CDN & AI Docs',
    keywords: 'cdn script link import esm module bundle sri integrity llms llms.txt ai prompt agent manifest matrix compare where to use',
  },
  { id: 'architecture', route: 'architecture', label: 'Architecture & Philosophy', keywords: 'light dom layer shadcn material-web springs' },
  { id: 'tokens', route: 'tokens', label: 'Design Tokens & Theme Studio', keywords: 'color oklch contrast typography shape spring elevation' },
];

const HERO_SHAPES = [
  {
    label: 'Soft Burst',
    path: STATIC_SOFT_BURST_PATH,
  },
  {
    label: 'Sunny',
    path: 'M 24 3 C 27.6 3 30.8 7.4 34.8 9.2 C 38.8 11.0 43.6 11.6 44.6 15.6 C 45.6 19.6 42.2 22.6 42.2 24 C 42.2 25.4 45.6 28.4 44.6 32.4 C 43.6 36.4 38.8 37.0 34.8 38.8 C 30.8 40.6 27.6 45 24 45 C 20.4 45 17.2 40.6 13.2 38.8 C 9.2 37.0 4.4 36.4 3.4 32.4 C 2.4 28.4 5.8 25.4 5.8 24 C 5.8 22.6 2.4 19.6 3.4 15.6 C 4.4 11.6 9.2 11.0 13.2 9.2 C 17.2 7.4 20.4 3 24 3 Z',
  },
  {
    label: 'Clover 4',
    path: 'M 29.3 3.5 C 31.7 2.9 37.7 5.8 40.0 8.1 C 42.3 10.3 45.1 16.3 44.5 18.7 C 44.0 21.1 36.0 22.4 36.0 24.0 C 36.0 25.6 44.0 26.9 44.5 29.3 C 45.1 31.7 42.3 37.7 40.0 40.0 C 37.7 42.3 31.7 45.1 29.3 44.5 C 26.9 44.0 25.6 36.0 24.0 36.0 C 22.4 36.0 21.1 44.0 18.7 44.5 C 16.3 45.1 10.3 42.3 8.1 40.0 C 5.8 37.7 2.9 31.7 3.5 29.3 C 4.0 26.9 12.0 25.6 12.0 24.0 C 12.0 22.4 4.0 21.1 3.5 18.7 C 2.9 16.3 5.8 10.3 8.1 8.1 C 10.3 5.8 16.3 2.9 18.7 3.5 C 21.1 4.0 22.4 12.0 24.0 12.0 C 25.6 12.0 26.9 4.0 29.3 3.5 Z',
  },
  {
    label: 'Squircle',
    path: 'M 24 4 C 31.2 4 34.4 8.6 38.8 11.2 C 43.2 13.8 44 19.2 44 24 C 44 28.8 43.2 34.2 38.8 36.8 C 34.4 39.4 31.2 44 24 44 C 16.8 44 13.6 39.4 9.2 36.8 C 4.8 34.2 4 28.8 4 24 C 4 19.2 4.8 13.8 9.2 11.2 C 13.6 8.6 16.8 4 24 4 Z',
  },
];

let restCssPromise = null;
let extendedRuntimePromise = null;
let restCssWarmScheduled = false;

function promoteRestStylesheet() {
  if (restCssPromise) return restCssPromise;
  const link = document.getElementById('m3x-rest-css-preload');
  if (!link || (link.rel === 'stylesheet' && link.sheet)) {
    restCssPromise = Promise.resolve();
    return restCssPromise;
  }
  restCssPromise = new Promise((resolve) => {
    const done = () => resolve();
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    if (link.rel !== 'stylesheet') {
      link.rel = 'stylesheet';
    }
    if (link.sheet) done();
  });
  return restCssPromise;
}

function ensureExtendedRuntime() {
  if (!extendedRuntimePromise) {
    extendedRuntimePromise = Promise.all([
      promoteRestStylesheet(),
      import('./m3x-extended.js'),
    ]).then(([, extMod]) => extMod);
  }
  return extendedRuntimePromise;
}

function scheduleRestCssWarmup() {
  if (restCssWarmScheduled) return;
  restCssWarmScheduled = true;
  const warm = () => {
    void promoteRestStylesheet();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(warm, { timeout: 2000 });
  } else {
    window.setTimeout(warm, 1200);
  }
}

const SEED_SWATCHES = [
  { hex: '#6750A4', label: 'Baseline Violet' },
  { hex: '#B3266B', label: 'Expressive Berry' },
  { hex: '#006874', label: 'Cerulean Ocean' },
  { hex: '#386A20', label: 'Botanical Forest' },
  { hex: '#BA1A1A', label: 'Crimson Studio' },
];

const TOKEN_FAMILIES = [
  { id: 'color', label: 'Color Roles', match: (t) => t.startsWith('--md-sys-color-') },
  { id: 'type', label: 'Typography', match: (t) => t.startsWith('--md-sys-typescale-') || t.startsWith('--md-ref-typeface-') },
  { id: 'shape', label: 'Shape', match: (t) => t.startsWith('--md-sys-shape-') },
  { id: 'motion', label: 'Motion', match: (t) => t.startsWith('--md-sys-motion-') },
  { id: 'elevation', label: 'Elevation & State', match: (t) => t.startsWith('--md-sys-elevation-') || t.startsWith('--md-sys-state-') },
];

function classifyTokenFamily(tokenName) {
  for (const fam of TOKEN_FAMILIES) {
    if (fam.match(tokenName)) return fam.id;
  }
  return 'other';
}

function parseHashRoute() {
  const raw = (window.location.hash || '').replace(/^#\/?/, '').trim();
  if (!raw || raw === 'overview') return { view: 'overview' };
  if (raw === 'installation' || raw === 'install' || raw === 'cli') return { view: 'installation' };
  if (raw === 'cdn' || raw === 'ai' || raw === 'llms' || raw === 'cdn-ai') return { view: 'cdn' };
  if (raw === 'architecture' || raw === 'philosophy') return { view: 'architecture' };
  if (raw === 'tokens' || raw === 'studio' || raw === 'token-studio') return { view: 'tokens' };
  if (raw.startsWith('component/')) {
    const name = raw.slice('component/'.length).trim();
    if (name) return { view: 'component', name };
  }
  return { view: 'overview' };
}

function createMorphSvg(
  pathD,
  { id = '', pathId = '', className = 'docs-hero__morph-svg', pathClassName = '', size = 40 } = {},
) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  if (id) svg.setAttribute('id', id);
  if (className) svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 48 48');
  if (size != null) {
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
  }
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  if (pathId) path.setAttribute('id', pathId);
  if (pathClassName) path.setAttribute('class', pathClassName);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

function createHeroSliderMarkup(initialValue = 72) {
  return el('div', { class: 'm3-slider docs-hero__slider', 'data-m3-slider': '', 'data-unit': '%' }, [
    el('div', { class: 'm3-slider__control' }, [
      el('input', {
        type: 'range',
        id: 'hero-progress-slider',
        class: 'm3-slider__native',
        min: '10',
        max: '100',
        value: String(initialValue),
        'aria-label': 'Scrub progress and morph shape',
      }),
      el('div', { class: 'm3-slider__track-wrap', 'aria-hidden': 'true' }, [
        el('div', { class: 'm3-slider__track m3-slider__active' }),
        el('div', { class: 'm3-slider__track m3-slider__inactive--end' }),
        el('div', { class: 'm3-slider__thumb' }, [
          el('span', { class: 'm3-slider__handle' }),
          el('span', { class: 'm3-slider__value-label' }, [`${initialValue}%`]),
        ]),
      ]),
    ]),
  ]);
}

function createWavyProgressMarkup(initialValue = 72) {
  const ns = 'http://www.w3.org/2000/svg';
  const waveSvg = document.createElementNS(ns, 'svg');
  waveSvg.setAttribute('class', 'm3-progress__wave-svg');
  waveSvg.setAttribute('viewBox', '0 0 1680 12');
  waveSvg.setAttribute('width', '1680');
  waveSvg.setAttribute('height', '12');
  const wavePath = document.createElementNS(ns, 'path');
  wavePath.setAttribute('class', 'm3-progress__wave-path');
  waveSvg.appendChild(wavePath);

  const progress = el(
    'div',
    {
      id: 'hero-wavy-progress',
      class: 'm3-progress m3-progress--wavy',
      role: 'progressbar',
      'aria-label': 'Interactive progress preview',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(initialValue),
    },
    [
      el('div', { class: 'm3-progress__linear', 'aria-hidden': 'true' }, [
        el('div', { class: 'm3-progress__active' }, [waveSvg]),
        el('div', { class: 'm3-progress__active-secondary' }),
        el('div', { class: 'm3-progress__track' }, [el('span', { class: 'm3-progress__stop' })]),
      ]),
    ],
  );
  progress.style.setProperty('--_m3-progress-pct', String(initialValue));
  progress.style.setProperty('--_m3-progress-ratio', String(initialValue / 100));
  return progress;
}

async function main() {
  const themeApi = initTheme({ storageKey: 'm3x-docs-theme' });

  const viewHost = document.getElementById('docs-view');
  const sidebarNav = document.getElementById('sidebar-nav');
  const sidebarFilterInput = document.getElementById('sidebar-filter-input');
  const mobileDrawerEl = document.getElementById('mobile-nav-drawer');
  const mobileDrawerNav = document.getElementById('mobile-drawer-nav');

  const schemeSelect = document.getElementById('scheme-select');
  const schemeDot = document.getElementById('scheme-dot');
  const topbarSeedInput = document.getElementById('topbar-seed-input');
  const motionToggleBtn = document.getElementById('motion-toggle-btn');
  const motionToggleLabel = document.getElementById('motion-toggle-label');
  const themeBtns = Array.from(document.querySelectorAll('[data-docs-theme]'));
  const themeQuickToggle = document.getElementById('theme-quick-toggle');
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
  let cmdActiveIndex = 0;
  let cmdItems = [];
  let routeRenderToken = 0;
  let seedRafId = 0;
  let pendingTopbarSeed = null;

  const activeCleanups = new Set();

  function registerCleanup(fn) {
    if (typeof fn === 'function') {
      activeCleanups.add(fn);
    }
  }

  function cleanupViewHost() {
    if (!viewHost) return;
    for (const fn of activeCleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    activeCleanups.clear();

    const firstChild = viewHost.firstElementChild;
    if (typeof firstChild?._m3xCleanup === 'function') {
      try {
        firstChild._m3xCleanup();
      } catch {
        // ignore
      }
    }

    for (const trigger of viewHost.querySelectorAll('[data-m3-tooltip]')) {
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

    destroyAll(viewHost);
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
    if (schemeDot) {
      const schemePreview = {
        baseline: '#6750A4',
        berry: '#B3266B',
        ocean: '#006874',
        forest: '#386A20',
      };
      schemeDot.style.backgroundColor =
        st.scheme === 'custom'
          ? normalizeHex(st.seedColor) || '#6750A4'
          : schemePreview[st.scheme] || '#6750A4';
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
    if (themeQuickToggle) {
      const isDark = st.resolvedMode === 'dark';
      themeQuickToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      themeQuickToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      themeQuickToggle.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      themeQuickToggle.replaceChildren(createIconSvg(isDark ? 'sun' : 'moon', { size: 20 }));
    }

    document.dispatchEvent(new CustomEvent('m3x:docs-theme-updated', { detail: st }));
  }

  // Wire Appearance Popover & Direct Quick Light/Dark Toggle (rAF-coalesced seed drag, zero layout thrash)
  schemeSelect?.addEventListener('change', () => {
    const val = schemeSelect.value;
    if (val === 'custom') {
      const seed = normalizeHex(themeApi.getState().seedColor) || normalizeHex(topbarSeedInput?.value) || '#006874';
      themeApi.applySeedColor(seed);
    } else {
      themeApi.setScheme(val);
    }
    syncTopbarControls();
  });

  topbarSeedInput?.addEventListener('input', () => {
    const hex = normalizeHex(topbarSeedInput.value);
    if (!hex) return;
    pendingTopbarSeed = hex;
    if (seedRafId) return;
    seedRafId = requestAnimationFrame(() => {
      seedRafId = 0;
      if (pendingTopbarSeed) {
        const next = pendingTopbarSeed;
        pendingTopbarSeed = null;
        themeApi.applySeedColor(next);
        syncTopbarControls();
      }
    });
  });

  motionToggleBtn?.addEventListener('click', () => {
    const current = themeApi.getState().motion;
    themeApi.setMotion(current === 'expressive' ? 'standard' : 'expressive');
    syncTopbarControls();
    showSnackbar({
      message: `Motion set to ${themeApi.getState().motion === 'expressive' ? 'Expressive springs' : 'Standard'}`,
    });
  });

  for (const btn of themeBtns) {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-docs-theme');
      themeApi.setTheme(mode);
      syncTopbarControls();
    });
  }

  themeQuickToggle?.addEventListener('click', () => {
    const isDark = themeApi.getState().resolvedMode === 'dark';
    themeApi.setTheme(isDark ? 'light' : 'dark');
    syncTopbarControls();
  });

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

  function renderNavTree(targetEl, { isMobileDrawer = false } = {}) {
    if (!targetEl || !catalog) return;
    const activeKey = currentRouteKey();
    const isGettingStartedActive = GETTING_STARTED_ITEMS.some((item) => item.route === activeKey);
    targetEl.replaceChildren();

    // Desktop sidebar is a dedicated Component Explorer (topbar owns primary pages).
    // Mobile drawer includes Getting Started inside a collapsible group.
    if (isMobileDrawer) {
      const gsList = el('ul', { class: 'm3-navigation-drawer__list' });
      for (const item of GETTING_STARTED_ITEMS) {
        const isActive = activeKey === item.route;
        const link = el(
          'a',
          {
            href: `#${item.route}`,
            'data-value': item.route,
            class: `m3-navigation-drawer__item m3-state-layer${isActive ? ' is-active' : ''}`,
            ...(isActive ? { 'aria-current': 'page' } : {}),
          },
          [item.label],
        );
        gsList.appendChild(el('li', {}, [link]));
      }

      const gsDetails = el(
        'details',
        {
          class: 'docs-drawer-group',
          'data-drawer-group': 'getting-started',
          ...(isGettingStartedActive ? { open: '' } : {}),
        },
        [
          el('summary', { class: 'docs-drawer-group__summary' }, [
            el('span', { class: 'docs-drawer-group__label' }, ['Getting Started']),
            createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
          ]),
          gsList,
        ],
      );
      targetEl.appendChild(gsDetails);
    }

    for (const cat of catalog.categorySummary) {
      const hasActiveChild = cat.components.some((compName) => activeKey === `component/${compName}`);
      const list = el('ul', { class: isMobileDrawer ? 'm3-navigation-drawer__list' : 'docs-nav-list' });
      for (const compName of cat.components) {
        const comp = componentByName.get(compName);
        const routeVal = `component/${compName}`;
        const isActive = activeKey === routeVal;
        const fullTitle = comp?.title || compName;
        const displayTitle = compName === 'fab' ? 'Floating Action Button' : fullTitle;
        const searchHay = `${compName} ${fullTitle} ${cat.name}`.toLowerCase();
        const link = el(
          'a',
          {
            href: `#${routeVal}`,
            'data-value': routeVal,
            title: fullTitle,
            class: `${isMobileDrawer ? 'm3-navigation-drawer__item m3-state-layer' : 'docs-nav-link'}${isActive ? ' is-active' : ''}`,
            ...(isActive ? { 'aria-current': 'page' } : {}),
          },
          [el('span', { class: 'docs-nav-link__label' }, [displayTitle])],
        );
        list.appendChild(el('li', { 'data-filter-text': searchHay }, [link]));
      }

      if (isMobileDrawer) {
        const details = el(
          'details',
          {
            class: 'docs-drawer-group',
            'data-drawer-group': cat.name,
            ...(hasActiveChild ? { open: '' } : {}),
          },
          [
            el('summary', { class: 'docs-drawer-group__summary' }, [
              el('span', { class: 'docs-drawer-group__label' }, [cat.name]),
              el('span', { class: 'docs-drawer-group__count' }, [String(cat.count)]),
              createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
            ]),
            list,
          ],
        );
        targetEl.appendChild(details);
      } else {
        const details = el('details', { class: 'docs-nav-group', open: '' }, [
          el('summary', { class: 'docs-nav-group__summary' }, [
            el('span', {}, [cat.name]),
            createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
          ]),
          list,
        ]);
        targetEl.appendChild(details);
      }
    }

    if (!isMobileDrawer) {
      targetEl.appendChild(
        el('p', { id: 'sidebar-filter-empty', class: 'docs-sidebar__empty', hidden: '' }, [
          'No matching components.',
        ]),
      );
      if (sidebarFilterInput?.value) {
        applySidebarFilter(sidebarFilterInput.value);
      }
    }
  }

  function applySidebarFilter(rawQuery) {
    if (!sidebarNav) return;
    const q = String(rawQuery || '').trim().toLowerCase();
    const groups = Array.from(sidebarNav.querySelectorAll('.docs-nav-group'));
    let visibleTotal = 0;

    for (const group of groups) {
      let groupMatches = 0;
      for (const li of group.querySelectorAll('li[data-filter-text]')) {
        const match = !q || (li.getAttribute('data-filter-text') || '').includes(q);
        li.hidden = !match;
        if (match) groupMatches += 1;
      }
      group.hidden = groupMatches === 0;
      if (q && groupMatches > 0) {
        group.open = true;
      }
      visibleTotal += groupMatches;
    }

    const emptyEl = sidebarNav.querySelector('#sidebar-filter-empty');
    if (emptyEl) {
      emptyEl.hidden = visibleTotal > 0;
    }
  }

  sidebarFilterInput?.addEventListener('input', () => {
    applySidebarFilter(sidebarFilterInput.value);
  });

  function syncNavHighlights() {
    const route = parseHashRoute();
    const activeKey = currentRouteKey();

    for (const link of topNavLinks) {
      link.classList.remove('is-active');
      link.removeAttribute('aria-current');
      if (link.getAttribute('data-nav-route') === route.view) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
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

    // Keep only the active collapsible section open inside the mobile drawer
    if (mobileDrawerNav) {
      const isGs = GETTING_STARTED_ITEMS.some((item) => item.route === activeKey);
      for (const group of mobileDrawerNav.querySelectorAll('details.docs-drawer-group')) {
        if (group.getAttribute('data-drawer-group') === 'getting-started') {
          group.open = isGs;
        } else {
          group.open = Boolean(group.querySelector('[aria-current="page"]'));
        }
      }
    }
  }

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
          badge: comp.interactive ? 'ES6' : 'CSS',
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
          el('div', { class: 'docs-cmd__item-body' }, [
            el('div', { class: 'docs-cmd__item-title' }, [item.title]),
            el('div', { class: 'docs-cmd__item-sub' }, [`${item.type} · ${item.subtitle}`]),
          ]),
          el('span', { class: 'docs-cmd__item-badge' }, [item.badge]),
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
  // Overview Hydration & Rendering
  // =========================================================================
  function buildShowcaseGridSection() {
    const cards = [];

    // 1. Split Button
    const splitMenuId = 'overview-split-menu';
    const chevronSvg = createIconSvg('chevronDown', { size: 18, className: 'm3-split-button__chevron' });
    const splitMenu = el('div', { id: splitMenuId, class: 'm3-split-button__menu', role: 'menu', hidden: '' }, [
      el('button', { type: 'button', class: 'm3-split-button__menuitem', role: 'menuitem', 'data-value': 'publish' }, ['Publish immediately']),
      el('button', { type: 'button', class: 'm3-split-button__menuitem', role: 'menuitem', 'data-value': 'schedule' }, ['Schedule release']),
    ]);
    const splitBtnWrap = el('div', { class: 'm3-split-button m3-split-button--filled', 'data-sync-label': '' }, [
      el('button', { type: 'button', class: 'm3-split-button__action' }, [
        el('span', { class: 'm3-split-button__label' }, ['Save draft']),
      ]),
      el(
        'button',
        {
          type: 'button',
          class: 'm3-split-button__trigger',
          'aria-label': 'More save options',
          'aria-haspopup': 'menu',
          'aria-expanded': 'false',
          'aria-controls': splitMenuId,
        },
        [chevronSvg],
      ),
      splitMenu,
    ]);
    cards.push(
      buildShowcaseCard('Split Button', 'Action + attached menu', '#component/split-button', [splitBtnWrap]),
    );

    // 2. Interactive Filter Chips
    const chipGroup = el('div', { class: 'm3-chip-group docs-showcase-chips', role: 'group', 'aria-label': 'Sample filter chips' });
    for (const label of ['Light-DOM', 'OKLCH', 'Springs']) {
      const active = label !== 'Springs';
      const chip = el(
        'button',
        {
          type: 'button',
          class: `m3-chip m3-chip--filter m3-state-layer${active ? ' is-selected' : ''}`,
          'data-m3-chip': 'filter',
          'aria-pressed': active ? 'true' : 'false',
        },
        [el('span', { class: 'm3-chip__label' }, [label])],
      );
      chipGroup.appendChild(chip);
    }
    cards.push(buildShowcaseCard('Filter Chips', 'Stateful toggle pills', '#component/chip', [chipGroup]));

    // 3. Button Variants (Filled / Tonal / Outlined)
    const btnRow = el('div', { class: 'docs-showcase-row' }, [
      el('button', { type: 'button', class: 'm3-button m3-button--filled m3-button--xs' }, [
        el('span', { class: 'm3-button__label' }, ['Filled']),
      ]),
      el('button', { type: 'button', class: 'm3-button m3-button--tonal m3-button--xs' }, [
        el('span', { class: 'm3-button__label' }, ['Tonal']),
      ]),
      el('button', { type: 'button', class: 'm3-button m3-button--outlined m3-button--xs' }, [
        el('span', { class: 'm3-button__label' }, ['Outlined']),
      ]),
    ]);
    cards.push(buildShowcaseCard('Button', '5 M3 Expressive variants', '#component/button', [btnRow]));

    // 4. Expressive Morphing Loading Indicator
    const loader = el(
      'div',
      {
        class: 'm3-loading m3-loading--contained',
        role: 'progressbar',
        'aria-label': 'Expressive shape loader',
      },
      [
        createMorphSvg(STATIC_SOFT_BURST_PATH, {
          className: 'm3-loading__svg',
          pathClassName: 'm3-loading__shape',
          size: null,
        }),
      ],
    );
    cards.push(buildShowcaseCard('Loading Indicator', 'Organic shape morphing', '#component/loading-indicator', [loader]));

    // 5. Switch & Badge
    const switchBadgeRow = el('div', { class: 'docs-showcase-row' }, [
      el('div', { class: 'm3-switch', 'data-m3-switch': '' }, [
        el('span', { class: 'm3-switch__control' }, [
          el('input', {
            class: 'm3-switch__input',
            type: 'checkbox',
            role: 'switch',
            checked: true,
            'aria-checked': 'true',
            'aria-label': 'Sample expressive switch',
          }),
          el('span', { class: 'm3-switch__track', 'aria-hidden': 'true' }, [
            el('span', { class: 'm3-switch__thumb-anchor' }, [
              el('span', { class: 'm3-switch__halo' }),
              el('span', { class: 'm3-switch__thumb' }),
            ]),
          ]),
        ]),
      ]),
      el('span', { class: 'm3-badge-anchor' }, [
        el(
          'button',
          {
            type: 'button',
            class: 'm3-icon-button m3-icon-button--tonal m3-state-layer',
            'aria-label': 'Palette updates, 12 unread',
          },
          [createIconSvg('palette', { size: 20 })],
        ),
        el('span', { class: 'm3-badge m3-badge--large', 'aria-hidden': 'true' }, ['12']),
      ]),
    ]);
    cards.push(buildShowcaseCard('Switch & Badge', 'Binary toggle + counts', '#component/switch', [switchBadgeRow]));

    // 6. Live Snackbar Toast
    const snackBtn = el('button', { type: 'button', class: 'm3-button m3-button--tonal m3-button--xs' }, [
      el('span', { class: 'm3-button__label' }, ['Trigger Snackbar']),
    ]);
    snackBtn.addEventListener('click', () => {
      showSnackbar({ message: 'OKLCH tokens & accessible live regions ready', actionLabel: 'Tokens' });
    });
    cards.push(buildShowcaseCard('Snackbar', 'Accessible toast queue', '#component/snackbar', [snackBtn]));

    return el('section', { class: 'docs-section', 'aria-labelledby': 'overview-showcase-heading' }, [
      el('div', { class: 'docs-section__head' }, [
        el('h2', { id: 'overview-showcase-heading', class: 'docs-section__title' }, ['Interactive Component Preview']),
        el('a', { href: '#component/button', class: 'docs-text-link' }, [
          'Explore all 43',
          createIconSvg('chevronRight', { size: 16 }),
        ]),
      ]),
      el('div', { id: 'overview-showcase-grid', class: 'docs-showcase-grid' }, cards),
    ]);
  }

  function buildShowcaseCard(title, subtitle, href, contentNodes) {
    return el('article', { class: 'docs-showcase-card' }, [
      el('div', { class: 'docs-showcase-card__head' }, [
        el('div', {}, [
          el('h3', { class: 'docs-showcase-card__title' }, [title]),
          el('p', { class: 'docs-showcase-card__sub' }, [subtitle]),
        ]),
        el('a', { href, class: 'docs-showcase-card__link', 'aria-label': `Open ${title} documentation` }, [
          createIconSvg('chevronRight', { size: 18 }),
        ]),
      ]),
      el('div', { class: 'docs-showcase-card__body' }, contentNodes),
    ]);
  }

  function buildCatalogDirectorySection() {
    const totalCount = orderedComponents.length;
    const interactiveCount = orderedComponents.filter((c) => c.interactive !== false).length;
    const pureCssCount = totalCount - interactiveCount;
    let activeDirFilter = 'all';

    const dirGrid = el('div', { class: 'docs-directory-grid' });
    const colEntries = [];

    for (const cat of catalog.categorySummary) {
      const list = el('ul', { class: 'docs-directory-list' });
      const items = [];
      for (const compName of cat.components) {
        const comp = componentByName.get(compName);
        const isInteractive = comp?.interactive !== false;
        const li = el('li', {}, [
          el('a', { href: `#component/${compName}`, class: 'docs-directory-link' }, [
            comp?.title || compName,
          ]),
        ]);
        items.push({ li, isInteractive });
        list.appendChild(li);
      }
      const countEl = el('span', { class: 'docs-directory-col__count' }, [String(cat.count)]);
      const colEl = el('article', { class: 'docs-directory-col' }, [
        el('div', { class: 'docs-directory-col__head' }, [
          el('h3', { class: 'docs-directory-col__title' }, [cat.name]),
          countEl,
        ]),
        list,
      ]);
      colEntries.push({ colEl, countEl, items });
      dirGrid.appendChild(colEl);
    }

    const filterOptions = [
      { id: 'all', label: `All (${totalCount})` },
      { id: 'interactive', label: `Interactive (${interactiveCount})` },
      { id: 'css', label: `Pure CSS (${pureCssCount})` },
    ];
    const filterRow = el('div', {
      class: 'docs-pill-row docs-directory-filters',
      role: 'group',
      'aria-label': 'Filter component directory',
    });

    const filterBtns = filterOptions.map((opt) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'docs-action-pill docs-filter-pill m3-state-layer',
          'aria-pressed': opt.id === activeDirFilter ? 'true' : 'false',
        },
        [opt.label],
      );
      btn.addEventListener('click', () => {
        activeDirFilter = opt.id;
        filterBtns.forEach((b, i) => {
          b.setAttribute('aria-pressed', filterOptions[i].id === activeDirFilter ? 'true' : 'false');
        });
        for (const col of colEntries) {
          let visible = 0;
          for (const item of col.items) {
            const match =
              activeDirFilter === 'all' ||
              (activeDirFilter === 'interactive' && item.isInteractive) ||
              (activeDirFilter === 'css' && !item.isInteractive);
            item.li.hidden = !match;
            if (match) visible += 1;
          }
          col.countEl.textContent = String(visible);
          col.colEl.hidden = visible === 0;
        }
      });
      filterRow.appendChild(btn);
      return btn;
    });

    return el('section', { class: 'docs-section', 'aria-labelledby': 'overview-directory-heading' }, [
      el('div', { class: 'docs-section__head docs-section__head--wrap' }, [
        el('div', {}, [
          el('h2', { id: 'overview-directory-heading', class: 'docs-section__title' }, ['Component Directory']),
          el('p', { class: 'docs-section__subtitle docs-section__subtitle--tight' }, [
            `All ${totalCount} components organized across ${catalog.categorySummary.length} Material 3 Expressive families.`,
          ]),
        ]),
        filterRow,
      ]),
      dirGrid,
    ]);
  }

  function wireHeroInteractiveSurface(container) {
    const cliCopyBtn = container.querySelector('#ssr-cli-copy-btn');
    if (cliCopyBtn) {
      let cliCopyTimer = 0;
      cliCopyBtn.addEventListener('click', async () => {
        if (await copyTextToClipboard('npx m3x init')) {
          cliCopyBtn.replaceChildren(createIconSvg('check', { size: 16 }), 'Copied');
          if (cliCopyTimer) clearTimeout(cliCopyTimer);
          cliCopyTimer = setTimeout(() => {
            cliCopyTimer = 0;
            if (cliCopyBtn.isConnected) {
              cliCopyBtn.replaceChildren(createIconSvg('copy', { size: 16 }), 'Copy');
            }
          }, 1500);
          showSnackbar({ message: 'Copied: npx m3x init' });
        }
      });
      registerCleanup(() => {
        if (cliCopyTimer) clearTimeout(cliCopyTimer);
      });
    }

    // Seed swatches inside Live Surface
    const seedBtns = Array.from(container.querySelectorAll('[data-hero-seed]'));
    function syncSeedSwatches() {
      const st = themeApi.getState();
      const activeSeed = st.scheme === 'custom' ? normalizeHex(st.seedColor) : null;
      const schemeMap = { baseline: '#6750A4', berry: '#B3266B', ocean: '#006874', forest: '#386A20' };
      const resolvedHex = activeSeed || schemeMap[st.scheme] || '#6750A4';
      for (const btn of seedBtns) {
        const hex = btn.getAttribute('data-hero-seed');
        btn.setAttribute('aria-pressed', hex === resolvedHex ? 'true' : 'false');
      }
    }
    for (const btn of seedBtns) {
      btn.addEventListener('click', () => {
        const hex = btn.getAttribute('data-hero-seed');
        if (hex) {
          themeApi.applySeedColor(hex);
          syncTopbarControls();
        }
      });
    }

    // Motion toggle switch inside Live Surface
    const heroSwitch = container.querySelector('#hero-demo-switch');
    function syncHeroSwitch() {
      if (!heroSwitch) return;
      const isExpr = themeApi.getState().motion !== 'standard';
      heroSwitch.checked = isExpr;
      heroSwitch.setAttribute('aria-checked', isExpr ? 'true' : 'false');
    }
    heroSwitch?.addEventListener('change', () => {
      const isExpr = Boolean(heroSwitch.checked);
      themeApi.setMotion(isExpr ? 'expressive' : 'standard');
      syncTopbarControls();
    });

    // Density segmented group adjusting live surface + showcase grid spacing
    const liveSurface = container.querySelector('#hero-live-surface');
    const densityGroup = container.querySelector('.docs-hero__density-group');
    const densityBtns = Array.from(container.querySelectorAll('[data-hero-density]'));
    for (const btn of densityBtns) {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-hero-density') || 'expressive';
        densityBtns.forEach((b) => b.setAttribute('aria-checked', b === btn ? 'true' : 'false'));
        if (liveSurface) liveSurface.setAttribute('data-density', mode);
        const grid = document.getElementById('overview-showcase-grid');
        if (grid) grid.setAttribute('data-density', mode);
      });
    }
    densityGroup?.addEventListener('m3:change', (e) => {
      const mode = e.detail?.value;
      if (mode) {
        if (liveSurface) liveSurface.setAttribute('data-density', mode);
        const grid = document.getElementById('overview-showcase-grid');
        if (grid) grid.setAttribute('data-density', mode);
      }
    });

    // Live Range Slider scrubbing Wavy Progress + Morphing Shape Path
    const heroSlider = container.querySelector('#hero-progress-slider');
    const heroProgress = container.querySelector('#hero-wavy-progress');
    const heroValueReadout = container.querySelector('#hero-progress-value');
    const heroMorphSvg = container.querySelector('#hero-morph-svg');
    const heroMorphPath = container.querySelector('#hero-morph-path');

    function updateScrubValue(rawVal) {
      const val = Math.max(10, Math.min(100, Number(rawVal) || 72));
      const shapeIdx = Math.min(HERO_SHAPES.length - 1, Math.floor(((val - 10) / 91) * HERO_SHAPES.length));
      const shape = HERO_SHAPES[shapeIdx];
      if (heroValueReadout) heroValueReadout.textContent = `${val}% · ${shape.label}`;
      if (heroProgress) {
        const progressInst = getInstance(heroProgress, 'progress-indicator');
        if (progressInst?.setValue) {
          progressInst.setValue(val);
        } else {
          heroProgress.setAttribute('aria-valuenow', String(val));
          heroProgress.style.setProperty('--_m3-progress-pct', String(val));
          heroProgress.style.setProperty('--_m3-progress-ratio', String(val / 100));
        }
      }
      if (heroMorphSvg && heroMorphPath) {
        heroMorphPath.setAttribute('d', shape.path);
        heroMorphSvg.style.transform = `rotate(${((val - 10) * 1.6).toFixed(0)}deg)`;
      }
    }

    heroSlider?.addEventListener('input', () => updateScrubValue(heroSlider.value));
    updateScrubValue(heroSlider?.value || 72);

    const onThemeSync = () => {
      syncSeedSwatches();
      syncHeroSwitch();
    };
    document.addEventListener('m3x:docs-theme-updated', onThemeSync);
    registerCleanup(() => document.removeEventListener('m3x:docs-theme-updated', onThemeSync));

    syncSeedSwatches();
    syncHeroSwitch();
  }

  function hydrateOverviewView() {
    const ssrOverview = viewHost.querySelector('[data-ssr-overview]');
    if (!ssrOverview) {
      renderOverviewView();
      return;
    }

    const specEl = ssrOverview.querySelector('#hero-spec-line');
    if (specEl && catalog?.stats) {
      const s = catalog.stats;
      specEl.textContent = `${s.totalComponents} components · ${s.totalCategories} categories · 35 shapes · 0 runtime deps`;
    }

    wireHeroInteractiveSurface(ssrOverview);

    const dynamicHost = ssrOverview.querySelector('#overview-dynamic-sections') || el('div', { id: 'overview-dynamic-sections' });
    dynamicHost.replaceChildren(buildShowcaseGridSection(), buildCatalogDirectorySection());
    if (!dynamicHost.parentNode) {
      ssrOverview.appendChild(dynamicHost);
    }

    // Scope component init strictly to newly mounted dynamic showcase cards (hero already initialized)
    initAllComponents(dynamicHost);
  }

  function renderOverviewView() {
    const s = catalog.stats;
    const root = el('div', { class: 'docs-overview-page' });

    const cliCopyBtn = el(
      'button',
      {
        type: 'button',
        id: 'ssr-cli-copy-btn',
        class: 'docs-action-pill m3-state-layer',
        'aria-label': 'Copy command: npx m3x init',
      },
      [createIconSvg('copy', { size: 16 }), 'Copy'],
    );

    const cliBar = el('div', { class: 'docs-cli-bar' }, [
      el('code', {}, ['npx m3x init']),
      cliCopyBtn,
    ]);

    const swatchRow = el('div', { class: 'docs-hero__swatches', role: 'group', 'aria-label': 'Try seed theme color' });
    for (const sw of SEED_SWATCHES) {
      const btn = el('button', {
        type: 'button',
        class: 'docs-hero__swatch',
        'data-hero-seed': sw.hex,
        'aria-label': `Apply ${sw.label} (${sw.hex})`,
        'aria-pressed': sw.hex === '#6750A4' ? 'true' : 'false',
        title: `${sw.label} (${sw.hex})`,
      });
      btn.style.backgroundColor = sw.hex;
      swatchRow.appendChild(btn);
    }

    const morphBadge = el('span', { class: 'docs-hero__morph-badge' }, [
      createMorphSvg(HERO_SHAPES[2].path, {
        id: 'hero-morph-svg',
        pathId: 'hero-morph-path',
        className: 'docs-hero__morph-svg',
        size: 40,
      }),
    ]);

    const showcase = el('div', { id: 'hero-live-surface', class: 'docs-hero__showcase', 'data-density': 'expressive' }, [
      el('div', { class: 'docs-hero__showcase-top' }, [
        el('div', { class: 'docs-hero__showcase-brand' }, [
          morphBadge,
          el('div', {}, [
            el('div', { class: 'docs-hero__showcase-title' }, ['Live OKLCH & Spring Surface']),
            el('div', { class: 'docs-hero__showcase-sub' }, ['Changes apply live across the docs']),
          ]),
        ]),
      ]),
      el('div', { class: 'docs-hero__control-row' }, [
        el('span', { class: 'docs-hero__control-label' }, ['Seed']),
        swatchRow,
      ]),
      el('div', { class: 'docs-hero__control-row docs-hero__motion-row' }, [
        el('label', { for: 'hero-demo-switch', class: 'docs-hero__control-label' }, ['Expressive Motion']),
        el('div', { class: 'm3-switch', id: 'hero-live-motion-switch', 'data-m3-switch': '' }, [
          el('span', { class: 'm3-switch__control' }, [
            el('input', {
              class: 'm3-switch__input',
              type: 'checkbox',
              role: 'switch',
              id: 'hero-demo-switch',
              checked: true,
              'aria-checked': 'true',
              'aria-label': 'Expressive Motion',
            }),
            el('span', { class: 'm3-switch__track', 'aria-hidden': 'true' }, [
              el('span', { class: 'm3-switch__thumb-anchor' }, [
                el('span', { class: 'm3-switch__halo' }),
                el('span', { class: 'm3-switch__thumb' }),
              ]),
            ]),
          ]),
        ]),
      ]),
      el('div', { class: 'm3-button-group m3-button-group--connected m3-button-group--xs docs-hero__density-group', role: 'radiogroup', 'aria-label': 'Showcase density', 'data-selection': 'single' }, [
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'true', 'data-value': 'expressive', 'data-hero-density': 'expressive' }, ['Comfortable']),
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'false', 'data-value': 'balanced', 'data-hero-density': 'balanced' }, ['Balanced']),
        el('button', { type: 'button', class: 'm3-button-group__item', role: 'radio', 'aria-checked': 'false', 'data-value': 'dense', 'data-hero-density': 'dense' }, ['Compact']),
      ]),
      el('div', { class: 'docs-hero__scrub' }, [
        el('div', { class: 'docs-hero__scrub-head' }, [
          el('label', { for: 'hero-progress-slider', class: 'docs-hero__control-label' }, ['Shape & Progress']),
          el('span', { id: 'hero-progress-value', class: 'docs-hero__scrub-val' }, ['72% · Clover 4']),
        ]),
        createWavyProgressMarkup(72),
        createHeroSliderMarkup(72),
      ]),
    ]);

    const hero = el('section', { class: 'docs-hero' }, [
      el('div', { class: 'docs-hero__grid' }, [
        el('div', { class: 'docs-hero__main' }, [
          el('h1', { id: 'docs-main-heading', class: 'docs-hero__title', tabindex: '-1' }, [
            'Own every Material 3 Expressive component.',
          ]),
          el('p', { class: 'docs-hero__desc' }, [
            'Semantic Light-DOM HTML5, CSS @layer tokens, analytical linear() spring physics, and pure ES6+ modules with zero build step or runtime dependencies.',
          ]),
          el('div', { class: 'docs-hero__actions' }, [
            el('a', { href: '#component/button', class: 'm3-button m3-button--filled docs-cta-link' }, [
              el('span', { class: 'm3-button__label' }, ['Browse Components']),
            ]),
            el('a', { href: '#tokens', class: 'm3-button m3-button--outlined docs-cta-link' }, [
              el('span', { class: 'm3-button__label' }, ['Token Studio']),
            ]),
          ]),
          cliBar,
          el('p', { id: 'hero-spec-line', class: 'docs-hero__spec' }, [
            `${s.totalComponents} components · ${s.totalCategories} categories · 35 shapes · 0 runtime deps`,
          ]),
        ]),
        showcase,
      ]),
    ]);

    root.append(
      hero,
      el('div', { id: 'overview-dynamic-sections' }, [
        buildShowcaseGridSection(),
        buildCatalogDirectorySection(),
      ]),
    );

    mountView(root);
    wireHeroInteractiveSurface(root);
    initAllComponents(viewHost);
  }

  // =========================================================================
  // Component Detail Page (Lazy preview.js + code-viewer.js)
  // =========================================================================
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
    const [, comp, previewMod, codeMod] = await Promise.all([
      ensureExtendedRuntime(),
      loadComponentDetail(name),
      import('./preview.js'),
      import('./code-viewer.js'),
    ]);
    if (token !== routeRenderToken) return;

    if (!comp) {
      mountView(
        el('div', { class: 'docs-studio-card' }, [
          el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Component Not Found']),
          el('p', { class: 'docs-page-lead' }, [`No component named "${name}" exists in catalog.json.`]),
          el('a', { href: '#overview', class: 'm3-button m3-button--filled docs-cta-link' }, [
            el('span', { class: 'm3-button__label' }, ['Return to Overview']),
          ]),
        ]),
      );
      return;
    }

    const { createPreviewWorkbench } = previewMod;
    const { createTabbedCodeViewer, getComponentAiUrl } = codeMod;

    const root = el('article', { class: 'docs-component-page' });

    root.appendChild(
      el('nav', { class: 'docs-breadcrumbs', 'aria-label': 'Breadcrumb' }, [
        el('a', { href: '#overview' }, ['Docs']),
        el('span', { 'aria-hidden': 'true' }, ['/']),
        el('span', {}, [comp.category]),
        el('span', { 'aria-hidden': 'true' }, ['/']),
        el('strong', {}, [comp.title]),
      ]),
    );

    const cliCmd = `npx m3x add ${comp.name}`;
    const aiDocUrl = getComponentAiUrl(comp.name);
    let aiCopyTimer = 0;
    const copyAiBtn = el(
      'button',
      {
        type: 'button',
        class: 'docs-action-pill m3-state-layer',
        title: `Copy agent markdown doc URL: ${aiDocUrl}`,
        'aria-label': `Copy Markdown doc URL for ${comp.title}`,
      },
      [createIconSvg('doc', { size: 15 }), 'Copy .md'],
    );
    copyAiBtn.addEventListener('click', async () => {
      if (await copyTextToClipboard(aiDocUrl)) {
        copyAiBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied');
        if (aiCopyTimer) clearTimeout(aiCopyTimer);
        aiCopyTimer = setTimeout(() => {
          aiCopyTimer = 0;
          if (copyAiBtn.isConnected) {
            copyAiBtn.replaceChildren(createIconSvg('doc', { size: 15 }), 'Copy .md');
          }
        }, 1600);
        showSnackbar({ message: `Copied ${aiDocUrl}` });
      }
    });

    const cliBar = createCliCopyBar(cliCmd);
    const workbench = createPreviewWorkbench(comp);
    const codeViewer = createTabbedCodeViewer(comp);

    root._m3xCleanup = () => {
      if (aiCopyTimer) {
        clearTimeout(aiCopyTimer);
        aiCopyTimer = 0;
      }
      cliBar._m3xCleanup?.();
      workbench._m3xCleanup?.();
      codeViewer._m3xCleanup?.();
    };

    const demoCount = comp.demos?.length || 0;
    const metaLine = `${comp.category} · ${comp.interactive ? 'ES6 Interactive' : 'Pure CSS'} · ${demoCount} Demo${demoCount === 1 ? '' : 's'}`;

    root.appendChild(
      el('header', { class: 'docs-page-header docs-page-header--compact' }, [
        el('div', { class: 'docs-page-header__top' }, [
          el('div', { class: 'docs-page-header__main' }, [
            el('div', { class: 'docs-header-spec' }, [metaLine]),
            el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, [comp.title]),
            el('p', { class: 'docs-page-lead' }, [comp.description]),
          ]),
          el('div', { class: 'docs-page-header__actions' }, [copyAiBtn]),
        ]),
        cliBar,
      ]),
    );

    // 1. Live Interactive Preview Workbench (Immediately above the fold)
    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-preview-heading' }, [
        el('h2', { id: 'comp-preview-heading', class: 'docs-section__title' }, ['Live Preview Workbench']),
        workbench,
      ]),
    );

    // 2. Source Code, CDN & CLI Viewer
    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-code-heading' }, [
        el('h2', { id: 'comp-code-heading', class: 'docs-section__title' }, ['Source Code, CDN & CLI']),
        codeViewer,
      ]),
    );

    // 3. Expressive Specification Notes (Moved below workbench cleanly)
    if (comp.expressiveFeatures?.length) {
      const featList = el('ul', { class: 'docs-spec-list' });
      for (const feat of comp.expressiveFeatures) {
        featList.appendChild(el('li', {}, [feat]));
      }
      root.appendChild(
        el('section', { class: 'docs-section', 'aria-labelledby': 'comp-spec-heading' }, [
          el('h2', { id: 'comp-spec-heading', class: 'docs-section__title' }, ['Expressive Specifications']),
          featList,
        ]),
      );
    }

    // 4. Variants & States
    const variants = Array.isArray(comp.variants) ? comp.variants : [];
    const states = Array.isArray(comp.states) ? comp.states : [];

    if (variants.length > 0 || states.length > 0) {
      const varSection = el('section', { class: 'docs-section', 'aria-labelledby': 'comp-variants-heading' }, [
        el('h2', { id: 'comp-variants-heading', class: 'docs-section__title' }, ['Variants & Interaction States']),
      ]);

      if (variants.length > 0) {
        const tbody = el('tbody');
        for (const v of variants) {
          const selBtn = el('button', { type: 'button', class: 'docs-selector-btn', title: 'Copy selector' }, [
            v.selector,
          ]);
          selBtn.addEventListener('click', async () => {
            if (await copyTextToClipboard(v.selector)) {
              showSnackbar({ message: `Copied selector: ${v.selector}` });
            }
          });

          tbody.appendChild(
            el('tr', {}, [
              el('td', { 'data-col-label': 'Group' }, [el('span', { class: 'docs-modality-tag' }, [v.group || 'variant'])]),
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, [v.label || v.name]),
              el('td', { 'data-col-label': 'Selector / Class' }, [selBtn]),
              el('td', { 'data-col-label': 'Description' }, [v.description || '—']),
            ]),
          );
        }

        varSection.appendChild(
          el('div', { class: 'docs-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Component variants' }, [
            el('table', { class: 'docs-table docs-table--responsive' }, [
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
        varSection.appendChild(
          el('p', { class: 'docs-states-line' }, [
            el('strong', {}, ['Supported States: ']),
            states.join(' · '),
          ]),
        );
      }

      root.appendChild(varSection);
    }

    // 5. Accessibility & Dependencies
    const a11y = comp.accessibility || {};
    const roleText = a11y.role || (Array.isArray(a11y.roles) ? a11y.roles.join(', ') : 'Semantic HTML5');
    const a11yBullets = [
      el('li', {}, [el('strong', {}, ['Role: ']), roleText]),
      ...(a11y.keyboard || []).map((k) => el('li', {}, [el('strong', {}, ['Keyboard: ']), k])),
      ...(a11y.aria || []).map((a) => el('li', {}, [el('strong', {}, ['ARIA: ']), a])),
      ...(a11y.notes || []).map((n) => el('li', {}, [n])),
      ...(a11y.reducedMotion ? [el('li', {}, [el('strong', {}, ['Reduced Motion: ']), a11y.reducedMotion])] : []),
    ];

    const regDeps = comp.registryDependencies || [];
    const coreDeps = comp.coreDependencies || [];
    const depChildren = [];

    if (regDeps.length > 0) {
      depChildren.push(
        el('div', { class: 'docs-dep-block' }, [
          el('div', { class: 'm3-label-medium docs-dep-block__title' }, ['Registry Dependencies (auto-installed via CLI):']),
          el(
            'div',
            { class: 'docs-pill-row' },
            regDeps.map((dep) => {
              const depComp = componentByName.get(dep);
              return el('a', { href: `#component/${dep}`, class: 'docs-comp-chip' }, [depComp?.title || dep]);
            }),
          ),
        ]),
      );
    } else {
      depChildren.push(
        el('p', { class: 'docs-muted-note' }, ['No component dependencies — standalone module.']),
      );
    }

    depChildren.push(
      el('div', { class: 'docs-dep-block' }, [
        el('div', { class: 'm3-label-medium docs-dep-block__title' }, ['Core Helpers:']),
        el(
          'div',
          { class: 'docs-pill-row' },
          coreDeps.length
            ? coreDeps.map((cd) => el('span', { class: 'docs-modality-tag' }, [cd]))
            : [el('span', { class: 'docs-modality-tag' }, ['None (CSS only)'])],
        ),
      ]),
    );

    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-a11y-heading' }, [
        el('h2', { id: 'comp-a11y-heading', class: 'docs-section__title' }, ['Accessibility & Dependencies']),
        el('div', { class: 'docs-info-grid' }, [
          el('div', { class: 'docs-info-card' }, [
            el('h3', {}, ['Accessibility & Keyboard']),
            el('ul', {}, a11yBullets),
          ]),
          el('div', { class: 'docs-info-card' }, [
            el('h3', {}, ['Composition & Dependencies']),
            ...depChildren,
          ]),
        ]),
      ]),
    );

    // 6. Design Tokens Referenced (Grouped by family with live swatch dots for colors)
    const tokens = Array.isArray(comp.tokens) ? comp.tokens : [];
    if (tokens.length > 0) {
      const buckets = new Map([...TOKEN_FAMILIES.map((f) => [f.id, []]), ['other', []]]);
      for (const tok of tokens) {
        buckets.get(classifyTokenFamily(tok)).push(tok);
      }

      const tokenGroupsEl = el('div', { class: 'docs-token-groups' });
      const orderedFamilies = [...TOKEN_FAMILIES, { id: 'other', label: 'Other Tokens' }];
      for (const fam of orderedFamilies) {
        const famTokens = buckets.get(fam.id) || [];
        if (famTokens.length === 0) continue;

        const cloud = el('div', { class: 'docs-token-cloud' });
        for (const tok of famTokens) {
          const ref = `var(${tok})`;
          const children = [];
          if (fam.id === 'color') {
            const dot = el('span', { class: 'docs-token-dot', 'aria-hidden': 'true' });
            dot.style.backgroundColor = ref;
            children.push(dot);
          }
          children.push(tok);
          const chip = el('button', { type: 'button', class: 'docs-selector-btn', title: `Copy ${ref}` }, children);
          chip.addEventListener('click', async () => {
            if (await copyTextToClipboard(ref)) {
              showSnackbar({ message: `Copied ${ref}` });
            }
          });
          cloud.appendChild(chip);
        }

        tokenGroupsEl.appendChild(
          el('div', { class: 'docs-token-group' }, [
            el('h3', { class: 'docs-token-group__title' }, [`${fam.label} (${famTokens.length})`]),
            cloud,
          ]),
        );
      }

      root.appendChild(
        el('section', { class: 'docs-section', 'aria-labelledby': 'comp-tokens-heading' }, [
          el('h2', { id: 'comp-tokens-heading', class: 'docs-section__title' }, [`Design Tokens (${tokens.length})`]),
          el('p', { class: 'docs-section__subtitle' }, ['Click any CSS custom property below to copy its var(...) reference.']),
          tokenGroupsEl,
        ]),
      );
    }

    // 7. Prev / Next Component Navigation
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
        ? el('a', { href: `#component/${nextComp.name}`, class: 'docs-pager__link docs-pager__link--next' }, [
            el('span', { class: 'docs-pager__dir' }, ['Next']),
            el('span', { class: 'docs-pager__title' }, [nextComp.title]),
          ])
        : el('span'),
    ]);

    root.appendChild(pager);
    mountView(root);
    // Scope component init strictly to .docs-workbench (all 36 interactive components registered)
    initAllComponents(workbench);
  }

  // =========================================================================
  // Route Dispatcher (Lazy Code-Splitting)
  // =========================================================================
  async function renderCurrentRoute({ scrollTop = true } = {}) {
    if (!catalog) return;
    const token = ++routeRenderToken;
    const route = parseHashRoute();
    syncNavHighlights();

    if (route.view === 'overview') {
      if (viewHost.querySelector('[data-ssr-overview]')) {
        hydrateOverviewView();
      } else {
        renderOverviewView();
      }
      document.title = 'M3X UI — Material 3 Expressive Vanilla Components & Token Studio';
      scheduleRestCssWarmup();
    } else if (route.view === 'installation') {
      const { renderInstallationView } = await import('./view-guides.js');
      if (token !== routeRenderToken) return;
      mountView(renderInstallationView({ registerCleanup }));
      document.title = 'Installation & CLI — M3X UI';
    } else if (route.view === 'cdn') {
      const { renderCdnView } = await import('./view-cdn.js');
      if (token !== routeRenderToken) return;
      mountView(renderCdnView({ catalog, componentByName, registerCleanup }));
      document.title = 'CDN & AI Docs — M3X UI';
    } else if (route.view === 'architecture') {
      const { renderArchitectureView } = await import('./view-guides.js');
      if (token !== routeRenderToken) return;
      mountView(renderArchitectureView({ registerCleanup }));
      document.title = 'Architecture & Philosophy — M3X UI';
    } else if (route.view === 'tokens') {
      const [, { renderTokenStudio }] = await Promise.all([
        ensureExtendedRuntime(),
        import('./token-studio.js'),
      ]);
      if (token !== routeRenderToken) return;
      cleanupViewHost();
      renderTokenStudio(viewHost, {
        themeApi,
        onThemeSync: syncTopbarControls,
        registerCleanup,
      });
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

    renderNavTree(sidebarNav, { isMobileDrawer: false });
    renderNavTree(mobileDrawerNav, { isMobileDrawer: true });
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
