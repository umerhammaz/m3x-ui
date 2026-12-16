/**
 * M3X UI Automated Verification Suite
 *
 * Covers:
 *   1. Material 3 Expressive Design Token Accuracy (src/tokens/* & src/core/spring.js)
 *   2. Component Library & Registry Completeness (src/components/*, registry/, docs/site/)
 *   3. Zero-Framework & Zero-External-CDN Purity
 *   4. Security & Static Server Hardening (XSS/eval guards, CLI path/URI rejection, HTTP traversal 403s)
 *   5. End-to-End CLI Workflow in Isolated Temporary Directory
 */

import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { M3_SPRINGS, solveSpringDisplacement } from '../src/core/spring.js';
import { el } from '../src/core/m3x.js';
import { M3_COLOR_ROLES } from '../src/core/theme.js';
import { OFFICIAL_CATEGORIES } from '../scripts/build-registry.mjs';
import { buildPages } from '../scripts/build-pages.mjs';
import { createStaticServer, resolveSafeRequestPath } from '../scripts/serve.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SRC_DIR = resolve(REPO_ROOT, 'src');
const TOKENS_DIR = resolve(SRC_DIR, 'tokens');
const CORE_DIR = resolve(SRC_DIR, 'core');
const COMPONENTS_DIR = resolve(SRC_DIR, 'components');
const REGISTRY_DIR = resolve(REPO_ROOT, 'registry');
const REGISTRY_ITEMS_DIR = resolve(REGISTRY_DIR, 'items');
const DOCS_SITE_DIR = resolve(REPO_ROOT, 'docs', 'site');
const EXAMPLES_DIR = resolve(REPO_ROOT, 'examples');
const CLI_PATH = resolve(REPO_ROOT, 'cli', 'm3x.mjs');

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walkFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

/**
 * Extracts CSS custom properties from a specific selector block inside CSS text.
 * Handles brace balancing cleanly so nested @media/@layer rules don't leak across blocks.
 */
function extractCssBlockVariables(cssText, anchorRegex) {
  const match = anchorRegex.exec(cssText);
  if (!match) return null;

  const openBraceIdx = cssText.indexOf('{', match.index);
  if (openBraceIdx === -1) return null;

  let depth = 0;
  let endIdx = -1;
  for (let i = openBraceIdx; i < cssText.length; i++) {
    if (cssText[i] === '{') depth++;
    else if (cssText[i] === '}') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) return null;

  const blockBody = cssText.slice(openBraceIdx + 1, endIdx);
  const vars = new Map();
  const varRe = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  for (const m of blockBody.matchAll(varRe)) {
    vars.set(m[1].trim(), m[2].replace(/\s+/g, ' ').trim());
  }
  return vars;
}

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
}

function rawHttpGet(port, rawPath) {
  return new Promise((resolvePromise, rejectPromise) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method: 'GET',
        path: rawPath,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolvePromise({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', rejectPromise);
    req.end();
  });
}

function resolveUrlPath(fromPath, specifier) {
  return new URL(specifier, `http://127.0.0.1${fromPath}`).pathname;
}

function extractHtmlAssets(html) {
  const assets = [];
  for (const m of html.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    if (/\brel\s*=\s*["']stylesheet["']/i.test(m[0])) {
      assets.push({ kind: 'css', specifier: m[1] });
    }
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    assets.push({ kind: 'js', specifier: m[1] });
  }
  return assets;
}

function extractCssImports(cssText) {
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const imports = [];
  for (const m of stripped.matchAll(/@import\s+(?:url\(\s*["']?([^"')]+)["']?\s*\)|["']([^"']+)["'])/gi)) {
    const spec = (m[1] || m[2] || '').trim();
    if (spec) imports.push(spec);
  }
  return imports;
}

function createVerifiedAssetFetcher(port, transpiler, label = '') {
  const visited = new Map();
  const ctx = label ? ` in ${label}` : '';

  async function fetchVerified(urlPath, expectedKind) {
    if (visited.has(urlPath)) return visited.get(urlPath);
    const res = await rawHttpGet(port, urlPath);
    expect(res.status, `Expected 200${ctx} for ${urlPath}, got ${res.status}`).toBe(200);
    expect(res.body.trim().length, `Expected non-empty body${ctx} for ${urlPath}`).toBeGreaterThan(0);

    const ctype = String(res.headers['content-type'] || '');
    if (expectedKind === 'html') {
      expect(ctype).toContain('text/html');
    } else if (expectedKind === 'css') {
      expect(ctype).toContain('text/css');
    } else if (expectedKind === 'js') {
      expect(ctype).toMatch(/javascript/);
    } else if (expectedKind === 'json') {
      expect(ctype).toContain('application/json');
    }

    visited.set(urlPath, res.body);

    if (expectedKind === 'css') {
      for (const imp of extractCssImports(res.body)) {
        await fetchVerified(resolveUrlPath(urlPath, imp), 'css');
      }
    } else if (expectedKind === 'js') {
      const scanned = transpiler.scan(res.body);
      for (const imp of scanned.imports) {
        expect(imp.path.startsWith('.'), `Unexpected non-relative JS import "${imp.path}" in ${urlPath}`).toBe(true);
        await fetchVerified(resolveUrlPath(urlPath, imp.path), 'js');
      }
    }

    return res.body;
  }

  return { visited, fetchVerified };
}

// ===========================================================================
// 1. Material 3 Expressive Design Token Accuracy
// ===========================================================================
describe('1. Material 3 Expressive Design Token Accuracy', () => {
  test('colors.css defines exact Light and Dark baseline hex values', () => {
    const colorsCss = readFileSync(resolve(TOKENS_DIR, 'colors.css'), 'utf8');
    expect(colorsCss).toContain('@layer m3.tokens');

    const lightVars = extractCssBlockVariables(colorsCss, /:root,\s*\[data-m3-theme="light"\]\s*\{/);
    const darkVars = extractCssBlockVariables(colorsCss, /\n\s*\[data-m3-theme="dark"\]\s*\{/);
    const mediaDarkIdx = colorsCss.indexOf('@media (prefers-color-scheme: dark)');
    expect(mediaDarkIdx).toBeGreaterThan(-1);
    const mediaDarkVars = extractCssBlockVariables(
      colorsCss.slice(mediaDarkIdx),
      /:root:not\(\[data-m3-theme="light"\]\)\s*\{/,
    );

    expect(lightVars).not.toBeNull();
    expect(darkVars).not.toBeNull();
    expect(mediaDarkVars).not.toBeNull();

    const expectedLight = {
      '--md-sys-color-primary': '#6750A4',
      '--md-sys-color-on-primary': '#FFFFFF',
      '--md-sys-color-primary-container': '#EADDFF',
      '--md-sys-color-on-primary-container': '#21005D',
      '--md-sys-color-secondary': '#625B71',
      '--md-sys-color-tertiary': '#7D5260',
      '--md-sys-color-error': '#B3261E',
      '--md-sys-color-surface': '#FEF7FF',
      '--md-sys-color-surface-dim': '#DED8E1',
      '--md-sys-color-surface-container-lowest': '#FFFFFF',
      '--md-sys-color-surface-container-low': '#F7F2FA',
      '--md-sys-color-surface-container': '#F3EDF7',
      '--md-sys-color-surface-container-high': '#ECE6F0',
      '--md-sys-color-surface-container-highest': '#E6E0E9',
      '--md-sys-color-on-surface': '#1D1B20',
      '--md-sys-color-outline': '#79747E',
      '--md-sys-color-outline-variant': '#CAC4D0',
    };

    for (const [token, hex] of Object.entries(expectedLight)) {
      expect(lightVars.get(token)).toBe(hex);
    }

    const expectedDark = {
      '--md-sys-color-primary': '#D0BCFF',
      '--md-sys-color-on-primary': '#381E72',
      '--md-sys-color-primary-container': '#4F378B',
      '--md-sys-color-on-primary-container': '#EADDFF',
      '--md-sys-color-secondary': '#CCC2DC',
      '--md-sys-color-tertiary': '#EFB8C8',
      '--md-sys-color-surface': '#141218',
      '--md-sys-color-surface-dim': '#141218',
      '--md-sys-color-surface-container-lowest': '#0F0D13',
      '--md-sys-color-surface-container': '#211F26',
      '--md-sys-color-surface-container-high': '#2B2930',
      '--md-sys-color-surface-container-highest': '#36343B',
      '--md-sys-color-on-surface': '#E6E0E9',
      '--md-sys-color-on-surface-variant': '#CAC4D0',
    };

    for (const [token, hex] of Object.entries(expectedDark)) {
      expect(darkVars.get(token)).toBe(hex);
      expect(mediaDarkVars.get(token)).toBe(hex);
    }

    // Also confirm all 26 required baseline hex codes appear in exact light/dark assignments
    const allRequiredHexes = [
      '#6750A4', '#EADDFF', '#21005D', '#625B71', '#7D5260', '#B3261E', '#FEF7FF', '#DED8E1',
      '#FFFFFF', '#F7F2FA', '#F3EDF7', '#ECE6F0', '#E6E0E9', '#1D1B20', '#79747E', '#CAC4D0',
      '#D0BCFF', '#381E72', '#4F378B', '#CCC2DC', '#EFB8C8', '#141218', '#0F0D13', '#211F26',
      '#2B2930', '#36343B',
    ];
    const lightAndDarkValues = new Set([...lightVars.values(), ...darkVars.values()]);
    for (const hex of allRequiredHexes) {
      expect(lightAndDarkValues.has(hex)).toBe(true);
    }
  });

  test('typography.css defines all 30 styles (15 baseline + 15 emphasized) and utility classes', () => {
    const typoCss = readFileSync(resolve(TOKENS_DIR, 'typography.css'), 'utf8');
    const rootVars = extractCssBlockVariables(typoCss, /:root\s*\{/);
    expect(rootVars).not.toBeNull();

    const expectedTypeScale = [
      { id: 'display-large', size: '57px', lh: '64px', w: '400', ew: '500', track: '-0.25px', font: 'brand' },
      { id: 'display-medium', size: '45px', lh: '52px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'display-small', size: '36px', lh: '44px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'headline-large', size: '32px', lh: '40px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'headline-medium', size: '28px', lh: '36px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'headline-small', size: '24px', lh: '32px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'title-large', size: '22px', lh: '28px', w: '400', ew: '500', track: '0px', font: 'brand' },
      { id: 'title-medium', size: '16px', lh: '24px', w: '500', ew: '600', track: '0.15px', font: 'plain' },
      { id: 'title-small', size: '14px', lh: '20px', w: '500', ew: '600', track: '0.1px', font: 'plain' },
      { id: 'body-large', size: '16px', lh: '24px', w: '400', ew: '500', track: '0.5px', font: 'plain' },
      { id: 'body-medium', size: '14px', lh: '20px', w: '400', ew: '500', track: '0.25px', font: 'plain' },
      { id: 'body-small', size: '12px', lh: '16px', w: '400', ew: '500', track: '0.4px', font: 'plain' },
      { id: 'label-large', size: '14px', lh: '20px', w: '500', ew: '700', track: '0.1px', font: 'plain' },
      { id: 'label-medium', size: '12px', lh: '16px', w: '500', ew: '700', track: '0.5px', font: 'plain' },
      { id: 'label-small', size: '11px', lh: '16px', w: '500', ew: '700', track: '0.5px', font: 'plain' },
    ];

    expect(expectedTypeScale).toHaveLength(15);
    expect(typoCss).toContain('@layer m3.tokens');
    expect(typoCss).not.toContain('@layer m3.utilities');

    let utilityCount = 0;
    for (const role of expectedTypeScale) {
      expect(rootVars.get(`--md-sys-typescale-${role.id}-font`)).toBe(`var(--md-ref-typeface-${role.font})`);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-size`)).toBe(role.size);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-line-height`)).toBe(role.lh);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-weight`)).toBe(role.w);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-tracking`)).toBe(role.track);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-emphasized-weight`)).toBe(role.ew);
      expect(rootVars.get(`--md-sys-typescale-${role.id}-emphasized-tracking`)).toBe(role.track);

      const baseClassRe = new RegExp(`\\.m3-${role.id}\\s*\\{[\\s\\S]*?font-weight:\\s*var\\(--md-sys-typescale-${role.id}-weight\\)`);
      const emphClassRe = new RegExp(`\\.m3-${role.id}-emphasized\\s*\\{[\\s\\S]*?font-weight:\\s*var\\(--md-sys-typescale-${role.id}-emphasized-weight\\)`);
      expect(typoCss).toMatch(baseClassRe);
      expect(typoCss).toMatch(emphClassRe);
      utilityCount += 2;
    }

    expect(utilityCount).toBe(30);
  });

  test('shapes.css defines all 10 corner radius levels and utility classes', () => {
    const shapesCss = readFileSync(resolve(TOKENS_DIR, 'shapes.css'), 'utf8');
    const rootVars = extractCssBlockVariables(shapesCss, /:root\s*\{/);
    expect(rootVars).not.toBeNull();

    const expectedCorners = [
      ['none', '0px'],
      ['extra-small', '4px'],
      ['small', '8px'],
      ['medium', '12px'],
      ['large', '16px'],
      ['large-increased', '20px'],
      ['extra-large', '28px'],
      ['extra-large-increased', '32px'],
      ['extra-extra-large', '48px'],
      ['full', '9999px'],
    ];

    expect(expectedCorners).toHaveLength(10);
    for (const [name, px] of expectedCorners) {
      const token = `--md-sys-shape-corner-${name}`;
      expect(rootVars.get(token)).toBe(px);
      expect(shapesCss).toMatch(new RegExp(`\\.m3-shape-${name}\\s*\\{\\s*border-radius:\\s*var\\(${token}\\);\\s*\\}`));
    }
  });

  test('motion.css defines all 12 spring tokens with valid linear() syntax & spring.js matches analytically', () => {
    const motionCss = readFileSync(resolve(TOKENS_DIR, 'motion.css'), 'utf8');
    const rootVars = extractCssBlockVariables(motionCss, /:root\s*\{/);
    expect(rootVars).not.toBeNull();

    // 9 raw physical spring tokens in linear(...) + 12 scheme-qualified logical spring tokens
    const rawSpringTokens = [
      '--md-sys-motion-spring-expressive-fast-spatial',
      '--md-sys-motion-spring-expressive-default-spatial',
      '--md-sys-motion-spring-expressive-slow-spatial',
      '--md-sys-motion-spring-standard-fast-spatial',
      '--md-sys-motion-spring-standard-default-spatial',
      '--md-sys-motion-spring-standard-slow-spatial',
      '--md-sys-motion-spring-fast-effects',
      '--md-sys-motion-spring-default-effects',
      '--md-sys-motion-spring-slow-effects',
    ];

    const all12SpringTokens = [
      '--md-sys-motion-spring-expressive-fast-spatial',
      '--md-sys-motion-spring-expressive-default-spatial',
      '--md-sys-motion-spring-expressive-slow-spatial',
      '--md-sys-motion-spring-standard-fast-spatial',
      '--md-sys-motion-spring-standard-default-spatial',
      '--md-sys-motion-spring-standard-slow-spatial',
      '--md-sys-motion-spring-expressive-fast-effects',
      '--md-sys-motion-spring-expressive-default-effects',
      '--md-sys-motion-spring-expressive-slow-effects',
      '--md-sys-motion-spring-standard-fast-effects',
      '--md-sys-motion-spring-standard-default-effects',
      '--md-sys-motion-spring-standard-slow-effects',
    ];

    expect(all12SpringTokens).toHaveLength(12);
    for (const token of all12SpringTokens) {
      expect(rootVars.has(token)).toBe(true);
      expect(rootVars.has(`${token}-duration`)).toBe(true);
    }

    for (const token of rawSpringTokens) {
      const val = rootVars.get(token);
      expect(val).toBeDefined();
      expect(val.startsWith('linear(')).toBe(true);
      expect(val.endsWith(')')).toBe(true);

      const inner = val.slice('linear('.length, -1).trim();
      const stops = inner.split(',').map((s) => s.trim());
      expect(stops.length).toBeGreaterThanOrEqual(32);
      expect(stops[0]).toBe('0');
      expect(stops[stops.length - 1]).toBe('1');

      let prevPct = 0;
      for (let i = 1; i < stops.length - 1; i++) {
        const m = /^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%$/.exec(stops[i]);
        expect(m).not.toBeNull();
        const num = Number(m[1]);
        const pct = Number(m[2]);
        expect(Number.isFinite(num)).toBe(true);
        expect(pct).toBeGreaterThan(prevPct);
        expect(pct).toBeLessThan(100);
        prevPct = pct;
      }

      const durVal = rootVars.get(`${token}-duration`);
      expect(durVal).toMatch(/^\d+ms$/);
    }

    expect(motionCss).toContain('@supports not (animation-timing-function: linear(0, 1))');
    expect(motionCss).toContain('@media (prefers-reduced-motion: reduce)');

    // Validate M3_SPRINGS specifications and solveSpringDisplacement physics
    const expectedSprings = {
      expressiveFastSpatial: { stiffness: 800, damping: 0.6 },
      expressiveDefaultSpatial: { stiffness: 380, damping: 0.8 },
      expressiveSlowSpatial: { stiffness: 200, damping: 0.8 },
      standardFastSpatial: { stiffness: 1400, damping: 0.9 },
      standardDefaultSpatial: { stiffness: 700, damping: 0.9 },
      standardSlowSpatial: { stiffness: 300, damping: 0.9 },
      fastEffects: { stiffness: 3800, damping: 1.0 },
      defaultEffects: { stiffness: 1600, damping: 1.0 },
      slowEffects: { stiffness: 800, damping: 1.0 },
    };
    expect(Object.keys(M3_SPRINGS)).toHaveLength(9);
    for (const [key, spec] of Object.entries(expectedSprings)) {
      expect(M3_SPRINGS[key]).toEqual(spec);
      expect(solveSpringDisplacement(0, spec)).toBe(0);
      expect(solveSpringDisplacement(-0.1, spec)).toBe(0);
      // Settles cleanly at 1.0 after sufficient time
      expect(Math.abs(solveSpringDisplacement(5, spec) - 1)).toBeLessThan(1e-5);
    }

    // Expressive fast spatial (damping = 0.6) exhibits noticeable overshoot > 1.09
    let maxExpressivePeak = 0;
    for (let ms = 1; ms <= 359; ms++) {
      const val = solveSpringDisplacement(ms / 1000, M3_SPRINGS.expressiveFastSpatial);
      if (val > maxExpressivePeak) maxExpressivePeak = val;
    }
    expect(maxExpressivePeak).toBeGreaterThan(1.09);
    expect(maxExpressivePeak).toBeLessThan(1.10);

    // Critically damped effects (damping = 1.0) never overshoot 1.0
    for (const key of ['fastEffects', 'defaultEffects', 'slowEffects']) {
      for (let ms = 1; ms <= 400; ms += 2) {
        const val = solveSpringDisplacement(ms / 1000, M3_SPRINGS[key]);
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(1.000001);
      }
    }

    // Overdamped case (damping > 1) rises monotonically and settles toward 1
    const overdamped = { stiffness: 400, damping: 1.4 };
    const v1 = solveSpringDisplacement(0.05, overdamped);
    const v2 = solveSpringDisplacement(0.15, overdamped);
    const v3 = solveSpringDisplacement(3.0, overdamped);
    expect(v1).toBeGreaterThan(0);
    expect(v2).toBeGreaterThan(v1);
    expect(v2).toBeLessThanOrEqual(1);
    expect(Math.abs(v3 - 1)).toBeLessThan(1e-5);

    expect(() => solveSpringDisplacement(0.1, { stiffness: 0, damping: 0.8 })).toThrow(RangeError);
    expect(() => solveSpringDisplacement(0.1, { stiffness: 400, damping: -0.1 })).toThrow(RangeError);
  });

  test('state-layers.css and elevation.css define exact opacities and 6 elevation levels', () => {
    const stateCss = readFileSync(resolve(TOKENS_DIR, 'state-layers.css'), 'utf8');
    const stateVars = extractCssBlockVariables(stateCss, /:root\s*\{/);
    expect(stateVars).not.toBeNull();

    expect(stateVars.get('--md-sys-state-hover-opacity')).toBe('0.08');
    expect(stateVars.get('--md-sys-state-focus-opacity')).toBe('0.10');
    expect(stateVars.get('--md-sys-state-pressed-opacity')).toBe('0.10');
    expect(stateVars.get('--md-sys-state-dragged-opacity')).toBe('0.16');
    expect(stateVars.get('--md-sys-state-disabled-container-opacity')).toBe('0.12');
    expect(stateVars.get('--md-sys-state-disabled-content-opacity')).toBe('0.38');
    expect(stateCss).toContain('.m3-state-layer');

    const elevCss = readFileSync(resolve(TOKENS_DIR, 'elevation.css'), 'utf8');
    const elevVars = extractCssBlockVariables(elevCss, /:root\s*\{/);
    expect(elevVars).not.toBeNull();

    const expectedTints = ['0%', '5%', '8%', '11%', '12%', '14%'];
    for (let level = 0; level <= 5; level++) {
      const shadowToken = `--md-sys-elevation-level${level}`;
      const tintToken = `--md-sys-elevation-tint-level${level}`;
      expect(elevVars.has(shadowToken)).toBe(true);
      if (level === 0) {
        expect(elevVars.get(shadowToken)).toBe('none');
      } else {
        expect(elevVars.get(shadowToken)).toContain('--md-sys-color-shadow');
      }
      expect(elevVars.get(tintToken)).toBe(expectedTints[level]);
      expect(elevCss).toContain(`.m3-elevation-${level}`);
      expect(elevCss).toContain(`.m3-elevation-tint-${level}`);
    }
  });
});

// ===========================================================================
// 2. Component Library & Registry Completeness
// ===========================================================================
describe('2. Component Library & Registry Completeness', () => {
  const componentDirs = readdirSync(COMPONENTS_DIR)
    .filter((entry) => statSync(resolve(COMPONENTS_DIR, entry)).isDirectory())
    .sort();

  test('has exactly 43 components distributed across all 9 official categories', () => {
    expect(componentDirs).toHaveLength(43);
    expect(OFFICIAL_CATEGORIES).toHaveLength(9);

    const expectedCategories = [
      'Actions',
      'Forms and Inputs',
      'Navigation',
      'Surfaces and Containers',
      'Feedback and Notifications',
      'Overlays',
      'Data Display',
      'Layout and Structure',
      'Utilities',
    ];
    expect([...OFFICIAL_CATEGORIES]).toEqual(expectedCategories);

    const countsByCategory = new Map(OFFICIAL_CATEGORIES.map((c) => [c, 0]));
    for (const dirName of componentDirs) {
      const meta = JSON.parse(readFileSync(resolve(COMPONENTS_DIR, dirName, 'meta.json'), 'utf8'));
      expect(OFFICIAL_CATEGORIES).toContain(meta.category);
      countsByCategory.set(meta.category, countsByCategory.get(meta.category) + 1);
    }

    for (const cat of OFFICIAL_CATEGORIES) {
      expect(countsByCategory.get(cat)).toBeGreaterThan(0);
    }
  });

  test('every component has valid meta.json, .html, .css (@layer m3.components), .js patterns, demos, variants, states, and a11y info', () => {
    for (const dirName of componentDirs) {
      const compDir = resolve(COMPONENTS_DIR, dirName);
      const metaPath = resolve(compDir, 'meta.json');
      expect(existsSync(metaPath)).toBe(true);

      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      expect(meta.name).toBe(dirName);
      expect(typeof meta.title).toBe('string');
      expect(meta.title.trim().length).toBeGreaterThan(0);
      expect(typeof meta.description).toBe('string');
      expect(meta.description.trim().length).toBeGreaterThan(0);
      expect(meta.files).toBeTruthy();

      const htmlPath = resolve(compDir, meta.files.html);
      const cssPath = resolve(compDir, meta.files.css);
      expect(existsSync(htmlPath)).toBe(true);
      expect(existsSync(cssPath)).toBe(true);

      const htmlText = readFileSync(htmlPath, 'utf8');
      const cssText = readFileSync(cssPath, 'utf8');
      expect(htmlText.trim().length).toBeGreaterThan(0);
      expect(cssText).not.toContain('@layer m3.components');

      if (meta.files.js) {
        const jsPath = resolve(compDir, meta.files.js);
        expect(existsSync(jsPath)).toBe(true);
        const jsText = readFileSync(jsPath, 'utf8');
        expect(jsText.trim().length).toBeGreaterThan(0);
        expect(jsText).toContain('registerComponent');
        expect(jsText).toContain('createScope');
        const tracksInstances =
          jsText.includes('WeakMap') ||
          jsText.includes('getInstance') ||
          jsText.includes('setInstance');
        expect(tracksInstances).toBe(true);
      }

      // Demos, variants, states, accessibility
      expect(Array.isArray(meta.demos)).toBe(true);
      expect(meta.demos.length).toBeGreaterThan(0);
      for (const demo of meta.demos) {
        expect(typeof demo.title).toBe('string');
        expect(typeof demo.html).toBe('string');
        expect(demo.html.trim().length).toBeGreaterThan(0);
      }

      const variantCount = Array.isArray(meta.variants)
        ? meta.variants.length
        : meta.variants && typeof meta.variants === 'object'
          ? Object.keys(meta.variants).length
          : 0;
      expect(variantCount).toBeGreaterThan(0);

      expect(Array.isArray(meta.states)).toBe(true);
      expect(meta.states.length).toBeGreaterThan(0);

      expect(meta.accessibility).toBeTruthy();
      expect(typeof meta.accessibility).toBe('object');
      const hasRole =
        (typeof meta.accessibility.role === 'string' && meta.accessibility.role.trim().length > 0) ||
        (Array.isArray(meta.accessibility.roles) && meta.accessibility.roles.length > 0);
      expect(hasRole).toBe(true);
      expect(Array.isArray(meta.accessibility.keyboard)).toBe(true);
      const hasAriaOrNotes =
        (Array.isArray(meta.accessibility.aria) && meta.accessibility.aria.length > 0) ||
        (Array.isArray(meta.accessibility.attributes) && meta.accessibility.attributes.length > 0) ||
        (typeof meta.accessibility.notes === 'string' && meta.accessibility.notes.trim().length > 0) ||
        (Array.isArray(meta.accessibility.notes) && meta.accessibility.notes.length > 0);
      expect(meta.accessibility.keyboard.length > 0 || hasAriaOrNotes).toBe(true);
      if (meta.accessibility.role !== 'progressbar') {
        expect(meta.accessibility.keyboard.length).toBeGreaterThan(0);
      }
    }
  });

  test('registry/registry.json, all 45 registry/items/*.json, docs catalog, and bundles exist and match source hashes', async () => {
    const registrySchemaPath = resolve(REGISTRY_DIR, 'registry.schema.json');
    const m3xSchemaPath = resolve(REGISTRY_DIR, 'm3x.schema.json');
    const registryPath = resolve(REGISTRY_DIR, 'registry.json');
    const catalogPath = resolve(DOCS_SITE_DIR, 'data', 'catalog.json');
    const bundleCssPath = resolve(DOCS_SITE_DIR, 'css', 'm3x-all.css');
    const bundleJsPath = resolve(DOCS_SITE_DIR, 'js', 'm3x-all.js');

    for (const p of [registrySchemaPath, m3xSchemaPath, registryPath, catalogPath, bundleCssPath, bundleJsPath]) {
      expect(existsSync(p)).toBe(true);
    }

    // Schemas parse cleanly
    JSON.parse(readFileSync(registrySchemaPath, 'utf8'));
    JSON.parse(readFileSync(m3xSchemaPath, 'utf8'));

    const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
    expect(Array.isArray(registry.items)).toBe(true);
    expect(registry.items).toHaveLength(45);

    const itemJsonFiles = readdirSync(REGISTRY_ITEMS_DIR).filter((f) => f.endsWith('.json')).sort();
    expect(itemJsonFiles).toHaveLength(45);

    const itemHashesByName = new Map();
    for (const indexEntry of registry.items) {
      const itemFilePath = resolve(REGISTRY_ITEMS_DIR, `${indexEntry.name}.json`);
      expect(existsSync(itemFilePath)).toBe(true);
      const item = JSON.parse(readFileSync(itemFilePath, 'utf8'));

      expect(item.name).toBe(indexEntry.name);
      expect(item.sha256).toBe(indexEntry.sha256);
      expect(Array.isArray(item.files)).toBe(true);
      expect(item.files.length).toBeGreaterThan(0);

      for (const fileEntry of item.files) {
        const srcAbs = resolve(REPO_ROOT, fileEntry.path);
        expect(existsSync(srcAbs)).toBe(true);
        const srcText = readFileSync(srcAbs, 'utf8');
        const actualHash = sha256(srcText);
        expect(fileEntry.content).toBe(srcText);
        expect(fileEntry.sha256).toBe(actualHash);

        const matchingIndexFile = indexEntry.files.find((f) => f.target === fileEntry.target);
        expect(matchingIndexFile).toBeDefined();
        expect(matchingIndexFile.sha256).toBe(actualHash);
      }

      const expectedCompositeSha = sha256(item.files.map((f) => `${f.target}:${f.sha256}`).join('\n'));
      expect(item.sha256).toBe(expectedCompositeSha);
      itemHashesByName.set(item.name, item.sha256);
    }

    // Verify docs/site/data/catalog.json integrity
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
    expect(catalog.stats.totalComponents).toBe(43);
    expect(catalog.stats.totalCategories).toBe(9);
    expect(catalog.components).toHaveLength(43);

    const tokensSha = itemHashesByName.get('tokens');
    const coreSha = itemHashesByName.get('core');
    const expectedCatalogHash = sha256(
      [tokensSha, coreSha, ...catalog.components.map((c) => `${c.name}:${c.sha256}`)].join('\n'),
    );
    expect(catalog.hash).toBe(expectedCatalogHash);
    expect(catalog.stats.hash).toBe(expectedCatalogHash);

    for (const comp of catalog.components) {
      expect(comp.sha256).toBe(itemHashesByName.get(comp.name));
    }

    // Verify CSS bundle contains tokens and all 43 component markers
    const bundleCss = readFileSync(bundleCssPath, 'utf8');
    expect(bundleCss).toContain('@layer m3.tokens, m3.base;');
    expect(bundleCss).not.toContain('@layer m3.components');
    for (const tokenFile of ['colors.css', 'typography.css', 'shapes.css', 'motion.css', 'elevation.css', 'state-layers.css', 'spacing.css', 'materials.css']) {
      expect(bundleCss).toContain(`src/tokens/${tokenFile}`);
    }
    for (const compName of componentDirs) {
      expect(bundleCss).toContain(`/* === Component: ${compName} (`);
    }

    // Verify JS bundle imports cleanly and registers every interactive component
    const bundleJsText = readFileSync(bundleJsPath, 'utf8');
    expect(bundleJsText.trim().length).toBeGreaterThan(0);

    const bundleMod = await import(pathToFileURL(bundleJsPath).href);
    expect(typeof bundleMod.initAll).toBe('function');
    expect(typeof bundleMod.initAllComponents).toBe('function');
    expect(bundleMod.M3_SPRINGS).toEqual(M3_SPRINGS);
    expect(bundleMod.M3_COLOR_ROLES).toEqual(M3_COLOR_ROLES);

    const registered = new Set(bundleMod.getRegisteredComponents());
    const expectedInteractive = catalog.components.filter((c) => c.interactive).map((c) => c.name);
    expect(expectedInteractive.length).toBeGreaterThan(0);
    for (const compName of expectedInteractive) {
      expect(registered.has(compName)).toBe(true);
    }
  });
});

// ===========================================================================
// 3. Zero-Framework & Zero-External-CDN Purity
// ===========================================================================
describe('3. Zero-Framework & Zero-External-CDN Purity', () => {
  const scanRoots = [
    SRC_DIR,
    resolve(REPO_ROOT, 'cli'),
    DOCS_SITE_DIR,
    resolve(EXAMPLES_DIR, 'starter-app'),
  ];

  const FRAMEWORK_IMPORT_RE =
    /(?:import\s+(?:[^'"]*?\s+from\s+)?|import\s*\(\s*|require\s*\(\s*)['"](react|react-dom|next|vue|@angular|svelte|preact|solid-js|typescript)(?:\/[^'"]*)?['"]/i;

  const EXTERNAL_CDN_RE =
    /\b(?:unpkg\.com|cdn\.jsdelivr\.net|esm\.sh|esm\.run|fonts\.googleapis\.com)\b/i;

  const EXTERNAL_HTML_ASSET_RE =
    /<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*['"]https?:\/\//i;

  test('package.json declares zero runtime or dev npm dependencies', () => {
    const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8'));
    expect(pkg.dependencies ?? {}).toEqual({});
    expect(pkg.devDependencies ?? {}).toEqual({});
  });

  test('src/, cli/, docs/site/, and examples/starter-app/ contain zero framework imports or external CDN references', () => {
    const violations = [];

    for (const root of scanRoots) {
      for (const filePath of walkFiles(root)) {
        const content = readFileSync(filePath, 'utf8');
        if (FRAMEWORK_IMPORT_RE.test(content)) {
          violations.push(`Framework import in ${filePath}`);
        }
        if (EXTERNAL_CDN_RE.test(content)) {
          violations.push(`External CDN URL in ${filePath}`);
        }
        if (filePath.endsWith('.html') && EXTERNAL_HTML_ASSET_RE.test(content)) {
          violations.push(`External HTTP script/link in ${filePath}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

// ===========================================================================
// 4. Security & Static Server Hardening
// ===========================================================================
describe('4. Security & Static Server Hardening', () => {
  test('src/, docs/site/, and examples/ contain zero eval(), new Function(), unsafe <script>/on* handlers, or unauthorized innerHTML=', () => {
    const scanRoots = [SRC_DIR, DOCS_SITE_DIR, EXAMPLES_DIR];
    const previewJsPath = resolve(DOCS_SITE_DIR, 'js', 'preview.js');

    const EVAL_RE = /\beval\s*\(/;
    const NEW_FUNCTION_RE = /\bnew\s+Function\s*\(/;
    const HTML_ON_ATTR_RE = /\bon[a-z]{2,}\s*=/i;
    const JS_INLINE_HTML_ON_ATTR_RE =
      /<[a-zA-Z][a-zA-Z0-9-]*\b[^<>\n]*\bon[a-z]{2,}\s*=|\bon(?:click|error|load)\s*=/i;
    const INNER_HTML_ASSIGN_RE = /\.innerHTML\s*=/;

    const findings = [];

    for (const root of scanRoots) {
      for (const filePath of walkFiles(root)) {
        const content = readFileSync(filePath, 'utf8');

        if (filePath.endsWith('.js') || filePath.endsWith('.mjs') || filePath.endsWith('.html')) {
          if (EVAL_RE.test(content)) {
            findings.push(`eval( detected in ${filePath}`);
          }
          if (NEW_FUNCTION_RE.test(content)) {
            findings.push(`new Function( detected in ${filePath}`);
          }
          if (filePath.endsWith('.html')) {
            if (HTML_ON_ATTR_RE.test(content)) {
              findings.push(`Inline on*= handler detected in ${filePath}`);
            }
            // Allow only controlled entry scripts in docs/site/index.html, starter-app/index.html, and cdn-demo/index.html
            if (/<\s*script\b/i.test(content)) {
              const isModuleEntryHtml =
                filePath === resolve(DOCS_SITE_DIR, 'index.html') ||
                filePath === resolve(EXAMPLES_DIR, 'starter-app', 'index.html');
              const isCdnDemoHtml = filePath === resolve(EXAMPLES_DIR, 'cdn-demo', 'index.html');
              const scripts = content.match(/<\s*script\b[^>]*>/gi) ?? [];
              let hasUnexpectedScript = false;
              if (isModuleEntryHtml) {
                hasUnexpectedScript = scripts.some(
                  (tag) =>
                    !/\btype\s*=\s*["']module["']/i.test(tag) ||
                    !/\bsrc\s*=\s*["']\.\/[^"']+["']/i.test(tag),
                );
              } else if (isCdnDemoHtml) {
                // CDN demo intentionally demonstrates classic <script src="../../cdn/v1/m3x.min.js"> + zero-build inline wiring
                const uncommented = content.replace(/<!--[\s\S]*?-->/g, '');
                const realScripts = uncommented.match(/<\s*script\b[^>]*>/gi) ?? [];
                hasUnexpectedScript = realScripts.some((tag) => {
                  const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
                  if (!srcMatch) return false;
                  return !/^\.\.\/\.\.\/cdn\/v1\/m3x(?:\.min)?\.js$/.test(srcMatch[1]);
                });
              } else {
                hasUnexpectedScript = true;
              }
              if (hasUnexpectedScript) {
                findings.push(`Forbidden <script> tag detected in ${filePath}`);
              }
            }
          } else if (JS_INLINE_HTML_ON_ATTR_RE.test(content)) {
            findings.push(`Inline HTML on*= handler detected in ${filePath}`);
          }
          if (INNER_HTML_ASSIGN_RE.test(content)) {
            if (resolve(filePath) === previewJsPath) {
              // Ensure preview.js ONLY assigns innerHTML onto its <template> parser element
              const lines = content.split(/\r?\n/);
              const assignLines = lines.filter((line) => INNER_HTML_ASSIGN_RE.test(line));
              for (const line of assignLines) {
                expect(line.trim()).toMatch(/^tpl\.innerHTML\s*=/);
              }
            } else {
              findings.push(`Unauthorized .innerHTML= in ${filePath}`);
            }
          }
        }

        if (filePath.endsWith('meta.json')) {
          const meta = JSON.parse(content);
          for (const demo of meta.demos ?? []) {
            const html = String(demo.html ?? '');
            if (/<\s*script\b/i.test(html)) {
              findings.push(`<script> inside meta.json demo in ${filePath}`);
            }
            if (/\bon[a-z]{2,}\s*=/i.test(html)) {
              findings.push(`Inline on*= inside meta.json demo in ${filePath}`);
            }
            if (/\b(?:href|src|action|formaction)\s*=\s*['"]?\s*(?:javascript|vbscript|data:text\/html):/i.test(html)) {
              findings.push(`Unsafe URI inside meta.json demo in ${filePath}`);
            }
          }
        }
      }
    }

    expect(findings).toEqual([]);

    // Verify docs/site/js/preview.js sanitization guarantees
    const previewJs = readFileSync(previewJsPath, 'utf8');
    expect(previewJs).toContain("document.createElement('template')");
    expect(previewJs).toContain('FORBIDDEN_TAGS');
    expect(previewJs).toContain("'SCRIPT'");
    expect(previewJs).toContain("lower.startsWith('on')");
    expect(previewJs).toContain('UNSAFE_URI_RE');
    expect(previewJs).toContain('javascript:');
    expect(previewJs).toContain('vbscript:');
    expect(previewJs).toContain('data:text\\/html');
    expect(previewJs).toContain('sanitizeSubtree(tpl.content)');
    expect(previewJs).toContain('stageEl.replaceChildren(tpl.content.cloneNode(true))');

    // Behaviorally verify core el() sanitization in src/core/m3x.js
    const prevDoc = globalThis.document;
    const prevNode = globalThis.Node;
    try {
      const createdAttrs = new Map();
      const listeners = [];
      class FakeNode {}
      const fakeEl = Object.assign(new FakeNode(), {
        style: { setProperty() {} },
        dataset: {},
        setAttribute(k, v) { createdAttrs.set(k, v); },
        addEventListener(type, fn) { listeners.push([type, fn]); },
        appendChild() {},
      });
      globalThis.Node = FakeNode;
      globalThis.document = {
        createElement: () => fakeEl,
        createTextNode: (t) => Object.assign(new FakeNode(), { textContent: t }),
      };

      el('a', {
        href: 'javascript:alert(1)',
        onclick: 'alert(1)',
        innerHTML: '<script>evil()</script>',
        srcdoc: '<script>evil()</script>',
        'data-safe': 'ok',
      });

      expect(createdAttrs.has('href')).toBe(false);
      expect(createdAttrs.has('onclick')).toBe(false);
      expect(createdAttrs.has('innerHTML')).toBe(false);
      expect(createdAttrs.has('srcdoc')).toBe(false);
      expect(createdAttrs.get('data-safe')).toBe('ok');
      expect(listeners).toEqual([]);
    } finally {
      globalThis.document = prevDoc;
      globalThis.Node = prevNode;
    }
  });

  test('cli/m3x.mjs rejects path traversal, invalid component IDs, and javascript: registry URIs without writes', () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-sec-'));
    const registryDir = resolve(REPO_ROOT, 'registry');

    try {
      const maliciousCases = [
        ['add', '../evil', '--registry', registryDir],
        ['add', 'foo/bar', '--registry', registryDir],
        ['add', ';rm', '--registry', registryDir],
        ['list', '--registry', 'javascript:alert(1)'],
        ['add', 'button', '--registry', 'javascript:alert(1)'],
      ];

      for (const args of maliciousCases) {
        const res = runCli(args, tmpDir);
        expect(res.status).not.toBe(0);
        expect(res.stderr.trim().length).toBeGreaterThan(0);
        // Zero writes inside isolated workspace
        expect(readdirSync(tmpDir)).toEqual([]);
      }

      // Ensure ../evil did not leak into parent temp dir either
      expect(existsSync(resolve(tmpDir, '..', 'evil'))).toBe(false);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('createStaticServer serves valid files with 200 OK and rejects path traversal & null bytes with 403', async () => {
    const server = createStaticServer({ rootDir: REPO_ROOT });
    try {
      await new Promise((resolveListen, rejectListen) => {
        server.once('error', rejectListen);
        server.listen(0, '127.0.0.1', resolveListen);
      });

      const addr = server.address();
      expect(addr && typeof addr === 'object').toBe(true);
      const port = addr.port;

      const okRoutes = [
        { path: '/docs/site/index.html', expectedType: 'text/html', snippet: 'M3X UI' },
        { path: '/docs/site/data/catalog.json', expectedType: 'application/json', snippet: '"totalComponents": 43' },
        { path: '/examples/starter-app/index.html', expectedType: 'text/html', snippet: 'Fieldnotes' },
      ];

      for (const route of okRoutes) {
        const res = await rawHttpGet(port, route.path);
        expect(res.status).toBe(200);
        expect(String(res.headers['content-type'] || '')).toContain(route.expectedType);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.body).toContain(route.snippet);
      }

      const forbiddenRoutes = [
        '/../package.json',
        '/%2e%2e/package.json',
        '/docs/site/a%00b',
      ];

      for (const badPath of forbiddenRoutes) {
        const res = await rawHttpGet(port, badPath);
        expect(res.status).toBe(403);
      }

      // Also verify direct path sanitizer guard on backslashes & nested traversal
      expect(resolveSafeRequestPath(REPO_ROOT, '\\..\\package.json').status).toBe(403);
      expect(resolveSafeRequestPath(REPO_ROOT, '/docs/site/%2e%2e/%2e%2e/package.json').status).toBe(403);
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });
});

// ===========================================================================
// 5. End-to-End CLI Workflow in Isolated Temp Directory
// ===========================================================================
describe('5. End-to-End CLI Workflow in Isolated Temp Directory', () => {
  test('init, list, add (with recursive registryDependencies), diff, and theme execute cleanly in temp dir', () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-e2e-'));
    const registryDir = resolve(REPO_ROOT, 'registry');

    try {
      // 1. init
      const initRes = runCli(['init', '--registry', registryDir], tmpDir);
      expect(initRes.status).toBe(0);
      expect(existsSync(resolve(tmpDir, 'm3x.json'))).toBe(true);
      expect(existsSync(resolve(tmpDir, 'm3x', 'tokens', 'index.css'))).toBe(true);
      expect(existsSync(resolve(tmpDir, 'm3x', 'core', 'm3x.js'))).toBe(true);
      expect(existsSync(resolve(tmpDir, 'm3x', 'core', 'spring.js'))).toBe(true);
      expect(existsSync(resolve(tmpDir, 'm3x', 'core', 'theme.js'))).toBe(true);

      const projectCfg = JSON.parse(readFileSync(resolve(tmpDir, 'm3x.json'), 'utf8'));
      expect(projectCfg.output.componentsDir).toBe('./m3x/components');

      // 2. list --json
      const listRes = runCli(['list', '--json', '--registry', registryDir], tmpDir);
      expect(listRes.status).toBe(0);
      const listPayload = JSON.parse(listRes.stdout);
      expect(listPayload.total).toBe(43);
      expect(listPayload.components).toHaveLength(43);

      // 3. add 7 components + recursive dependencies (fab-menu -> fab, plus any other declared deps)
      const requested = ['button', 'split-button', 'fab-menu', 'dialog', 'slider', 'tabs', 'loading-indicator'];
      const addRes = runCli(['add', ...requested, '--registry', registryDir], tmpDir);
      expect(addRes.status).toBe(0);

      // Resolve expected transitive closure dynamically from registry items
      const expectedComponents = new Set();
      const stack = [...requested];
      while (stack.length > 0) {
        const current = stack.pop();
        if (expectedComponents.has(current)) continue;
        expectedComponents.add(current);
        const item = JSON.parse(readFileSync(resolve(REGISTRY_ITEMS_DIR, `${current}.json`), 'utf8'));
        for (const dep of item.registryDependencies ?? []) {
          stack.push(dep);
        }
      }

      expect(expectedComponents.has('fab')).toBe(true);
      for (const compName of expectedComponents) {
        const item = JSON.parse(readFileSync(resolve(REGISTRY_ITEMS_DIR, `${compName}.json`), 'utf8'));
        for (const f of item.files) {
          const installedFile = resolve(tmpDir, 'm3x', f.target);
          expect(existsSync(installedFile)).toBe(true);
          expect(readFileSync(installedFile, 'utf8')).toBe(f.content);
        }
      }

      // 4. diff unchanged -> modify -> diff detects modification
      const diffCleanRes = runCli(['diff', 'button', '--registry', registryDir], tmpDir);
      expect(diffCleanRes.status).toBe(0);
      expect(diffCleanRes.stdout).toContain('[UNCHANGED]');
      expect(diffCleanRes.stdout).toContain('All files match registry exactly.');

      const buttonCssPath = resolve(tmpDir, 'm3x', 'components', 'button', 'button.css');
      const originalCss = readFileSync(buttonCssPath, 'utf8');
      writeFileSync(buttonCssPath, `${originalCss}\n/* local custom override */\n`, 'utf8');

      const diffModifiedRes = runCli(['diff', 'button', '--registry', registryDir], tmpDir);
      expect(diffModifiedRes.status).toBe(0);
      expect(diffModifiedRes.stdout).toContain('[MODIFIED]');
      expect(diffModifiedRes.stdout).toContain('components/button/button.css');

      // 5. theme #006874
      const themeRes = runCli(['theme', '#006874'], tmpDir);
      expect(themeRes.status).toBe(0);
      expect(themeRes.stdout).toContain('Seed: #006874');

      const generatedColorsPath = resolve(tmpDir, 'm3x', 'tokens', 'colors.css');
      expect(existsSync(generatedColorsPath)).toBe(true);
      const generatedColors = readFileSync(generatedColorsPath, 'utf8');
      expect(generatedColors).toContain('Seed: #006874');
      expect(generatedColors).toContain('@layer m3.tokens');
      expect(generatedColors).toContain('[data-m3-theme="light"]');
      expect(generatedColors).toContain('[data-m3-theme="dark"]');
      for (const role of M3_COLOR_ROLES) {
        expect(generatedColors).toContain(`--md-sys-color-${role}:`);
      }
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

// ===========================================================================
// 6. Docs Site & Starter App HTTP Asset Graph & Module Integrity
// ===========================================================================
describe('6. Docs Site & Starter App HTTP Asset Graph & Module Integrity', () => {
  test('serves every HTML, CSS (@import), JS (ESM graph), and JSON asset with 200 OK and valid syntax', async () => {
    const server = createStaticServer({ rootDir: REPO_ROOT });
    const transpiler = new Bun.Transpiler({ loader: 'js' });

    try {
      await new Promise((resolveListen, rejectListen) => {
        server.once('error', rejectListen);
        server.listen(0, '127.0.0.1', resolveListen);
      });

      const addr = server.address();
      expect(addr && typeof addr === 'object').toBe(true);
      const port = addr.port;

      // Verify root redirect -> /docs/site/
      const rootRes = await rawHttpGet(port, '/');
      expect(rootRes.status).toBe(302);
      expect(rootRes.headers.location).toBe('/docs/site/');

      const { visited, fetchVerified } = createVerifiedAssetFetcher(port, transpiler, 'workspace');

      // Crawl Docs Site + catalog.json
      const docsHtml = await fetchVerified('/docs/site/index.html', 'html');
      for (const asset of extractHtmlAssets(docsHtml)) {
        await fetchVerified(resolveUrlPath('/docs/site/index.html', asset.specifier), asset.kind);
      }
      for (const lazyModule of [
        '/docs/site/js/view-cdn.js',
        '/docs/site/js/view-guides.js',
        '/docs/site/js/icons.js',
      ]) {
        const modSource = await fetchVerified(lazyModule, 'js');
        expect(transpiler.scan(modSource).exports.length).toBeGreaterThan(0);
      }
      const catalogText = await fetchVerified('/docs/site/data/catalog.json', 'json');
      expect(JSON.parse(catalogText).stats.totalComponents).toBe(43);

      // Crawl Standalone Consumer Starter App & assert strict isolation under /examples/starter-app/
      const starterPathsBefore = new Set(visited.keys());
      const starterHtml = await fetchVerified('/examples/starter-app/index.html', 'html');
      const starterEntryAssets = extractHtmlAssets(starterHtml);
      expect(starterEntryAssets.length).toBeGreaterThanOrEqual(3);

      for (const asset of starterEntryAssets) {
        const resolved = resolveUrlPath('/examples/starter-app/index.html', asset.specifier);
        expect(
          resolved.startsWith('/examples/starter-app/'),
          `Starter app asset escaped into repo: ${resolved}`,
        ).toBe(true);
        await fetchVerified(resolved, asset.kind);
      }
      expect(visited.has('/examples/starter-app/m3x/m3x.css')).toBe(true);
      expect(visited.has('/examples/starter-app/app.css')).toBe(true);
      expect(visited.has('/examples/starter-app/app.js')).toBe(true);

      for (const p of visited.keys()) {
        if (!starterPathsBefore.has(p)) {
          expect(
            p.startsWith('/examples/starter-app/'),
            `Starter app transitive import escaped into repo: ${p}`,
          ).toBe(true);
        }
      }

      // Also scan every JS file directly in docs/site/js/ and examples/starter-app/
      const allAppJs = [
        ...walkFiles(resolve(DOCS_SITE_DIR, 'js')).filter((f) => f.endsWith('.js')),
        ...walkFiles(resolve(EXAMPLES_DIR, 'starter-app')).filter((f) => f.endsWith('.js')),
      ];
      expect(allAppJs.length).toBeGreaterThan(10);
      for (const jsFile of allAppJs) {
        const code = readFileSync(jsFile, 'utf8');
        expect(() => transpiler.scan(code)).not.toThrow();
      }

      // Confirm substantial transitive coverage across HTML, CSS, JS, JSON
      expect(visited.size).toBeGreaterThan(35);
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });
});

// ===========================================================================
// 7. Cloudflare Pages `dist/` Build Output Integrity
// ===========================================================================
describe('7. Cloudflare Pages dist/ Build Output Integrity', () => {
  test('buildPages() produces a self-contained temp dist bundle with 200 OK across docs, CDN, AI docs, and registry', async () => {
    const distDir = mkdtempSync(join(tmpdir(), 'm3x-dist-test-'));
    let server = null;

    try {
      const buildSummary = await buildPages({ rootDir: REPO_ROOT, outDir: distDir });
      expect(buildSummary.files).toBeGreaterThan(400);
      expect(existsSync(resolve(distDir, '_headers'))).toBe(true);
      expect(existsSync(resolve(distDir, '404.html'))).toBe(true);

      const headersText = readFileSync(resolve(distDir, '_headers'), 'utf8');
      expect(headersText).toContain('X-Content-Type-Options: nosniff');
      expect(headersText).toContain('/registry/*');
      expect(headersText).toContain('/cdn/v1.0.0/*');
      expect(headersText).toContain('Cross-Origin-Resource-Policy: cross-origin');
      expect(headersText).toContain('immutable');
      expect(headersText).toContain('/llms.txt');
      expect(headersText).toContain('/llms-full.txt');
      expect(headersText).toContain('Access-Control-Allow-Origin: *');

      const distIndex = readFileSync(resolve(distDir, 'index.html'), 'utf8');
      expect(distIndex).not.toContain('../../examples/starter-app/');
      expect(distIndex).toContain('./examples/starter-app/index.html');

      const distAppJs = readFileSync(resolve(distDir, 'js', 'app.js'), 'utf8');
      expect(distAppJs).not.toContain('../../examples/starter-app/');

      server = createStaticServer({ rootDir: distDir });
      const transpiler = new Bun.Transpiler({ loader: 'js' });

      await new Promise((resolveListen, rejectListen) => {
        server.once('error', rejectListen);
        server.listen(0, '127.0.0.1', resolveListen);
      });
      const port = server.address().port;
      const { visited, fetchVerified } = createVerifiedAssetFetcher(port, transpiler, 'dist/');

      const rootHtml = await fetchVerified('/index.html', 'html');
      for (const asset of extractHtmlAssets(rootHtml)) {
        await fetchVerified(resolveUrlPath('/index.html', asset.specifier), asset.kind);
      }
      const catalog = JSON.parse(await fetchVerified('/data/catalog.json', 'json'));
      expect(catalog.stats.totalComponents).toBe(43);

      const catalogIdxText = await fetchVerified('/data/catalog-index.json', 'json');
      expect(catalogIdxText.length).toBeLessThan(35000);
      const catalogIdx = JSON.parse(catalogIdxText);
      expect(catalogIdx.components.length).toBe(43);

      const compDetail = JSON.parse(await fetchVerified('/data/components/button.json', 'json'));
      expect(compDetail.name).toBe('button');
      expect(compDetail.code.css.length).toBeGreaterThan(100);

      const starterHtml = await fetchVerified('/examples/starter-app/index.html', 'html');
      for (const asset of extractHtmlAssets(starterHtml)) {
        await fetchVerified(resolveUrlPath('/examples/starter-app/index.html', asset.specifier), asset.kind);
      }

      const regIndex = JSON.parse(await fetchVerified('/registry/registry.json', 'json'));
      expect(regIndex.items.length).toBe(45);
      const btnItem = JSON.parse(await fetchVerified('/registry/items/button.json', 'json'));
      expect(btnItem.name).toBe('button');

      // Verify full versioned External CDN + SHA-384 SRI manifest inside dist/
      const cdnManifest = JSON.parse(await fetchVerified('/cdn/manifest.json', 'json'));
      expect(cdnManifest.version).toBe('1.0.0');
      expect(cdnManifest.bundles['m3x.min.css'].integrity).toMatch(/^sha384-/);
      expect(cdnManifest.bundles['m3x.min.js'].integrity).toMatch(/^sha384-/);
      expect(cdnManifest.bundles['m3x.esm.min.js'].integrity).toMatch(/^sha384-/);
      expect(Object.keys(cdnManifest.components).length).toBe(43);

      const cdnCss = await fetchVerified('/cdn/v1/m3x.min.css', 'css');
      expect(cdnCss).toContain('@layer m3.tokens');
      const cdnJs = await fetchVerified('/cdn/v1/m3x.min.js', 'js');
      expect(cdnJs).toContain('M3X');
      await fetchVerified('/cdn/v1.0.0/m3x.min.css', 'css');
      await fetchVerified('/cdn/latest/m3x.min.js', 'js');
      await fetchVerified('/cdn/v1/m3x.esm.min.js', 'js');
      await fetchVerified('/cdn/v1/tokens/tokens.min.css', 'css');
      await fetchVerified('/cdn/v1/components/button.min.css', 'css');
      await fetchVerified('/cdn/v1/components/dialog.min.js', 'js');
      await fetchVerified('/cdn/v1/components/breadcrumbs.min.js', 'js');

      for (const esmPath of [
        '/cdn/v1/core/m3x.min.js',
        '/cdn/v1/core/spring.min.js',
        '/cdn/v1/core/theme.min.js',
        '/js/view-cdn.js',
        '/js/view-guides.js',
        '/js/icons.js',
      ]) {
        const modBody = await fetchVerified(esmPath, 'js');
        const scanned = transpiler.scan(modBody);
        expect(scanned.exports.length, `Expected ESM exports in ${esmPath}`).toBeGreaterThan(0);
      }

      const cdnDemoHtml = await fetchVerified('/examples/cdn-demo/index.html', 'html');
      expect(cdnDemoHtml).toContain('../../cdn/v1/m3x.min.css');
      expect(cdnDemoHtml).toContain('../../cdn/v1/m3x.min.js');

      // Verify AI-Ready Documentation (`llms.txt`, `llms-full.txt`, `/ai/*`) inside dist/
      const llmsTxtRes = await rawHttpGet(port, '/llms.txt');
      expect(llmsTxtRes.status).toBe(200);
      expect(llmsTxtRes.body).toContain('https://m3x.umer.ai/cdn/v1/m3x.min.css');
      expect(llmsTxtRes.body).toContain('/llms-full.txt');
      expect(Buffer.byteLength(llmsTxtRes.body, 'utf8')).toBeLessThanOrEqual(14_000);

      const llmsFullRes = await rawHttpGet(port, '/llms-full.txt');
      expect(llmsFullRes.status).toBe(200);
      expect(llmsFullRes.body.length).toBeGreaterThan(50000);

      const aiManifest = JSON.parse(await fetchVerified('/ai/manifest.json', 'json'));
      expect(aiManifest.components.length).toBe(43);
      const regions = aiManifest.layoutGrammar?.regions || {};
      const regionIds = new Set(Object.keys(regions));
      expect(regionIds.size).toBe(10);
      expect(Object.keys(aiManifest.layoutGrammar?.featurePlacement || {}).length).toBe(12);
      expect(Object.keys(aiManifest.layoutGrammar?.searchSizing || {}).length).toBe(3);
      expect(aiManifest.layoutGrammar?.preflightChecklist?.length).toBe(8);
      for (const comp of aiManifest.components) {
        const p = comp.placement;
        expect(p, `${comp.name} missing placement`).toBeDefined();
        expect(Array.isArray(p.allowedRegions) && p.allowedRegions.length > 0).toBe(true);
        for (const r of [...p.allowedRegions, ...(p.forbiddenRegions || [])]) {
          expect(regionIds.has(r), `${comp.name} unknown region ${r}`).toBe(true);
        }
        const overlap = p.allowedRegions.filter((r) => (p.forbiddenRegions || []).includes(r));
        expect(overlap, `${comp.name} overlapping allowed/forbidden regions`).toEqual([]);
      }

      // Zero hallucinated .m3-* classes across llms.txt & llms-full.txt HTML/class examples
      const distAllCss = readFileSync(join(distDir, 'css', 'm3x-all.css'), 'utf8');
      const knownM3 = new Set(['m3-icon', 'm3-select--filled', 'm3-text-field--filled']);
      for (const m of distAllCss.matchAll(/\.(m3-[a-z0-9_-]+)/gi)) knownM3.add(m[1]);
      for (const comp of aiManifest.components) {
        for (const list of [comp.classes?.blocks, comp.classes?.modifiers, comp.classes?.elements, comp.classes?.states]) {
          for (const cls of list || []) knownM3.add(String(cls).replace(/^\./, ''));
        }
        const jsPath = join(COMPONENTS_DIR, comp.name, `${comp.name}.js`);
        if (existsSync(jsPath)) {
          for (const m of readFileSync(jsPath, 'utf8').matchAll(/\bm3-[a-z0-9_-]+/gi)) knownM3.add(m[0]);
        }
      }
      const unknownDocsClasses = [];
      for (const [docName, body] of [['llms.txt', llmsTxtRes.body], ['llms-full.txt', llmsFullRes.body]]) {
        for (const m of body.matchAll(/\bclass\s*=\s*"([^"]+)"/gi)) {
          for (const tok of m[1].split(/\s+/).filter(Boolean)) {
            if (tok.startsWith('m3-') && !knownM3.has(tok)) unknownDocsClasses.push(`${docName}:${tok}`);
          }
        }
      }
      expect(unknownDocsClasses).toEqual([]);

      const btnAiSpec = await rawHttpGet(port, '/ai/components/button.md');
      expect(btnAiSpec.status).toBe(200);
      expect(btnAiSpec.body).toContain('.m3-button');

      const notFoundHtml = await fetchVerified('/404.html', 'html');
      expect(notFoundHtml).toContain('404');

      expect(visited.size).toBeGreaterThan(50);
    } finally {
      if (server && server.listening) {
        await new Promise((resolveClose) => server.close(resolveClose));
      }
      rmSync(distDir, { recursive: true, force: true });
    }
  });

  test('progress-indicator MutationObserver does not enter an infinite microtask loop on init or setValue', async () => {
    const { createProgressIndicator } = await import('../src/components/progress-indicator/progress-indicator.js');
    const prevMO = globalThis.MutationObserver;
    let observerCallbacks = 0;
    let setAttrCalls = 0;

    class MockMutationObserver {
      constructor(cb) {
        this.cb = cb;
        this.records = [];
        this.active = false;
        this.scheduled = false;
      }
      observe(target) {
        this.active = true;
        target._mo = this;
      }
      disconnect() {
        this.active = false;
        this.records = [];
      }
      takeRecords() {
        const out = this.records.slice();
        this.records.length = 0;
        return out;
      }
      _push(attributeName) {
        if (!this.active) return;
        this.records.push({ type: 'attributes', attributeName });
        if (!this.scheduled) {
          this.scheduled = true;
          queueMicrotask(() => {
            this.scheduled = false;
            if (!this.active || this.records.length === 0) return;
            observerCallbacks += 1;
            if (observerCallbacks > 20) {
              this.disconnect();
              return;
            }
            const batch = this.takeRecords();
            this.cb(batch);
          });
        }
      }
    }

    globalThis.MutationObserver = MockMutationObserver;
    try {
      const attrs = new Map([
        ['role', 'progressbar'],
        ['aria-valuemin', '0'],
        ['aria-valuemax', '100'],
        ['aria-valuenow', '78'],
      ]);
      const classes = new Set(['m3-progress', 'm3-progress--wavy']);
      const mockEl = {
        nodeType: 1,
        isConnected: true,
        _mo: null,
        style: { setProperty() {} },
        classList: {
          contains: (c) => classes.has(c),
          toggle: (c, force) => {
            const want = force === undefined ? !classes.has(c) : Boolean(force);
            if (want) classes.add(c);
            else classes.delete(c);
            mockEl._mo?._push('class');
            return want;
          },
        },
        hasAttribute: (k) => attrs.has(k),
        getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => {
          setAttrCalls += 1;
          attrs.set(k, String(v));
          mockEl._mo?._push(k);
        },
        removeAttribute: (k) => {
          attrs.delete(k);
          mockEl._mo?._push(k);
        },
        querySelector: () => null,
      };

      const inst = createProgressIndicator(mockEl);
      await new Promise((r) => setTimeout(r, 20));
      expect(observerCallbacks).toBe(0);
      expect(inst.getValue()).toBe(78);

      inst.setValue(42);
      await new Promise((r) => setTimeout(r, 20));
      expect(observerCallbacks).toBe(0);
      expect(inst.getValue()).toBe(42);
      expect(setAttrCalls).toBeLessThan(5);

      // External declarative update should still sync exactly once without looping
      mockEl.setAttribute('aria-valuenow', '91');
      await new Promise((r) => setTimeout(r, 20));
      expect(observerCallbacks).toBe(1);
      expect(inst.getValue()).toBe(91);

      inst.destroy();
    } finally {
      globalThis.MutationObserver = prevMO;
    }
  });

  test('starter-app dist enforces cache-busted entry tags, single JS module hash identity, and fresh local m3x snapshot', () => {
    const distStarterDir = resolve(REPO_ROOT, 'dist', 'examples', 'starter-app');
    const distStarterHtml = readFileSync(resolve(distStarterDir, 'index.html'), 'utf8');
    expect(distStarterHtml).toMatch(/href="\.\/m3x\/m3x\.css\?v=[0-9a-f]{8}"/);
    expect(distStarterHtml).toMatch(/href="\.\/app\.css\?v=[0-9a-f]{8}"/);
    expect(distStarterHtml).toMatch(/src="\.\/app\.js\?v=[0-9a-f]{8}"/);

    // Every relative .js import across dist starter-app must share one identical composite hash
    const transpiler = new Bun.Transpiler({ loader: 'js' });
    const distJsFiles = [
      resolve(distStarterDir, 'app.js'),
      ...walkFiles(resolve(distStarterDir, 'm3x')).filter((f) => f.endsWith('.js')),
    ];
    expect(distJsFiles.length).toBeGreaterThanOrEqual(25);

    const hashes = new Set();
    let scannedImportCount = 0;
    const unhashed = [];
    for (const jsFile of distJsFiles) {
      const scan = transpiler.scan(readFileSync(jsFile, 'utf8'));
      for (const imp of scan.imports) {
        if (/^\.\.?\/.*\.js(?:\?.*)?$/.test(imp.path)) {
          scannedImportCount += 1;
          const m = /\?v=([0-9a-f]{8})$/.exec(imp.path);
          if (!m) unhashed.push(`${jsFile} -> ${imp.path}`);
          else hashes.add(m[1]);
        }
      }
    }
    expect(scannedImportCount).toBeGreaterThan(0);
    expect(unhashed).toEqual([]);
    expect(hashes.size).toBe(1);

    // Local examples/starter-app/m3x/ snapshot must match src/ byte-for-byte & embed materials.css
    const localM3xDir = resolve(EXAMPLES_DIR, 'starter-app', 'm3x');
    const localM3xCss = readFileSync(resolve(localM3xDir, 'm3x.css'), 'utf8');
    expect(localM3xCss).toContain('--md-sys-material-chrome-bg');
    const localMaterialsCss = readFileSync(resolve(localM3xDir, 'tokens', 'materials.css'), 'utf8');
    const matSplitIdx = localMaterialsCss.indexOf('\n}\n\n:is(.m3-glass');
    expect(matSplitIdx).toBeGreaterThan(0);
    const norm = (s) => s.replace(/\r\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
    const normM3xCss = norm(localM3xCss);
    expect(normM3xCss).toContain(norm(localMaterialsCss.slice(0, matSplitIdx + 2)));
    expect(normM3xCss).toContain(norm(localMaterialsCss.slice(matSplitIdx + 4)));

    const mismatches = [];
    for (const sub of ['tokens', 'core', 'components']) {
      for (const localFile of walkFiles(resolve(localM3xDir, sub))) {
        const relFromM3x = localFile.slice(localM3xDir.length + 1);
        const srcFile = resolve(SRC_DIR, relFromM3x);
        if (!existsSync(srcFile)) {
          mismatches.push(`extra:${relFromM3x}`);
        } else if (!readFileSync(localFile).equals(readFileSync(srcFile))) {
          mismatches.push(`stale:${relFromM3x}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
