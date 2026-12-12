/**
 * M3X UI Design Tokens & Theme Studio
 * Interactive Seed Color OKLCH Generator, WCAG 2.1 Contrast Auditor,
 * 30-Style Typography Explorer, 10-Level Corner + 26 Expressive Shapes Gallery,
 * Spring Physics Lab (JS animateSpring + CSS linear()), and Elevation/State Layers.
 */

import {
  animateSpring,
  contrastRatio,
  createShapeSvg,
  el,
  generateThemeFromSeed,
  M3_COLOR_ROLES,
  M3_SHAPE_NAMES,
  M3_SHAPES,
  M3_SPRINGS,
  normalizeHex,
  prefersReducedMotion,
  showSnackbar,
  solveSpringDisplacement,
  wcagLevel,
} from './m3x-bundle.js';
import { copyTextToClipboard, createCodeBlock } from './code-viewer.js';

const PRESET_SEEDS = [
  { hex: '#6750A4', name: 'M3 Baseline Violet' },
  { hex: '#B3266B', name: 'Expressive Berry' },
  { hex: '#006874', name: 'Cerulean Ocean' },
  { hex: '#386A20', name: 'Botanical Forest' },
  { hex: '#BA1A1A', name: 'Crimson Studio' },
  { hex: '#FF6F00', name: 'Amber Solar' },
];

const AUDIT_PAIRS = [
  { label: 'Primary', fg: 'on-primary', bg: 'primary' },
  { label: 'Primary Container', fg: 'on-primary-container', bg: 'primary-container' },
  { label: 'Secondary', fg: 'on-secondary', bg: 'secondary' },
  { label: 'Secondary Container', fg: 'on-secondary-container', bg: 'secondary-container' },
  { label: 'Tertiary', fg: 'on-tertiary', bg: 'tertiary' },
  { label: 'Tertiary Container', fg: 'on-tertiary-container', bg: 'tertiary-container' },
  { label: 'Error', fg: 'on-error', bg: 'error' },
  { label: 'Surface Body', fg: 'on-surface', bg: 'surface' },
  { label: 'Surface Variant Text', fg: 'on-surface-variant', bg: 'surface' },
  { label: 'Surface Container High', fg: 'on-surface', bg: 'surface-container-highest' },
  { label: 'Inverse Surface', fg: 'inverse-on-surface', bg: 'inverse-surface' },
  { label: 'Primary Fixed', fg: 'on-primary-fixed', bg: 'primary-fixed' },
];

const TYPE_ROLES = [
  { id: 'display-large', name: 'Display Large', brand: true, size: '57px', lh: '64px', baseW: 400, emphW: 500, track: '-0.25px' },
  { id: 'display-medium', name: 'Display Medium', brand: true, size: '45px', lh: '52px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'display-small', name: 'Display Small', brand: true, size: '36px', lh: '44px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'headline-large', name: 'Headline Large', brand: true, size: '32px', lh: '40px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'headline-medium', name: 'Headline Medium', brand: true, size: '28px', lh: '36px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'headline-small', name: 'Headline Small', brand: true, size: '24px', lh: '32px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'title-large', name: 'Title Large', brand: true, size: '22px', lh: '28px', baseW: 400, emphW: 500, track: '0px' },
  { id: 'title-medium', name: 'Title Medium', brand: false, size: '16px', lh: '24px', baseW: 500, emphW: 600, track: '0.15px' },
  { id: 'title-small', name: 'Title Small', brand: false, size: '14px', lh: '20px', baseW: 500, emphW: 600, track: '0.1px' },
  { id: 'body-large', name: 'Body Large', brand: false, size: '16px', lh: '24px', baseW: 400, emphW: 500, track: '0.5px' },
  { id: 'body-medium', name: 'Body Medium', brand: false, size: '14px', lh: '20px', baseW: 400, emphW: 500, track: '0.25px' },
  { id: 'body-small', name: 'Body Small', brand: false, size: '12px', lh: '16px', baseW: 400, emphW: 500, track: '0.4px' },
  { id: 'label-large', name: 'Label Large', brand: false, size: '14px', lh: '20px', baseW: 500, emphW: 700, track: '0.1px' },
  { id: 'label-medium', name: 'Label Medium', brand: false, size: '12px', lh: '16px', baseW: 500, emphW: 700, track: '0.5px' },
  { id: 'label-small', name: 'Label Small', brand: false, size: '11px', lh: '16px', baseW: 500, emphW: 700, track: '0.5px' },
];

const CORNER_SCALE = [
  { name: 'none', value: '0px', token: '--md-sys-shape-corner-none' },
  { name: 'extra-small', value: '4px', token: '--md-sys-shape-corner-extra-small' },
  { name: 'small', value: '8px', token: '--md-sys-shape-corner-small' },
  { name: 'medium', value: '12px', token: '--md-sys-shape-corner-medium' },
  { name: 'large', value: '16px', token: '--md-sys-shape-corner-large' },
  { name: 'large-increased', value: '20px', token: '--md-sys-shape-corner-large-increased' },
  { name: 'extra-large', value: '28px', token: '--md-sys-shape-corner-extra-large' },
  { name: 'extra-large-increased', value: '32px', token: '--md-sys-shape-corner-extra-large-increased' },
  { name: 'extra-extra-large', value: '48px', token: '--md-sys-shape-corner-extra-extra-large' },
  { name: 'full', value: '9999px', token: '--md-sys-shape-corner-full' },
];

const SPRING_SPECS = [
  { key: 'expressiveFastSpatial', label: 'Expressive Fast Spatial', cssVar: '--md-sys-motion-spring-expressive-fast-spatial', dur: '330ms', kind: 'Expressive' },
  { key: 'expressiveDefaultSpatial', label: 'Expressive Default Spatial', cssVar: '--md-sys-motion-spring-expressive-default-spatial', dur: '382ms', kind: 'Expressive' },
  { key: 'expressiveSlowSpatial', label: 'Expressive Slow Spatial', cssVar: '--md-sys-motion-spring-expressive-slow-spatial', dur: '526ms', kind: 'Expressive' },
  { key: 'standardFastSpatial', label: 'Standard Fast Spatial', cssVar: '--md-sys-motion-spring-standard-fast-spatial', dur: '149ms', kind: 'Standard' },
  { key: 'standardDefaultSpatial', label: 'Standard Default Spatial', cssVar: '--md-sys-motion-spring-standard-default-spatial', dur: '210ms', kind: 'Standard' },
  { key: 'standardSlowSpatial', label: 'Standard Slow Spatial', cssVar: '--md-sys-motion-spring-standard-slow-spatial', dur: '321ms', kind: 'Standard' },
  { key: 'fastEffects', label: 'Fast Effects (Shared)', cssVar: '--md-sys-motion-spring-fast-effects', dur: '125ms', kind: 'Effects' },
  { key: 'defaultEffects', label: 'Default Effects (Shared)', cssVar: '--md-sys-motion-spring-default-effects', dur: '192ms', kind: 'Effects' },
  { key: 'slowEffects', label: 'Slow Effects (Shared)', cssVar: '--md-sys-motion-spring-slow-effects', dur: '272ms', kind: 'Effects' },
];

function buildSpringCurveSvg(springConfig) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'docs-spring-curve');
  svg.setAttribute('viewBox', '0 0 240 56');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');

  // Target baseline y = 14 (value = 1.0), start y = 48 (value = 0.0)
  const guide = document.createElementNS(ns, 'line');
  guide.setAttribute('x1', '0');
  guide.setAttribute('y1', '14');
  guide.setAttribute('x2', '240');
  guide.setAttribute('y2', '14');
  guide.setAttribute('stroke', 'currentColor');
  guide.setAttribute('stroke-opacity', '0.2');
  guide.setAttribute('stroke-dasharray', '3 3');
  svg.appendChild(guide);

  const pts = [];
  const totalSec = 0.75;
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * totalSec;
    const val = solveSpringDisplacement(t, springConfig);
    const x = ((i / steps) * 240).toFixed(1);
    const y = (48 - val * 34).toFixed(1);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`);
  }

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', pts.join(' '));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'var(--md-sys-color-primary)');
  path.setAttribute('stroke-width', '2');
  svg.appendChild(path);

  return svg;
}

function makeBadgeClass(level) {
  if (level === 'AAA') return 'docs-wcag-badge docs-wcag-badge--aaa';
  if (level === 'AA') return 'docs-wcag-badge docs-wcag-badge--aa';
  return 'docs-wcag-badge docs-wcag-badge--fail';
}

/**
 * Renders the full Design Tokens & Theme Studio page into `container`.
 */
export function renderTokenStudio(container, { themeApi, onThemeSync }) {
  const initialState = themeApi.getState();
  let activeSeed = normalizeHex(initialState.seedColor) || '#6750A4';
  let palettePreviewMode = initialState.resolvedMode === 'dark' ? 'dark' : 'light';
  let showCssExport = false;
  let typeEmphasized = false;
  let shapeCopyFormat = 'html'; // 'html' | 'svg'
  let springMode = 'js'; // 'js' | 'css'
  let raceDirection = 1; // toggles 0 -> 1 and 1 -> 0
  let activeSprings = [];

  const root = el('div', { class: 'docs-token-studio' });

  root.appendChild(
    el('header', { class: 'docs-page-header' }, [
      el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, [
        'Design Tokens & Theme Studio',
      ]),
      el('p', { class: 'docs-page-lead' }, [
        'Generate accessible Material 3 Expressive OKLCH color themes from any seed color, audit WCAG 2.1 contrast live, inspect all 30 typography styles, copy 26 organic Expressive SVG shapes, and test damped harmonic spring curves.',
      ]),
    ]),
  );

  // =========================================================================
  // 1. Live Seed Color Generator & Contrast Audit
  // =========================================================================
  const seedSection = el('section', { class: 'docs-studio-card', 'aria-labelledby': 'studio-seed-heading' });
  seedSection.appendChild(
    el('h2', { id: 'studio-seed-heading', class: 'docs-section__title' }, ['OKLCH Seed Color Generator & WCAG 2.1 Auditor']),
  );

  const colorInput = el('input', {
    type: 'color',
    id: 'studio-seed-picker',
    class: 'docs-color-input',
    value: activeSeed,
    'aria-label': 'Seed color picker',
  });

  const hexInput = el('input', {
    type: 'text',
    id: 'studio-seed-hex',
    class: 'docs-hex-input',
    value: activeSeed,
    maxlength: '7',
    'aria-label': 'Seed hex color value',
    spellcheck: 'false',
  });

  const applySeedBtn = el('button', { type: 'button', class: 'm3-button m3-button--filled m3-button--sm' }, [
    el('span', { class: 'm3-button__label' }, ['Apply Live Seed']),
  ]);

  const resetSeedBtn = el('button', { type: 'button', class: 'm3-button m3-button--outlined m3-button--sm' }, [
    el('span', { class: 'm3-button__label' }, ['Reset Baseline']),
  ]);

  const copyCssBtn = el('button', { type: 'button', class: 'm3-button m3-button--tonal m3-button--sm' }, [
    el('span', { class: 'm3-button__label' }, ['Copy Custom colors.css']),
  ]);

  const toggleCssBtn = el('button', { type: 'button', class: 'docs-action-pill m3-state-layer', 'aria-expanded': 'false' }, [
    'Show CSS Output',
  ]);

  const presetRow = el('div', { class: 'docs-preset-row', role: 'group', 'aria-label': 'Preset seed swatches' });
  for (const preset of PRESET_SEEDS) {
    const swatch = el('button', {
      type: 'button',
      class: 'docs-preset-swatch',
      style: `background-color: ${preset.hex}`,
      title: `${preset.name} (${preset.hex})`,
      'aria-label': `Apply ${preset.name} ${preset.hex}`,
    });
    swatch.addEventListener('click', () => applyAndRenderSeed(preset.hex, true));
    presetRow.appendChild(swatch);
  }

  const seedControls = el('div', { class: 'docs-seed-controls' }, [
    el('div', { class: 'docs-seed-inputs' }, [colorInput, hexInput]),
    el('div', { class: 'docs-seed-actions' }, [
      applySeedBtn,
      resetSeedBtn,
      copyCssBtn,
      toggleCssBtn,
    ]),
  ]);

  const paletteModeGroup = el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Swatch preview mode' });
  const lightSwBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': palettePreviewMode === 'light' ? 'true' : 'false' }, ['Light Roles']);
  const darkSwBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': palettePreviewMode === 'dark' ? 'true' : 'false' }, ['Dark Roles']);
  paletteModeGroup.append(lightSwBtn, darkSwBtn);

  const cssPreviewHost = el('div', { hidden: true, style: 'margin-block: 14px;' });
  const swatchGrid = el('div', { class: 'docs-swatch-grid' });
  const auditHost = el('div', {
    class: 'docs-table-wrap',
    tabindex: '0',
    role: 'region',
    'aria-label': 'WCAG 2.1 contrast ratio audit',
    style: 'margin-block-start: 16px;',
  });

  // Pre-build swatch tiles and contrast audit rows once for 0-churn 60fps seed color dragging
  const swatchNodes = new Map();
  for (const role of M3_COLOR_ROLES) {
    const colorEl = el('span', { class: 'docs-swatch-tile__color' });
    const hexEl = el('span', { class: 'docs-swatch-tile__hex' });
    const tile = el(
      'button',
      {
        type: 'button',
        class: 'docs-swatch-tile',
        title: `Click to copy var(--md-sys-color-${role})`,
      },
      [
        colorEl,
        el('span', { class: 'docs-swatch-tile__meta' }, [
          el('span', { class: 'docs-swatch-tile__role' }, [role]),
          hexEl,
        ]),
      ],
    );
    tile.addEventListener('click', async () => {
      const tokenRef = `var(--md-sys-color-${role})`;
      const currentHex = tile.dataset.hex || '';
      if (await copyTextToClipboard(tokenRef)) {
        showSnackbar({ message: `Copied ${tokenRef}${currentHex ? ` (${currentHex})` : ''}` });
      }
    });
    swatchNodes.set(role, { tile, colorEl, hexEl });
    swatchGrid.appendChild(tile);
  }

  const auditRows = [];
  const auditTbody = el('tbody');
  for (const pair of AUDIT_PAIRS) {
    const lightSample = el('span', { class: 'docs-contrast-sample' }, ['Aa']);
    const lightRatioText = document.createTextNode('');
    const lightBadge = el('span', { class: 'docs-wcag-badge' });

    const darkSample = el('span', { class: 'docs-contrast-sample' }, ['Aa']);
    const darkRatioText = document.createTextNode('');
    const darkBadge = el('span', { class: 'docs-wcag-badge' });

    auditTbody.appendChild(
      el('tr', {}, [
        el('th', { scope: 'row', class: 'docs-table__rowhead' }, [
          el('strong', {}, [pair.label]),
          el('div', { class: 'm3-body-small', style: 'color: var(--md-sys-color-on-surface-variant);font-weight:400;' }, [
            `${pair.fg} on ${pair.bg}`,
          ]),
        ]),
        el('td', { 'data-col-label': 'Light Contrast' }, [
          el('span', { class: 'docs-contrast-cell' }, [lightSample, lightRatioText, lightBadge]),
        ]),
        el('td', { 'data-col-label': 'Dark Contrast' }, [
          el('span', { class: 'docs-contrast-cell' }, [darkSample, darkRatioText, darkBadge]),
        ]),
      ]),
    );

    auditRows.push({
      pair,
      lightSample,
      lightRatioText,
      lightBadge,
      darkSample,
      darkRatioText,
      darkBadge,
    });
  }

  auditHost.appendChild(
    el('table', { class: 'docs-table docs-table--responsive' }, [
      el('caption', { class: 'docs-sr-only' }, ['WCAG 2.1 contrast ratio audit across light and dark generated roles']),
      el('thead', {}, [
        el('tr', {}, [
          el('th', { scope: 'col' }, ['Role Pair']),
          el('th', { scope: 'col' }, ['Light Contrast']),
          el('th', { scope: 'col' }, ['Dark Contrast']),
        ]),
      ]),
      auditTbody,
    ]),
  );

  let rafSeedId = 0;
  let pendingSeedHex = null;
  let isInternalSync = false;

  function renderPaletteAndAudit() {
    const theme = generateThemeFromSeed(activeSeed);
    if (!theme) return;

    const modeMap = theme[palettePreviewMode];
    for (const role of M3_COLOR_ROLES) {
      const hex = modeMap[role];
      const refs = swatchNodes.get(role);
      if (!refs) continue;
      const tokenText = `${hex} · --md-sys-color-${role}`;
      refs.tile.dataset.hex = hex;
      refs.tile.title = `Click to copy var(--md-sys-color-${role}) (${hex})`;
      refs.colorEl.style.backgroundColor = hex;
      refs.hexEl.textContent = tokenText;
      refs.hexEl.title = tokenText;
    }

    for (const row of auditRows) {
      const { pair } = row;
      const lRatio = contrastRatio(theme.light[pair.fg], theme.light[pair.bg]);
      const dRatio = contrastRatio(theme.dark[pair.fg], theme.dark[pair.bg]);
      const lLevel = wcagLevel(lRatio);
      const dLevel = wcagLevel(dRatio);

      row.lightSample.style.backgroundColor = theme.light[pair.bg];
      row.lightSample.style.color = theme.light[pair.fg];
      row.lightRatioText.textContent = `${lRatio?.toFixed(2) ?? '—'}:1`;
      row.lightBadge.className = makeBadgeClass(lLevel);
      row.lightBadge.textContent = lLevel;

      row.darkSample.style.backgroundColor = theme.dark[pair.bg];
      row.darkSample.style.color = theme.dark[pair.fg];
      row.darkRatioText.textContent = `${dRatio?.toFixed(2) ?? '—'}:1`;
      row.darkBadge.className = makeBadgeClass(dLevel);
      row.darkBadge.textContent = dLevel;
    }

    if (showCssExport) {
      cssPreviewHost.replaceChildren(
        createCodeBlock({
          code: theme.cssText,
          lang: 'css',
          title: `colors.css (Seed ${theme.seed})`,
        }),
      );
    }
  }

  function applyAndRenderSeed(rawHex, applyLive = true) {
    const normalized = normalizeHex(rawHex);
    if (!normalized) {
      showSnackbar({ message: 'Enter a valid 6-digit hex color (e.g. #006874)' });
      return;
    }
    activeSeed = normalized;
    colorInput.value = normalized;
    hexInput.value = normalized;
    if (applyLive) {
      isInternalSync = true;
      try {
        themeApi.applySeedColor(normalized);
        onThemeSync?.();
      } finally {
        isInternalSync = false;
      }
    }
    renderPaletteAndAudit();
  }

  colorInput.addEventListener('input', () => {
    pendingSeedHex = colorInput.value;
    if (rafSeedId) return;
    rafSeedId = requestAnimationFrame(() => {
      rafSeedId = 0;
      if (pendingSeedHex) {
        const nextHex = pendingSeedHex;
        pendingSeedHex = null;
        applyAndRenderSeed(nextHex, true);
      }
    });
  });

  const onExternalThemeUpdated = (event) => {
    if (isInternalSync) return;
    const st = event.detail || themeApi.getState();
    const externalSeed = normalizeHex(st?.seedColor);
    if (st?.scheme === 'custom' && externalSeed && externalSeed !== activeSeed) {
      activeSeed = externalSeed;
      colorInput.value = externalSeed;
      hexInput.value = externalSeed;
      renderPaletteAndAudit();
    }
  };
  document.addEventListener('m3x:docs-theme-updated', onExternalThemeUpdated);

  applySeedBtn.addEventListener('click', () => applyAndRenderSeed(hexInput.value, true));
  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyAndRenderSeed(hexInput.value, true);
    }
  });

  resetSeedBtn.addEventListener('click', () => {
    themeApi.clearSeedColor();
    activeSeed = '#6750A4';
    colorInput.value = activeSeed;
    hexInput.value = activeSeed;
    onThemeSync?.();
    renderPaletteAndAudit();
    showSnackbar({ message: 'Reset color scheme to M3 Baseline (#6750A4)' });
  });

  copyCssBtn.addEventListener('click', async () => {
    const theme = generateThemeFromSeed(activeSeed);
    if (!theme) return;
    if (await copyTextToClipboard(theme.cssText)) {
      showSnackbar({ message: 'Copied custom colors.css to clipboard' });
    }
  });

  toggleCssBtn.addEventListener('click', () => {
    showCssExport = !showCssExport;
    toggleCssBtn.setAttribute('aria-expanded', showCssExport ? 'true' : 'false');
    toggleCssBtn.textContent = showCssExport ? 'Hide CSS Output' : 'Show CSS Output';
    cssPreviewHost.hidden = !showCssExport;
    if (showCssExport) renderPaletteAndAudit();
  });

  lightSwBtn.addEventListener('click', () => {
    palettePreviewMode = 'light';
    lightSwBtn.setAttribute('aria-pressed', 'true');
    darkSwBtn.setAttribute('aria-pressed', 'false');
    renderPaletteAndAudit();
  });

  darkSwBtn.addEventListener('click', () => {
    palettePreviewMode = 'dark';
    lightSwBtn.setAttribute('aria-pressed', 'false');
    darkSwBtn.setAttribute('aria-pressed', 'true');
    renderPaletteAndAudit();
  });

  seedSection.append(
    seedControls,
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-block-end:14px;' }, [
      el('div', { class: 'docs-pill-row' }, [
        el('span', { class: 'm3-label-medium' }, ['Quick Presets:']),
        presetRow,
      ]),
      paletteModeGroup,
    ]),
    cssPreviewHost,
    swatchGrid,
    el('h3', { style: 'margin:20px 0 10px;font-size:16px;font-weight:600;' }, ['WCAG 2.1 Contrast Audit']),
    auditHost,
  );
  renderPaletteAndAudit();
  root.appendChild(seedSection);

  // =========================================================================
  // 2. 30-Style Typography Explorer
  // =========================================================================
  const typeSection = el('section', { class: 'docs-studio-card', 'aria-labelledby': 'studio-type-heading' });
  const baseTypeBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'true' }, ['Baseline (15)']);
  const emphTypeBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'false' }, ['Emphasized (15)']);
  const typeList = el('div', { class: 'docs-type-list' });

  function renderTypeRows() {
    typeList.replaceChildren();
    for (const role of TYPE_ROLES) {
      const cls = typeEmphasized ? `m3-${role.id}-emphasized` : `m3-${role.id}`;
      const weight = typeEmphasized ? role.emphW : role.baseW;

      const sample = el('div', { class: cls, style: 'word-break: break-word;' }, [
        `${role.name} · Expressive Design`,
      ]);
      const meta = el('div', { class: 'docs-type-row__meta' }, [
        el('span', {}, [`.${cls}`]),
        el('span', {}, [`${role.size} / ${role.lh} · w${weight} · ${role.track}`]),
        el('span', {}, [role.brand ? 'Brand Typeface' : 'Plain Typeface']),
      ]);

      const row = el('button', { type: 'button', class: 'docs-type-row', title: `Click to copy .${cls}` }, [
        sample,
        meta,
      ]);
      row.addEventListener('click', async () => {
        if (await copyTextToClipboard(`.${cls}`)) {
          showSnackbar({ message: `Copied .${cls}` });
        }
      });
      typeList.appendChild(row);
    }
  }

  baseTypeBtn.addEventListener('click', () => {
    typeEmphasized = false;
    baseTypeBtn.setAttribute('aria-pressed', 'true');
    emphTypeBtn.setAttribute('aria-pressed', 'false');
    renderTypeRows();
  });

  emphTypeBtn.addEventListener('click', () => {
    typeEmphasized = true;
    baseTypeBtn.setAttribute('aria-pressed', 'false');
    emphTypeBtn.setAttribute('aria-pressed', 'true');
    renderTypeRows();
  });

  typeSection.append(
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-block-end:14px;' }, [
      el('div', {}, [
        el('h2', { id: 'studio-type-heading', class: 'docs-section__title', style: 'margin-bottom:4px;' }, ['30-Style Typography Explorer']),
        el('p', { class: 'docs-section__subtitle', style: 'margin:0;' }, ['Click any row to copy its utility class. Toggle Baseline vs Emphasized weights.']),
      ]),
      el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Typography weight variant' }, [baseTypeBtn, emphTypeBtn]),
    ]),
    typeList,
  );
  renderTypeRows();
  root.appendChild(typeSection);

  // =========================================================================
  // 3. 10-Level Corner Scale + 26 Expressive Shapes Gallery
  // =========================================================================
  const shapeSection = el('section', { class: 'docs-studio-card', 'aria-labelledby': 'studio-shapes-heading' });
  const radiusGrid = el('div', { class: 'docs-radius-grid' });
  for (const item of CORNER_SCALE) {
    const card = el('button', { type: 'button', class: 'docs-radius-card', title: `Click to copy var(${item.token})` }, [
      el('span', { class: 'docs-radius-sample', style: `border-radius: var(${item.token});` }),
      el('strong', { style: 'font-size:13px;' }, [item.name]),
      el('span', { style: 'font-size:12px;color:var(--md-sys-color-on-surface-variant);font-family:monospace;' }, [item.value]),
    ]);
    card.addEventListener('click', async () => {
      const ref = `var(${item.token})`;
      if (await copyTextToClipboard(ref)) {
        showSnackbar({ message: `Copied ${ref}` });
      }
    });
    radiusGrid.appendChild(card);
  }

  const fmtHtmlBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'true' }, ['Copy HTML']);
  const fmtSvgBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'false' }, ['Copy SVG']);

  fmtHtmlBtn.addEventListener('click', () => {
    shapeCopyFormat = 'html';
    fmtHtmlBtn.setAttribute('aria-pressed', 'true');
    fmtSvgBtn.setAttribute('aria-pressed', 'false');
  });

  fmtSvgBtn.addEventListener('click', () => {
    shapeCopyFormat = 'svg';
    fmtHtmlBtn.setAttribute('aria-pressed', 'false');
    fmtSvgBtn.setAttribute('aria-pressed', 'true');
  });

  const shapesGrid = el('div', { class: 'docs-shapes-grid' });
  for (const shapeName of M3_SHAPE_NAMES) {
    const def = M3_SHAPES[shapeName];
    const svgEl = createShapeSvg(shapeName, { size: 56 });
    const card = el('button', { type: 'button', class: 'docs-shape-card', title: `Copy ${def.label}` }, [
      svgEl,
      el('span', { class: 'docs-shape-card__name' }, [shapeName]),
    ]);
    card.addEventListener('click', async () => {
      const snippet =
        shapeCopyFormat === 'svg'
          ? `<svg viewBox="${def.viewBox}" width="64" height="64" aria-hidden="true"><path d="${def.path}" fill="currentColor" /></svg>`
          : `<div class="m3-shape" data-m3-shape="${shapeName}"></div>`;
      if (await copyTextToClipboard(snippet)) {
        showSnackbar({ message: `Copied ${def.label} ${shapeCopyFormat.toUpperCase()}` });
      }
    });
    shapesGrid.appendChild(card);
  }

  shapeSection.append(
    el('h2', { id: 'studio-shapes-heading', class: 'docs-section__title' }, ['10-Level Corner Scale & 26 Expressive Shapes']),
    el('p', { class: 'docs-section__subtitle' }, ['Click any corner token or organic polygon shape below to copy it.']),
    radiusGrid,
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-block-end:12px;' }, [
      el('h3', { style: 'margin:0;font-size:16px;font-weight:600;' }, [`All ${M3_SHAPE_NAMES.length} Expressive Shapes (M3_SHAPES)`]),
      el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Shape copy format' }, [fmtHtmlBtn, fmtSvgBtn]),
    ]),
    shapesGrid,
  );
  root.appendChild(shapeSection);

  // =========================================================================
  // 4. Interactive Spring Physics Lab
  // =========================================================================
  const springSection = el('section', { class: 'docs-studio-card', 'aria-labelledby': 'studio-springs-heading' });
  const jsSpringBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'true' }, ['JS animateSpring']);
  const cssSpringBtn = el('button', { type: 'button', class: 'docs-seg-btn', 'aria-pressed': 'false' }, ['CSS linear()']);
  const triggerRaceBtn = el('button', { type: 'button', class: 'm3-button m3-button--filled m3-button--sm' }, [
    el('span', { class: 'm3-button__label' }, ['Trigger Spring Race']),
  ]);

  jsSpringBtn.addEventListener('click', () => {
    springMode = 'js';
    jsSpringBtn.setAttribute('aria-pressed', 'true');
    cssSpringBtn.setAttribute('aria-pressed', 'false');
  });

  cssSpringBtn.addEventListener('click', () => {
    springMode = 'css';
    jsSpringBtn.setAttribute('aria-pressed', 'false');
    cssSpringBtn.setAttribute('aria-pressed', 'true');
  });

  const springCards = [];
  const springGrid = el('div', { class: 'docs-spring-grid' });

  for (const spec of SPRING_SPECS) {
    const cfg = M3_SPRINGS[spec.key];
    const puck = el('span', { class: 'docs-spring-puck' });
    const rail = el('div', { class: 'docs-spring-track__rail' }, [puck]);
    const track = el('div', { class: 'docs-spring-track' }, [rail]);

    const card = el('div', { class: 'docs-spring-card' }, [
      el('div', { class: 'docs-spring-card__head' }, [
        el('strong', { style: 'font-size:14px;' }, [spec.label]),
        el('span', { class: 'docs-pill docs-pill--outline' }, [spec.kind]),
      ]),
      el('div', { style: 'font-size:12px;color:var(--md-sys-color-on-surface-variant);font-family:monospace;' }, [
        `stiffness: ${cfg.stiffness} · damping: ${cfg.damping} · ~${spec.dur}`,
      ]),
      buildSpringCurveSvg(cfg),
      track,
    ]);

    springCards.push({ spec, cfg, puck, rail });
    springGrid.appendChild(card);
  }

  function runSpringRace() {
    for (const handle of activeSprings) {
      handle.cancel?.();
    }
    activeSprings = [];

    const from = raceDirection === 1 ? 0 : 1;
    const to = raceDirection === 1 ? 1 : 0;
    raceDirection = raceDirection === 1 ? 0 : 1;

    for (const item of springCards) {
      const width = Math.max(120, item.rail.clientWidth || 200);
      if (springMode === 'css') {
        item.puck.style.transition = prefersReducedMotion()
          ? 'none'
          : `transform var(${item.spec.cssVar}-duration) var(${item.spec.cssVar})`;
        item.puck.style.transform = `translateX(${(to * width).toFixed(1)}px)`;
      } else {
        item.puck.style.transition = 'none';
        const ctrl = animateSpring({
          from,
          to,
          preset: item.spec.key,
          onUpdate(val) {
            item.puck.style.transform = `translateX(${(val * width).toFixed(2)}px)`;
          },
        });
        activeSprings.push(ctrl);
      }
    }
  }

  triggerRaceBtn.addEventListener('click', runSpringRace);

  springSection.append(
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-block-end:14px;' }, [
      el('div', {}, [
        el('h2', { id: 'studio-springs-heading', class: 'docs-section__title', style: 'margin-bottom:4px;' }, ['Interactive Spring Physics Lab']),
        el('p', { class: 'docs-section__subtitle', style: 'margin:0;' }, ['Compare Expressive spatial overshoot against Standard spatial & critically-damped Effects springs.']),
      ]),
      el('div', { class: 'docs-pill-row' }, [
        el('div', { class: 'docs-seg-group', role: 'group', 'aria-label': 'Spring engine mode' }, [jsSpringBtn, cssSpringBtn]),
        triggerRaceBtn,
      ]),
    ]),
    el('div', { class: 'docs-spring-wrap' }, [springGrid]),
  );
  root.appendChild(springSection);

  // =========================================================================
  // 5. Elevation (0-5) & State Layer (8% / 10% / 16%) Cards
  // =========================================================================
  const elevSection = el('section', { class: 'docs-studio-card', 'aria-labelledby': 'studio-elev-heading' });
  const elevGrid = el('div', { class: 'docs-elevation-grid', style: 'margin-block-end: 22px;' });
  for (let lvl = 0; lvl <= 5; lvl++) {
    const tint = [0, 5, 8, 11, 12, 14][lvl];
    elevGrid.appendChild(
      el('div', { class: `docs-elevation-card m3-elevation-${lvl} m3-elevation-tint-${lvl}` }, [
        el('strong', { style: 'font-size:14px;' }, [`Level ${lvl}`]),
        el('div', { class: 'docs-elevation-card__meta' }, [
          el('span', {}, [`Tint ${tint}%`]),
          el('code', { class: 'docs-elevation-code' }, [`.m3-elevation-${lvl}`]),
        ]),
      ]),
    );
  }

  const stateGrid = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;' });
  const hoverCard = el(
    'button',
    {
      type: 'button',
      class: 'm3-state-layer docs-elevation-card',
      style: 'background:var(--md-sys-color-surface-container);border:1px solid var(--md-sys-color-outline-variant);color:var(--md-sys-color-on-surface);--m3-state-color:var(--md-sys-color-primary);cursor:pointer;text-align:start;',
    },
    [
      el('strong', {}, ['Hover / Focus / Press']),
      el('span', { style: 'font-size:12px;color:var(--md-sys-color-on-surface-variant);' }, [
        '8% hover · 10% focus & active via color-mix()',
      ]),
    ],
  );

  const dragCard = el(
    'button',
    {
      type: 'button',
      class: 'm3-state-layer docs-elevation-card',
      'data-state': 'dragged',
      'aria-pressed': 'true',
      style: 'background:var(--md-sys-color-surface-container);border:1px solid var(--md-sys-color-outline-variant);color:var(--md-sys-color-on-surface);--m3-state-color:var(--md-sys-color-primary);cursor:pointer;text-align:start;',
    },
    [
      el('strong', {}, ['Dragged State (16%)']),
      el('span', { style: 'font-size:12px;color:var(--md-sys-color-on-surface-variant);' }, [
        'Click to toggle [data-state="dragged"]',
      ]),
    ],
  );

  dragCard.addEventListener('click', () => {
    const active = dragCard.getAttribute('data-state') === 'dragged';
    if (active) {
      dragCard.removeAttribute('data-state');
      dragCard.setAttribute('aria-pressed', 'false');
    } else {
      dragCard.setAttribute('data-state', 'dragged');
      dragCard.setAttribute('aria-pressed', 'true');
    }
  });

  stateGrid.append(hoverCard, dragCard);

  elevSection.append(
    el('h2', { id: 'studio-elev-heading', class: 'docs-section__title' }, ['Elevation (Levels 0–5) & State Layers (8% / 10% / 16%)']),
    el('p', { class: 'docs-section__subtitle' }, ['Layered tonal surface tints paired with ambient shadow depths and pure-CSS color-mix() interaction states.']),
    elevGrid,
    stateGrid,
  );
  root.appendChild(elevSection);

  root._m3xCleanup = () => {
    if (rafSeedId) {
      cancelAnimationFrame(rafSeedId);
      rafSeedId = 0;
    }
    for (const handle of activeSprings) {
      handle.cancel?.();
    }
    activeSprings = [];
    document.removeEventListener('m3x:docs-theme-updated', onExternalThemeUpdated);
  };

  container.replaceChildren(root);
}
