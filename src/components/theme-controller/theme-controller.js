import {
  announce,
  createScope,
  deleteInstance,
  el,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';
import {
  applySeedColor,
  clearSeedColor,
  initTheme,
  setMotion,
  setScheme,
  setTheme,
} from '../../core/theme.js';

const COMPONENT_NAME = 'theme-controller';
const SVG_NS = 'http://www.w3.org/2000/svg';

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

function buildDefaultControls(container) {
  const doc = container.ownerDocument || document;
  const isCompact = container.classList.contains('m3-theme-controller--compact');

  const modeGroup = el('div', { class: 'm3-theme-controller__group', role: 'group', 'aria-label': 'Theme mode' }, [
    el('button', { type: 'button', class: 'm3-theme-controller__btn', 'data-m3-set-theme': 'light', 'aria-pressed': 'false' }, [
      buildSvgIcon(doc, 'light'),
      'Light',
    ]),
    el('button', { type: 'button', class: 'm3-theme-controller__btn', 'data-m3-set-theme': 'dark', 'aria-pressed': 'false' }, [
      buildSvgIcon(doc, 'dark'),
      'Dark',
    ]),
    el('button', { type: 'button', class: 'm3-theme-controller__btn', 'data-m3-set-theme': 'system', 'aria-pressed': 'true' }, [
      buildSvgIcon(doc, 'system'),
      'System',
    ]),
  ]);

  const schemeOptions = [
    { id: 'baseline', label: 'Baseline' },
    { id: 'berry', label: 'Berry' },
    { id: 'ocean', label: 'Ocean' },
    { id: 'forest', label: 'Forest' },
  ];

  const schemeGroup = el(
    'div',
    { class: 'm3-theme-controller__group', role: 'group', 'aria-label': 'Color scheme' },
    schemeOptions.map((item) =>
      el(
        'button',
        {
          type: 'button',
          class: 'm3-theme-controller__btn',
          'data-m3-set-scheme': item.id,
          'aria-pressed': item.id === 'baseline' ? 'true' : 'false',
        },
        [
          el('span', {
            class: `m3-theme-controller__swatch m3-theme-controller__swatch--${item.id}`,
            ...(item.id === 'baseline' ? {} : { 'data-m3-scheme': item.id }),
            'aria-hidden': 'true',
          }),
          item.label,
        ],
      ),
    ),
  );

  const motionGroup = el('div', { class: 'm3-theme-controller__group', role: 'group', 'aria-label': 'Spring motion' }, [
    el('button', { type: 'button', class: 'm3-theme-controller__btn', 'data-m3-set-motion': 'expressive', 'aria-pressed': 'true' }, [
      'Expressive',
    ]),
    el('button', { type: 'button', class: 'm3-theme-controller__btn', 'data-m3-set-motion': 'standard', 'aria-pressed': 'false' }, [
      'Standard',
    ]),
  ]);

  const sections = [
    el('div', { class: 'm3-theme-controller__section' }, [
      el('p', { class: 'm3-theme-controller__label' }, ['Theme Mode']),
      modeGroup,
    ]),
    el('div', { class: 'm3-theme-controller__section' }, [
      el('p', { class: 'm3-theme-controller__label' }, ['Color Scheme']),
      schemeGroup,
    ]),
    el('div', { class: 'm3-theme-controller__section' }, [
      el('p', { class: 'm3-theme-controller__label' }, ['Motion Physics']),
      motionGroup,
    ]),
  ];

  if (!container.hasAttribute('aria-label') && !container.hasAttribute('aria-labelledby')) {
    if (!container.hasAttribute('role') && container.tagName !== 'SECTION') {
      container.setAttribute('role', 'group');
    }
    container.setAttribute('aria-label', 'Theme and motion settings');
  }

  if (isCompact) {
    container.append(sections[0], sections[1], sections[2]);
  } else {
    container.append(...sections);
  }
}

/**
 * Wires a theme-controller widget to `src/core/theme.js` (Mode, Scheme, Motion, Seed).
 *
 * @param {HTMLElement} element
 * @param {{ target?: HTMLElement, storageKey?: string | null }} [options]
 */
export function createThemeController(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const doc = element.ownerDocument || document;
  const target = options.target || doc.documentElement;
  const storageKey = options.storageKey !== undefined ? options.storageKey : 'm3x-theme-prefs';

  if (
    !element.querySelector('[data-m3-set-theme], [data-m3-set-scheme], [data-m3-set-motion]')
  ) {
    buildDefaultControls(element);
  }

  let themeApi = null;
  if (target && !target.hasAttribute('data-m3-theme-mode')) {
    themeApi = initTheme({ target, storageKey });
  }

  const scope = createScope();

  function readState() {
    const mode = target?.getAttribute('data-m3-theme-mode') || 'system';
    const resolvedMode = target?.getAttribute('data-m3-theme') || 'light';
    const scheme = target?.getAttribute('data-m3-scheme') || 'baseline';
    const motion = target?.getAttribute('data-m3-motion') || 'expressive';
    const seedColor = target?.getAttribute('data-m3-seed-color') || null;
    return { mode, resolvedMode, scheme, motion, seedColor };
  }

  function setPressedIfChanged(btn, pressed) {
    const next = String(pressed);
    if (btn.getAttribute('aria-pressed') !== next) {
      btn.setAttribute('aria-pressed', next);
    }
  }

  function syncUI() {
    const state = readState();

    for (const btn of element.querySelectorAll('[data-m3-set-theme]')) {
      setPressedIfChanged(btn, btn.dataset.m3SetTheme === state.mode);
    }

    for (const btn of element.querySelectorAll('[data-m3-set-scheme]')) {
      setPressedIfChanged(btn, btn.dataset.m3SetScheme === state.scheme);
    }

    for (const btn of element.querySelectorAll('[data-m3-set-motion]')) {
      setPressedIfChanged(btn, btn.dataset.m3SetMotion === state.motion);
    }

    const seedInput = element.querySelector('[data-m3-set-seed]');
    if (seedInput && state.seedColor && seedInput.value.toUpperCase() !== state.seedColor.toUpperCase()) {
      seedInput.value = state.seedColor;
    }

    return state;
  }

  function emitChange(kind, value) {
    const state = syncUI();
    element.dispatchEvent(
      new CustomEvent('m3-theme-controller:change', {
        bubbles: true,
        detail: { kind, value, state },
      }),
    );
  }

  scope.on(element, 'click', (event) => {
    const themeBtn = event.target?.closest?.('[data-m3-set-theme]');
    if (themeBtn && element.contains(themeBtn)) {
      const mode = themeBtn.dataset.m3SetTheme;
      const resolved = setTheme(mode, target);
      if (resolved) {
        announce(`Theme mode set to ${mode}`);
        emitChange('theme', mode);
      }
      return;
    }

    const schemeBtn = event.target?.closest?.('[data-m3-set-scheme]');
    if (schemeBtn && element.contains(schemeBtn)) {
      const scheme = schemeBtn.dataset.m3SetScheme;
      const applied = setScheme(scheme, target);
      if (applied) {
        announce(`Color scheme set to ${scheme}`);
        emitChange('scheme', scheme);
      }
      return;
    }

    const motionBtn = event.target?.closest?.('[data-m3-set-motion]');
    if (motionBtn && element.contains(motionBtn)) {
      const motion = motionBtn.dataset.m3SetMotion;
      const applied = setMotion(motion, target);
      if (applied) {
        announce(`Motion preset set to ${motion}`);
        emitChange('motion', motion);
      }
      return;
    }

    const clearSeedBtn = event.target?.closest?.('[data-m3-clear-seed]');
    if (clearSeedBtn && element.contains(clearSeedBtn)) {
      clearSeedColor(target);
      announce('Custom seed color cleared');
      emitChange('seed', null);
    }
  });

  scope.on(element, 'input', (event) => {
    const seedInput = event.target?.closest?.('[data-m3-set-seed]');
    if (!seedInput || !element.contains(seedInput)) return;
    const result = applySeedColor(seedInput.value, target);
    if (result) {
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
        'data-m3-seed-color',
      ],
    });
    scope.add(() => observer.disconnect());
  }

  if (!themeApi && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    scope.on(mql, 'change', (event) => {
      if (readState().mode === 'system') {
        const expected = event.matches ? 'dark' : 'light';
        if (target?.getAttribute('data-m3-theme') !== expected) {
          setTheme('system', target);
        }
        syncUI();
      }
    });
  }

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
    applySeedColor: (hex) => {
      const res = applySeedColor(hex, target);
      syncUI();
      return res;
    },
    clearSeedColor: () => {
      clearSeedColor(target);
      syncUI();
    },
    sync: syncUI,
    destroy() {
      scope.cleanup();
      themeApi?.destroy?.();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Initializes all `[data-m3-theme-controller]` widgets within `root`.
 * @param {ParentNode} [root=document]
 */
export function initThemeController(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const targets = [];
  if (root.nodeType === 1 && root.matches?.('[data-m3-theme-controller]')) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll('[data-m3-theme-controller]'));
  return targets.map((node) => createThemeController(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initThemeController);
