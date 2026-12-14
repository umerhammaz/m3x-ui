/**
 * M3X UI CDN & AI Agent Documentation Hub (Lazy View)
 * Loaded dynamically only when navigating to #cdn.
 */

import { el, showSnackbar } from './m3x-shell.js';
import { createIconSvg, copyTextToClipboard } from './icons.js';
import {
  AI_URLS,
  buildCdnSnippet,
  createCodeBlock,
  formatBytes,
  getDefaultCdnManifest,
  loadCdnManifest,
} from './code-viewer.js';

export const DECISION_MATRIX_ROWS = [
  {
    group: 'overlays',
    groupLabel: 'Overlays & Popups',
    component: 'dialog',
    whenToUse: 'Interruptive decisions, confirmations, or focused short forms requiring acknowledgment.',
    modality: 'Modal top-layer (<dialog>)',
    avoidWhen: 'Non-blocking tips or quick option lists (use Popover or Menu).',
  },
  {
    group: 'overlays',
    groupLabel: 'Overlays & Popups',
    component: 'sheet',
    whenToUse: 'Mobile-friendly bottom panels, filters, or trailing/leading side inspectors with drag-to-dismiss.',
    modality: 'Modal bottom / side panel',
    avoidWhen: 'Short binary confirmations (use Dialog).',
  },
  {
    group: 'overlays',
    groupLabel: 'Overlays & Popups',
    component: 'popover',
    whenToUse: 'Rich anchored non-modal cards (share settings, mini forms, explanations) tethered to a trigger.',
    modality: 'Non-modal top-layer [popover]',
    avoidWhen: 'Keyboard-roved command lists (use Menu) or simple hover labels (use Tooltip).',
  },
  {
    group: 'overlays',
    groupLabel: 'Overlays & Popups',
    component: 'menu',
    whenToUse: 'Contextual action lists with icons, shortcuts, checkable preferences, or nested submenus.',
    modality: 'Floating role="menu"',
    avoidWhen: 'Form field value selection (use Select).',
  },
  {
    group: 'overlays',
    groupLabel: 'Overlays & Popups',
    component: 'tooltip',
    whenToUse: 'Brief hover/focus labels on icon buttons (Plain) or short feature callouts (Rich).',
    modality: 'Transient hover / focus',
    avoidWhen: 'Essential instructions needed on touch devices or complex forms.',
  },
  {
    group: 'feedback',
    groupLabel: 'Feedback & Progress',
    component: 'snackbar',
    whenToUse: 'Brief, auto-dismissing status confirmations at bottom of viewport (with optional Undo action).',
    modality: 'Transient non-modal toast',
    avoidWhen: 'Persistent warnings that require user action (use Banner).',
  },
  {
    group: 'feedback',
    groupLabel: 'Feedback & Progress',
    component: 'banner',
    whenToUse: 'Prominent, non-modal inline alerts inside a page (offline state, billing notice) with 1–2 actions.',
    modality: 'Inline persistent alert',
    avoidWhen: 'Blocking critical errors (use Dialog) or ephemeral feedback (use Snackbar).',
  },
  {
    group: 'feedback',
    groupLabel: 'Feedback & Progress',
    component: 'loading-indicator',
    whenToUse: 'Short indeterminate waits (<5s) using M3 Expressive organic shape-morphing motion.',
    modality: 'Indeterminate morph spinner',
    avoidWhen: 'Known percentage completion (use Progress Indicator).',
  },
  {
    group: 'feedback',
    groupLabel: 'Feedback & Progress',
    component: 'progress-indicator',
    whenToUse: 'Determinate uploads, audio/video playback, or long linear/circular wavy progress tracks.',
    modality: 'Linear / circular / wavy',
    avoidWhen: 'Compact inline spinner for quick transitions (use Loading Indicator).',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'navigation-bar',
    whenToUse: '3–5 top-level destinations pinned at the bottom of compact mobile viewports.',
    modality: 'Bottom bar (compact)',
    avoidWhen: 'Desktop side navigation (use Navigation Rail or Drawer).',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'navigation-rail',
    whenToUse: 'Medium-to-expanded screens needing collapsible 80px icon rail <-> 220px expanded pills + FAB.',
    modality: 'Collapsible side rail',
    avoidWhen: 'Deep multi-section hierarchies with 10+ destinations (use Navigation Drawer).',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'navigation-drawer',
    whenToUse: 'Multi-section sidebars with badges and dividers — persistent on wide screens, modal on mobile.',
    modality: 'Standard or modal <dialog>',
    avoidWhen: 'Simple 3-destination mobile apps (use Navigation Bar).',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'app-bar',
    whenToUse: 'Top-of-screen page title, leading nav/back button, and trailing actions with scroll elevation.',
    modality: 'Top header bar',
    avoidWhen: 'Contextual floating canvas/editor tools (use Floating Toolbar).',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'tabs',
    whenToUse: 'Switching peer content views inside the same screen without changing top-level routes.',
    modality: 'In-page view switcher',
    avoidWhen: 'Global site navigation or sequential wizards.',
  },
  {
    group: 'navigation',
    groupLabel: 'Navigation',
    component: 'breadcrumbs',
    whenToUse: 'Showing deep nested folder/catalog paths with clickable parent levels and overflow popover.',
    modality: 'Hierarchical trail',
    avoidWhen: 'Flat apps without nested parent-child structure.',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'button',
    whenToUse: 'Primary, tonal, elevated, outlined, or text actions across XS–XL expressive sizes.',
    modality: 'Inline CTA / toggle',
    avoidWhen: 'Compact toolbar icons without text labels (use Icon Button).',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'button-group',
    whenToUse: 'Connected or standard sets of related toggles or single/multi-select options.',
    modality: 'Grouped actions / toggles',
    avoidWhen: 'Switching full page panels (use Tabs).',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'split-button',
    whenToUse: 'One default primary action paired with an attached dropdown menu of secondary variations.',
    modality: 'Action + chevron menu',
    avoidWhen: 'All options carry equal weight (use a regular Menu trigger).',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'fab',
    whenToUse: 'The single highest-priority constructive action on a screen (Compose, Create, New).',
    modality: 'Floating primary CTA',
    avoidWhen: 'Multiple equal secondary actions (use FAB Menu or Floating Toolbar).',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'fab-menu',
    whenToUse: '2–6 staggered high-frequency creation actions revealed from a morphing FAB trigger.',
    modality: 'Expandable FAB stack',
    avoidWhen: 'More than 6 items or complex text menus (use Menu or Sheet).',
  },
  {
    group: 'actions',
    groupLabel: 'Actions',
    component: 'floating-toolbar',
    whenToUse: 'Floating pill cluster of contextual editing/media actions (optionally paired with a FAB).',
    modality: 'Floating pill toolbar',
    avoidWhen: 'Global top-level page chrome (use App Bar).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'select',
    whenToUse: 'Choosing 1 value from 5+ options inside a form with floating label and typeahead.',
    modality: 'Combobox + listbox',
    avoidWhen: '2–4 short options better scanned directly (use Radio or Button Group).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'radio',
    whenToUse: '2–5 mutually exclusive form options where seeing every choice simultaneously aids speed.',
    modality: 'Mutually exclusive group',
    avoidWhen: 'Independent on/off toggles (use Switch or Checkbox).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'checkbox',
    whenToUse: 'Multi-select form lists, consent confirmations, or parent/child indeterminate trees.',
    modality: 'Multi-select / tri-state',
    avoidWhen: 'Instant settings taking effect immediately without Save (use Switch).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'switch',
    whenToUse: 'Instant binary settings (Dark mode, Notifications, Auto-save) with immediate effect.',
    modality: 'Instant binary toggle',
    avoidWhen: 'Multi-item selection submitted via a form button (use Checkbox).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'chip',
    whenToUse: 'Compact inline filter toggles, removable input tags, and quick suggestion pills.',
    modality: 'Assist / filter / input pill',
    avoidWhen: 'Primary form submission buttons (use Button).',
  },
  {
    group: 'forms',
    groupLabel: 'Forms & Selection',
    component: 'search-bar',
    whenToUse: 'Persistent 56px search pill expanding into a live-filtered suggestion view.',
    modality: 'Expandable <search>',
    avoidWhen: 'Standard multi-field forms (use Text Field).',
  },
];

const MATRIX_GROUPS = [
  { id: 'all', label: 'All Comparisons' },
  { id: 'overlays', label: 'Overlays & Popups' },
  { id: 'feedback', label: 'Feedback & Progress' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'actions', label: 'Actions' },
  { id: 'forms', label: 'Forms & Selection' },
];

export const MODULAR_PRESETS = [
  { id: 'starter', label: 'Starter Form', items: ['button', 'text-field', 'select', 'checkbox', 'snackbar'] },
  { id: 'shell', label: 'App Shell', items: ['app-bar', 'navigation-rail', 'navigation-drawer', 'card', 'tabs'] },
  { id: 'overlays', label: 'Overlays Kit', items: ['button', 'dialog', 'sheet', 'popover', 'menu', 'tooltip'] },
  { id: 'expressive', label: 'Expressive Controls', items: ['split-button', 'fab-menu', 'floating-toolbar', 'loading-indicator', 'slider'] },
];

/**
 * Renders the External CDN & AI Agent Hub view.
 * @param {{ catalog: object, componentByName: Map<string, object>, registerCleanup?: (fn: () => void) => void }} ctx
 * @returns {HTMLElement}
 */
export function renderCdnView({ catalog, componentByName, registerCleanup }) {
  let manifest = getDefaultCdnManifest();
  let activeCdnTab = 'classic';
  let includeIntegrity = false;
  let selectedModular = ['button', 'dialog', 'text-field'];
  let activeMatrixGroup = 'all';

  const timers = new Set();
  const codeBlockCleanups = [];
  const root = el('div', { class: 'docs-cdn-page' });

  const statusMeta = el('p', { class: 'docs-header-spec' }, [
    'External CDN v1 · Zero build step · AI agent endpoints',
  ]);

  root.appendChild(
    el('header', { class: 'docs-page-header' }, [
      el('div', { class: 'docs-page-header__top' }, [
        el('div', { class: 'docs-cdn-header-main' }, [
          statusMeta,
          el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, ['CDN & AI Docs']),
          el('p', { class: 'docs-page-lead' }, [
            'Drop M3X UI directly into HTML5 without a build tool, compose modular ES imports, or point coding agents to llms.txt.',
          ]),
        ]),
      ]),
    ]),
  );

  // =========================================================================
  // Section 1: External CDN Quick Start (Classic / ES Module / Modular)
  // =========================================================================
  const cdnSection = el('section', { class: 'docs-section', 'aria-labelledby': 'cdn-quickstart-heading' });
  const cdnTabs = [
    { id: 'classic', label: 'Classic (M3X)' },
    { id: 'esm', label: 'ES Module' },
    { id: 'modular', label: 'Modular' },
  ];

  const cdnTabList = el('div', {
    class: 'docs-code-tabs__list',
    role: 'tablist',
    'aria-label': 'CDN integration modes',
  });

  const sizeBadge = el('span', { class: 'docs-code-line-count' }, ['43 components ready']);
  const sriToggleBtn = el(
    'button',
    {
      type: 'button',
      class: 'docs-action-pill docs-filter-pill m3-state-layer',
      'aria-pressed': 'false',
      title: 'Include SHA-384 Subresource Integrity attributes when available from manifest.json',
    },
    ['SRI SHA-384: Off'],
  );
  const copyCdnBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer' },
    [createIconSvg('copy', { size: 15 }), 'Copy Snippet'],
  );

  const cdnBar = el('div', { class: 'docs-code-tabs__bar' }, [
    cdnTabList,
    el('div', { class: 'docs-pill-row' }, [sizeBadge, sriToggleBtn, copyCdnBtn]),
  ]);

  const modularControls = el('div', { class: 'docs-modular-panel', hidden: '' });
  const modularSelect = el('select', {
    id: 'cdn-modular-select',
    class: 'docs-modular-select',
    'aria-label': 'Add a component to modular CDN bundle',
  });
  modularSelect.appendChild(el('option', { value: '' }, ['+ Add component (43 available)...']));
  for (const cat of catalog.categorySummary) {
    const groupEl = el('optgroup', { label: cat.name });
    for (const compName of cat.components) {
      const comp = componentByName.get(compName);
      groupEl.appendChild(
        el('option', { value: compName }, [
          `${comp?.title || compName} (${comp?.interactive ? 'CSS + JS' : 'Pure CSS'})`,
        ]),
      );
    }
    modularSelect.appendChild(groupEl);
  }

  const presetWrap = el('div', { class: 'docs-pill-row' });
  for (const preset of MODULAR_PRESETS) {
    const pBtn = el('button', { type: 'button', class: 'docs-action-pill m3-state-layer' }, [preset.label]);
    pBtn.addEventListener('click', () => {
      selectedModular = [...preset.items];
      renderCdnOutput();
    });
    presetWrap.appendChild(pBtn);
  }
  const clearModBtn = el('button', { type: 'button', class: 'docs-action-pill docs-action-pill--subtle m3-state-layer' }, ['Clear']);
  clearModBtn.addEventListener('click', () => {
    selectedModular = [];
    renderCdnOutput();
  });
  presetWrap.append(
    el('span', { class: 'docs-pill-divider', 'aria-hidden': 'true' }),
    clearModBtn,
  );

  const selectedChipsHost = el('div', { class: 'docs-modular-chips', 'aria-label': 'Selected modular components' });
  modularControls.append(
    el('div', { class: 'docs-modular-panel__row' }, [
      el('label', { for: 'cdn-modular-select', class: 'docs-sr-only' }, ['Pick M3X components']),
      modularSelect,
      presetWrap,
    ]),
    selectedChipsHost,
  );

  modularSelect.addEventListener('change', () => {
    const picked = modularSelect.value;
    if (picked && !selectedModular.includes(picked)) {
      selectedModular = [...selectedModular, picked];
      renderCdnOutput();
    }
    modularSelect.value = '';
  });

  const cdnPanelId = 'cdn-quickstart-panel';
  const cdnCodeHost = el('div', { id: cdnPanelId, role: 'tabpanel', tabindex: '0' });
  let currentCdnSnippet = '';
  let cdnCopyTimer = 0;

  const cdnTabButtons = cdnTabs.map((tab, idx) => {
    const btn = el(
      'button',
      {
        type: 'button',
        id: `cdn-tab-${tab.id}`,
        class: 'docs-code-tab m3-state-layer',
        role: 'tab',
        'aria-selected': tab.id === activeCdnTab ? 'true' : 'false',
        tabindex: tab.id === activeCdnTab ? '0' : '-1',
      },
      [tab.label],
    );
    btn.addEventListener('click', () => selectCdnTab(tab.id));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (idx + 1) % cdnTabs.length;
        selectCdnTab(cdnTabs[next].id);
        cdnTabButtons[next].focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (idx - 1 + cdnTabs.length) % cdnTabs.length;
        selectCdnTab(cdnTabs[prev].id);
        cdnTabButtons[prev].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectCdnTab(cdnTabs[0].id);
        cdnTabButtons[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        selectCdnTab(cdnTabs[cdnTabs.length - 1].id);
        cdnTabButtons[cdnTabs.length - 1].focus();
      }
    });
    cdnTabList.appendChild(btn);
    return btn;
  });

  function computeSizeSummary() {
    if (!manifest.loaded) {
      if (activeCdnTab === 'modular') {
        return `${selectedModular.length} selected · Zero build`;
      }
      return 'Canonical CDN · v1';
    }

    if (activeCdnTab === 'classic') {
      const parts = [
        manifest.fullCss.gzipBytes ? `CSS ${formatBytes(manifest.fullCss.gzipBytes)}` : '',
        manifest.fullJs.gzipBytes ? `JS ${formatBytes(manifest.fullJs.gzipBytes)}` : '',
      ].filter(Boolean);
      return parts.length ? `${parts.join(' + ')} gzip` : `v${manifest.version}`;
    }

    if (activeCdnTab === 'esm') {
      const parts = [
        manifest.fullCss.gzipBytes ? `CSS ${formatBytes(manifest.fullCss.gzipBytes)}` : '',
        manifest.fullEsm.gzipBytes ? `ESM ${formatBytes(manifest.fullEsm.gzipBytes)}` : '',
      ].filter(Boolean);
      return parts.length ? `${parts.join(' + ')} gzip` : `v${manifest.version}`;
    }

    let totalGzip = manifest.tokensCss.gzipBytes || 0;
    let needsCore = false;
    for (const compName of selectedModular) {
      const comp = componentByName.get(compName);
      const interactive = comp?.interactive !== false;
      const assets = manifest.getComponentAssets(compName, interactive);
      if (assets.js?.gzipBytes) needsCore = true;
      totalGzip += (assets.css.gzipBytes || 0) + (assets.js?.gzipBytes || 0);
    }
    if (needsCore && manifest.coreJs?.gzipBytes) {
      totalGzip += manifest.coreJs.gzipBytes;
    }
    return totalGzip > 0
      ? `${selectedModular.length} picked · ~${formatBytes(totalGzip)} gzip`
      : `${selectedModular.length} component${selectedModular.length === 1 ? '' : 's'} picked`;
  }

  function renderSelectedModularChips() {
    selectedChipsHost.replaceChildren();
    if (selectedModular.length === 0) {
      selectedChipsHost.appendChild(
        el('span', { class: 'm3-body-small docs-muted-note' }, [
          'No components selected yet — pick from the dropdown or choose a preset above.',
        ]),
      );
      return;
    }

    for (const compName of selectedModular) {
      const comp = componentByName.get(compName);
      const assets = manifest.getComponentAssets(compName, comp?.interactive !== false);
      const compGzip = (assets.css.gzipBytes || 0) + (assets.js?.gzipBytes || 0);
      const chipLabel = compGzip > 0
        ? `${comp?.title || compName} · ${formatBytes(compGzip)}`
        : `${comp?.title || compName}`;

      const removeBtn = el(
        'button',
        {
          type: 'button',
          class: 'docs-modular-chip',
          title: `Remove ${comp?.title || compName}`,
          'aria-label': `Remove ${comp?.title || compName}`,
        },
        [
          el('span', {}, [chipLabel]),
          el('span', { class: 'docs-modular-chip__x', 'aria-hidden': 'true' }, [
            createIconSvg('close', { size: 14 }),
          ]),
        ],
      );
      removeBtn.addEventListener('click', () => {
        selectedModular = selectedModular.filter((n) => n !== compName);
        renderCdnOutput();
      });
      selectedChipsHost.appendChild(removeBtn);
    }
  }

  function renderCdnOutput() {
    modularControls.hidden = activeCdnTab !== 'modular';
    if (activeCdnTab === 'modular') {
      renderSelectedModularChips();
    }

    const activeSri = includeIntegrity && manifest.hasIntegrity;
    sriToggleBtn.setAttribute('aria-pressed', includeIntegrity ? 'true' : 'false');
    sriToggleBtn.textContent = includeIntegrity
      ? manifest.hasIntegrity
        ? 'SRI SHA-384: On'
        : 'SRI: Pending Build'
      : 'SRI SHA-384: Off';

    sizeBadge.textContent = computeSizeSummary();
    currentCdnSnippet = buildCdnSnippet({
      mode: activeCdnTab,
      components: selectedModular,
      manifest,
      includeIntegrity: activeSri,
      allComponentsMap: componentByName,
    });

    const hostChildren = [];
    if (includeIntegrity && !manifest.hasIntegrity) {
      hostChildren.push(
        el('div', { class: 'docs-pure-css-banner' }, [
          el('strong', {}, ['SHA-384 Integrity:']),
          ' Local ./cdn/manifest.json has no SRI hashes yet — tags add integrity="sha384-..." crossorigin="anonymous" after running the CDN build.',
        ]),
      );
    }
    const block = createCodeBlock({
      code: currentCdnSnippet,
      lang: 'html',
      title: 'CDN',
      showHeader: false,
      collapsible: false,
    });
    if (typeof block._m3xCleanup === 'function') {
      codeBlockCleanups.push(block._m3xCleanup);
    }
    hostChildren.push(block);
    cdnCodeHost.replaceChildren(...hostChildren);
  }

  function selectCdnTab(tabId) {
    activeCdnTab = tabId;
    cdnTabs.forEach((tab, i) => {
      const selected = tab.id === tabId;
      cdnTabButtons[i].setAttribute('aria-selected', selected ? 'true' : 'false');
      cdnTabButtons[i].setAttribute('tabindex', selected ? '0' : '-1');
    });
    cdnCodeHost.setAttribute('aria-labelledby', `cdn-tab-${tabId}`);
    renderCdnOutput();
  }

  sriToggleBtn.addEventListener('click', () => {
    includeIntegrity = !includeIntegrity;
    renderCdnOutput();
  });

  copyCdnBtn.addEventListener('click', async () => {
    if (await copyTextToClipboard(currentCdnSnippet)) {
      copyCdnBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied');
      if (cdnCopyTimer) clearTimeout(cdnCopyTimer);
      cdnCopyTimer = setTimeout(() => {
        cdnCopyTimer = 0;
        if (copyCdnBtn.isConnected) {
          copyCdnBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy Snippet');
        }
      }, 1600);
      showSnackbar({ message: 'Copied CDN HTML tags to clipboard' });
    }
  });

  const cdnCard = el('div', { class: 'docs-code-tabs' }, [cdnBar, modularControls, cdnCodeHost]);
  cdnSection.append(
    el('h2', { id: 'cdn-quickstart-heading', class: 'docs-section__title' }, ['1. External CDN Quick Start']),
    el('p', { class: 'docs-section__subtitle' }, [
      'Choose the auto-initializing Classic bundle, native ES Modules, or a minimal per-component selection across all 43 components.',
    ]),
    cdnCard,
  );
  root.appendChild(cdnSection);
  selectCdnTab('classic');

  loadCdnManifest().then((loaded) => {
    if (!loaded?.loaded || !root.isConnected) return;
    manifest = loaded;
    const parts = [`External CDN v${manifest.version}`];
    if (manifest.fullCss.gzipBytes) parts.push(`Full CSS ${formatBytes(manifest.fullCss.gzipBytes)} gzip`);
    if (manifest.fullJs.gzipBytes) parts.push(`Full JS ${formatBytes(manifest.fullJs.gzipBytes)} gzip`);
    if (manifest.coreJs?.gzipBytes) parts.push(`Shared core ${formatBytes(manifest.coreJs.gzipBytes)} gzip`);
    if (manifest.hasIntegrity) parts.push('SHA-384 SRI verified');
    statusMeta.textContent = parts.join(' · ');
    renderCdnOutput();
  });

  // =========================================================================
  // Section 2: Machine-Readable AI Docs (llms.txt / llms-full.txt / manifest)
  // =========================================================================
  const aiSection = el('section', { class: 'docs-section', 'aria-labelledby': 'cdn-ai-heading' });
  const aiEndpoints = [
    {
      badge: 'Compact Index',
      title: 'llms.txt',
      url: AI_URLS.llms,
      desc: 'Compact component directory and pattern matrix structured for small LLM context windows.',
    },
    {
      badge: 'Complete Single Link',
      title: 'llms-full.txt',
      url: AI_URLS.llmsFull,
      desc: 'Complete single-file reference covering all 43 components, CDN snippets, OKLCH tokens, and recipes.',
    },
    {
      badge: 'Agent JSON Schema',
      title: 'ai/manifest.json',
      url: AI_URLS.manifest,
      desc: 'Machine-readable JSON index with component metadata, variants, selectors, and markdown doc URLs.',
    },
  ];

  const aiCardsGrid = el('div', { class: 'docs-ai-grid' });
  for (const ep of aiEndpoints) {
    const copyUrlBtn = el(
      'button',
      { type: 'button', class: 'docs-action-pill m3-state-layer', 'aria-label': `Copy ${ep.title} URL` },
      [createIconSvg('copy', { size: 15 }), 'Copy Link'],
    );
    copyUrlBtn.addEventListener('click', async () => {
      if (await copyTextToClipboard(ep.url)) {
        copyUrlBtn.replaceChildren(createIconSvg('check', { size: 15 }), 'Copied');
        const id = setTimeout(() => {
          timers.delete(id);
          if (copyUrlBtn.isConnected) {
            copyUrlBtn.replaceChildren(createIconSvg('copy', { size: 15 }), 'Copy Link');
          }
        }, 1600);
        timers.add(id);
        showSnackbar({ message: `Copied ${ep.url}` });
      }
    });

    const openLink = el(
      'a',
      {
        href: ep.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        class: 'docs-action-pill m3-state-layer',
      },
      [createIconSvg('external', { size: 15 }), 'Open'],
    );

    aiCardsGrid.appendChild(
      el('article', { class: 'docs-ai-card' }, [
        el('div', { class: 'docs-ai-card__head' }, [
          el('span', { class: 'docs-code-line-count' }, [ep.badge]),
          el('h3', { class: 'docs-ai-card__title' }, [ep.title]),
        ]),
        el('p', { class: 'docs-ai-card__desc' }, [ep.desc]),
        el('code', { class: 'docs-ai-card__url', title: ep.url }, [ep.url]),
        el('div', { class: 'docs-pill-row docs-ai-card__actions' }, [copyUrlBtn, openLink]),
      ]),
    );
  }

  const defaultTask = 'a responsive dashboard with a navigation rail, filter chips, sortable data table, and settings dialog';
  const promptTaskInput = el('input', {
    type: 'text',
    id: 'ai-prompt-task',
    class: 'docs-ai-prompt__input',
    value: defaultTask,
    placeholder: 'Describe the UI you want an AI to build...',
    autocomplete: 'off',
  });

  const promptPreview = el('pre', { class: 'docs-ai-prompt__text', tabindex: '0' });
  const copyPromptBtn = el(
    'button',
    { type: 'button', class: 'm3-button m3-button--filled m3-button--xs' },
    [el('span', { class: 'm3-button__label' }, ['Copy AI Prompt'])],
  );

  function buildAiPromptText() {
    const task = promptTaskInput.value.trim() || '[describe your UI]';
    return `Read ${AI_URLS.llmsFull} and build ${task} using M3X UI CDN (${manifest.fullCss.url} and ${manifest.fullJs.url}). Use semantic Light-DOM HTML5, M3 Expressive tokens, and full keyboard accessibility with zero frameworks.`;
  }

  function syncAiPrompt() {
    promptPreview.textContent = buildAiPromptText();
  }

  promptTaskInput.addEventListener('input', syncAiPrompt);
  copyPromptBtn.addEventListener('click', async () => {
    const promptText = buildAiPromptText();
    if (await copyTextToClipboard(promptText)) {
      showSnackbar({ message: 'Copied AI prompt to clipboard' });
    }
  });
  syncAiPrompt();

  const promptBox = el('div', { class: 'docs-ai-prompt' }, [
    el('div', { class: 'docs-ai-prompt__head' }, [
      el('div', { class: 'docs-ai-prompt__head-copy' }, [
        el('h3', { class: 'docs-ai-prompt__title' }, ['Ready-to-Copy AI Prompt']),
        el('p', { class: 'docs-ai-prompt__sub' }, [
          'Provide this prompt to any LLM or coding agent to generate accurate Light-DOM M3X UI code.',
        ]),
      ]),
      copyPromptBtn,
    ]),
    el('label', { for: 'ai-prompt-task', class: 'docs-ai-prompt__label' }, ['Customize what to build:']),
    promptTaskInput,
    promptPreview,
  ]);

  aiSection.append(
    el('h2', { id: 'cdn-ai-heading', class: 'docs-section__title' }, ['2. Machine-Readable Docs for Agents (llms.txt)']),
    el('p', { class: 'docs-section__subtitle' }, [
      'A single canonical endpoint exposes every M3X class, ARIA contract, design token, and CDN link in plain text or JSON.',
    ]),
    aiCardsGrid,
    promptBox,
  );
  root.appendChild(aiSection);

  // =========================================================================
  // Section 3: Interactive "Where to Use What" Component Selector Matrix
  // =========================================================================
  const matrixSection = el('section', { class: 'docs-section', 'aria-labelledby': 'cdn-matrix-heading' });
  const matrixFilterRow = el('div', {
    class: 'docs-pill-row docs-matrix-filters',
    role: 'group',
    'aria-label': 'Filter decision matrix by family',
  });
  const matrixTbody = el('tbody');

  const matrixFilterBtns = MATRIX_GROUPS.map((grp) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-action-pill m3-state-layer docs-filter-pill',
        'aria-pressed': grp.id === activeMatrixGroup ? 'true' : 'false',
      },
      [grp.label],
    );
    btn.addEventListener('click', () => {
      activeMatrixGroup = grp.id;
      matrixFilterBtns.forEach((b, i) => {
        b.setAttribute('aria-pressed', MATRIX_GROUPS[i].id === activeMatrixGroup ? 'true' : 'false');
      });
      renderMatrixRows();
    });
    matrixFilterRow.appendChild(btn);
    return btn;
  });

  function renderMatrixRows() {
    matrixTbody.replaceChildren();
    const rows =
      activeMatrixGroup === 'all'
        ? DECISION_MATRIX_ROWS
        : DECISION_MATRIX_ROWS.filter((r) => r.group === activeMatrixGroup);

    for (const row of rows) {
      const comp = componentByName.get(row.component);
      matrixTbody.appendChild(
        el('tr', {}, [
          el('th', { scope: 'row', class: 'docs-table__rowhead' }, [
            el('a', { href: `#component/${row.component}`, class: 'docs-comp-chip' }, [
              comp?.title || row.component,
            ]),
            el('div', { class: 'docs-table__sub docs-table__sub--sans' }, [row.groupLabel]),
          ]),
          el('td', { 'data-col-label': 'Best Used For' }, [row.whenToUse]),
          el('td', { 'data-col-label': 'Pattern / Modality' }, [
            el('span', { class: 'docs-modality-tag' }, [row.modality]),
          ]),
          el('td', { 'data-col-label': 'Prefer Alternative When' }, [row.avoidWhen]),
        ]),
      );
    }
  }

  renderMatrixRows();

  const matrixTableWrap = el(
    'div',
    {
      class: 'docs-table-wrap',
      tabindex: '0',
      role: 'region',
      'aria-labelledby': 'cdn-matrix-heading',
    },
    [
      el('table', { class: 'docs-table docs-table--responsive' }, [
        el('caption', { class: 'docs-sr-only' }, ['Where to use each Material 3 Expressive component']),
        el('thead', {}, [
          el('tr', {}, [
            el('th', { scope: 'col' }, ['Component']),
            el('th', { scope: 'col' }, ['Best Used For']),
            el('th', { scope: 'col' }, ['Pattern / Modality']),
            el('th', { scope: 'col' }, ['Prefer Alternative When']),
          ]),
        ]),
        matrixTbody,
      ]),
    ],
  );

  matrixSection.append(
    el('h2', { id: 'cdn-matrix-heading', class: 'docs-section__title' }, ['3. Component Selector Matrix']),
    el('p', { class: 'docs-section__subtitle' }, [
      'Compare closely related Material 3 Expressive patterns side by side. Select any component link to open its workbench.',
    ]),
    matrixFilterRow,
    matrixTableWrap,
  );
  root.appendChild(matrixSection);

  const cleanup = () => {
    if (cdnCopyTimer) {
      clearTimeout(cdnCopyTimer);
      cdnCopyTimer = 0;
    }
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const fn of codeBlockCleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    codeBlockCleanups.length = 0;
  };
  root._m3xCleanup = cleanup;
  if (typeof registerCleanup === 'function') {
    registerCleanup(cleanup);
  }

  return root;
}
