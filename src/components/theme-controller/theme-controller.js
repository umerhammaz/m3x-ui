import {
  announce,
  createRovingTabindex,
  createScope,
  deleteInstance,
  el,
  emit,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';
import {
  applySeedColor,
  clearSeedColor,
  initTheme,
  setMaterial,
  setMotion,
  setScheme,
  setTheme,
} from '../../core/theme.js';

const COMPONENT_NAME = 'theme-controller';
const SVG_NS = 'http://www.w3.org/2000/svg';
const ALL_SECTIONS = 'theme,scheme,motion,material';

const ICON_PATHS = {
  light: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1Zm0 17a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1ZM4.22 4.22a1 1 0 0 1 1.42 0l1.41 1.42a1 1 0 1 1-1.41 1.41L4.22 5.64a1 1 0 0 1 0-1.42Zm12.73 12.73a1 1 0 0 1 1.41 0l1.42 1.41a1 1 0 1 1-1.42 1.42l-1.41-1.42a1 1 0 0 1 0-1.41ZM2 12a1 1 0 0 1 1-1h2a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1Zm17 0a1 1 0 0 1 1-1h2a1 1 0 1 1 0 2h-2a1 1 0 0 1-1-1ZM7.05 16.95a1 1 0 0 1 0 1.41l-1.41 1.42a1 1 0 1 1-1.42-1.42l1.42-1.41a1 1 0 0 1 1.41 0Zm12.73-12.73a1 1 0 0 1 0 1.42l-1.42 1.41a1 1 0 1 1-1.41-1.41l1.41-1.42a1 1 0 0 1 1.42 0Z',
  dark: 'M12.34 2.02A9.99 9.99 0 0 0 2 12a10 10 0 0 0 10 10 9.99 9.99 0 0 0 9.58-7.14 1 1 0 0 0-1.31-1.22A7.96 7.96 0 0 1 17 14.33 8 8 0 0 1 9.67 7c0-1.15.24-2.25.69-3.27a1 1 0 0 0-1.02-1.71Z',
  system: 'M4 5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h6v2H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-2v-2h6a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H4Zm0 2h16v9H4V7Z',
};

function buildSvgIcon(doc, key) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICON_PATHS[key] || ICON_PATHS.system);
  svg.appendChild(path);
  return svg;
}

function buildDefaultControls(container, options = {}) {
  const doc = container.ownerDocument || document;
  const rawSections = (options.sections ?? container.dataset.m3Sections ?? '').trim();
  const isCompact = container.classList.contains('m3-theme-controller--compact');
  const wantedList = (rawSections || (isCompact ? 'theme' : ALL_SECTIONS))
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const wanted = new Set(wantedList.length ? wantedList : ['theme']);

  const makeBtn = (attr, value, pressed, children) =>
    el('button', { type: 'button', class: 'm3-theme-controller__btn', [attr]: value, 'aria-pressed': String(pressed) }, children);
  const makeSection = (title, groupLabel, buttons) =>
    el('div', { class: 'm3-theme-controller__section' }, [
      el('p', { class: 'm3-theme-controller__label' }, [title]),
      el('div', { class: 'm3-theme-controller__group', role: 'group', 'aria-label': groupLabel }, buttons),
    ]);

  if (!container.hasAttribute('aria-label') && !container.hasAttribute('aria-labelledby')) {
    if (!container.hasAttribute('role') && container.tagName !== 'SECTION') {
      container.setAttribute('role', 'group');
    }
    container.setAttribute(
      'aria-label',
      wanted.size === 1 && wanted.has('theme') ? 'Theme mode' : 'Theme and motion settings',
    );
  }

  const sections = [];
  if (wanted.has('theme')) {
    sections.push(
      makeSection('Theme Mode', 'Theme mode', [
        makeBtn('data-m3-set-theme', 'light', false, [buildSvgIcon(doc, 'light'), 'Light']),
        makeBtn('data-m3-set-theme', 'dark', false, [buildSvgIcon(doc, 'dark'), 'Dark']),
        makeBtn('data-m3-set-theme', 'system', true, [buildSvgIcon(doc, 'system'), 'System']),
      ]),
    );
  }
  if (wanted.has('scheme')) {
    sections.push(
      makeSection(
        'Color Scheme',
        'Color scheme',
        [
          ['baseline', 'Baseline'],
          ['berry', 'Berry'],
          ['ocean', 'Ocean'],
          ['forest', 'Forest'],
          ['monochrome', 'Monochrome'],
        ].map(([id, label]) =>
          makeBtn('data-m3-set-scheme', id, id === 'baseline', [
            el('span', {
              class: `m3-theme-controller__swatch m3-theme-controller__swatch--${id}`,
              ...(id === 'baseline' ? {} : { 'data-m3-scheme': id }),
              'aria-hidden': 'true',
            }),
            label,
          ]),
        ),
      ),
    );
  }
  if (wanted.has('motion')) {
    sections.push(
      makeSection('Motion Physics', 'Spring motion', [
        makeBtn('data-m3-set-motion', 'expressive', true, ['Expressive']),
        makeBtn('data-m3-set-motion', 'standard', false, ['Standard']),
      ]),
    );
  }
  if (wanted.has('material')) {
    sections.push(
      makeSection('Material Surface', 'Material surface', [
        makeBtn('data-m3-set-material', 'glass', true, ['Glass']),
        makeBtn('data-m3-set-material', 'solid', false, ['Solid']),
      ]),
    );
  }

  container.append(...sections);
}

/**
 * Wires a theme-controller widget to `src/core/theme.js` (Mode, Scheme, Motion, Material, Seed).
 * Uses ref-counted shared theme initialization, rAF-coalesced live seed updates,
 * horizontal roving focus per control group, and cross-controller synchronization.
 *
 * @param {HTMLElement} element
 * @param {{ target?: HTMLElement, storageKey?: string | null, sections?: string }} [options]
 */
export function createThemeController(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const doc = element.ownerDocument || document;
  const target = options.target || doc.documentElement;
  const storageKey = options.storageKey !== undefined ? options.storageKey : 'm3x-theme-prefs';

  if (!element.querySelector('[data-m3-set-theme], [data-m3-set-scheme], [data-m3-set-motion], [data-m3-set-material], [data-m3-set-seed]')) {
    buildDefaultControls(element, options);
  }

  const themeApi = target ? initTheme({ target, storageKey, preserveExisting: true }) : null;
  const scope = createScope();
  let seedRaf = 0;
  let pendingSeedHex = null;
  let syncing = false;
  let lastStateKey = '';

  for (const group of element.querySelectorAll('.m3-theme-controller__group')) {
    const roving = createRovingTabindex(group, '.m3-theme-controller__btn', {
      orientation: 'horizontal',
      wrap: true,
    });
    scope.add(() => roving.destroy());
  }

  function readState() {
    const mode = target?.getAttribute('data-m3-theme-mode') || 'system';
    const resolvedMode = target?.getAttribute('data-m3-theme') || 'light';
    const scheme = target?.getAttribute('data-m3-scheme') || 'baseline';
    const motion = target?.getAttribute('data-m3-motion') || 'expressive';
    const material = target?.getAttribute('data-m3-material') || 'glass';
    const seedColor = target?.getAttribute('data-m3-seed-color') || null;
    return { mode, resolvedMode, scheme, motion, material, seedColor };
  }

  function setPressedIfChanged(btn, pressed) {
    const next = String(pressed);
    if (btn.getAttribute('aria-pressed') !== next) {
      btn.setAttribute('aria-pressed', next);
    }
  }

  function syncUI(force = false) {
    const state = readState();
    const key = `${state.mode}|${state.resolvedMode}|${state.scheme}|${state.motion}|${state.material}|${state.seedColor || ''}`;
    if (syncing || (!force && key === lastStateKey)) return state;
    syncing = true;
    lastStateKey = key;
    try {
      for (const btn of element.querySelectorAll('[data-m3-set-theme]')) {
        setPressedIfChanged(btn, btn.dataset.m3SetTheme === state.mode);
      }
      for (const btn of element.querySelectorAll('[data-m3-set-scheme]')) {
        setPressedIfChanged(btn, btn.dataset.m3SetScheme === state.scheme);
      }
      for (const btn of element.querySelectorAll('[data-m3-set-motion]')) {
        setPressedIfChanged(btn, btn.dataset.m3SetMotion === state.motion);
      }
      for (const btn of element.querySelectorAll('[data-m3-set-material]')) {
        setPressedIfChanged(btn, btn.dataset.m3SetMaterial === state.material);
      }
      const seedInput = element.querySelector('[data-m3-set-seed]');
      if (seedInput) {
        const want = state.seedColor || seedInput.dataset.default || seedInput.getAttribute('value') || '#6750A4';
        if (seedInput.value.toUpperCase() !== want.toUpperCase()) seedInput.value = want;
      }
    } finally {
      syncing = false;
    }
    return state;
  }

  function emitChange(kind, value) {
    const state = syncUI();
    emit(element, 'm3-theme-controller:change', { kind, value, state });
  }

  const clickActions = [
    ['[data-m3-set-theme]', (b) => { const v = b.dataset.m3SetTheme; return v !== readState().mode && setTheme(v, target) && ['theme', v, `Theme mode set to ${v}`]; }],
    ['[data-m3-set-scheme]', (b) => { const v = b.dataset.m3SetScheme; return v !== readState().scheme && setScheme(v, target) && ['scheme', v, `Color scheme set to ${v}`]; }],
    ['[data-m3-set-motion]', (b) => { const v = b.dataset.m3SetMotion; return v !== readState().motion && setMotion(v, target) && ['motion', v, `Motion preset set to ${v}`]; }],
    ['[data-m3-set-material]', (b) => { const v = b.dataset.m3SetMaterial; return v !== readState().material && setMaterial(v, target) && ['material', v, `Material surface set to ${v}`]; }],
    ['[data-m3-clear-seed]', () => { if (!readState().seedColor) return null; clearSeedColor(target); return ['seed', null, 'Custom seed color cleared']; }],
  ];

  scope.on(element, 'click', (event) => {
    for (const [sel, run] of clickActions) {
      const btn = event.target?.closest?.(sel);
      if (!btn || !element.contains(btn)) continue;
      if (isDisabledElement(btn)) return;
      const res = run(btn);
      if (res) {
        announce(res[2]);
        emitChange(res[0], res[1]);
      }
      return;
    }
  });

  function flushPendingSeed() {
    seedRaf = 0;
    if (pendingSeedHex == null) return;
    const hex = pendingSeedHex;
    pendingSeedHex = null;
    const result = applySeedColor(hex, target, { persist: false });
    if (result) {
      emitChange('seed', result.seed);
    }
  }

  scope.on(element, 'input', (event) => {
    const seedInput = event.target?.closest?.('[data-m3-set-seed]');
    if (!seedInput || !element.contains(seedInput) || isDisabledElement(seedInput)) return;
    pendingSeedHex = seedInput.value;
    if (typeof requestAnimationFrame === 'function') {
      if (!seedRaf) {
        seedRaf = requestAnimationFrame(flushPendingSeed);
      }
    } else {
      flushPendingSeed();
    }
  });

  scope.on(element, 'change', (event) => {
    const seedInput = event.target?.closest?.('[data-m3-set-seed]');
    if (!seedInput || !element.contains(seedInput) || isDisabledElement(seedInput)) return;
    if (seedRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(seedRaf);
      seedRaf = 0;
    }
    pendingSeedHex = null;
    const result = applySeedColor(seedInput.value, target, { persist: true });
    if (result) {
      announce(`Custom seed color set to ${result.seed}`);
      emitChange('seed', result.seed);
    }
  });

  if (typeof MutationObserver === 'function' && target) {
    const observer = new MutationObserver(() => {
      syncUI();
    });
    observer.observe(target, {
      attributes: true,
      attributeFilter: [
        'data-m3-theme',
        'data-m3-theme-mode',
        'data-m3-scheme',
        'data-m3-motion',
        'data-m3-material',
        'data-m3-seed-color',
      ],
    });
    scope.add(() => observer.disconnect());
  }

  scope.add(() => {
    if (seedRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(seedRaf);
      seedRaf = 0;
    }
    pendingSeedHex = null;
  });

  syncUI();

  const instance = {
    element,
    target,
    getState: readState,
    setTheme: (mode) => {
      const res = setTheme(mode, target);
      syncUI();
      return res;
    },
    setScheme: (scheme) => {
      const res = setScheme(scheme, target);
      syncUI();
      return res;
    },
    setMotion: (motion) => {
      const res = setMotion(motion, target);
      syncUI();
      return res;
    },
    setMaterial: (material) => {
      const res = setMaterial(material, target);
      syncUI();
      return res;
    },
    applySeedColor: (hex, seedOpts) => {
      const res = applySeedColor(hex, target, seedOpts);
      syncUI();
      return res;
    },
    clearSeedColor: () => {
      clearSeedColor(target);
      syncUI();
    },
    sync: () => syncUI(true),
    destroy() {
      scope.cleanup();
      themeApi?.destroy?.();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-theme-controller` and `[data-m3-theme-controller]` widgets within `root`.
 * @param {ParentNode} [root=document]
 */
export function initThemeController(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, '.m3-theme-controller, [data-m3-theme-controller]')
    .map((node) => createThemeController(node))
    .filter(Boolean);
}

registerComponent(COMPONENT_NAME, initThemeController, '.m3-theme-controller, [data-m3-theme-controller]');
