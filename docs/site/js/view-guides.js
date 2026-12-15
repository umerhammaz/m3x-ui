/**
 * M3X UI Installation & Architecture Views (Lazy Module)
 * Loaded dynamically only when navigating to #installation or #architecture.
 */

import { animateSpring, el, M3_SPRINGS, prefersReducedMotion } from './m3x-shell.js';
import { bindTablistKeys, createCopyButton, createIconSvg, createSegGroup } from './icons.js';
import { createCodeBlock } from './code-viewer.js';

const SPRING_COMPARISON_PAIRS = [
  {
    id: 'fast',
    label: 'Fast Spatial',
    expressiveKey: 'expressiveFastSpatial',
    standardKey: 'standardFastSpatial',
    expressiveMeta: '330ms · slight overshoot',
    standardMeta: '149ms · critically damped',
  },
  {
    id: 'default',
    label: 'Default Spatial',
    expressiveKey: 'expressiveDefaultSpatial',
    standardKey: 'standardDefaultSpatial',
    expressiveMeta: '382ms · expressive bounce',
    standardMeta: '210ms · critically damped',
  },
  {
    id: 'slow',
    label: 'Slow Spatial',
    expressiveKey: 'expressiveSlowSpatial',
    standardKey: 'standardSlowSpatial',
    expressiveMeta: '526ms · deliberate settle',
    standardMeta: '321ms · critically damped',
  },
];

const CASCADE_LAYERS = [
  { order: '01', name: '@layer m3.tokens', role: 'Palette, OKLCH custom properties, shape/spacing scales, density modes, spring curves.', precedence: 'Lowest' },
  { order: '02', name: '@layer m3.base', role: 'Zero-specificity :where() surface defaults, focus rings, and reduced-motion fallbacks.', precedence: 'Low' },
  { order: '03', name: 'Unlayered Components (0,1,0)', role: 'All 43 Light-DOM component selectors — immune to host * { margin:0; padding:0 } and Tailwind Preflight.', precedence: 'Safe' },
  { order: '04', name: 'Tail Unlayered Utilities (0,1,0)', role: '.m3-glass, .m3-state-layer, .m3-stack, .m3-row, .m3-grid, .m3-prose, shapes, and elevations.', precedence: 'High' },
  { order: '05', name: 'Your App CSS (after M3X)', role: 'Clean single-class overrides win by source order with zero !important. Tailwind v4: @import "m3x.min.css" layer(components);', precedence: 'Wins', isApp: true },
];

const MATERIAL_LAYERS = [
  [
    'Z0 · Base Content ("Tonal Earth")',
    'Solid M3E tonal steps (surface → surface-container-highest)',
    'None (0px)',
    '10-level corner scale; opaque by design',
    'Cards, tables, lists, text fields, accordions, banners',
  ],
  [
    'Z1 · Navigation Chrome ("Liquid Sky")',
    'Regular Glass (74% light / 76% dark · 5–7% tint)',
    'blur(12px) saturate(1.55–1.65) on ::before plate',
    '1px hairline rim; sibling rule forbids glass-on-glass',
    'App bar, nav bar/rail/drawer, floating toolbar, tabs',
  ],
  [
    'Z2 · Media Controls',
    'Clear Glass (30% light / 34% dark · 28% scrim)',
    'blur(10px) saturate(1.75)',
    'Clear scrim + text-shadow required for contrast',
    'Photo & video overlays, media HUDs',
  ],
  [
    'Z3 · Floating Overlays',
    'Overlay Glass (82% light / 84% dark)',
    'blur(16px) saturate(1.55–1.65) — cap ≤ 16px',
    'r_inner = min(r_o, max(4px, r_o − (p + b))) + squircle',
    'Dialogs, sheets, menus, popovers, tooltips, snackbars',
  ],
];

const CLI_STEPS = [
  ['# Initialize m3x.json + copy tokens & core runtime', 'init --dir ./m3x'],
  ['# List all 43 components grouped across 9 categories', 'list'],
  ['# Add components (auto-resolves dependencies such as fab and ripple)', 'add button split-button fab-menu dialog slider tabs'],
  ['# Preview writes safely without modifying files', 'add sheet --dry-run'],
  ['# Diff local customizations against the upstream registry', 'diff button'],
  ['# Generate an accessible OKLCH palette from any hex seed color', 'theme "#006874" --dir ./m3x'],
];

function buildCliCommands(prefix) {
  return CLI_STEPS.map(([comment, cmd]) => `${comment}\n${prefix} ${cmd}`).join('\n\n');
}

/**
 * Renders the Installation & CLI documentation page.
 * @param {{ registerCleanup?: (fn: () => void) => void }} [ctx]
 * @returns {HTMLElement}
 */
export function renderInstallationView({ registerCleanup } = {}) {
  const cleanups = [];
  const track = (node) => {
    if (typeof node?._m3xCleanup === 'function') cleanups.push(node._m3xCleanup);
    return node;
  };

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
    <div class="m3-dialog__header">
      <h2 id="welcome-title" class="m3-dialog__title">Hello M3X</h2>
    </div>
    <div class="m3-dialog__content">
      <p>Zero frameworks. Pure Light-DOM HTML5, CSS, and ES6.</p>
    </div>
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

  const cliRunners = [
    { id: 'npx', label: 'npx', code: buildCliCommands('npx m3x') },
    { id: 'bun', label: 'bun', code: buildCliCommands('bun cli/m3x.mjs') },
    { id: 'node', label: 'node', code: buildCliCommands('node cli/m3x.mjs') },
  ];

  let activeRunnerIdx = 0;
  const cliTabList = el('div', {
    class: 'docs-code-tabs__list',
    role: 'tablist',
    'aria-label': 'CLI package runner',
  });
  const cliCopyBtn = track(
    createCopyButton({
      getText: () => cliRunners[activeRunnerIdx].code,
      label: 'Copy Commands',
      copiedLabel: 'Copied',
      snackbarMessage: () => `Copied ${cliRunners[activeRunnerIdx].label} CLI commands`,
    }),
  );
  const cliLineBadge = el('span', { class: 'docs-code-line-count' });
  const cliPanelHost = el('div', { id: 'install-cli-panel', role: 'tabpanel', tabindex: '0' });

  const cliTabBtns = cliRunners.map((runner, idx) => {
    const btn = el(
      'button',
      {
        type: 'button',
        id: `install-cli-tab-${runner.id}`,
        class: 'docs-code-tab m3-state-layer',
        role: 'tab',
        'aria-selected': idx === 0 ? 'true' : 'false',
        tabindex: idx === 0 ? '0' : '-1',
      },
      [runner.label],
    );
    btn.addEventListener('click', () => selectRunner(idx));
    cliTabList.appendChild(btn);
    return btn;
  });
  bindTablistKeys(cliTabBtns, selectRunner);

  function selectRunner(idx) {
    activeRunnerIdx = idx;
    const runner = cliRunners[idx];
    cliTabBtns.forEach((b, i) => {
      b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      b.setAttribute('tabindex', i === idx ? '0' : '-1');
    });
    cliPanelHost.setAttribute('aria-labelledby', `install-cli-tab-${runner.id}`);
    cliLineBadge.textContent = `${runner.code.split('\n').length} lines`;
    cliCopyBtn.resetLabel?.();
    cliPanelHost.replaceChildren(
      track(
        createCodeBlock({
          code: runner.code,
          lang: 'bash',
          title: `M3X CLI (${runner.label})`,
          showHeader: false,
          collapsible: false,
        }),
      ),
    );
  }

  const cliTabsCard = el('div', { class: 'docs-code-tabs' }, [
    el('div', { class: 'docs-code-tabs__bar' }, [
      cliTabList,
      el('div', { class: 'docs-pill-row' }, [cliLineBadge, cliCopyBtn]),
    ]),
    cliPanelHost,
  ]);
  selectRunner(0);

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

  const root = el('div', { class: 'docs-install-page' }, [
    el('header', { class: 'docs-page-header' }, [
      el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Installation & CLI']),
      el('p', { class: 'docs-page-lead' }, [
        'Copy source files directly into your project with npx m3x, bun cli/m3x.mjs, or node cli/m3x.mjs, or copy snippets from any component page.',
      ]),
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['CLI Workflow (Source Ownership)']),
      cliTabsCard,
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['Project Configuration (m3x.json)']),
      track(createCodeBlock({ code: m3xJsonExample, lang: 'json', title: 'm3x.json', collapsible: false })),
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['Plain HTML5 Consumer Page']),
      track(createCodeBlock({ code: htmlExample, lang: 'html', title: 'index.html' })),
    ]),
    el('section', { class: 'docs-section' }, [
      el('div', { class: 'docs-starter-banner' }, [
        el('div', { class: 'docs-starter-banner__copy' }, [
          el('h3', { class: 'docs-starter-banner__title' }, ['Explore the Standalone Starter App']),
          el('p', { class: 'docs-starter-banner__desc' }, [
            'examples/starter-app/ runs strictly on local ./m3x/ source files added via m3x init and m3x add.',
          ]),
        ]),
        el(
          'a',
          {
            href: '../../examples/starter-app/index.html',
            class: 'm3-button m3-button--filled docs-cta-link',
          },
          [
            el('span', { class: 'm3-button__label' }, ['Open Starter App']),
            createIconSvg('external', { size: 16 }),
          ],
        ),
      ]),
    ]),
  ]);

  const cleanup = () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    cleanups.length = 0;
  };
  root._m3xCleanup = cleanup;
  registerCleanup?.(cleanup);
  return root;
}

/**
 * Renders the Architecture & Philosophy page with visual @layer stack and spring comparison.
 * @param {{ registerCleanup?: (fn: () => void) => void }} [ctx]
 * @returns {HTMLElement}
 */
export function renderArchitectureView({ registerCleanup } = {}) {
  let activePairIdx = 0;
  let raceDirection = 1;
  let activeHandles = [];

  const layerList = el('ol', { class: 'docs-layer-stack' });
  for (const layer of CASCADE_LAYERS) {
    layerList.appendChild(
      el('li', { class: layer.isApp ? 'docs-layer-row docs-layer-row--app' : 'docs-layer-row' }, [
        el('span', { class: 'docs-layer-row__order' }, [layer.order]),
        el('code', { class: 'docs-layer-row__name' }, [layer.name]),
        el('span', { class: 'docs-layer-row__desc' }, [layer.role]),
        el('span', { class: 'docs-layer-row__badge' }, [layer.precedence]),
      ]),
    );
  }

  const expPuck = el('span', { class: 'docs-spring-puck docs-spring-puck--exp' });
  const stdPuck = el('span', { class: 'docs-spring-puck docs-spring-puck--std' });
  const expRail = el('div', { class: 'docs-spring-track__rail' }, [
    el('span', { class: 'docs-spring-target', 'aria-hidden': 'true' }),
    expPuck,
  ]);
  const stdRail = el('div', { class: 'docs-spring-track__rail' }, [
    el('span', { class: 'docs-spring-target', 'aria-hidden': 'true' }),
    stdPuck,
  ]);
  const expMetaEl = el('span', { class: 'docs-spring-compare__meta' });
  const stdMetaEl = el('span', { class: 'docs-spring-compare__meta' });

  const presetSeg = createSegGroup(
    'Spatial spring speed',
    SPRING_COMPARISON_PAIRS.map((p) => ({ id: p.id, label: p.label })),
    SPRING_COMPARISON_PAIRS[0].id,
    (id) => {
      activePairIdx = Math.max(0, SPRING_COMPARISON_PAIRS.findIndex((p) => p.id === id));
      syncPairMeta();
      runComparison();
    },
  );

  const triggerCompareBtn = el(
    'button',
    { type: 'button', class: 'm3-button m3-button--filled m3-button--xs' },
    [el('span', { class: 'm3-button__label' }, ['Compare Springs'])],
  );

  function syncPairMeta() {
    const pair = SPRING_COMPARISON_PAIRS[activePairIdx];
    const expCfg = M3_SPRINGS[pair.expressiveKey];
    const stdCfg = M3_SPRINGS[pair.standardKey];
    expMetaEl.textContent = `k=${expCfg.stiffness} · c=${expCfg.damping} · ${pair.expressiveMeta}`;
    stdMetaEl.textContent = `k=${stdCfg.stiffness} · c=${stdCfg.damping} · ${pair.standardMeta}`;
  }

  function cancelActiveHandles() {
    for (const handle of activeHandles) {
      try {
        handle.cancel?.();
      } catch {
        // ignore
      }
    }
    activeHandles = [];
  }

  function runComparison() {
    cancelActiveHandles();
    const pair = SPRING_COMPARISON_PAIRS[activePairIdx];
    const from = raceDirection === 1 ? 0 : 1;
    const to = raceDirection === 1 ? 1 : 0;
    raceDirection = raceDirection === 1 ? 0 : 1;

    const lanes = [
      { key: pair.expressiveKey, puck: expPuck, rail: expRail },
      { key: pair.standardKey, puck: stdPuck, rail: stdRail },
    ];
    const widths = lanes.map((lane) => Math.max(120, lane.rail.clientWidth || 220));

    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const width = widths[i];
      if (prefersReducedMotion()) {
        lane.puck.style.transform = `translateX(${(to * width).toFixed(1)}px)`;
        continue;
      }
      activeHandles.push(
        animateSpring({
          from,
          to,
          preset: lane.key,
          onUpdate(val) {
            lane.puck.style.transform = `translateX(${(val * width).toFixed(2)}px)`;
          },
        }),
      );
    }
  }

  triggerCompareBtn.addEventListener('click', runComparison);
  syncPairMeta();

  const springCompareWidget = el('div', { class: 'docs-spring-compare' }, [
    el('div', { class: 'docs-spring-compare__head' }, [
      el('p', { class: 'docs-spring-compare__desc' }, [
        'Expressive tokens allow controlled spatial overshoot; Standard tokens settle without bounce.',
      ]),
      el('div', { class: 'docs-pill-row' }, [presetSeg.root, triggerCompareBtn]),
    ]),
    el('div', { class: 'docs-spring-compare__lanes' }, [
      el('div', { class: 'docs-spring-compare__lane' }, [
        el('div', { class: 'docs-spring-compare__label' }, [el('strong', {}, ['Expressive']), expMetaEl]),
        el('div', { class: 'docs-spring-track' }, [expRail]),
      ]),
      el('div', { class: 'docs-spring-compare__lane' }, [
        el('div', { class: 'docs-spring-compare__label' }, [el('strong', {}, ['Standard']), stdMetaEl]),
        el('div', { class: 'docs-spring-track' }, [stdRail]),
      ]),
    ]),
  ]);

  const compareRows = [
    ['Status & Spec', 'Active Material 3 Expressive reference implementation', 'Maintenance mode; excludes Material 3 Expressive', 'Coupled to specific framework runtimes or build plugins'],
    ['Distribution', 'Local source ownership via CLI or drop-in ES modules', 'Compiled Lit custom elements inside node_modules', 'Compiled runtime packages inside node_modules'],
    ['DOM & Cascade', 'Light-DOM HTML5 with explicit CSS @layer precedence', 'Shadow DOM encapsulation requiring ::part() overrides', 'Runtime CSS-in-JS or utility classes in JSX templates'],
    ['Spring Physics', 'Analytical ODE CSS linear() curves and gesture springs', 'Fixed cubic-bezier transitions', 'External JS spring dependencies required'],
  ];

  const root = el('div', { class: 'docs-arch-page' }, [
    el('header', { class: 'docs-page-header' }, [
      el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Architecture & Philosophy']),
      el('p', { class: 'docs-page-lead' }, [
        'Why M3X UI relies on Semantic Light-DOM HTML5, CSS @layer cascades, and analytical linear() springs instead of Shadow DOM wrappers.',
      ]),
    ]),
    el('section', { class: 'docs-section', 'aria-labelledby': 'arch-layers-heading' }, [
      el('h2', { id: 'arch-layers-heading', class: 'docs-section__title' }, ['Safe-Cascade Split Architecture']),
      el('p', { class: 'docs-section__subtitle' }, [
        'Tokens and :where() base defaults stay layered while components run unlayered at (0,1,0) so host resets never wipe padding or margins. Tailwind v4 users opt into layered mode via @import "m3x.min.css" layer(components);',
      ]),
      layerList,
    ]),
    el('section', { class: 'docs-section', 'aria-labelledby': 'arch-material-heading' }, [
      el('h2', { id: 'arch-material-heading', class: 'docs-section__title' }, [
        '"Tonal Earth, Liquid Sky" Layering Matrix',
      ]),
      el('p', { class: 'docs-section__subtitle' }, [
        'Content stays grounded in opaque Material 3 Expressive tonal planes while constant-blur Liquid Glass lifts only floating navigation and overlay chrome.',
      ]),
      el('div', { class: 'docs-table-wrap', tabindex: '0', role: 'region', 'aria-labelledby': 'arch-material-heading' }, [
        el('table', { class: 'docs-table docs-table--responsive' }, [
          el('caption', { class: 'docs-sr-only' }, [
            'M3X UI Z-axis layering matrix comparing Solid, Regular Glass, Clear Glass, and Overlay Glass surfaces',
          ]),
          el('thead', {}, [
            el('tr', {}, [
              el('th', { scope: 'col' }, ['Z-Axis Layer']),
              el('th', { scope: 'col' }, ['Material Mode']),
              el('th', { scope: 'col' }, ['Backdrop Filter & Blur']),
              el('th', { scope: 'col' }, ['Concentricity & Edge']),
              el('th', { scope: 'col' }, ['Surface Examples']),
            ]),
          ]),
          el('tbody', {}, MATERIAL_LAYERS.map(([layer, mode, filter, edge, examples]) =>
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, [layer]),
              el('td', { 'data-col-label': 'Material Mode' }, [mode]),
              el('td', { 'data-col-label': 'Backdrop Filter & Blur' }, [filter]),
              el('td', { 'data-col-label': 'Concentricity & Edge' }, [edge]),
              el('td', { 'data-col-label': 'Surface Examples' }, [examples]),
            ]),
          )),
        ]),
      ]),
      el('div', { class: 'docs-info-grid docs-arch-mat-notes' }, [
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Blur Cap & Sibling Rule']),
          el('ul', {}, [
            el('li', {}, ['Hard ceiling of 16px (--md-sys-material-blur-lg) keeps compositor frame times steady.']),
            el('li', {}, ['Constant blur on a ::before plate avoids re-rasterizing inner content.']),
            el('li', {}, ['Nested glass inside a glass host auto-collapses to opaque surface-container-highest (:popover-open and :modal opt back out).']),
          ]),
        ]),
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Concentricity Law']),
          el('ul', {}, [
            el('li', {}, ['Inner radius tracks outer radius mathematically: min(r_o, max(4px, r_o − (p + b))).']),
            el('li', {}, ['Shared via .m3-concentric and .m3-concentric__inner utilities.']),
            el('li', {}, ['Progressive corner-shape: squircle via --m3-corner-shape-surface with round fallback.']),
          ]),
        ]),
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['4+1 Accessibility Collapse Ladder']),
          el('ul', {}, [
            el('li', {}, ['1. [data-m3-material="solid"] user toggle · 2. [data-m3-reduced-transparency="true"] override.']),
            el('li', {}, ['3. @media (prefers-reduced-transparency: reduce) · 4. @media (prefers-contrast: more) and @supports fallback.']),
            el('li', {}, ['+1. @media (forced-colors: active) maps directly to Canvas / CanvasText with zero blur or sheen.']),
          ]),
        ]),
      ]),
    ]),
    el('section', { class: 'docs-section', 'aria-labelledby': 'arch-springs-heading' }, [
      el('h2', { id: 'arch-springs-heading', class: 'docs-section__title' }, ['Expressive vs Standard Spring Physics']),
      springCompareWidget,
    ]),
    el('section', { class: 'docs-section', 'aria-labelledby': 'arch-comparison-heading' }, [
      el('h2', { id: 'arch-comparison-heading', class: 'docs-section__title' }, ['Ecosystem Comparison']),
      el('div', { class: 'docs-table-wrap', tabindex: '0', role: 'region', 'aria-labelledby': 'arch-comparison-heading' }, [
        el('table', { class: 'docs-table docs-table--responsive' }, [
          el('caption', { class: 'docs-sr-only' }, ['Architecture comparison between M3X UI, @material/web, and framework component libraries']),
          el('thead', {}, [
            el('tr', {}, [
              el('th', { scope: 'col' }, ['Capability']),
              el('th', { scope: 'col' }, ['M3X UI']),
              el('th', { scope: 'col' }, ['@material/web']),
              el('th', { scope: 'col' }, ['Framework Component Libraries']),
            ]),
          ]),
          el('tbody', {}, compareRows.map(([cap, m3x, mw, fw]) =>
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, [cap]),
              el('td', { 'data-col-label': 'M3X UI' }, [m3x]),
              el('td', { 'data-col-label': '@material/web' }, [mw]),
              el('td', { 'data-col-label': 'Framework Libraries' }, [fw]),
            ]),
          )),
        ]),
      ]),
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['Architectural Principles']),
      el('div', { class: 'docs-info-grid' }, [
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Safe-Cascade Split']),
          el('ul', {}, [
            el('li', {}, ['Tokens & base: @layer m3.tokens, m3.base — themeable in any order.']),
            el('li', {}, ['Components & tail utilities: unlayered (0,1,0), immune to * { padding: 0; margin: 0 }.']),
            el('li', {}, ['Tailwind v4 opt-in: @import "m3x.min.css" layer(components);']),
          ]),
        ]),
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Idempotent Vanilla Lifecycle']),
          el('ul', {}, [
            el('li', {}, ['WeakMap instance tracking makes repeated initAll() calls safe.']),
            el('li', {}, ['AbortController-backed createScope() removes listeners on destroy().']),
            el('li', {}, ['Built on native <dialog>, <details>, popover, and aria-live primitives.']),
          ]),
        ]),
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Zero-Dependency Color & Spring Math']),
          el('ul', {}, [
            el('li', {}, ['Pure OKLab/OKLCH palette generator targeting >= 4.5:1 contrast.']),
            el('li', {}, ['Closed-form harmonic oscillator curves precomputed as CSS linear().']),
            el('li', {}, ['Automatic prefers-reduced-motion and forced-colors support.']),
          ]),
        ]),
      ]),
    ]),
  ]);

  const cleanup = () => cancelActiveHandles();
  root._m3xCleanup = cleanup;
  registerCleanup?.(cleanup);
  return root;
}
