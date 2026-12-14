/**
 * M3X UI Installation & Architecture Views (Lazy Module)
 * Loaded dynamically only when navigating to #installation or #architecture.
 */

import { animateSpring, el, M3_SPRINGS, prefersReducedMotion, showSnackbar } from './m3x-shell.js';
import { copyTextToClipboard, createIconSvg } from './icons.js';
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
  {
    order: '01',
    name: '@layer m3.tokens',
    role: 'Palette, OKLCH custom properties, shape scales, typography, spring curves.',
    precedence: 'Lowest',
    isApp: false,
  },
  {
    order: '02',
    name: '@layer m3.base',
    role: 'Scoped surface defaults, state layers, and reduced-motion fallbacks.',
    precedence: 'Low',
    isApp: false,
  },
  {
    order: '03',
    name: '@layer m3.components',
    role: 'All 43 Light-DOM component selectors and state modifiers.',
    precedence: 'Medium',
    isApp: false,
  },
  {
    order: '04',
    name: '@layer m3.utilities',
    role: 'Type role helpers, elevation surfaces, spacing, and focus rings.',
    precedence: 'High',
    isApp: false,
  },
  {
    order: '05',
    name: 'Unlayered App CSS',
    role: 'Your stylesheets always override every layer cleanly with zero !important.',
    precedence: 'Wins',
    isApp: true,
  },
];

/**
 * Renders the Installation & CLI documentation page.
 * @param {{ registerCleanup?: (fn: () => void) => void }} [ctx]
 * @returns {HTMLElement}
 */
export function renderInstallationView({ registerCleanup } = {}) {
  const cleanups = [];
  const track = (node) => {
    if (typeof node?._m3xCleanup === 'function') {
      cleanups.push(node._m3xCleanup);
    }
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
  <button
    type="button"
    class="m3-button m3-button--filled"
    data-m3-dialog-open="#welcome"
  >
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
      <button
        type="button"
        class="m3-dialog__action m3-dialog__action--filled"
        data-m3-dialog-close
      >
        Done
      </button>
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
    {
      id: 'npx',
      label: 'npx',
      code: [
        '# 1. Initialize m3x.json + copy tokens & core runtime',
        'npx m3x init --dir ./m3x',
        '',
        '# 2. List all 43 components grouped across 9 categories',
        'npx m3x list',
        '',
        '# 3. Add components (auto-resolves dependencies such as fab and ripple)',
        'npx m3x add button split-button fab-menu dialog slider tabs',
        '',
        '# 4. Preview writes safely without modifying files',
        'npx m3x add sheet --dry-run',
        '',
        '# 5. Diff local customizations against the upstream registry',
        'npx m3x diff button',
        '',
        '# 6. Generate an accessible OKLCH palette from any hex seed color',
        'npx m3x theme "#006874" --dir ./m3x',
      ].join('\n'),
    },
    {
      id: 'bun',
      label: 'bun',
      code: [
        '# 1. Initialize m3x.json + copy tokens & core runtime',
        'bun cli/m3x.mjs init --dir ./m3x',
        '',
        '# 2. List all 43 components grouped across 9 categories',
        'bun cli/m3x.mjs list',
        '',
        '# 3. Add components (auto-resolves dependencies such as fab and ripple)',
        'bun cli/m3x.mjs add button split-button fab-menu dialog slider tabs',
        '',
        '# 4. Preview writes safely without modifying files',
        'bun cli/m3x.mjs add sheet --dry-run',
        '',
        '# 5. Diff local customizations against the upstream registry',
        'bun cli/m3x.mjs diff button',
        '',
        '# 6. Generate an accessible OKLCH palette from any hex seed color',
        'bun cli/m3x.mjs theme "#006874" --dir ./m3x',
      ].join('\n'),
    },
    {
      id: 'node',
      label: 'node',
      code: [
        '# 1. Initialize m3x.json + copy tokens & core runtime',
        'node cli/m3x.mjs init --dir ./m3x',
        '',
        '# 2. List all 43 components grouped across 9 categories',
        'node cli/m3x.mjs list',
        '',
        '# 3. Add components (auto-resolves dependencies such as fab and ripple)',
        'node cli/m3x.mjs add button split-button fab-menu dialog slider tabs',
        '',
        '# 4. Preview writes safely without modifying files',
        'node cli/m3x.mjs add sheet --dry-run',
        '',
        '# 5. Diff local customizations against the upstream registry',
        'node cli/m3x.mjs diff button',
        '',
        '# 6. Generate an accessible OKLCH palette from any hex seed color',
        'node cli/m3x.mjs theme "#006874" --dir ./m3x',
      ].join('\n'),
    },
  ];

  let activeRunnerIdx = 0;
  let cliCopyTimer = 0;
  const cliTabList = el('div', {
    class: 'docs-code-tabs__list',
    role: 'tablist',
    'aria-label': 'CLI package runner',
  });
  const cliCopyBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer' },
    [createIconSvg('copy', { size: 15 }), 'Copy Commands'],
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
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (idx + 1) % cliRunners.length;
        selectRunner(next);
        cliTabBtns[next].focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (idx - 1 + cliRunners.length) % cliRunners.length;
        selectRunner(prev);
        cliTabBtns[prev].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectRunner(0);
        cliTabBtns[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        selectRunner(cliRunners.length - 1);
        cliTabBtns[cliRunners.length - 1].focus();
      }
    });
    cliTabList.appendChild(btn);
    return btn;
  });

  function selectRunner(idx) {
    activeRunnerIdx = idx;
    const runner = cliRunners[idx];
    cliTabBtns.forEach((b, i) => {
      const selected = i === idx;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.setAttribute('tabindex', selected ? '0' : '-1');
    });
    cliPanelHost.setAttribute('aria-labelledby', `install-cli-tab-${runner.id}`);
    const lines = runner.code.split('\n').length;
    cliLineBadge.textContent = `${lines} lines`;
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

  cliCopyBtn.addEventListener('click', async () => {
    const runner = cliRunners[activeRunnerIdx];
    if (await copyTextToClipboard(runner.code)) {
      cliCopyBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied');
      if (cliCopyTimer) clearTimeout(cliCopyTimer);
      cliCopyTimer = setTimeout(() => {
        cliCopyTimer = 0;
        if (cliCopyBtn.isConnected) {
          cliCopyBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy Commands');
        }
      }, 1500);
      showSnackbar({ message: `Copied ${runner.label} CLI commands` });
    }
  });
  cleanups.push(() => {
    if (cliCopyTimer) {
      clearTimeout(cliCopyTimer);
      cliCopyTimer = 0;
    }
  });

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
      el('h2', { class: 'docs-section__title' }, ['1. CLI Workflow (Source Ownership)']),
      cliTabsCard,
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['2. Project Configuration (m3x.json)']),
      track(createCodeBlock({ code: m3xJsonExample, lang: 'json', title: 'm3x.json', collapsible: false })),
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['3. Plain HTML5 Consumer Page']),
      track(createCodeBlock({ code: htmlExample, lang: 'html', title: 'index.html' })),
    ]),
    el('section', { class: 'docs-section' }, [
      el('div', { class: 'docs-starter-banner' }, [
        el('div', { class: 'docs-starter-banner__copy' }, [
          el('h3', { class: 'docs-starter-banner__title' }, ['Explore the Standalone Starter App']),
          el('p', { class: 'docs-starter-banner__desc' }, [
            'examples/starter-app/ was initialized with m3x init + m3x add and runs strictly on its local ./m3x/ source files.',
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
  if (typeof registerCleanup === 'function') {
    registerCleanup(cleanup);
  }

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

  // Visual @layer Cascade Stack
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

  // Interactive Expressive vs Standard Spring Comparison Widget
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

  const presetGroup = el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Spatial spring speed' });
  const presetBtns = SPRING_COMPARISON_PAIRS.map((pair, idx) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': idx === activePairIdx ? 'true' : 'false',
      },
      [pair.label],
    );
    btn.addEventListener('click', () => {
      activePairIdx = idx;
      presetBtns.forEach((b, i) => b.setAttribute('aria-pressed', i === idx ? 'true' : 'false'));
      syncPairMeta();
      runComparison();
    });
    presetGroup.appendChild(btn);
    return btn;
  });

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

    // Batch ALL layout reads before any style writes
    const widths = lanes.map((lane) => Math.max(120, lane.rail.clientWidth || 220));

    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const width = widths[i];
      if (prefersReducedMotion()) {
        lane.puck.style.transform = `translateX(${(to * width).toFixed(1)}px)`;
        continue;
      }
      const ctrl = animateSpring({
        from,
        to,
        preset: lane.key,
        onUpdate(val) {
          lane.puck.style.transform = `translateX(${(val * width).toFixed(2)}px)`;
        },
      });
      activeHandles.push(ctrl);
    }
  }

  triggerCompareBtn.addEventListener('click', runComparison);
  syncPairMeta();

  const springCompareWidget = el('div', { class: 'docs-spring-compare' }, [
    el('div', { class: 'docs-spring-compare__head' }, [
      el('div', { class: 'docs-spring-compare__intro' }, [
        el('p', { class: 'docs-spring-compare__desc' }, [
          'Expressive tokens allow controlled spatial overshoot; Standard tokens settle without bounce.',
        ]),
      ]),
      el('div', { class: 'docs-pill-row' }, [presetGroup, triggerCompareBtn]),
    ]),
    el('div', { class: 'docs-spring-compare__lanes' }, [
      el('div', { class: 'docs-spring-compare__lane' }, [
        el('div', { class: 'docs-spring-compare__label' }, [
          el('strong', {}, ['Expressive']),
          expMetaEl,
        ]),
        el('div', { class: 'docs-spring-track' }, [expRail]),
      ]),
      el('div', { class: 'docs-spring-compare__lane' }, [
        el('div', { class: 'docs-spring-compare__label' }, [
          el('strong', {}, ['Standard']),
          stdMetaEl,
        ]),
        el('div', { class: 'docs-spring-track' }, [stdRail]),
      ]),
    ]),
  ]);

  const root = el('div', { class: 'docs-arch-page' }, [
    el('header', { class: 'docs-page-header' }, [
      el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['Architecture & Philosophy']),
      el('p', { class: 'docs-page-lead' }, [
        'Why M3X UI relies on Semantic Light-DOM HTML5, CSS @layer cascades, and analytical linear() springs instead of Shadow DOM wrappers.',
      ]),
    ]),
    el('section', { class: 'docs-section', 'aria-labelledby': 'arch-layers-heading' }, [
      el('h2', { id: 'arch-layers-heading', class: 'docs-section__title' }, ['CSS @layer Cascade Hierarchy']),
      el('p', { class: 'docs-section__subtitle' }, [
        'Selectors stay strictly inside explicit CSS layers so unlayered project styles always take precedence cleanly.',
      ]),
      layerList,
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
          el('tbody', {}, [
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, ['Status & Spec']),
              el('td', { 'data-col-label': 'M3X UI' }, ['Active Material 3 Expressive reference implementation']),
              el('td', { 'data-col-label': '@material/web' }, ['Maintenance mode; excludes Material 3 Expressive']),
              el('td', { 'data-col-label': 'Framework Libraries' }, ['Coupled to specific framework runtimes or build plugins']),
            ]),
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, ['Distribution']),
              el('td', { 'data-col-label': 'M3X UI' }, ['Local source ownership via CLI or drop-in ES modules']),
              el('td', { 'data-col-label': '@material/web' }, ['Compiled Lit custom elements inside node_modules']),
              el('td', { 'data-col-label': 'Framework Libraries' }, ['Compiled runtime packages inside node_modules']),
            ]),
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, ['DOM & Cascade']),
              el('td', { 'data-col-label': 'M3X UI' }, ['Light-DOM HTML5 with explicit CSS @layer precedence']),
              el('td', { 'data-col-label': '@material/web' }, ['Shadow DOM encapsulation requiring ::part() overrides']),
              el('td', { 'data-col-label': 'Framework Libraries' }, ['Runtime CSS-in-JS or utility classes in JSX templates']),
            ]),
            el('tr', {}, [
              el('th', { scope: 'row', class: 'docs-table__rowhead' }, ['Spring Physics']),
              el('td', { 'data-col-label': 'M3X UI' }, ['Analytical ODE CSS linear() curves and gesture springs']),
              el('td', { 'data-col-label': '@material/web' }, ['Fixed cubic-bezier transitions']),
              el('td', { 'data-col-label': 'Framework Libraries' }, ['External JS spring dependencies required']),
            ]),
          ]),
        ]),
      ]),
    ]),
    el('section', { class: 'docs-section' }, [
      el('h2', { class: 'docs-section__title' }, ['Architectural Principles']),
      el('div', { class: 'docs-info-grid' }, [
        el('article', { class: 'docs-info-card' }, [
          el('h3', {}, ['Predictable Layering']),
          el('ul', {}, [
            el('li', {}, ['Declared order: @layer m3.tokens, m3.base, m3.components, m3.utilities.']),
            el('li', {}, ['Unlayered project rules win automatically without !important.']),
            el('li', {}, ['Zero global * resets inside token or component stylesheets.']),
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
  if (typeof registerCleanup === 'function') {
    registerCleanup(cleanup);
  }

  return root;
}
