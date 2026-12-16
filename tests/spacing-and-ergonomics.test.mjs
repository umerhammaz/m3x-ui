import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { contrastRatio, generateThemeFromSeed, M3_COLOR_ROLES, setScheme } from '../src/core/theme.js';

const REPO_ROOT = resolve(import.meta.dir, '..');
const SRC_DIR = resolve(REPO_ROOT, 'src');
const COMPONENTS_DIR = resolve(SRC_DIR, 'components');
const CDN_M3X_CSS = resolve(REPO_ROOT, 'cdn', 'v1', 'm3x.css');
const DOCS_ALL_CSS = resolve(REPO_ROOT, 'docs', 'site', 'css', 'm3x-all.css');

const walkFiles = (dir, extRe, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, extRe, out);
    else if (extRe.test(entry.name)) out.push(full);
  }
  return out;
};

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const extractDefinedM3Classes = (css) => {
  const clean = stripComments(css);
  const set = new Set();
  for (const m of clean.matchAll(/\.([m]3-[a-z0-9_-]+)/gi)) {
    set.add(m[1]);
  }
  return set;
};

const extractHtmlM3Classes = (html) => {
  const out = new Set();
  for (const m of html.matchAll(/\bclass\s*=\s*"([^"]*)"/gi)) {
    for (const token of m[1].split(/\s+/)) {
      if (token.startsWith('m3-')) out.add(token);
    }
  }
  return out;
};

const parseCssVars = (block) => {
  const map = new Map();
  for (const m of block.matchAll(/(--md-sys-color-[a-z-]+)\s*:\s*([^;]+);/g)) {
    map.set(m[1].replace('--md-sys-color-', ''), m[2].trim());
  }
  return map;
};

const isNeutralHex = (hex) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  return hex.slice(1, 3).toUpperCase() === hex.slice(3, 5).toUpperCase()
    && hex.slice(3, 5).toUpperCase() === hex.slice(5, 7).toUpperCase();
};

const extractSchemeBlocks = (colorsCss, scheme) => {
  const blocks = {};
  const patterns = [
    ['light', new RegExp(`\\[data-m3-scheme="${scheme}"\\][^{]*\\{([^}]*)\\}`)],
    ['dark', new RegExp(`\\[data-m3-scheme="${scheme}"\\]\\[data-m3-theme="dark"\\][^{]*\\{([^}]*)\\}`)],
    ['mediaDark', new RegExp(`@media\\s*\\(prefers-color-scheme:\\s*dark\\)\\s*\\{[\\s\\S]*?:root:not\\(\\[data-m3-theme="light"\\]\\)\\[data-m3-scheme="${scheme}"\\][^{]*\\{([^}]*)\\}`)],
  ];
  for (const [key, re] of patterns) {
    const m = re.exec(colorsCss);
    if (m) blocks[key] = parseCssVars(m[1]);
  }
  return blocks;
};

const ON_PAIRS = [
  ['primary', 'on-primary'],
  ['primary-container', 'on-primary-container'],
  ['secondary', 'on-secondary'],
  ['secondary-container', 'on-secondary-container'],
  ['tertiary', 'on-tertiary'],
  ['tertiary-container', 'on-tertiary-container'],
  ['error', 'on-error'],
  ['error-container', 'on-error-container'],
  ['background', 'on-background'],
  ['surface', 'on-surface'],
  ['surface-variant', 'on-surface-variant'],
  ['surface-container-lowest', 'on-surface'],
  ['surface-container-low', 'on-surface'],
  ['surface-container', 'on-surface'],
  ['surface-container-high', 'on-surface'],
  ['surface-container-highest', 'on-surface'],
  ['surface-container-high', 'on-surface-variant'],
  ['inverse-surface', 'inverse-on-surface'],
  ['inverse-surface', 'inverse-primary'],
  ['primary-fixed', 'on-primary-fixed'],
  ['primary-fixed-dim', 'on-primary-fixed'],
  ['primary-fixed', 'on-primary-fixed-variant'],
  ['secondary-fixed', 'on-secondary-fixed'],
  ['secondary-fixed-dim', 'on-secondary-fixed'],
  ['secondary-fixed', 'on-secondary-fixed-variant'],
  ['tertiary-fixed', 'on-tertiary-fixed'],
  ['tertiary-fixed-dim', 'on-tertiary-fixed'],
  ['tertiary-fixed', 'on-tertiary-fixed-variant'],
];

const ERROR_ROLES = new Set(['error', 'on-error', 'error-container', 'on-error-container']);

const getRuleBody = (css, selectorRe) => {
  const clean = stripComments(css);
  const m = selectorRe.exec(clean);
  if (!m) return '';
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (i < clean.length && depth > 0) {
    if (clean[i] === '{') depth += 1;
    else if (clean[i] === '}') depth -= 1;
    i += 1;
  }
  return clean.slice(start, i - 1);
};

// Documented semantic/default modifier classes without standalone CSS rules
const SEMANTIC_M3_MODIFIER_ALLOWLIST = new Set([
  'm3-select--filled',
  'm3-text-field--filled',
  'm3-split-button--sm',
  'm3-slider__label',
  'm3-theme-controller__swatch--berry',
  'm3-theme-controller__swatch--ocean',
  'm3-theme-controller__swatch--forest',
]);

describe('Spacing, Safe-Cascade, Zero-Ghost & Monochromatic Ergonomics', () => {
  test('zero ghost .m3-* classes in component demos, starter-app, cdn-demo, and docs shell', () => {
    const cdnCss = readFileSync(CDN_M3X_CSS, 'utf8');
    const defined = extractDefinedM3Classes(cdnCss);
    for (const jsFile of walkFiles(COMPONENTS_DIR, /\.js$/)) {
      const js = readFileSync(jsFile, 'utf8');
      for (const m of js.matchAll(/\bm3-[a-z0-9_-]+/gi)) defined.add(m[0]);
    }
    for (const cls of SEMANTIC_M3_MODIFIER_ALLOWLIST) defined.add(cls);
    const ghosts = [];

    for (const compEntry of readdirSync(COMPONENTS_DIR, { withFileTypes: true })) {
      if (!compEntry.isDirectory()) continue;
      const meta = JSON.parse(readFileSync(join(COMPONENTS_DIR, compEntry.name, 'meta.json'), 'utf8'));
      for (const demo of meta.demos || []) {
        if (typeof demo.html !== 'string') continue;
        for (const cls of extractHtmlM3Classes(demo.html)) {
          if (!defined.has(cls)) ghosts.push(`meta:${compEntry.name}:${demo.title || demo.id || 'demo'}:${cls}`);
        }
      }
    }

    for (const rel of ['examples/starter-app/index.html', 'examples/cdn-demo/index.html', 'docs/site/index.html']) {
      const html = readFileSync(resolve(REPO_ROOT, rel), 'utf8');
      for (const cls of extractHtmlM3Classes(html)) {
        if (!defined.has(cls)) ghosts.push(`${rel}:${cls}`);
      }
    }

    expect(ghosts).toEqual([]);
  });

  test('Safe-Cascade Split: zero @layer m3.components/m3.utilities and unlayered utilities hoisted after all components', () => {
    const srcCssFiles = walkFiles(SRC_DIR, /\.css$/);
    const badLayerHits = [];
    for (const file of srcCssFiles) {
      const css = readFileSync(file, 'utf8');
      if (/@layer\s+m3\.(?:components|utilities)\b/.test(css)) {
        badLayerHits.push(file.slice(REPO_ROOT.length + 1));
      }
    }
    expect(badLayerHits).toEqual([]);

    for (const bundlePath of [CDN_M3X_CSS, DOCS_ALL_CSS]) {
      const css = readFileSync(bundlePath, 'utf8');
      expect(css).toContain('@layer m3.tokens, m3.base;');
      expect(css).not.toMatch(/@layer\s+m3\.(?:components|utilities)\b/);

      const markers = [...css.matchAll(/\/\* === Component: [^*]+ \*\//g)];
      expect(markers).toHaveLength(43);
      const lastMarker = markers[markers.length - 1];
      const tail = css.slice(lastMarker.index + lastMarker[0].length);
      for (const util of ['.m3-glass', '.m3-state-layer', '.m3-stack', '.m3-row', '.m3-grid', '.m3-prose']) {
        expect(tail, `${util} missing in tail of ${bundlePath}`).toContain(util);
      }
    }
  });

  test('spacing & control micro-geometry hygiene invariants across tokens, components, and meta.json', () => {
    const buttonCss = readFileSync(resolve(COMPONENTS_DIR, 'button', 'button.css'), 'utf8');
    const buttonBody = getRuleBody(buttonCss, /\.m3-button\s*\{/);
    expect(buttonBody).toMatch(/block-size\s*:\s*fit-content/);
    expect(buttonBody).toMatch(/flex-shrink\s*:\s*0/);
    expect(buttonCss).not.toContain('.m3-button--sm');

    const chipCss = readFileSync(resolve(COMPONENTS_DIR, 'chip', 'chip.css'), 'utf8');
    const chipBody = getRuleBody(chipCss, /\.m3-chip\s*\{/);
    expect(chipBody).toMatch(/block-size\s*:\s*32px/);
    expect(chipBody).toMatch(/flex-shrink\s*:\s*0/);

    for (const [comp, selRe] of [
      ['slider', /\.m3-slider\s*\{/],
      ['text-field', /\.m3-text-field\s*\{/],
      ['select', /\.m3-select\s*\{/],
    ]) {
      const css = readFileSync(resolve(COMPONENTS_DIR, comp, `${comp}.css`), 'utf8');
      const body = getRuleBody(css, selRe);
      expect(body, `${comp} should set min-inline-size: 0`).toMatch(/min-inline-size\s*:\s*0\b/);
      expect(css, `${comp} should not enforce min-inline-size: 160px`).not.toMatch(/min-inline-size\s*:\s*160px\b/);
    }

    const spacingCss = readFileSync(resolve(SRC_DIR, 'tokens', 'spacing.css'), 'utf8');
    for (const slot of ['.m3-card__body', '.m3-dialog__content', '.m3-sheet__body', '.m3-popover__body', '.m3-accordion__content', '.m3-tabs__panel', '.m3-pane']) {
      expect(spacingCss).toContain(slot);
    }

    const progressCss = readFileSync(resolve(COMPONENTS_DIR, 'progress-indicator', 'progress-indicator.css'), 'utf8');
    expect(progressCss.match(/var\(--m3-progress-thickness\)/g)?.length || 0).toBeGreaterThanOrEqual(2);

    const inlineFlexGridHits = [];
    for (const compEntry of readdirSync(COMPONENTS_DIR, { withFileTypes: true })) {
      if (!compEntry.isDirectory()) continue;
      const metaRaw = readFileSync(join(COMPONENTS_DIR, compEntry.name, 'meta.json'), 'utf8');
      if (/style=\\"[^"]*display\s*:\s*(?:inline-)?(?:flex|grid)/i.test(metaRaw)) {
        inlineFlexGridHits.push(compEntry.name);
      }
    }
    expect(inlineFlexGridHits).toEqual([]);
  });

  test('monochromatic CSS tokens, theme.js engine, WCAG contrast, and theme-controller wiring', () => {
    const colorsCss = readFileSync(resolve(SRC_DIR, 'tokens', 'colors.css'), 'utf8');
    const blocks = extractSchemeBlocks(colorsCss, 'monochrome');
    expect(blocks.light?.size).toBeGreaterThanOrEqual(38);
    expect(blocks.dark?.size).toBeGreaterThanOrEqual(28);
    expect(blocks.mediaDark?.size).toBeGreaterThanOrEqual(28);

    for (const [modeName, vars] of Object.entries(blocks)) {
      for (const [role, value] of vars.entries()) {
        if (ERROR_ROLES.has(role) || !value.startsWith('#')) continue;
        expect(isNeutralHex(value), `${modeName} ${role}=${value} must be R===G===B`).toBe(true);
      }
      if (vars.has('primary') && vars.has('on-primary')) {
        expect(contrastRatio(vars.get('primary'), vars.get('on-primary'))).toBeGreaterThanOrEqual(7);
      }
      if (vars.has('surface') && vars.has('on-surface')) {
        expect(contrastRatio(vars.get('surface'), vars.get('on-surface'))).toBeGreaterThanOrEqual(7);
      }
    }

    const attrs = new Map();
    const mockTarget = {
      style: {},
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: (k) => attrs.delete(k),
    };
    expect(setScheme('monochrome', mockTarget)).toBe('monochrome');
    expect(attrs.get('data-m3-scheme')).toBe('monochrome');

    for (const theme of [
      generateThemeFromSeed('#6750A4', { variant: 'monochrome' }),
      generateThemeFromSeed('#000000'),
    ]) {
      expect(theme).not.toBeNull();
      for (const mode of ['light', 'dark']) {
        const t = theme[mode];
        for (const role of M3_COLOR_ROLES) {
          if (ERROR_ROLES.has(role)) continue;
          expect(isNeutralHex(t[role]), `${theme.seed} ${mode} ${role}=${t[role]} must be achromatic`).toBe(true);
        }
        expect(new Set([t.primary, t['primary-container'], t['secondary-container'], t['surface-container-high']]).size).toBe(4);
        for (const [bg, fg] of ON_PAIRS) {
          const min = (bg === 'primary' || bg === 'surface') ? 7.0 : 4.5;
          expect(contrastRatio(t[bg], t[fg]), `${theme.seed} ${mode} ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
        }
      }
    }

    const tcHtml = readFileSync(resolve(COMPONENTS_DIR, 'theme-controller', 'theme-controller.html'), 'utf8');
    const tcJs = readFileSync(resolve(COMPONENTS_DIR, 'theme-controller', 'theme-controller.js'), 'utf8');
    expect(tcHtml).toContain('data-m3-set-scheme="monochrome"');
    expect(tcJs).toContain("'monochrome'");
  });

  test('stroke-safe icon fills, unslotted card inset, badge gap, compact visibility helpers, and AI docs parity', () => {
    const badIconFills = [];
    for (const file of walkFiles(SRC_DIR, /\.css$/)) {
      const clean = stripComments(readFileSync(file, 'utf8'));
      const re = /([^{}]+)\{[^{}]*\bfill\s*:\s*currentColor\b[^{}]*\}/gi;
      let m;
      while ((m = re.exec(clean)) !== null) {
        const sel = m[1].trim();
        if (sel.includes('.m3-loading__shape')) continue;
        if (!/:where\(\s*:not\(\[fill\],\s*\[stroke\]/.test(sel)) {
          badIconFills.push(`${file.slice(REPO_ROOT.length + 1)}: ${sel}`);
        }
      }
    }
    expect(badIconFills).toEqual([]);

    const idxCss = readFileSync(resolve(SRC_DIR, 'tokens', 'index.css'), 'utf8');
    expect(idxCss).toContain('.m3-icon:where(:not([fill], [stroke], [data-m3-stroke="true"]))');
    expect(idxCss).toContain('.m3-icon:where([stroke]:not([fill]))');

    const cardCss = readFileSync(resolve(COMPONENTS_DIR, 'card', 'card.css'), 'utf8');
    expect(cardCss).toContain(':where(:not(.m3-card__media');
    expect(cardCss).toContain('padding-inline: var(--_card-pad);');

    const badgeCss = readFileSync(resolve(COMPONENTS_DIR, 'badge', 'badge.css'), 'utf8');
    expect(getRuleBody(badgeCss, /\.m3-badge--text\s*\{/)).toMatch(/gap\s*:\s*var\(--md-sys-spacing-1\)/);

    for (const bundlePath of [CDN_M3X_CSS, DOCS_ALL_CSS]) {
      const css = readFileSync(bundlePath, 'utf8');
      const markers = [...css.matchAll(/\/\* === Component: [^*]+ \*\//g)];
      expect(markers).toHaveLength(43);
      const last = markers[markers.length - 1];
      const tail = css.slice(last.index + last[0].length);
      expect(tail).toContain('.m3-only-compact');
      expect(tail).toContain('.m3-hide-compact');
    }

    const llmsTxt = readFileSync(resolve(REPO_ROOT, 'docs', 'site', 'llms.txt'), 'utf8');
    const llmsFull = readFileSync(resolve(REPO_ROOT, 'docs', 'site', 'llms-full.txt'), 'utf8');
    expect(llmsTxt).toContain('Safe-Cascade Split');
    expect(llmsFull).toContain('Safe-Cascade Split');
    expect(llmsFull).toContain('m3-hide-compact');
    expect(llmsFull).toContain('m3-only-compact');
    expect(llmsFull).toContain('m3-badge--text m3-badge--primary">Q4 Goal');
    expect(llmsFull).toContain('data-m3-stroke="true"');
  });

  test('enforces Light/Dark optical parity & WCAG contrast across all 5 schemes plus Search/App-Bar sizing rails', () => {
    const colorsCss = readFileSync(resolve(SRC_DIR, 'tokens', 'colors.css'), 'utf8');
    const parseHexVars = (block) => {
      const m = new Map();
      for (const hit of block.matchAll(/--md-sys-color-([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)) {
        m.set(hit[1], hit[2]);
      }
      return m;
    };

    const rootLight = parseHexVars(/:root,\s*\[data-m3-theme="light"\]\s*\{([^}]*)\}/.exec(colorsCss)[1]);
    const rootDark = parseHexVars(/\n\s*\[data-m3-theme="dark"\]\s*\{([^}]*)\}/.exec(colorsCss)[1]);
    const rootMediaDark = parseHexVars(
      /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-m3-theme="light"\]\)\s*\{([^}]*)\}/.exec(colorsCss)[1],
    );
    expect([...rootDark.entries()]).toEqual([...rootMediaDark.entries()]);

    for (const scheme of ['baseline', 'berry', 'ocean', 'forest', 'monochrome']) {
      let light;
      let dark;
      if (scheme === 'baseline') {
        light = rootLight;
        dark = new Map([...rootLight, ...rootDark]);
      } else {
        const b = extractSchemeBlocks(colorsCss, scheme);
        expect(b.light).toBeDefined();
        expect(b.dark).toBeDefined();
        expect(b.mediaDark).toBeDefined();
        expect([...b.dark.entries()]).toEqual([...b.mediaDark.entries()]);
        const getColorVars = (map) => {
          const out = new Map();
          for (const [k, v] of map.entries()) out.set(k, v);
          return out;
        };
        light = new Map([...rootLight, ...getColorVars(b.light)]);
        dark = new Map([...light, ...getColorVars(b.dark)]);
      }

      for (const [label, palette] of [[`${scheme}-light`, light], [`${scheme}-dark`, dark]]) {
        for (const [bg, fg, min] of [
          ['surface', 'on-surface', 4.5],
          ['primary', 'on-primary', 4.5],
          ['secondary-container', 'on-secondary-container', 4.5],
          ['surface-container', 'on-surface-variant', 4.5],
          ['surface', 'outline', 3.0],
        ]) {
          expect(contrastRatio(palette.get(bg), palette.get(fg)), `${label} ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
        }
      }
    }

    const materialsCss = readFileSync(resolve(SRC_DIR, 'tokens', 'materials.css'), 'utf8');
    expect(materialsCss).toContain('--md-sys-material-chrome-bevel');
    expect(materialsCss).toContain('--_m3-lens-on: var(--_S, 1) var(--_T, 0);');
    expect(materialsCss).toMatch(/\[data-m3-material="solid"\][\s\S]*?--_T:\s*initial;\s*--_S:\s*;/);

    const searchCss = readFileSync(resolve(COMPONENTS_DIR, 'search-bar', 'search-bar.css'), 'utf8');
    expect(searchCss).toContain('--m3-search-bar-height:');
    expect(searchCss).toContain('720px');
    expect(searchCss).toContain('.m3-search-bar--inline');
    expect(searchCss).toContain(':where(.m3-app-bar) .m3-search-bar');
    expect(searchCss).toContain(':where(.m3-toolbar, .m3-page-header__actions) .m3-search-bar');
    expect(searchCss).toContain('48px');

    const appBarCss = readFileSync(resolve(COMPONENTS_DIR, 'app-bar', 'app-bar.css'), 'utf8');
    expect(appBarCss).toContain('.m3-app-bar__search');
    expect(appBarCss).toContain('.m3-app-bar__account');
    expect(appBarCss).toContain('.m3-app-bar__leading + .m3-app-bar__trailing');

    const gridCss = readFileSync(resolve(COMPONENTS_DIR, 'layout-grid', 'layout-grid.css'), 'utf8');
    for (const cls of ['.m3-shell', '.m3-page-header', '.m3-toolbar']) {
      expect(gridCss).toContain(cls);
    }
    expect(readFileSync(resolve(COMPONENTS_DIR, 'navigation-drawer', 'navigation-drawer.css'), 'utf8')).toContain('.m3-navigation-drawer__footer');
    const railCss = readFileSync(resolve(COMPONENTS_DIR, 'navigation-rail', 'navigation-rail.css'), 'utf8');
    expect(railCss).toContain('.m3-navigation-rail__footer');
    expect(railCss).toContain('overflow: hidden auto');
  });
});
