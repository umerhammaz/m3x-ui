/**
 * M3X UI Design Tokens & Theme Studio (Lazy Module)
 * Interactive Seed Color OKLCH Generator, WCAG 2.1 Contrast Auditor,
 * 30-Style Typography Explorer, 10-Level Corner + 35 Expressive Shapes Gallery,
 * Spring Physics Lab (JS animateSpring + CSS linear()), and 5-Step Surface Ladder.
 */

import {
  animateSpring,
  contrastRatio,
  el,
  generateThemeFromSeed,
  M3_COLOR_ROLES,
  M3_SPRINGS,
  normalizeHex,
  prefersReducedMotion,
  showSnackbar,
  solveSpringDisplacement,
  wcagLevel,
} from './m3x-shell.js';
import { createShapeSvg, M3_SHAPE_NAMES, M3_SHAPES } from './m3x-extended.js';
import { createSegGroup } from './icons.js';
import { copyTextToClipboard, createCodeBlock } from './code-viewer.js';

const PRESET_SEEDS = [
  { hex: '#6750A4', name: 'M3 Baseline Violet' },
  { hex: '#B3266B', name: 'Expressive Berry' },
  { hex: '#006874', name: 'Cerulean Ocean' },
  { hex: '#386A20', name: 'Botanical Forest' },
  { hex: '#111111', name: 'Monochrome Obsidian' },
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
  { key: 'fastEffects', label: 'Fast Effects', cssVar: '--md-sys-motion-spring-fast-effects', dur: '125ms', kind: 'Effects' },
  { key: 'defaultEffects', label: 'Default Effects', cssVar: '--md-sys-motion-spring-default-effects', dur: '192ms', kind: 'Effects' },
  { key: 'slowEffects', label: 'Slow Effects', cssVar: '--md-sys-motion-spring-slow-effects', dur: '272ms', kind: 'Effects' },
];

const SURFACE_LADDER = [
  { role: 'surface-container-lowest', label: 'Container Lowest', usage: 'Recessed wells & inputs' },
  { role: 'surface-container-low', label: 'Container Low', usage: 'Elevated cards & sheets' },
  { role: 'surface-container', label: 'Container', usage: 'Default workbenches & drawers' },
  { role: 'surface-container-high', label: 'Container High', usage: 'Interactive toolbars & menus' },
  { role: 'surface-container-highest', label: 'Container Highest', usage: 'Filled controls & active wells' },
];

const COLOR_BANDS = [
  { id: 'accents', label: 'Accents' },
  { id: 'surfaces', label: 'Surfaces' },
  { id: 'fixed', label: 'Fixed Accents' },
  { id: 'neutrals', label: 'Neutrals & Inverse' },
];

const LAB_BACKDROPS = [
  { id: 'bright', label: 'Bright Sky', hex: '#F4ECE2' },
  { id: 'dark', label: 'Dark Mineral', hex: '#18292B' },
];

function hexToRgbTuple(hex) {
  const n = normalizeHex(hex);
  return n ? [parseInt(n.slice(1, 3), 16), parseInt(n.slice(3, 5), 16), parseInt(n.slice(5, 7), 16)] : null;
}

function rgbTupleToHex(r, g, b) {
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

function parseCssColorHex(raw, fallback = null) {
  const str = String(raw || '').trim();
  const hex = normalizeHex(str);
  if (hex) return hex;
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(str);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(str);
  if (rgbMatch) {
    return rgbTupleToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
  }
  return fallback;
}

function alphaCompositeHex(fgHex, bgHex, alpha) {
  const fg = hexToRgbTuple(fgHex);
  const bg = hexToRgbTuple(bgHex);
  if (!fg || !bg) return fgHex || bgHex || '#888888';
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  return rgbTupleToHex(
    a * fg[0] + (1 - a) * bg[0],
    a * fg[1] + (1 - a) * bg[1],
    a * fg[2] + (1 - a) * bg[2],
  );
}

function scaleRgbHex(hex, factor) {
  const rgb = hexToRgbTuple(hex);
  return rgb ? rgbTupleToHex(rgb[0] * factor, rgb[1] * factor, rgb[2] * factor) : hex;
}

function classifyColorRole(role) {
  if (role.includes('-fixed')) return 'fixed';
  if (role.startsWith('inverse-') || role === 'outline' || role === 'outline-variant' || role === 'shadow' || role === 'scrim') {
    return 'neutrals';
  }
  if (role.includes('surface') || role.includes('background')) {
    return 'surfaces';
  }
  if (
    role.startsWith('primary') ||
    role.startsWith('on-primary') ||
    role.startsWith('secondary') ||
    role.startsWith('on-secondary') ||
    role.startsWith('tertiary') ||
    role.startsWith('on-tertiary') ||
    role.startsWith('error') ||
    role.startsWith('on-error')
  ) {
    return 'accents';
  }
  return 'neutrals';
}

function buildSpringCurveSvg(springConfig) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'docs-spring-curve');
  svg.setAttribute('viewBox', '0 0 240 56');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');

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
 * @param {HTMLElement} container
 * @param {{ themeApi: object, onThemeSync?: () => void, registerCleanup?: (fn: () => void) => void }} ctx
 */
export function renderTokenStudio(container, { themeApi, onThemeSync, registerCleanup }) {
  const initialState = themeApi.getState();
  let activeSeed = normalizeHex(initialState.seedColor) || (initialState.scheme === 'monochrome' ? '#111111' : '#6750A4');
  let seedVariant = initialState.scheme === 'monochrome' ? 'monochrome' : 'expressive';
  let palettePreviewMode = initialState.resolvedMode === 'dark' ? 'dark' : 'light';
  let showCssExport = false;
  let typeEmphasized = false;
  let typeSpecimen = 'Material 3 Expressive';
  let shapeCopyFormat = 'html'; // 'html' | 'svg'
  let springMode = 'js'; // 'js' | 'css'
  let raceDirection = 1;
  let activeSprings = [];
  let cssBlockCleanup = null;

  const root = el('div', { class: 'docs-token-studio' });

  root.appendChild(
    el('header', { class: 'docs-page-header' }, [
      el('h1', { id: 'docs-main-heading', class: 'docs-page-title', tabindex: '-1' }, [
        'Design Tokens & Theme Studio',
      ]),
      el('p', { class: 'docs-page-lead' }, [
        `Generate OKLCH color themes from any seed hex, audit WCAG 2.1 contrast live, test 30 typography styles, inspect all ${M3_SHAPE_NAMES.length} Expressive shapes, and benchmark damped springs.`,
      ]),
    ]),
  );

  // Sticky M3 Sub-Nav
  const navTargets = [
    { id: 'studio-seed-section', label: 'Color & WCAG' },
    { id: 'studio-type-section', label: 'Typography' },
    { id: 'studio-shape-section', label: 'Shape' },
    { id: 'studio-motion-section', label: 'Motion' },
    { id: 'studio-elevation-section', label: 'Elevation' },
    { id: 'studio-material-section', label: 'Materials' },
    { id: 'studio-spacing-section', label: 'Spacing' },
  ];
  const subNav = el('nav', { class: 'docs-studio-subnav', 'aria-label': 'Token Studio sections' });
  const subNavBtns = navTargets.map((item, idx) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-studio-subnav__btn m3-state-layer',
        'aria-current': idx === 0 ? 'true' : 'false',
      },
      [item.label],
    );
    btn.addEventListener('click', () => {
      const targetEl = document.getElementById(item.id);
      if (targetEl) {
        targetEl.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      }
      subNavBtns.forEach((b, i) => b.setAttribute('aria-current', i === idx ? 'true' : 'false'));
    });
    subNav.appendChild(btn);
    return btn;
  });
  root.appendChild(subNav);

  // =========================================================================
  // 1. Color & WCAG 2.1 Contrast Studio (4 Semantic Bands)
  // =========================================================================
  const seedSection = el('section', {
    id: 'studio-seed-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-seed-heading',
  });
  seedSection.appendChild(
    el('h2', { id: 'studio-seed-heading', class: 'docs-section__title' }, [
      'OKLCH Seed Generator & WCAG 2.1 Auditor',
    ]),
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

  const resetSeedBtn = el('button', { type: 'button', class: 'm3-button m3-button--outlined m3-button--xs' }, [
    el('span', { class: 'm3-button__label' }, ['Reset Baseline']),
  ]);

  const copyCssBtn = el('button', { type: 'button', class: 'm3-button m3-button--tonal m3-button--xs' }, [
    el('span', { class: 'm3-button__label' }, ['Copy colors.css']),
  ]);

  const toggleCssBtn = el(
    'button',
    { type: 'button', class: 'docs-action-pill m3-state-layer', 'aria-expanded': 'false' },
    ['Show CSS Output'],
  );

  const presetRow = el('div', { class: 'docs-preset-row', role: 'group', 'aria-label': 'Preset seed swatches' });
  const presetSwatches = [];
  for (const preset of PRESET_SEEDS) {
    const swatch = el('button', {
      type: 'button',
      class: 'docs-preset-swatch',
      'aria-pressed': preset.hex.toUpperCase() === activeSeed.toUpperCase() ? 'true' : 'false',
      title: `${preset.name} (${preset.hex})`,
      'aria-label': `Apply ${preset.name} ${preset.hex}`,
    });
    swatch.style.backgroundColor = preset.hex;
    swatch.addEventListener('click', () => applyAndRenderSeed(preset.hex, true));
    presetSwatches.push({ hex: preset.hex.toUpperCase(), el: swatch });
    presetRow.appendChild(swatch);
  }

  function syncPresetSwatches() {
    const norm = activeSeed.toUpperCase();
    for (const item of presetSwatches) {
      item.el.setAttribute('aria-pressed', item.hex === norm ? 'true' : 'false');
    }
  }

  const seedControls = el('div', { class: 'docs-seed-controls' }, [
    el('div', { class: 'docs-seed-inputs' }, [colorInput, hexInput]),
    el('div', { class: 'docs-seed-actions' }, [
      resetSeedBtn,
      copyCssBtn,
      toggleCssBtn,
    ]),
  ]);

  const paletteModeSeg = createSegGroup(
    'Swatch preview mode',
    [
      { id: 'light', label: 'Light Roles' },
      { id: 'dark', label: 'Dark Roles' },
    ],
    palettePreviewMode,
    (mode) => {
      palettePreviewMode = mode;
      renderPaletteAndAudit(lastTheme);
    },
  );

  const seedVariantSeg = createSegGroup(
    'Palette style',
    [
      { id: 'expressive', label: 'Expressive' },
      { id: 'monochrome', label: 'Monochrome' },
    ],
    seedVariant,
    (variant) => {
      seedVariant = variant;
      const nextTheme = generateThemeFromSeed(activeSeed, variant === 'monochrome' ? { variant: 'monochrome' } : {});
      if (variant === 'monochrome') {
        isInternalSync = true;
        try {
          themeApi.setScheme('monochrome');
          onThemeSync?.();
        } finally {
          isInternalSync = false;
        }
      } else if (themeApi.getState().scheme === 'monochrome') {
        isInternalSync = true;
        try {
          themeApi.applySeedColor(activeSeed);
          onThemeSync?.();
        } finally {
          isInternalSync = false;
        }
      }
      renderPaletteAndAudit(nextTheme, { immediateCss: true });
    },
  );

  // Key live contrast role pair cards (Primary + On Primary, Containers, Secondary, Tertiary, Error)
  const KEY_PAIR_DEFS = [
    { label: 'Primary', fg: 'on-primary', bg: 'primary' },
    { label: 'Primary Container', fg: 'on-primary-container', bg: 'primary-container' },
    { label: 'Secondary', fg: 'on-secondary', bg: 'secondary' },
    { label: 'Tertiary', fg: 'on-tertiary', bg: 'tertiary' },
    { label: 'Error', fg: 'on-error', bg: 'error' },
  ];
  const pairCardsHost = el('div', { class: 'docs-contrast-pairs', 'aria-label': 'Key color role contrast pairs' });
  const pairCardRefs = KEY_PAIR_DEFS.map((def) => {
    const ratioEl = el('span', { class: 'docs-pair-card__ratio' });
    const metaEl = el('span', { class: 'docs-pair-card__meta' });
    const card = el('div', { class: 'docs-pair-card' }, [
      el('div', { class: 'docs-pair-card__top' }, [
        el('span', { class: 'docs-pair-card__title' }, [def.label]),
        ratioEl,
      ]),
      metaEl,
    ]);
    pairCardsHost.appendChild(card);
    return { def, card, ratioEl, metaEl };
  });

  const cssPreviewHost = el('div', { class: 'docs-css-export-host', hidden: '' });
  const bandsHost = el('div', { class: 'docs-swatch-bands' });
  const auditHost = el('div', {
    class: 'docs-table-wrap docs-studio-audit-wrap',
    tabindex: '0',
    role: 'region',
    'aria-label': 'WCAG 2.1 contrast ratio audit',
  });

  // Group all 49 M3_COLOR_ROLES into 4 semantic bands cleanly
  const groupedRoles = new Map(COLOR_BANDS.map((b) => [b.id, []]));
  for (const role of M3_COLOR_ROLES) {
    groupedRoles.get(classifyColorRole(role)).push(role);
  }

  const swatchNodes = new Map();
  for (const band of COLOR_BANDS) {
    const roles = groupedRoles.get(band.id) || [];
    if (roles.length === 0) continue;
    const grid = el('div', { class: 'docs-swatch-grid' });
    for (const role of roles) {
      const colorEl = el('span', { class: 'docs-swatch-tile__color' });
      const hexEl = el('span', { class: 'docs-swatch-tile__hex' });
      const tile = el(
        'button',
        {
          type: 'button',
          class: 'docs-swatch-tile',
          title: `Copy var(--md-sys-color-${role})`,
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
      grid.appendChild(tile);
    }
    bandsHost.appendChild(
      el('div', { class: 'docs-swatch-band' }, [
        el('div', { class: 'docs-swatch-band__head' }, [
          el('h3', { class: 'docs-swatch-band__title' }, [band.label]),
          el('span', { class: 'docs-swatch-band__count' }, [`${roles.length} roles`]),
        ]),
        grid,
      ]),
    );
  }

  const auditRows = [];
  const auditTbody = el('tbody');
  for (const pair of AUDIT_PAIRS) {
    const lightSample = el('span', { class: 'docs-contrast-sample' }, ['Aa']);
    const lightRatioText = el('span', { class: 'docs-contrast-ratio' });
    const lightBadge = el('span', { class: 'docs-wcag-badge' });

    const darkSample = el('span', { class: 'docs-contrast-sample' }, ['Aa']);
    const darkRatioText = el('span', { class: 'docs-contrast-ratio' });
    const darkBadge = el('span', { class: 'docs-wcag-badge' });

    auditTbody.appendChild(
      el('tr', {}, [
        el('th', { scope: 'row', class: 'docs-table__rowhead' }, [
          el('strong', {}, [pair.label]),
          el('div', { class: 'docs-table__sub' }, [`${pair.fg} on ${pair.bg}`]),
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
  let cssExportTimer = 0;
  let pendingSeedHex = null;
  let isInternalSync = false;
  let lastTheme = null;

  function renderCssExportBlock(theme) {
    if (!showCssExport || !theme) return;
    if (cssBlockCleanup) {
      try {
        cssBlockCleanup();
      } catch {
        // ignore
      }
      cssBlockCleanup = null;
    }
    const block = createCodeBlock({
      code: theme.cssText,
      lang: 'css',
      title: `colors.css (Seed ${theme.seed})`,
    });
    cssBlockCleanup = block._m3xCleanup || null;
    cssPreviewHost.replaceChildren(block);
  }

  function scheduleCssExport(theme, immediate = false) {
    if (!showCssExport || !theme) return;
    if (cssExportTimer) {
      clearTimeout(cssExportTimer);
      cssExportTimer = 0;
    }
    if (immediate) {
      renderCssExportBlock(theme);
    } else {
      cssExportTimer = setTimeout(() => {
        cssExportTimer = 0;
        renderCssExportBlock(lastTheme || theme);
      }, 180);
    }
  }

  function renderPaletteAndAudit(precomputedTheme = null, { immediateCss = false } = {}) {
    const opts = seedVariant === 'monochrome' ? { variant: 'monochrome' } : {};
    const theme = precomputedTheme || generateThemeFromSeed(activeSeed, opts);
    if (!theme) return;
    lastTheme = theme;

    const modeMap = theme[palettePreviewMode];
    for (const ref of pairCardRefs) {
      const bg = modeMap[ref.def.bg];
      const fg = modeMap[ref.def.fg];
      const ratio = contrastRatio(fg, bg);
      ref.card.style.backgroundColor = bg;
      ref.card.style.color = fg;
      ref.ratioEl.textContent = `${ratio?.toFixed(2) ?? '—'}:1 ${wcagLevel(ratio)}`;
      ref.metaEl.textContent = `${ref.def.fg} on ${ref.def.bg}`;
    }

    for (const role of M3_COLOR_ROLES) {
      const hex = modeMap[role];
      const refs = swatchNodes.get(role);
      if (!refs) continue;
      refs.tile.dataset.hex = hex;
      refs.tile.title = `Copy var(--md-sys-color-${role}) (${hex})`;
      refs.colorEl.style.backgroundColor = hex;
      refs.hexEl.textContent = String(hex || '').toUpperCase();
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

    scheduleCssExport(theme, immediateCss);
    syncMaterialLabRef?.();
  }

  function applyAndRenderSeed(rawHex, applyLive = true, immediateCss = false) {
    const normalized = normalizeHex(rawHex);
    if (!normalized) return;
    activeSeed = normalized;
    colorInput.value = normalized;
    hexInput.value = normalized;
    syncPresetSwatches();
    let appliedTheme = null;
    if (applyLive) {
      isInternalSync = true;
      try {
        if (seedVariant === 'monochrome') {
          appliedTheme = generateThemeFromSeed(normalized, { variant: 'monochrome' });
          themeApi.setScheme('monochrome');
        } else {
          appliedTheme = themeApi.applySeedColor(normalized);
        }
        onThemeSync?.();
      } finally {
        isInternalSync = false;
      }
    }
    renderPaletteAndAudit(appliedTheme, { immediateCss });
  }

  colorInput.addEventListener('input', () => {
    pendingSeedHex = colorInput.value;
    if (rafSeedId) return;
    rafSeedId = requestAnimationFrame(() => {
      rafSeedId = 0;
      if (pendingSeedHex) {
        const nextHex = pendingSeedHex;
        pendingSeedHex = null;
        applyAndRenderSeed(nextHex, true, false);
      }
    });
  });
  colorInput.addEventListener('change', () => scheduleCssExport(lastTheme, true));

  let syncMaterialLabRef = null;

  const onExternalThemeUpdated = (event) => {
    if (isInternalSync) return;
    const st = event.detail || themeApi.getState();
    const externalSeed = normalizeHex(st?.seedColor);
    if (st?.scheme === 'custom' && externalSeed && externalSeed !== activeSeed) {
      activeSeed = externalSeed;
      colorInput.value = externalSeed;
      hexInput.value = externalSeed;
      syncPresetSwatches();
      renderPaletteAndAudit(null, { immediateCss: false });
      return;
    }
    syncMaterialLabRef?.();
  };
  document.addEventListener('m3x:docs-theme-updated', onExternalThemeUpdated);

  hexInput.addEventListener('input', () => {
    const normalized = normalizeHex(hexInput.value);
    if (normalized) applyAndRenderSeed(normalized, true, false);
  });
  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!normalizeHex(hexInput.value)) {
        showSnackbar({ message: 'Enter a valid 6-digit hex color (e.g. #006874)' });
      } else {
        applyAndRenderSeed(hexInput.value, true, true);
      }
    }
  });

  resetSeedBtn.addEventListener('click', () => {
    seedVariant = 'expressive';
    seedVariantSeg.setValue('expressive');
    themeApi.clearSeedColor();
    activeSeed = '#6750A4';
    colorInput.value = activeSeed;
    hexInput.value = activeSeed;
    syncPresetSwatches();
    onThemeSync?.();
    renderPaletteAndAudit(null, { immediateCss: true });
    showSnackbar({ message: 'Reset color scheme to M3 Baseline (#6750A4)' });
  });

  copyCssBtn.addEventListener('click', async () => {
    const theme = lastTheme || generateThemeFromSeed(activeSeed, seedVariant === 'monochrome' ? { variant: 'monochrome' } : {});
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
    if (showCssExport) scheduleCssExport(lastTheme || generateThemeFromSeed(activeSeed, seedVariant === 'monochrome' ? { variant: 'monochrome' } : {}), true);
  });

  seedSection.append(
    seedControls,
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('div', { class: 'docs-pill-row' }, [
        el('span', { class: 'm3-label-medium' }, ['Presets:']),
        presetRow,
      ]),
      el('div', { class: 'm3-row' }, [seedVariantSeg.root, paletteModeSeg.root]),
    ]),
    pairCardsHost,
    cssPreviewHost,
    bandsHost,
    el('h3', { class: 'docs-studio-subhead' }, ['WCAG 2.1 Contrast Audit']),
    auditHost,
  );
  renderPaletteAndAudit();
  root.appendChild(seedSection);

  // =========================================================================
  // 2. 30-Style Typography Explorer (with Live Editable Specimen)
  // =========================================================================
  const typeSection = el('section', {
    id: 'studio-type-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-type-heading',
  });
  const typeWeightSeg = createSegGroup(
    'Typography weight variant',
    [
      { id: 'base', label: 'Baseline (15)' },
      { id: 'emph', label: 'Emphasized (15)' },
    ],
    'base',
    (id) => {
      typeEmphasized = id === 'emph';
      renderTypeRows();
    },
  );
  const specimenInput = el('input', {
    type: 'text',
    id: 'studio-type-specimen',
    class: 'docs-studio-specimen-input',
    value: typeSpecimen,
    placeholder: 'Type custom preview text...',
    'aria-label': 'Custom typography specimen text',
    autocomplete: 'off',
  });
  const typeList = el('div', { class: 'docs-type-list' });

  const typeSampleEls = [];

  function renderTypeRows() {
    typeList.replaceChildren();
    typeSampleEls.length = 0;
    for (const role of TYPE_ROLES) {
      const cls = typeEmphasized ? `m3-${role.id}-emphasized` : `m3-${role.id}`;
      const weight = typeEmphasized ? role.emphW : role.baseW;
      const sampleText = typeSpecimen.trim() || role.name;

      const sample = el('div', { class: `${cls} docs-type-sample` }, [sampleText]);
      typeSampleEls.push({ el: sample, fallback: role.name });

      const meta = el('div', { class: 'docs-type-row__meta' }, [
        el('span', {}, [`.${cls}`]),
        el('span', {}, [`${role.size} / ${role.lh} · w${weight} · ${role.track}`]),
        el('span', {}, [role.brand ? 'Brand Typeface' : 'Plain Typeface']),
      ]);

      const row = el('button', { type: 'button', class: 'docs-type-row', title: `Copy .${cls}` }, [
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

  specimenInput.addEventListener('input', () => {
    typeSpecimen = specimenInput.value;
    const trimmed = typeSpecimen.trim();
    for (const item of typeSampleEls) {
      item.el.textContent = trimmed || item.fallback;
    }
  });

  typeSection.append(
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('div', { class: 'docs-studio-toolbar-row__copy' }, [
        el('h2', { id: 'studio-type-heading', class: 'docs-section__title docs-section__title--tight' }, [
          '30-Style Typography Explorer',
        ]),
        el('p', { class: 'docs-section__subtitle docs-section__subtitle--tight' }, [
          'Click any row to copy its utility class. Edit the specimen to test Brand vs Plain scales.',
        ]),
      ]),
      el('div', { class: 'docs-studio-type-controls' }, [
        el('label', { for: 'studio-type-specimen', class: 'docs-sr-only' }, ['Specimen text']),
        specimenInput,
        typeWeightSeg.root,
      ]),
    ]),
    typeList,
  );
  renderTypeRows();
  root.appendChild(typeSection);

  // =========================================================================
  // 3. 10-Level Corner Scale + All 35 Expressive Shapes
  // =========================================================================
  const shapeSection = el('section', {
    id: 'studio-shape-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-shapes-heading',
  });
  const radiusGrid = el('div', { class: 'docs-radius-grid' });
  for (const item of CORNER_SCALE) {
    const sampleEl = el('span', { class: 'docs-radius-sample' });
    sampleEl.style.borderRadius = `var(${item.token})`;
    const card = el('button', { type: 'button', class: 'docs-radius-card', title: `Copy var(${item.token})` }, [
      sampleEl,
      el('strong', { class: 'docs-radius-card__name' }, [item.name]),
      el('span', { class: 'docs-radius-card__val' }, [item.value]),
    ]);
    card.addEventListener('click', async () => {
      const ref = `var(${item.token})`;
      if (await copyTextToClipboard(ref)) {
        showSnackbar({ message: `Copied ${ref}` });
      }
    });
    radiusGrid.appendChild(card);
  }

  const shapeFormatSeg = createSegGroup(
    'Shape copy format',
    [
      { id: 'html', label: 'Copy HTML' },
      { id: 'svg', label: 'Copy SVG' },
    ],
    shapeCopyFormat,
    (fmt) => {
      shapeCopyFormat = fmt;
    },
  );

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
    el('h2', { id: 'studio-shapes-heading', class: 'docs-section__title' }, [
      `10-Level Corner Scale & ${M3_SHAPE_NAMES.length} Expressive Shapes`,
    ]),
    el('p', { class: 'docs-section__subtitle' }, [
      'Select any corner token or organic polygon shape to copy its markup or CSS variable.',
    ]),
    radiusGrid,
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('h3', { class: 'docs-studio-subhead docs-studio-subhead--flush' }, [
        `All ${M3_SHAPE_NAMES.length} Expressive Shapes (M3_SHAPES)`,
      ]),
      shapeFormatSeg.root,
    ]),
    shapesGrid,
  );
  root.appendChild(shapeSection);

  // =========================================================================
  // 4. Interactive Spring Physics Lab
  // =========================================================================
  const springSection = el('section', {
    id: 'studio-motion-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-springs-heading',
  });
  const springEngineSeg = createSegGroup(
    'Spring engine mode',
    [
      { id: 'js', label: 'JS animateSpring' },
      { id: 'css', label: 'CSS linear()' },
    ],
    springMode,
    (mode) => {
      springMode = mode;
    },
  );
  const triggerRaceBtn = el('button', { type: 'button', class: 'm3-button m3-button--filled m3-button--xs' }, [
    el('span', { class: 'm3-button__label' }, ['Trigger Spring Race']),
  ]);

  const springCards = [];
  const springGrid = el('div', { class: 'docs-spring-grid' });

  for (const spec of SPRING_SPECS) {
    const cfg = M3_SPRINGS[spec.key];
    const puck = el('span', { class: 'docs-spring-puck' });
    const rail = el('div', { class: 'docs-spring-track__rail' }, [
      el('span', { class: 'docs-spring-target', 'aria-hidden': 'true' }),
      puck,
    ]);
    const track = el('div', { class: 'docs-spring-track' }, [rail]);

    const item = { spec, cfg, puck, rail, dir: 1, activeHandle: null };
    const card = el(
      'button',
      {
        type: 'button',
        class: 'docs-spring-card m3-state-layer',
        title: `Replay ${spec.label} spring`,
        'aria-label': `Replay ${spec.label} spring (${spec.kind}, ~${spec.dur})`,
      },
      [
        el('div', { class: 'docs-spring-card__head' }, [
          el('strong', { class: 'docs-spring-card__title' }, [spec.label]),
          el('span', { class: 'docs-code-line-count' }, [spec.kind]),
        ]),
        el('div', { class: 'docs-spring-card__meta' }, [
          `stiffness ${cfg.stiffness} · damping ${cfg.damping} · ~${spec.dur}`,
        ]),
        buildSpringCurveSvg(cfg),
        track,
      ],
    );
    card.addEventListener('click', () => runSingleSpring(item));

    springCards.push(item);
    springGrid.appendChild(card);
  }

  function animateSpringItem(item, width, from, to) {
    if (item.activeHandle) {
      item.activeHandle.cancel?.();
      item.activeHandle = null;
    }
    if (springMode === 'css') {
      item.puck.style.transition = prefersReducedMotion()
        ? 'none'
        : `transform var(${item.spec.cssVar}-duration) var(${item.spec.cssVar})`;
      item.puck.style.transform = `translateX(${(to * width).toFixed(1)}px)`;
    } else {
      item.puck.style.transition = 'none';
      if (prefersReducedMotion()) {
        item.puck.style.transform = `translateX(${(to * width).toFixed(1)}px)`;
        return;
      }
      const ctrl = animateSpring({
        from,
        to,
        preset: item.spec.key,
        onUpdate(val) {
          item.puck.style.transform = `translateX(${(val * width).toFixed(2)}px)`;
        },
      });
      item.activeHandle = ctrl;
      activeSprings.push(ctrl);
    }
  }

  function runSingleSpring(item) {
    const width = Math.max(110, item.rail.clientWidth || 180);
    const from = item.dir === 1 ? 0 : 1;
    const to = item.dir === 1 ? 1 : 0;
    item.dir = item.dir === 1 ? 0 : 1;
    animateSpringItem(item, width, from, to);
  }

  function runSpringRace() {
    for (const handle of activeSprings) {
      handle.cancel?.();
    }
    activeSprings = [];

    const from = raceDirection === 1 ? 0 : 1;
    const to = raceDirection === 1 ? 1 : 0;
    raceDirection = raceDirection === 1 ? 0 : 1;

    // Batch ALL layout reads before any style writes (zero forced sync layouts)
    const widths = springCards.map((item) => Math.max(110, item.rail.clientWidth || 180));

    for (let i = 0; i < springCards.length; i++) {
      const item = springCards[i];
      item.dir = raceDirection;
      animateSpringItem(item, widths[i], from, to);
    }
  }

  triggerRaceBtn.addEventListener('click', runSpringRace);

  springSection.append(
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('div', { class: 'docs-studio-toolbar-row__copy' }, [
        el('h2', { id: 'studio-springs-heading', class: 'docs-section__title docs-section__title--tight' }, [
          'Interactive Spring Physics Lab',
        ]),
        el('p', { class: 'docs-section__subtitle docs-section__subtitle--tight' }, [
          'Click any card to replay its curve, or race all nine across JS animateSpring and CSS linear().',
        ]),
      ]),
      el('div', { class: 'docs-pill-row' }, [springEngineSeg.root, triggerRaceBtn]),
    ]),
    el('div', { class: 'docs-spring-wrap' }, [springGrid]),
  );
  root.appendChild(springSection);

  // =========================================================================
  // 5. M3 5-Step Surface Container Ladder, Shadows (0-5) & State Layers
  // =========================================================================
  const elevSection = el('section', {
    id: 'studio-elevation-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-elev-heading',
  });

  const ladderGrid = el('div', { class: 'docs-surface-ladder' });
  for (const step of SURFACE_LADDER) {
    const btn = el(
      'button',
      {
        type: 'button',
        class: `docs-ladder-card docs-ladder-card--${step.role}`,
        title: `Copy var(--md-sys-color-${step.role})`,
      },
      [
        el('strong', { class: 'docs-ladder-card__title' }, [step.label]),
        el('span', { class: 'docs-ladder-card__usage' }, [step.usage]),
        el('code', { class: 'docs-elevation-code' }, [`--md-sys-color-${step.role}`]),
      ],
    );
    btn.addEventListener('click', async () => {
      const tokenRef = `var(--md-sys-color-${step.role})`;
      if (await copyTextToClipboard(tokenRef)) {
        showSnackbar({ message: `Copied ${tokenRef}` });
      }
    });
    ladderGrid.appendChild(btn);
  }

  const elevGrid = el('div', { class: 'docs-elevation-grid' });
  for (let lvl = 0; lvl <= 5; lvl++) {
    elevGrid.appendChild(
      el('div', { class: `docs-elevation-card m3-elevation-${lvl}` }, [
        el('strong', { class: 'docs-elevation-card__title' }, [`Level ${lvl}`]),
        el('div', { class: 'docs-elevation-card__meta' }, [
          el('code', { class: 'docs-elevation-code' }, [`.m3-elevation-${lvl}`]),
        ]),
      ]),
    );
  }

  const stateGrid = el('div', { class: 'docs-state-demo-grid' });
  const hoverCard = el(
    'button',
    {
      type: 'button',
      class: 'm3-state-layer docs-elevation-card docs-state-demo-card',
    },
    [
      el('strong', {}, ['Hover / Focus / Press']),
      el('span', { class: 'docs-state-demo-card__desc' }, [
        '8% hover · 10% focus and active via CSS color-mix()',
      ]),
    ],
  );

  const dragCard = el(
    'button',
    {
      type: 'button',
      class: 'm3-state-layer docs-elevation-card docs-state-demo-card',
      'data-state': 'dragged',
      'aria-pressed': 'true',
    },
    [
      el('strong', {}, ['Dragged State (16%)']),
      el('span', { class: 'docs-state-demo-card__desc' }, [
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
    el('h2', { id: 'studio-elev-heading', class: 'docs-section__title' }, [
      'Surface Container Ladder, Shadows (0–5) & State Layers',
    ]),
    el('p', { class: 'docs-section__subtitle' }, [
      'Material 3 separates surface hierarchy via tonal container steps while reserving cast shadows for floating overlays.',
    ]),
    ladderGrid,
    el('h3', { class: 'docs-studio-subhead' }, ['Cast Shadow Levels (0–5)']),
    elevGrid,
    stateGrid,
  );
  root.appendChild(elevSection);

  // =========================================================================
  // 6. Material & Concentricity Lab
  // =========================================================================
  let matMode = 'glass'; // 'glass' | 'clear' | 'solid'
  let simulateReducedTrans = false;
  let outerRadiusPx = 28;
  let paddingPx = 8;
  const borderWidthPx = 1;
  const supportsSquircle =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('corner-shape', 'squircle');

  const matSection = el('section', {
    id: 'studio-material-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-material-heading',
  });

  const matModeSeg = createSegGroup(
    'Material lab surface mode',
    [
      { id: 'glass', label: 'Glass (Regular)' },
      { id: 'clear', label: 'Clear (Media)' },
      { id: 'solid', label: 'Solid (Identity)' },
    ],
    matMode,
    (nextMode) => {
      matMode = nextMode;
      renderMaterialLab();
    },
  );

  const reducedTransBtn = el(
    'button',
    {
      type: 'button',
      class: 'docs-action-pill docs-filter-pill m3-state-layer',
      'aria-pressed': 'false',
    },
    ['Simulate Reduced Transparency'],
  );
  reducedTransBtn.addEventListener('click', () => {
    simulateReducedTrans = !simulateReducedTrans;
    reducedTransBtn.setAttribute('aria-pressed', simulateReducedTrans ? 'true' : 'false');
    renderMaterialLab();
  });

  const matBarMeta = el('span', { class: 'docs-mat-bar__meta' });
  const matBarChip = el('span', { class: 'docs-mat-bar__chip' }, ['Regular']);
  const matBar = el('div', { class: 'docs-mat-bar m3-glass' }, [
    el('div', { class: 'docs-mat-bar__lead' }, [
      el('span', { class: 'docs-mat-bar__dot', 'aria-hidden': 'true' }),
      el('span', { class: 'docs-mat-bar__title' }, ['Floating Chrome Bar']),
      matBarMeta,
    ]),
    matBarChip,
  ]);

  const matPopoverMeta = el('span', { class: 'docs-mat-bar__meta' });
  const matPopoverWellValue = el('span', {}, ['blur(16px)']);
  const matPopover = el('div', { class: 'docs-mat-popover' }, [
    el('div', { class: 'docs-mat-bar__lead' }, [
      el('h3', { class: 'docs-mat-popover__title' }, ['Popover Preview Card']),
      matPopoverMeta,
    ]),
    el('p', { class: 'docs-mat-popover__desc' }, [
      'Sibling chrome element over the same procedural OKLCH backdrop — never nested inside another blurred container.',
    ]),
    el('div', { class: 'docs-mat-popover__well' }, [
      el('span', {}, ['Backdrop filter']),
      matPopoverWellValue,
    ]),
  ]);

  const matLegend = el('div', { class: 'docs-mat-canvas-legend' }, [
    el('span', { class: 'docs-mat-legend-swatch docs-mat-legend-swatch--bright', 'aria-hidden': 'true' }),
    el('span', {}, ['Bright #F4ECE2']),
    el('span', { class: 'docs-mat-legend-swatch docs-mat-legend-swatch--dark', 'aria-hidden': 'true' }),
    el('span', {}, ['Dark #18292B']),
  ]);

  const matCanvas = el(
    'div',
    {
      class: 'docs-mat-canvas',
      'data-m3-material': 'glass',
      'data-mat-mode': 'glass',
      role: 'group',
      'aria-label': 'Liquid Glass versus Solid M3E material preview stage',
    },
    [
      matBar,
      el('div', { class: 'docs-mat-popover-row' }, [matPopover, matLegend]),
    ],
  );

  const matWcagNote = el('p', { class: 'docs-mat-wcag-note' });
  const matWcagGrid = el('div', { class: 'docs-mat-wcag-grid', 'aria-label': 'Alpha-composited WCAG 2.1 contrast readout' });
  const matWcagDefs = [
    { key: 'pri-bright', label: 'Primary · Bright Sky', fgKind: 'primary', backdrop: LAB_BACKDROPS[0] },
    { key: 'pri-dark', label: 'Primary · Dark Mineral', fgKind: 'primary', backdrop: LAB_BACKDROPS[1] },
    { key: 'mut-bright', label: 'Muted · Bright Sky', fgKind: 'muted', backdrop: LAB_BACKDROPS[0] },
    { key: 'mut-dark', label: 'Muted · Dark Mineral', fgKind: 'muted', backdrop: LAB_BACKDROPS[1] },
  ];
  const matWcagRefs = matWcagDefs.map((def) => {
    const badge = el('span', { class: 'docs-wcag-badge' });
    const sample = el('span', { class: 'docs-contrast-sample' }, ['Aa']);
    const ratioEl = el('span', { class: 'docs-contrast-ratio' });
    const metaEl = el('span', { class: 'docs-mat-wcag-card__meta' });
    const card = el('div', { class: 'docs-mat-wcag-card' }, [
      el('div', { class: 'docs-mat-wcag-card__head' }, [
        el('span', { class: 'docs-mat-wcag-card__label' }, [def.label]),
        badge,
      ]),
      el('div', { class: 'docs-mat-wcag-card__row' }, [sample, ratioEl]),
      metaEl,
    ]);
    matWcagGrid.appendChild(card);
    return { def, badge, sample, ratioEl, metaEl };
  });

  function readTokenHex(computed, varName, fallbackRole, fallbackModeMap) {
    const raw = computed ? computed.getPropertyValue(varName) : '';
    return parseCssColorHex(raw, fallbackModeMap?.[fallbackRole] || null);
  }

  function renderMaterialLab() {
    const st = themeApi.getState();
    const isDark = st.resolvedMode === 'dark';
    const effectiveSolid = matMode === 'solid' || simulateReducedTrans;
    const isClear = !effectiveSolid && matMode === 'clear';

    matCanvas.setAttribute('data-mat-mode', effectiveSolid ? 'solid' : matMode);
    matCanvas.setAttribute('data-m3-material', effectiveSolid ? 'solid' : 'glass');
    if (simulateReducedTrans) {
      matCanvas.setAttribute('data-m3-reduced-transparency', 'true');
    } else {
      matCanvas.removeAttribute('data-m3-reduced-transparency');
    }

    if (isClear) {
      matBar.setAttribute('data-m3-glass', 'clear');
      matPopover.setAttribute('data-m3-glass', 'clear');
    } else {
      matBar.removeAttribute('data-m3-glass');
      matPopover.removeAttribute('data-m3-glass');
    }

    const alphaRegular = effectiveSolid ? 1 : isClear ? (isDark ? 0.34 : 0.30) : (isDark ? 0.76 : 0.74);
    const alphaPct = Math.round(alphaRegular * 100);
    const br = isDark ? 0.88 : 1.04;
    const barLabel = simulateReducedTrans
      ? 'Opaque fallback · reduced transparency'
      : effectiveSolid
        ? 'Opaque · blur none'
        : isClear
          ? `α=${alphaPct}% · blur(10px) · scrim 28%`
          : `α=${alphaPct}% · blur(12px) · br(${br})`;
    const popLabel = simulateReducedTrans
      ? 'none (collapsed)'
      : effectiveSolid
        ? 'none (solid)'
        : isClear
          ? 'blur(10px) saturate(1.75)'
          : `blur(16px) saturate(${isDark ? '1.65' : '1.55'}) brightness(${br})`;

    matBarMeta.textContent = barLabel;
    matBarChip.textContent = simulateReducedTrans ? 'Reduced' : effectiveSolid ? 'Solid' : isClear ? 'Clear' : 'Regular';
    matPopoverMeta.textContent = effectiveSolid ? 'α=100%' : isClear ? `α=${alphaPct}%` : `α=${isDark ? '84%' : '82%'}`;
    matPopoverWellValue.textContent = popLabel;

    // Live alpha-composited WCAG 2.1 contrast calculation matching src/tokens/materials.css
    const computed = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
    const modeMap = lastTheme?.[isDark ? 'dark' : 'light'] || generateThemeFromSeed(activeSeed)?.[isDark ? 'dark' : 'light'] || {};
    const cBright = readTokenHex(computed, '--md-sys-color-surface-bright', 'surface-bright', modeMap) || (isDark ? '#3B383E' : '#FEF7FF');
    const cLow = readTokenHex(computed, '--md-sys-color-surface-container-low', 'surface-container-low', modeMap) || (isDark ? '#1D1B20' : '#F7F2FA');
    const cCont = readTokenHex(computed, '--md-sys-color-surface-container', 'surface-container', modeMap) || (isDark ? '#211F26' : '#F3EDF7');
    const cTint = readTokenHex(computed, '--md-sys-color-surface-tint', 'surface-tint', modeMap) || '#6750A4';
    const cOnSurface = readTokenHex(computed, '--md-sys-color-on-surface', 'on-surface', modeMap) || (isDark ? '#E6E0E9' : '#1D1B20');
    const cOnVar = readTokenHex(computed, '--md-sys-color-on-surface-variant', 'on-surface-variant', modeMap) || (isDark ? '#CAC4D0' : '#49454F');

    const baseMix = alphaCompositeHex(cBright, cLow, isDark ? 0.18 : 0.85);
    const tintedMix = alphaCompositeHex(cTint, baseMix, isDark ? 0.07 : 0.05);
    const cGlass = effectiveSolid ? cCont : isClear ? baseMix : tintedMix;
    const cFgPrimary = cOnSurface;
    const cFgMuted = effectiveSolid ? cOnVar : alphaCompositeHex(cOnVar, cOnSurface, 0.78);

    matWcagNote.textContent = effectiveSolid
      ? `C_eff = C_surface (${cGlass}) at α=100% — zero translucency${simulateReducedTrans ? ' (reduced-transparency override active)' : ''}.`
      : isClear
        ? `Clear Glass is media-only: pair light ink over dark scrims (28% dark clear scrim pre-composited at α=${alphaPct}%, C_glass=${cGlass}; current theme on-surface ink tested).`
        : `C_eff = α·C_glass + (1−α)·(C_bg×${br}) (α=${alphaPct}%, C_glass=${cGlass}, brightness(${br}), ${isDark ? 'dark' : 'light'} mode).`;

    for (const ref of matWcagRefs) {
      const bgSample = isClear
        ? alphaCompositeHex('#000000', ref.def.backdrop.hex, 0.28)
        : effectiveSolid
          ? ref.def.backdrop.hex
          : scaleRgbHex(ref.def.backdrop.hex, br);
      const cEff = effectiveSolid ? cGlass : alphaCompositeHex(cGlass, bgSample, alphaRegular);
      const fg = ref.def.fgKind === 'primary' ? cFgPrimary : cFgMuted;
      const ratio = contrastRatio(fg, cEff);
      const level = wcagLevel(ratio);

      ref.sample.style.backgroundColor = cEff;
      ref.sample.style.color = fg;
      ref.ratioEl.textContent = `${ratio?.toFixed(2) ?? '—'}:1`;
      ref.badge.className = makeBadgeClass(level);
      ref.badge.textContent = level;
      ref.metaEl.textContent = `${fg} on ${cEff} (${ref.def.backdrop.hex}${isClear ? ' + 28% scrim' : effectiveSolid ? '' : ` × ${br}`})`;
    }
  }

  // Interactive Concentricity Slider
  const outerValEl = el('span', { class: 'docs-concentric-field__val' });
  const padValEl = el('span', { class: 'docs-concentric-field__val' });
  const formulaEl = el('p', { class: 'docs-concentric-formula' });

  const outerRange = el('input', {
    type: 'range',
    id: 'studio-mat-outer',
    class: 'docs-concentric-range',
    min: '16',
    max: '36',
    step: '1',
    value: String(outerRadiusPx),
  });
  const padRange = el('input', {
    type: 'range',
    id: 'studio-mat-pad',
    class: 'docs-concentric-range',
    min: '4',
    max: '16',
    step: '1',
    value: String(paddingPx),
  });

  const concentricInnerTitle = el('span', {});
  const concentricInner = el('div', { class: 'm3-concentric__inner docs-concentric-inner' }, [
    concentricInnerTitle,
    el('span', { class: 'docs-concentric-inner__sub' }, [
      `shape: ${supportsSquircle ? 'squircle' : 'round fallback'}`,
    ]),
  ]);
  const concentricOuter = el('div', { class: 'm3-concentric docs-concentric-outer' }, [concentricInner]);

  function updateConcentricity() {
    outerRadiusPx = Number(outerRange.value) || 28;
    paddingPx = Number(padRange.value) || 8;
    const innerRadiusPx = Math.min(outerRadiusPx, Math.max(4, outerRadiusPx - (paddingPx + borderWidthPx)));
    outerValEl.textContent = `${outerRadiusPx}px`;
    padValEl.textContent = `${paddingPx}px`;
    formulaEl.textContent = `r_inner = min(${outerRadiusPx}, max(4, ${outerRadiusPx} − (${paddingPx} + ${borderWidthPx}))) = ${innerRadiusPx}px`;
    concentricInnerTitle.textContent = `r_inner = ${innerRadiusPx}px`;
    concentricOuter.style.setProperty('--m3-concentric-outer', `${outerRadiusPx}px`);
    concentricOuter.style.setProperty('--m3-concentric-pad', `${paddingPx}px`);
    concentricOuter.style.setProperty('--m3-concentric-border', `${borderWidthPx}px`);
  }

  outerRange.addEventListener('input', updateConcentricity);
  padRange.addEventListener('input', updateConcentricity);
  updateConcentricity();

  const concentricLayout = el('div', { class: 'docs-concentric-layout' }, [
    el('div', { class: 'docs-concentric-controls' }, [
      el('div', { class: 'docs-concentric-field' }, [
        el('div', { class: 'docs-concentric-field__head' }, [
          el('label', { for: 'studio-mat-outer' }, ['Outer radius (r_o)']),
          outerValEl,
        ]),
        outerRange,
      ]),
      el('div', { class: 'docs-concentric-field' }, [
        el('div', { class: 'docs-concentric-field__head' }, [
          el('label', { for: 'studio-mat-pad' }, ['Padding (p) · Border (b = 1px)']),
          padValEl,
        ]),
        padRange,
      ]),
      formulaEl,
    ]),
    el('div', { class: 'docs-concentric-stage' }, [concentricOuter]),
  ]);

  matSection.append(
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('div', { class: 'docs-studio-toolbar-row__copy' }, [
        el('h2', { id: 'studio-material-heading', class: 'docs-section__title docs-section__title--tight' }, [
          'Material & Concentricity Lab',
        ]),
        el('p', { class: 'docs-section__subtitle docs-section__subtitle--tight' }, [
          'Compare Regular Glass, Clear Media, and Solid M3E chrome with live alpha-composited WCAG 2.1 contrast and nested squircle radii.',
        ]),
      ]),
    ]),
    el('div', { class: 'docs-mat-controls' }, [matModeSeg.root, reducedTransBtn]),
    matCanvas,
    matWcagNote,
    matWcagGrid,
    el('h3', { class: 'docs-studio-subhead' }, ['Interactive Concentricity Law']),
    concentricLayout,
  );
  syncMaterialLabRef = renderMaterialLab;
  renderMaterialLab();
  root.appendChild(matSection);

  // =========================================================================
  // 7. Spacing, Density & Composition Lab
  // =========================================================================
  const spacingSection = el('section', {
    id: 'studio-spacing-section',
    class: 'docs-studio-card',
    'aria-labelledby': 'studio-spacing-heading',
  });
  const spacingStage = el('div', { class: 'm3-stack docs-spacing-stage', 'data-m3-density': 'default' }, [
    el('div', { class: 'm3-card m3-card--outlined' }, [
      el('div', { class: 'm3-card__header' }, [
        el('h3', { class: 'm3-card__title' }, ['Form & Action Rhythm']),
        el('p', { class: 'm3-card__subtitle' }, ['48px touch targets stay immutable across density modes.']),
      ]),
      el('div', { class: 'm3-card__body m3-stack' }, [
        el('div', { class: 'm3-row m3-row--form' }, [
          el('div', { class: 'm3-text-field m3-text-field--outlined', style: 'flex:1 1 180px' }, [
            el('div', { class: 'm3-text-field__container' }, [
              el('div', { class: 'm3-text-field__field' }, [
                el('input', { class: 'm3-text-field__input', type: 'text', placeholder: 'Project name', 'aria-label': 'Project name' }),
              ]),
            ]),
            el('div', { class: 'm3-text-field__supporting' }, [
              el('span', { class: 'm3-text-field__supporting-text' }, ['Aligned cleanly with 40px button']),
            ]),
          ]),
          el('button', { type: 'button', class: 'm3-button m3-button--filled' }, [
            el('span', { class: 'm3-button__label' }, ['Save']),
          ]),
        ]),
        el('div', { class: 'm3-row' }, [
          el('span', { class: 'm3-chip' }, [el('span', { class: 'm3-chip__label' }, ['.m3-stack'])]),
          el('span', { class: 'm3-chip' }, [el('span', { class: 'm3-chip__label' }, ['.m3-row'])]),
          el('span', { class: 'm3-chip' }, [el('span', { class: 'm3-chip__label' }, ['.m3-grid'])]),
          el('span', { class: 'm3-chip' }, [el('span', { class: 'm3-chip__label' }, ['.m3-prose'])]),
        ]),
      ]),
    ]),
  ]);
  const densitySeg = createSegGroup(
    'Spacing density preview',
    [
      { id: 'compact', label: 'Compact' },
      { id: 'default', label: 'Default' },
      { id: 'comfortable', label: 'Comfortable' },
    ],
    'default',
    (d) => {
      if (d === 'default') spacingStage.removeAttribute('data-m3-density');
      else spacingStage.setAttribute('data-m3-density', d);
    },
  );
  const rulerSteps = [
    ['--md-sys-spacing-0-5', '2px'],
    ['--md-sys-spacing-1', '4px'],
    ['--md-sys-spacing-1-5', '6px'],
    ['--md-sys-spacing-2', '8px'],
    ['--md-sys-spacing-2-5', '10px'],
    ['--md-sys-spacing-3', '12px'],
    ['--md-sys-spacing-4', '16px'],
    ['--md-sys-spacing-6', '24px'],
    ['--md-sys-spacing-8', '32px'],
    ['--md-sys-spacing-12', '48px'],
  ];
  const rulerHost = el('div', { class: 'm3-stack m3-stack--tight' }, rulerSteps.map(([tok, val]) =>
    el('div', { class: 'docs-ruler-row' }, [
      el('code', { class: 'docs-ruler-row__tok' }, [tok]),
      el('span', { class: 'docs-ruler-row__bar', style: `inline-size:${val}` }),
      el('span', { class: 'docs-ruler-row__val' }, [val]),
    ]),
  ));
  spacingSection.append(
    el('div', { class: 'docs-studio-toolbar-row' }, [
      el('div', { class: 'docs-studio-toolbar-row__copy' }, [
        el('h2', { id: 'studio-spacing-heading', class: 'docs-section__title docs-section__title--tight' }, [
          'Spacing, Density & Composition Lab',
        ]),
        el('p', { class: 'docs-section__subtitle docs-section__subtitle--tight' }, [
          '4px ruler + 2/6/10/14px micro-steps, 6 semantic tokens, discrete integer density, and 4 zero-bloat composition primitives.',
        ]),
      ]),
      densitySeg.root,
    ]),
    spacingStage,
    el('h3', { class: 'docs-studio-subhead' }, ['Optical Spacing Ruler']),
    rulerHost,
  );
  root.appendChild(spacingSection);

  // Sync sticky sub-nav highlight with visible section
  let observer = null;
  container.replaceChildren(root);

  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = navTargets.findIndex((t) => t.id === entry.target.id);
            if (idx !== -1) {
              subNavBtns.forEach((b, i) => b.setAttribute('aria-current', i === idx ? 'true' : 'false'));
            }
          }
        }
      },
      { rootMargin: '-25% 0px -65% 0px', threshold: 0 },
    );
    for (const t of navTargets) {
      const node = document.getElementById(t.id);
      if (node) observer.observe(node);
    }
  }

  const cleanup = () => {
    if (rafSeedId) {
      cancelAnimationFrame(rafSeedId);
      rafSeedId = 0;
    }
    if (cssExportTimer) {
      clearTimeout(cssExportTimer);
      cssExportTimer = 0;
    }
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (cssBlockCleanup) {
      try {
        cssBlockCleanup();
      } catch {
        // ignore
      }
      cssBlockCleanup = null;
    }
    for (const handle of activeSprings) {
      handle.cancel?.();
    }
    activeSprings = [];
    document.removeEventListener('m3x:docs-theme-updated', onExternalThemeUpdated);
  };
  root._m3xCleanup = cleanup;
  if (typeof registerCleanup === 'function') {
    registerCleanup(cleanup);
  }
}
