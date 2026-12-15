/**
 * M3X UI Documentation Playground Application
 * Lean boot router, command palette, appearance popover (dogfooding .m3-theme-controller),
 * SSR-cloned overview surface, and route-split lazy module/stylesheet loader.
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
import { copyTextToClipboard, createCliCopyBar, createCopyButton, createIconSvg } from './icons.js';

const VIEWS_CSS_HREF = './css/docs-views.css';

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
  { id: 'tokens', route: 'tokens', label: 'Design Tokens & Theme Studio', keywords: 'color oklch contrast typography shape spring elevation material glass concentricity' },
];

const HERO_SHAPES = [
  { label: 'Soft Burst', path: STATIC_SOFT_BURST_PATH },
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

const SCHEME_PREVIEW = { baseline: '#6750A4', berry: '#B3266B', ocean: '#006874', forest: '#386A20', monochrome: '#111111' };

const TOKEN_FAMILIES = [
  { id: 'color', label: 'Color Roles', match: (t) => t.startsWith('--md-sys-color-') },
  { id: 'type', label: 'Typography', match: (t) => t.startsWith('--md-sys-typescale-') || t.startsWith('--md-ref-typeface-') },
  { id: 'shape', label: 'Shape', match: (t) => t.startsWith('--md-sys-shape-') },
  { id: 'spacing', label: 'Spacing & Density', match: (t) => t.startsWith('--md-sys-spacing-') || t.startsWith('--md-sys-space-') || t.startsWith('--md-sys-touch-target') },
  { id: 'motion', label: 'Motion', match: (t) => t.startsWith('--md-sys-motion-') },
  { id: 'material', label: 'Material & Glass', match: (t) => t.startsWith('--md-sys-material-') },
  { id: 'elevation', label: 'Elevation & State', match: (t) => t.startsWith('--md-sys-elevation-') || t.startsWith('--md-sys-state-') },
];

let restCssPromise = null;
let viewsCssPromise = null;
let extendedRuntimePromise = null;
let warmScheduled = false;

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
    if (link.rel !== 'stylesheet') link.rel = 'stylesheet';
    if (link.sheet) done();
  });
  return restCssPromise;
}

function ensureViewsStylesheet() {
  if (viewsCssPromise) return viewsCssPromise;
  const existing = document.getElementById('docs-views-css');
  if (existing?.sheet) {
    viewsCssPromise = Promise.resolve();
    return viewsCssPromise;
  }
  viewsCssPromise = new Promise((resolve) => {
    const link = existing || document.createElement('link');
    link.id = 'docs-views-css';
    link.rel = 'stylesheet';
    link.href = VIEWS_CSS_HREF;
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
    if (!existing) document.head.appendChild(link);
  });
  return viewsCssPromise;
}

function ensureExtendedRuntime() {
  if (!extendedRuntimePromise) {
    extendedRuntimePromise = Promise.all([
      promoteRestStylesheet(),
      importWithRetry(() => import('./m3x-extended.js'), './m3x-extended.js'),
    ])
      .then(([, extMod]) => extMod)
      .catch((err) => {
        extendedRuntimePromise = null;
        throw err;
      });
  }
  return extendedRuntimePromise;
}

function scheduleAssetWarmup(onWarm = null) {
  if (warmScheduled) return;
  warmScheduled = true;
  const warm = () => {
    void promoteRestStylesheet();
    void ensureViewsStylesheet();
    onWarm?.();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(warm, { timeout: 2000 });
  } else {
    window.setTimeout(warm, 1200);
  }
}

async function importWithRetry(load, url) {
  try {
    return await load();
  } catch {
    return await import(`${url}${url.includes('?') ? '&' : '?'}retry=${Date.now()}`);
  }
}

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

function createMorphSvg(pathD, className = 'm3-loading__svg', pathClassName = 'm3-loading__shape') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('class', pathClassName);
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

async function main() {
  // Capture pristine SSR overview clone BEFORE hydration/init replaces or wires nodes
  const ssrOverviewProto = document.getElementById('docs-ssr-overview')?.cloneNode(true) || null;
  const themeApi = initTheme({ storageKey: 'm3x-docs-theme' });

  const viewHost = document.getElementById('docs-view');
  const sidebarNav = document.getElementById('sidebar-nav');
  const sidebarFilterInput = document.getElementById('sidebar-filter-input');
  const mobileDrawerEl = document.getElementById('mobile-nav-drawer');
  const mobileDrawerNav = document.getElementById('mobile-drawer-nav');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');

  const appearanceBtn = document.getElementById('appearance-btn');
  const appearancePopover = document.getElementById('appearance-popover');
  const themeControllerHost = document.getElementById('docs-theme-controller');
  const schemeDot = document.getElementById('scheme-dot');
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
  let mobileDrawerRendered = false;
  let themeControllerReady = false;

  const activeCleanups = new Set();
  const registerCleanup = (fn) => {
    if (typeof fn === 'function') activeCleanups.add(fn);
  };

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
    try {
      firstChild?._m3xCleanup?.();
    } catch {
      // ignore
    }

    for (const trigger of viewHost.querySelectorAll('[data-m3-tooltip]')) {
      const tipId = trigger.getAttribute('aria-describedby');
      if (tipId) {
        const tipEl = document.getElementById(tipId);
        if (tipEl?.classList.contains('m3-tooltip') && tipEl.parentNode === document.body) {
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
    if (schemeDot) {
      if (st.scheme === 'monochrome') {
        schemeDot.style.background = 'linear-gradient(135deg, #111111 50%, #F5F5F5 50%)';
      } else {
        schemeDot.style.background = '';
        schemeDot.style.backgroundColor =
          st.scheme === 'custom'
            ? normalizeHex(st.seedColor) || '#6750A4'
            : SCHEME_PREVIEW[st.scheme] || '#6750A4';
      }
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

  // Keep topbar synced whenever .m3-theme-controller or Token Studio mutates root theme attributes
  const themeObserver = new MutationObserver(() => syncTopbarControls());
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-m3-theme', 'data-m3-theme-mode', 'data-m3-scheme', 'data-m3-motion', 'data-m3-material', 'data-m3-seed-color'],
  });

  async function ensureAppearanceController() {
    if (themeControllerReady || !themeControllerHost) return;
    if (themeControllerHost.childElementCount === 0) {
      themeControllerHost.appendChild(
        el('p', { class: 'm3-body-small', 'data-tc-placeholder': '', role: 'status' }, ['Loading appearance controls…']),
      );
    }
    try {
      const extMod = await ensureExtendedRuntime();
      if (!themeControllerReady && typeof extMod?.createThemeController === 'function') {
        themeControllerReady = true;
        themeControllerHost.querySelector('[data-tc-placeholder]')?.remove();
        extMod.createThemeController(themeControllerHost, { storageKey: 'm3x-docs-theme' });
      }
    } catch {
      themeControllerHost.querySelector('[data-tc-placeholder]')?.replaceChildren('Unable to load controls. Reopen to retry.');
    }
  }

  for (const evt of ['pointerenter', 'pointerdown', 'focus']) {
    appearanceBtn?.addEventListener(evt, () => void ensureAppearanceController(), { once: true });
  }
  appearancePopover?.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') void ensureAppearanceController();
  });

  themeQuickToggle?.addEventListener('click', () => {
    const isDark = themeApi.getState().resolvedMode === 'dark';
    themeApi.setTheme(isDark ? 'light' : 'dark');
  });

  function ensureMobileDrawerNav() {
    if (mobileDrawerRendered || !catalog || !mobileDrawerNav) return;
    mobileDrawerRendered = true;
    renderNavTree(mobileDrawerNav, { isMobileDrawer: true });
    syncNavHighlights();
  }

  mobileMenuBtn?.addEventListener('click', ensureMobileDrawerNav);
  mobileDrawerEl?.addEventListener('m3:navigation-drawer-change', (event) => {
    const val = event.detail?.value;
    if (val) window.location.hash = val.startsWith('#') ? val : `#${val}`;
    getInstance(mobileDrawerEl, 'navigation-drawer')?.close();
  });

  function currentRouteKey() {
    const route = parseHashRoute();
    return route.view === 'component' ? `component/${route.name}` : route.view;
  }

  function renderNavTree(targetEl, { isMobileDrawer = false } = {}) {
    if (!targetEl || !catalog) return;
    const activeKey = currentRouteKey();
    targetEl.replaceChildren();

    if (isMobileDrawer) {
      const gsList = el('ul', { class: 'm3-navigation-drawer__list' });
      for (const item of GETTING_STARTED_ITEMS) {
        const isActive = activeKey === item.route;
        gsList.appendChild(
          el('li', {}, [
            el(
              'a',
              {
                href: `#${item.route}`,
                'data-value': item.route,
                class: `m3-navigation-drawer__item m3-state-layer${isActive ? ' is-active' : ''}`,
                ...(isActive ? { 'aria-current': 'page' } : {}),
              },
              [item.label],
            ),
          ]),
        );
      }
      const isGsActive = GETTING_STARTED_ITEMS.some((i) => i.route === activeKey);
      targetEl.appendChild(
        el(
          'details',
          { class: 'docs-drawer-group', 'data-drawer-group': 'getting-started', ...(isGsActive ? { open: '' } : {}) },
          [
            el('summary', { class: 'docs-drawer-group__summary' }, [
              el('span', { class: 'docs-drawer-group__label' }, ['Getting Started']),
              createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
            ]),
            gsList,
          ],
        ),
      );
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
        list.appendChild(el('li', { 'data-filter-text': `${compName} ${fullTitle} ${cat.name}`.toLowerCase() }, [link]));
      }

      targetEl.appendChild(
        isMobileDrawer
          ? el(
              'details',
              { class: 'docs-drawer-group', 'data-drawer-group': cat.name, ...(hasActiveChild ? { open: '' } : {}) },
              [
                el('summary', { class: 'docs-drawer-group__summary' }, [
                  el('span', { class: 'docs-drawer-group__label' }, [cat.name]),
                  el('span', { class: 'docs-drawer-group__count' }, [String(cat.count)]),
                  createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
                ]),
                list,
              ],
            )
          : el('details', { class: 'docs-nav-group', open: '' }, [
              el('summary', { class: 'docs-nav-group__summary' }, [
                el('span', {}, [cat.name]),
                createIconSvg('chevronDown', { size: 16, className: 'docs-nav-group__chevron' }),
              ]),
              list,
            ]),
      );
    }

    if (!isMobileDrawer) {
      targetEl.appendChild(
        el('p', { id: 'sidebar-filter-empty', class: 'docs-sidebar__empty', hidden: '' }, ['No matching components.']),
      );
      if (sidebarFilterInput?.value) applySidebarFilter(sidebarFilterInput.value);
    }
  }

  function applySidebarFilter(rawQuery) {
    if (!sidebarNav) return;
    const q = String(rawQuery || '').trim().toLowerCase();
    let visibleTotal = 0;
    for (const group of sidebarNav.querySelectorAll('.docs-nav-group')) {
      let matches = 0;
      for (const li of group.querySelectorAll('li[data-filter-text]')) {
        const hit = !q || (li.getAttribute('data-filter-text') || '').includes(q);
        li.hidden = !hit;
        if (hit) matches += 1;
      }
      group.hidden = matches === 0;
      if (q && matches > 0) group.open = true;
      visibleTotal += matches;
    }
    const emptyEl = sidebarNav.querySelector('#sidebar-filter-empty');
    if (emptyEl) emptyEl.hidden = visibleTotal > 0;
  }

  sidebarFilterInput?.addEventListener('input', () => applySidebarFilter(sidebarFilterInput.value));

  function syncNavHighlights() {
    const route = parseHashRoute();
    const activeKey = currentRouteKey();

    for (const link of topNavLinks) {
      const active = link.getAttribute('data-nav-route') === route.view;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    for (const container of [sidebarNav, mobileDrawerNav]) {
      if (!container) continue;
      for (const link of container.querySelectorAll('[data-value]')) {
        const active = link.getAttribute('data-value') === activeKey;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    }

    if (mobileDrawerRendered && mobileDrawerNav) {
      const isGs = GETTING_STARTED_ITEMS.some((item) => item.route === activeKey);
      for (const group of mobileDrawerNav.querySelectorAll('details.docs-drawer-group')) {
        group.open = group.getAttribute('data-drawer-group') === 'getting-started'
          ? isGs
          : Boolean(group.querySelector('[aria-current="page"]'));
      }
    }
  }

  // Command Palette (Ctrl+K / /)
  function getCommandMatches(query) {
    const q = query.trim().toLowerCase();
    const results = [];
    for (const gs of GETTING_STARTED_ITEMS) {
      if (!q || gs.label.toLowerCase().includes(q) || gs.keywords.includes(q)) {
        results.push({ type: 'Docs', title: gs.label, subtitle: `#${gs.route}`, route: `#${gs.route}`, badge: 'Guide' });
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
      cmdResults.appendChild(el('li', { class: 'docs-cmd__empty' }, [`No results found for "${cmdInput.value}".`]));
      return;
    }
    cmdInput.setAttribute('aria-expanded', cmdDialog?.open ? 'true' : 'false');

    cmdItems.forEach((item, idx) => {
      const li = el(
        'li',
        { id: `cmd-opt-${idx}`, class: 'docs-cmd__item', role: 'option', 'aria-selected': idx === cmdActiveIndex ? 'true' : 'false' },
        [
          el('div', { class: 'docs-cmd__item-body' }, [
            el('div', { class: 'docs-cmd__item-title' }, [item.title]),
            el('div', { class: 'docs-cmd__item-sub' }, [`${item.type} · ${item.subtitle}`]),
          ]),
          el('span', { class: 'docs-cmd__item-badge' }, [item.badge]),
        ],
      );
      // Avoid jarring scrollIntoView jumps while hovering with the pointer
      li.addEventListener('mouseenter', () => updateCommandSelection(idx, { scroll: false }));
      li.addEventListener('click', () => navigateFromCommand(idx));
      cmdResults.appendChild(li);
    });

    const activeOpt = cmdResults.children[cmdActiveIndex];
    if (activeOpt?.id) cmdInput.setAttribute('aria-activedescendant', activeOpt.id);
  }

  function updateCommandSelection(nextIndex, { scroll = true } = {}) {
    if (cmdItems.length === 0) return;
    cmdActiveIndex = Math.max(0, Math.min(cmdItems.length - 1, nextIndex));
    Array.from(cmdResults.querySelectorAll('.docs-cmd__item')).forEach((row, i) => {
      const active = i === cmdActiveIndex;
      row.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        cmdInput.setAttribute('aria-activedescendant', row.id);
        if (scroll) row.scrollIntoView({ block: 'nearest' });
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
    if (inst) inst.open(invoker);
    else if (!cmdDialog.open) cmdDialog.showModal();
    cmdInput?.setAttribute('aria-expanded', cmdItems.length > 0 ? 'true' : 'false');
    requestAnimationFrame(() => cmdInput?.focus());
  }

  cmdOpenBtn?.addEventListener('click', () => openCommandPalette(cmdOpenBtn));
  cmdCloseBtn?.addEventListener('click', closeCommandPalette);
  cmdDialog?.addEventListener('close', () => cmdInput?.setAttribute('aria-expanded', 'false'));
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
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (!typing && !cmdDialog?.open) {
        e.preventDefault();
        openCommandPalette(document.activeElement);
      }
    }
  });

  // =========================================================================
  // Overview: Asymmetric 2-Pane Editorial Showcase & Directory
  // =========================================================================
  function buildEditorialShowcaseSection() {
    const splitMenuId = 'overview-split-menu';
    const splitBtn = el('div', { class: 'm3-split-button m3-split-button--filled', 'data-sync-label': '' }, [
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
        [createIconSvg('chevronDown', { size: 18, className: 'm3-split-button__chevron' })],
      ),
      el('div', { id: splitMenuId, class: 'm3-split-button__menu', role: 'menu', hidden: '' }, [
        el('button', { type: 'button', class: 'm3-split-button__menuitem', role: 'menuitem', 'data-value': 'publish' }, ['Publish immediately']),
        el('button', { type: 'button', class: 'm3-split-button__menuitem', role: 'menuitem', 'data-value': 'schedule' }, ['Schedule release']),
      ]),
    ]);

    const snackBtn = el('button', { type: 'button', class: 'm3-button m3-button--tonal m3-button--xs' }, [
      el('span', { class: 'm3-button__label' }, ['Snackbar']),
    ]);
    snackBtn.addEventListener('click', () => {
      showSnackbar({ message: 'OKLCH tokens & accessible live regions ready', actionLabel: 'Tokens' });
    });

    const chipGroup = el('div', { class: 'docs-mini-row docs-mini-row--chips', role: 'group', 'aria-label': 'Sample filter chips' });
    for (const label of ['Light-DOM', 'OKLCH', 'Springs']) {
      const active = label !== 'Springs';
      chipGroup.appendChild(
        el(
          'button',
          {
            type: 'button',
            class: `m3-chip m3-chip--filter m3-state-layer${active ? ' is-selected' : ''}`,
            'data-m3-chip': 'filter',
            'aria-pressed': active ? 'true' : 'false',
          },
          [el('span', { class: 'm3-chip__label' }, [label])],
        ),
      );
    }

    const demoSwitch = el('div', { class: 'm3-switch', 'data-m3-switch': '' }, [
      el('span', { class: 'm3-switch__control' }, [
        el('input', { class: 'm3-switch__input', type: 'checkbox', role: 'switch', checked: true, 'aria-checked': 'true', 'aria-label': 'Live sync preview' }),
        el('span', { class: 'm3-switch__track', 'aria-hidden': 'true' }, [
          el('span', { class: 'm3-switch__thumb-anchor' }, [
            el('span', { class: 'm3-switch__halo' }),
            el('span', { class: 'm3-switch__thumb' }),
          ]),
        ]),
      ]),
    ]);

    const loader = el('div', { class: 'm3-loading m3-loading--contained', role: 'progressbar', 'aria-label': 'Expressive shape loader' }, [
      createMorphSvg(STATIC_SOFT_BURST_PATH),
    ]);

    const miniWorkspace = el('aside', { class: 'docs-mini-workspace', 'aria-label': 'Interactive component sandbox' }, [
      el('div', { class: 'docs-mini-workspace__head' }, [
        el('h2', { id: 'overview-showcase-heading', class: 'docs-mini-workspace__title' }, ['Component Sandbox']),
        el('a', { href: '#component/button', class: 'docs-text-link' }, ['All 43', createIconSvg('chevronRight', { size: 16 })]),
      ]),
      el('div', { class: 'docs-mini-row' }, [splitBtn, snackBtn]),
      chipGroup,
      el('div', { class: 'docs-mini-status' }, [
        loader,
        el('span', { class: 'docs-mini-status__label' }, ['Shape morph & switch state']),
        demoSwitch,
      ]),
    ]);

    // Right pane: Scannable 9-category Directory with inline filter
    const totalCount = orderedComponents.length;
    const interactiveCount = orderedComponents.filter((c) => c.interactive !== false).length;
    const pureCssCount = totalCount - interactiveCount;
    let activeDirFilter = 'all';

    const dirGrid = el('div', { class: 'docs-directory-grid' });
    const colEntries = catalog.categorySummary.map((cat) => {
      const list = el('ul', { class: 'docs-directory-list' });
      const items = cat.components.map((compName) => {
        const comp = componentByName.get(compName);
        const isInteractive = comp?.interactive !== false;
        const li = el('li', {}, [
          el('a', { href: `#component/${compName}`, class: 'docs-directory-link' }, [comp?.title || compName]),
        ]);
        list.appendChild(li);
        return { li, isInteractive };
      });
      const countEl = el('span', { class: 'docs-directory-col__count' }, [String(cat.count)]);
      const colEl = el('article', { class: 'docs-directory-col' }, [
        el('div', { class: 'docs-directory-col__head' }, [el('h3', { class: 'docs-directory-col__title' }, [cat.name]), countEl]),
        list,
      ]);
      dirGrid.appendChild(colEl);
      return { colEl, countEl, items };
    });

    const filterOptions = [
      { id: 'all', label: `All (${totalCount})` },
      { id: 'interactive', label: `Interactive (${interactiveCount})` },
      { id: 'css', label: `Pure CSS (${pureCssCount})` },
    ];
    const filterRow = el('div', { class: 'docs-pill-row', role: 'group', 'aria-label': 'Filter component directory' });
    const filterBtns = filterOptions.map((opt) => {
      const btn = el(
        'button',
        { type: 'button', class: 'docs-action-pill docs-filter-pill m3-state-layer', 'aria-pressed': opt.id === 'all' ? 'true' : 'false' },
        [opt.label],
      );
      btn.addEventListener('click', () => {
        activeDirFilter = opt.id;
        filterBtns.forEach((b, i) => b.setAttribute('aria-pressed', filterOptions[i].id === activeDirFilter ? 'true' : 'false'));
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

    const directoryPane = el('div', { class: 'docs-directory-pane' }, [
      el('div', { class: 'docs-directory-head' }, [
        el('h2', { id: 'overview-directory-heading', class: 'docs-section__title docs-section__title--tight' }, ['Component Directory']),
        filterRow,
      ]),
      dirGrid,
    ]);

    return el('section', { class: 'docs-section', 'aria-labelledby': 'overview-directory-heading' }, [
      el('div', { class: 'docs-editorial-split' }, [miniWorkspace, directoryPane]),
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
            if (cliCopyBtn.isConnected) cliCopyBtn.replaceChildren(createIconSvg('copy', { size: 16 }), 'Copy');
          }, 1500);
          showSnackbar({ message: 'Copied: npx m3x init' });
        }
      });
      registerCleanup(() => {
        if (cliCopyTimer) clearTimeout(cliCopyTimer);
      });
    }

    const seedBtns = Array.from(container.querySelectorAll('[data-hero-seed]'));
    const syncSeedSwatches = () => {
      const st = themeApi.getState();
      const resolved = (st.scheme === 'custom' ? normalizeHex(st.seedColor) : null) || SCHEME_PREVIEW[st.scheme] || '#6750A4';
      for (const btn of seedBtns) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-hero-seed') === resolved ? 'true' : 'false');
      }
    };
    for (const btn of seedBtns) {
      btn.addEventListener('click', () => {
        const hex = btn.getAttribute('data-hero-seed');
        if (hex) themeApi.applySeedColor(hex);
      });
    }

    const heroSwitch = container.querySelector('#hero-demo-switch');
    const syncHeroSwitch = () => {
      if (!heroSwitch) return;
      const isExpr = themeApi.getState().motion !== 'standard';
      heroSwitch.checked = isExpr;
      heroSwitch.setAttribute('aria-checked', isExpr ? 'true' : 'false');
    };
    heroSwitch?.addEventListener('change', () => {
      themeApi.setMotion(heroSwitch.checked ? 'expressive' : 'standard');
    });

    // rAF-coalesced shape & wavy progress scrub (zero laggy rotate transition)
    const heroSlider = container.querySelector('#hero-progress-slider');
    const heroProgress = container.querySelector('#hero-wavy-progress');
    const heroValueReadout = container.querySelector('#hero-progress-value');
    const heroMorphSvg = container.querySelector('#hero-morph-svg');
    const heroMorphPath = container.querySelector('#hero-morph-path');
    let scrubRaf = 0;
    let pendingScrubVal = 72;

    const applyScrubValue = (rawVal) => {
      const val = Math.max(10, Math.min(100, Number(rawVal) || 72));
      const shape = HERO_SHAPES[Math.min(HERO_SHAPES.length - 1, Math.floor(((val - 10) / 91) * HERO_SHAPES.length))];
      if (heroValueReadout) heroValueReadout.textContent = `${val}% · ${shape.label}`;
      if (heroProgress) {
        const progressInst = getInstance(heroProgress, 'progress-indicator');
        if (progressInst?.setValue) progressInst.setValue(val);
        else {
          heroProgress.setAttribute('aria-valuenow', String(val));
          heroProgress.style.setProperty('--_m3-progress-pct', String(val));
          heroProgress.style.setProperty('--_m3-progress-ratio', String(val / 100));
        }
      }
      if (heroMorphSvg && heroMorphPath) {
        heroMorphPath.setAttribute('d', shape.path);
        heroMorphSvg.style.transform = `rotate(${((val - 10) * 1.6).toFixed(0)}deg)`;
      }
    };

    heroSlider?.addEventListener('input', () => {
      pendingScrubVal = heroSlider.value;
      if (scrubRaf) return;
      scrubRaf = requestAnimationFrame(() => {
        scrubRaf = 0;
        applyScrubValue(pendingScrubVal);
      });
    });
    applyScrubValue(heroSlider?.value || 72);

    const onThemeSync = () => {
      syncSeedSwatches();
      syncHeroSwitch();
    };
    document.addEventListener('m3x:docs-theme-updated', onThemeSync);
    registerCleanup(() => {
      if (scrubRaf) cancelAnimationFrame(scrubRaf);
      document.removeEventListener('m3x:docs-theme-updated', onThemeSync);
    });

    syncSeedSwatches();
    syncHeroSwitch();
  }

  function hydrateOverviewView({ cloneFromProto = false } = {}) {
    let overviewRoot = cloneFromProto ? null : viewHost.querySelector('[data-ssr-overview]');
    if (!overviewRoot && ssrOverviewProto) {
      overviewRoot = ssrOverviewProto.cloneNode(true);
      mountView(overviewRoot);
      initAllComponents(overviewRoot);
    }
    if (!overviewRoot) return;

    const specEl = overviewRoot.querySelector('#hero-spec-line');
    if (specEl && catalog?.stats) {
      const s = catalog.stats;
      specEl.textContent = `${s.totalComponents} components · ${s.totalCategories} categories · 35 shapes · 0 runtime deps`;
    }

    wireHeroInteractiveSurface(overviewRoot);

    const dynamicHost = overviewRoot.querySelector('#overview-dynamic-sections') || el('div', { id: 'overview-dynamic-sections' });
    dynamicHost.replaceChildren(buildEditorialShowcaseSection());
    if (!dynamicHost.parentNode) overviewRoot.appendChild(dynamicHost);
    initAllComponents(dynamicHost);
  }

  // =========================================================================
  // Component Detail Page (Lazy preview.js + code-viewer.js)
  // =========================================================================
  async function loadComponentDetail(name) {
    if (componentDetailCache.has(name)) return componentDetailCache.get(name);
    const summary = componentByName.get(name);
    if (summary?.code && Array.isArray(summary.demos)) {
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
        for (const c of fullCat.components || []) componentDetailCache.set(c.name, c);
        return componentDetailCache.get(name) || null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function renderRouteError(err, onRetry) {
    const retryBtn = el('button', { type: 'button', class: 'm3-button m3-button--filled' }, [
      el('span', { class: 'm3-button__label' }, ['Retry']),
    ]);
    retryBtn.addEventListener('click', onRetry);
    mountView(
      el('div', { class: 'docs-error-panel', role: 'alert' }, [
        el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Failed to Load View']),
        el('p', { class: 'docs-page-lead' }, [
          `Unable to load module (${err instanceof Error ? err.message : String(err)}). Check your connection and retry.`,
        ]),
        retryBtn,
      ]),
    );
  }

  async function renderComponentView(name, token) {
    const [, , comp, previewMod, codeMod] = await Promise.all([
      ensureViewsStylesheet(),
      ensureExtendedRuntime(),
      loadComponentDetail(name),
      importWithRetry(() => import('./preview.js'), './preview.js'),
      importWithRetry(() => import('./code-viewer.js'), './code-viewer.js'),
    ]);
    if (token !== routeRenderToken) return;

    if (!comp) {
      mountView(
        el('div', { class: 'docs-error-panel' }, [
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

    const aiDocUrl = getComponentAiUrl(comp.name);
    const copyAiBtn = createCopyButton({
      getText: aiDocUrl,
      label: 'Copy .md',
      copiedLabel: 'Copied',
      icon: 'doc',
      title: `Copy agent markdown doc URL: ${aiDocUrl}`,
      ariaLabel: `Copy Markdown doc URL for ${comp.title}`,
      snackbarMessage: `Copied ${aiDocUrl}`,
      duration: 1600,
    });
    const cliBar = createCliCopyBar(`npx m3x add ${comp.name}`);
    const workbench = createPreviewWorkbench(comp);
    const codeViewer = createTabbedCodeViewer(comp);

    root._m3xCleanup = () => {
      copyAiBtn._m3xCleanup?.();
      cliBar._m3xCleanup?.();
      workbench._m3xCleanup?.();
      codeViewer._m3xCleanup?.();
    };

    const demoCount = comp.demos?.length || 0;
    const metaLine = `${comp.category} · ${comp.interactive ? 'ES6 Interactive' : 'Pure CSS'} · ${demoCount} Demo${demoCount === 1 ? '' : 's'}`;

    root.append(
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
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-preview-heading' }, [
        el('h2', { id: 'comp-preview-heading', class: 'docs-section__title' }, ['Live Preview Workbench']),
        workbench,
      ]),
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-code-heading' }, [
        el('h2', { id: 'comp-code-heading', class: 'docs-section__title' }, ['Source Code, CDN & CLI']),
        codeViewer,
      ]),
    );

    if (comp.expressiveFeatures?.length) {
      root.appendChild(
        el('section', { class: 'docs-section', 'aria-labelledby': 'comp-spec-heading' }, [
          el('h2', { id: 'comp-spec-heading', class: 'docs-section__title' }, ['Expressive Specifications']),
          el('ul', { class: 'docs-spec-list' }, comp.expressiveFeatures.map((feat) => el('li', {}, [feat]))),
        ]),
      );
    }

    const variants = Array.isArray(comp.variants) ? comp.variants : [];
    const states = Array.isArray(comp.states) ? comp.states : [];
    if (variants.length > 0 || states.length > 0) {
      const varSection = el('section', { class: 'docs-section', 'aria-labelledby': 'comp-variants-heading' }, [
        el('h2', { id: 'comp-variants-heading', class: 'docs-section__title' }, ['Variants & Interaction States']),
      ]);

      if (variants.length > 0) {
        const tbody = el('tbody');
        for (const v of variants) {
          const selBtn = el('button', { type: 'button', class: 'docs-selector-btn', title: 'Copy selector' }, [v.selector]);
          selBtn.addEventListener('click', async () => {
            if (await copyTextToClipboard(v.selector)) showSnackbar({ message: `Copied selector: ${v.selector}` });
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
                el('tr', {}, ['Group', 'Name', 'Selector / Class', 'Description'].map((h) => el('th', { scope: 'col' }, [h]))),
              ]),
              tbody,
            ]),
          ]),
        );
      }

      if (states.length > 0) {
        varSection.appendChild(
          el('p', { class: 'docs-states-line' }, [el('strong', {}, ['Supported States: ']), states.join(' · ')]),
        );
      }
      root.appendChild(varSection);
    }

    // Deduplicate normalized accessibility bullets (eliminates duplicate "Reduced motion" lines)
    const a11y = comp.accessibility || {};
    const roleText = a11y.role || (Array.isArray(a11y.roles) ? a11y.roles.join(', ') : 'Semantic HTML5');
    const seenA11y = new Set();
    const a11yBullets = [];
    const pushBullet = (prefix, text) => {
      const normalized = `${prefix} ${text}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const textOnly = String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!textOnly || seenA11y.has(normalized) || seenA11y.has(textOnly)) return;
      // Also collapse duplicate "reduced motion" bullets if one already covers it
      if (prefix === 'Reduced Motion:' && [...seenA11y].some((s) => s.includes('reduced motion'))) return;
      seenA11y.add(normalized);
      seenA11y.add(textOnly);
      a11yBullets.push(prefix ? el('li', {}, [el('strong', {}, [`${prefix} `]), text]) : el('li', {}, [text]));
    };

    pushBullet('Role:', roleText);
    for (const k of a11y.keyboard || []) pushBullet('Keyboard:', k);
    for (const a of a11y.aria || []) pushBullet('ARIA:', a);
    for (const n of a11y.notes || []) pushBullet('', n);
    if (a11y.reducedMotion) pushBullet('Reduced Motion:', a11y.reducedMotion);

    const regDeps = comp.registryDependencies || [];
    const coreDeps = comp.coreDependencies || [];
    const depChildren = [
      regDeps.length > 0
        ? el('div', { class: 'docs-dep-block' }, [
            el('div', { class: 'm3-label-medium docs-dep-block__title' }, ['Registry Dependencies (auto-installed via CLI):']),
            el('div', { class: 'docs-pill-row' }, regDeps.map((dep) => el('a', { href: `#component/${dep}`, class: 'docs-comp-chip' }, [componentByName.get(dep)?.title || dep]))),
          ])
        : el('p', { class: 'docs-muted-note' }, ['No component dependencies — standalone module.']),
      el('div', { class: 'docs-dep-block' }, [
        el('div', { class: 'm3-label-medium docs-dep-block__title' }, ['Core Helpers:']),
        el('div', { class: 'docs-pill-row' }, coreDeps.length ? coreDeps.map((cd) => el('span', { class: 'docs-modality-tag' }, [cd])) : [el('span', { class: 'docs-modality-tag' }, ['None (CSS only)'])]),
      ]),
    ];

    root.appendChild(
      el('section', { class: 'docs-section', 'aria-labelledby': 'comp-a11y-heading' }, [
        el('h2', { id: 'comp-a11y-heading', class: 'docs-section__title' }, ['Accessibility & Dependencies']),
        el('div', { class: 'docs-info-grid' }, [
          el('div', { class: 'docs-info-card' }, [el('h3', {}, ['Accessibility & Keyboard']), el('ul', {}, a11yBullets)]),
          el('div', { class: 'docs-info-card' }, [el('h3', {}, ['Composition & Dependencies']), ...depChildren]),
        ]),
      ]),
    );

    const tokens = Array.isArray(comp.tokens) ? comp.tokens : [];
    if (tokens.length > 0) {
      const buckets = new Map([...TOKEN_FAMILIES.map((f) => [f.id, []]), ['other', []]]);
      for (const tok of tokens) buckets.get(classifyTokenFamily(tok)).push(tok);

      const tokenGroupsEl = el('div', { class: 'docs-token-groups' });
      for (const fam of [...TOKEN_FAMILIES, { id: 'other', label: 'Other Tokens' }]) {
        const famTokens = buckets.get(fam.id) || [];
        if (famTokens.length === 0) continue;
        const cloud = el('div', { class: 'docs-token-cloud' });
        for (const tok of famTokens) {
          const ref = `var(${tok})`;
          const dot = fam.id === 'color' ? el('span', { class: 'docs-token-dot', 'aria-hidden': 'true' }) : null;
          if (dot) dot.style.backgroundColor = ref;
          const chip = el('button', { type: 'button', class: 'docs-selector-btn', title: `Copy ${ref}` }, [...(dot ? [dot] : []), tok]);
          chip.addEventListener('click', async () => {
            if (await copyTextToClipboard(ref)) showSnackbar({ message: `Copied ${ref}` });
          });
          cloud.appendChild(chip);
        }
        tokenGroupsEl.appendChild(
          el('div', { class: 'docs-token-group' }, [el('h3', { class: 'docs-token-group__title' }, [`${fam.label} (${famTokens.length})`]), cloud]),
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

    const idx = orderedComponents.findIndex((c) => c.name === comp.name);
    const prevComp = idx > 0 ? orderedComponents[idx - 1] : null;
    const nextComp = idx >= 0 && idx < orderedComponents.length - 1 ? orderedComponents[idx + 1] : null;
    root.appendChild(
      el('nav', { class: 'docs-pager', 'aria-label': 'Component pagination' }, [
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
      ]),
    );

    mountView(root);
    initAllComponents(workbench);
  }

  // =========================================================================
  // Route Dispatcher (Lazy Code-Splitting + CSS Splitting + Retry Recovery)
  // =========================================================================
  async function renderCurrentRoute({ scrollTop = true } = {}) {
    if (!catalog) return;
    const token = ++routeRenderToken;
    const route = parseHashRoute();
    syncNavHighlights();

    try {
      if (route.view === 'overview') {
        hydrateOverviewView({ cloneFromProto: !viewHost.querySelector('[data-ssr-overview]') });
        document.title = 'M3X UI — Material 3 Expressive Vanilla Components & Token Studio';
        scheduleAssetWarmup(() => void ensureAppearanceController());
      } else if (route.view === 'installation') {
        const [, { renderInstallationView }] = await Promise.all([
          ensureViewsStylesheet(),
          importWithRetry(() => import('./view-guides.js'), './view-guides.js'),
        ]);
        if (token !== routeRenderToken) return;
        mountView(renderInstallationView({ registerCleanup }));
        document.title = 'Installation & CLI — M3X UI';
      } else if (route.view === 'cdn') {
        const [, { renderCdnView }] = await Promise.all([
          ensureViewsStylesheet(),
          importWithRetry(() => import('./view-cdn.js'), './view-cdn.js'),
        ]);
        if (token !== routeRenderToken) return;
        mountView(renderCdnView({ catalog, componentByName, registerCleanup }));
        document.title = 'CDN & AI Docs — M3X UI';
      } else if (route.view === 'architecture') {
        const [, { renderArchitectureView }] = await Promise.all([
          ensureViewsStylesheet(),
          importWithRetry(() => import('./view-guides.js'), './view-guides.js'),
        ]);
        if (token !== routeRenderToken) return;
        mountView(renderArchitectureView({ registerCleanup }));
        document.title = 'Architecture & Philosophy — M3X UI';
      } else if (route.view === 'tokens') {
        const [, , { renderTokenStudio }] = await Promise.all([
          ensureViewsStylesheet(),
          ensureExtendedRuntime(),
          importWithRetry(() => import('./token-studio.js'), './token-studio.js'),
        ]);
        if (token !== routeRenderToken) return;
        cleanupViewHost();
        renderTokenStudio(viewHost, { themeApi, onThemeSync: syncTopbarControls, registerCleanup });
        document.title = 'Design Tokens & Theme Studio — M3X UI';
      } else if (route.view === 'component') {
        const compSummary = componentByName.get(route.name);
        document.title = compSummary ? `${compSummary.title} — M3X UI` : 'Component — M3X UI';
        await renderComponentView(route.name, token);
        if (token !== routeRenderToken) return;
      }
    } catch (err) {
      if (token !== routeRenderToken) return;
      renderRouteError(err, () => void renderCurrentRoute({ scrollTop }));
    }

    syncNavHighlights();
    if (scrollTop) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  window.addEventListener('hashchange', () => void renderCurrentRoute({ scrollTop: true }));

  try {
    let response = await fetch('./data/catalog-index.json');
    if (!response.ok) response = await fetch('./data/catalog.json');
    if (!response.ok) throw new Error(`HTTP ${response.status} while loading catalog index`);
    catalog = await response.json();
    orderedComponents = Array.isArray(catalog.components) ? catalog.components : [];
    componentByName = new Map(orderedComponents.map((c) => [c.name, c]));

    renderNavTree(sidebarNav, { isMobileDrawer: false });
    if (window.matchMedia?.('(max-width: 960px)').matches) {
      ensureMobileDrawerNav();
    }
    syncTopbarControls();
    await renderCurrentRoute({ scrollTop: false });
  } catch (err) {
    mountView(
      el('div', { class: 'docs-error-panel', role: 'alert' }, [
        el('h1', { id: 'docs-main-heading', class: 'docs-page-title' }, ['Failed to Load Catalog']),
        el('p', { class: 'docs-page-lead' }, [
          `Unable to fetch ./data/catalog-index.json (${err instanceof Error ? err.message : String(err)}). Make sure you serve the workspace over HTTP using bun scripts/serve.mjs.`,
        ]),
      ]),
    );
  }
}

main();
