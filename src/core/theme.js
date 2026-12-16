/**
 * M3X UI Theme & Color Engine
 * Zero-dependency theme state manager, OKLCH seed theme generator,
 * and WCAG 2.1 contrast auditing utilities.
 */

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const VALID_MODES = new Set(['light', 'dark', 'system']);
const VALID_SCHEMES = new Set(['baseline', 'berry', 'ocean', 'forest', 'monochrome', 'custom']);
const VALID_MOTIONS = new Set(['expressive', 'standard']);
const VALID_MATERIALS = new Set(['glass', 'solid']);
const CUSTOM_STYLE_ID = 'm3x-custom-seed-style';
const MAX_SEED_CACHE = 16;

const stateStore = new WeakMap();
const seedThemeCache = new Map();
const docSyncStore = new WeakMap();
const switchRafs = new WeakMap();
const FALLBACK_DOC_KEY = {};
const SRGB_LUT = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Complete ordered list of Material 3 color token keys (49 roles). */
export const M3_COLOR_ROLES = Object.freeze((
  'primary on-primary primary-container on-primary-container secondary on-secondary secondary-container on-secondary-container ' +
  'tertiary on-tertiary tertiary-container on-tertiary-container error on-error error-container on-error-container ' +
  'background on-background surface on-surface surface-variant on-surface-variant surface-dim surface-bright ' +
  'surface-container-lowest surface-container-low surface-container surface-container-high surface-container-highest surface-tint ' +
  'outline outline-variant shadow scrim inverse-surface inverse-on-surface inverse-primary ' +
  'primary-fixed primary-fixed-dim on-primary-fixed on-primary-fixed-variant ' +
  'secondary-fixed secondary-fixed-dim on-secondary-fixed on-secondary-fixed-variant ' +
  'tertiary-fixed tertiary-fixed-dim on-tertiary-fixed on-tertiary-fixed-variant'
).split(' '));

/** Strictly validates a 6-digit hex color and returns uppercase `#RRGGBB` or `null`. */
export function normalizeHex(hex) {
  if (typeof hex !== 'string' || !HEX_RE.test(hex)) return null;
  return `#${(hex.startsWith('#') ? hex.slice(1) : hex).toUpperCase()}`;
}

const byteHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
const rgbToHex = (r, g, b) => `#${byteHex(r)}${byteHex(g)}${byteHex(b)}`;
const lumRatio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

function linearToByte(c) {
  const v = Math.max(0, Math.min(1, c));
  return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * (v ** (1 / 2.4)) - 0.055) * 255);
}

const rgbBytesToLum = (r, g, b) => 0.2126 * SRGB_LUT[r] + 0.7152 * SRGB_LUT[g] + 0.0722 * SRGB_LUT[b];

function hexToRgb(hex) {
  const n = normalizeHex(hex);
  return n ? [1, 3, 5].map((i) => parseInt(n.slice(i, i + 2), 16)) : null;
}
function relativeLuminance(hex) { const rgb = hexToRgb(hex); return rgb ? rgbBytesToLum(rgb[0], rgb[1], rgb[2]) : null; }

/** Computes exact WCAG 2.1 contrast ratio (1..21) between two hex colors, or `null` if invalid. */
export function contrastRatio(hexA, hexB) {
  const a = relativeLuminance(hexA), b = relativeLuminance(hexB);
  return a === null || b === null ? null : lumRatio(a, b);
}

/** Evaluates a contrast ratio against WCAG 2.1 thresholds. */
export function wcagLevel(ratio, isLarge = false) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return 'Fail';
  return isLarge ? (ratio >= 4.5 ? 'AAA' : ratio >= 3.0 ? 'AA' : 'Fail') : (ratio >= 7.0 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'Fail');
}

function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const r = SRGB_LUT[rgb[0]], g = SRGB_LUT[rgb[1]], b = SRGB_LUT[rgb[2]];
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bOk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  const C = Math.hypot(a, bOk), h = C < 1e-6 ? 0 : (Math.atan2(bOk, a) * 180) / Math.PI;
  return { L, C, h: h < 0 ? h + 360 : h };
}

function oklchToLinearRgb(L, C, h) {
  const rad = (h * Math.PI) / 180, a = C * Math.cos(rad), b = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  return [+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}

const inGamut = (r, g, b) =>
  r >= -1e-6 && r <= 1.000001 && g >= -1e-6 && g <= 1.000001 && b >= -1e-6 && b <= 1.000001;

function bisectL(lo, hi, pred, maximize, steps = 15) {
  let best = null;
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) * 0.5, val = pred(mid);
    if (val !== null) { best = val; if (maximize) lo = mid; else hi = mid; }
    else if (maximize) hi = mid; else lo = mid;
  }
  return best;
}

/** Returns quantized sRGB bytes + exact WCAG luminance `[r, g, b, lum]` inside gamut. */
function oklchToSrgbLum(L, C, h) {
  const cL = Math.max(0, Math.min(1, L));
  if (cL <= 0.0001) return [0, 0, 0, 0];
  if (cL >= 0.9999) return [255, 255, 255, 1];
  const tC = Math.max(0, C);
  let rgb = oklchToLinearRgb(cL, tC, h);
  if (tC > 0 && !inGamut(rgb[0], rgb[1], rgb[2])) {
    rgb = bisectL(0, tC, (m) => { const t = oklchToLinearRgb(cL, m, h); return inGamut(t[0], t[1], t[2]) ? t : null; }, true, 14) ?? oklchToLinearRgb(cL, 0, h);
  }
  const r = linearToByte(rgb[0]), g = linearToByte(rgb[1]), b = linearToByte(rgb[2]);
  return [r, g, b, rgbBytesToLum(r, g, b)];
}

const oklchToHex = (L, C, h) => { const [r, g, b] = oklchToSrgbLum(L, C, h); return rgbToHex(r, g, b); };

function minLumRatio(lum, bgLums) {
  let min = Infinity;
  for (let i = 0; i < bgLums.length; i++) { const r = lumRatio(lum, bgLums[i]); if (r < min) min = r; }
  return min;
}

function ensureFgContrastLums(fg, bgLums, minRatio = 4.5, preferDark = true) {
  const init = oklchToSrgbLum(fg.L, fg.C, fg.h);
  if (minLumRatio(init[3], bgLums) >= minRatio) return rgbToHex(init[0], init[1], init[2]);
  const best = bisectL(preferDark ? 0 : fg.L, preferDark ? fg.L : 1, (m) => {
    const c = oklchToSrgbLum(m, fg.C, fg.h); return minLumRatio(c[3], bgLums) >= minRatio ? c : null;
  }, preferDark);
  if (best) return rgbToHex(best[0], best[1], best[2]);
  if (minLumRatio(preferDark ? 0 : 1, bgLums) >= minRatio) return preferDark ? '#000000' : '#FFFFFF';
  return minLumRatio(0, bgLums) >= minLumRatio(1, bgLums) ? '#000000' : '#FFFFFF';
}

const ensureFgContrast = (fg, bgHexList, minRatio = 4.5, preferDark = true) =>
  ensureFgContrastLums(fg, bgHexList.map(relativeLuminance).filter((l) => l !== null), minRatio, preferDark);

function solveAccentFill({ L, C, h }, isLight, minRatio = 4.5) {
  const init = oklchToSrgbLum(L, C, h);
  if (isLight) {
    if (lumRatio(1, init[3]) >= minRatio) return { bg: rgbToHex(init[0], init[1], init[2]), fg: '#FFFFFF' };
    const best = bisectL(0, L, (m) => { const c = oklchToSrgbLum(m, C, h); return lumRatio(1, c[3]) >= minRatio ? c : null; }, true);
    if (best) return { bg: rgbToHex(best[0], best[1], best[2]), fg: '#FFFFFF' };
    return { bg: rgbToHex(init[0], init[1], init[2]), fg: ensureFgContrastLums({ L: 0.15, C: 0, h }, [init[3]], minRatio, true) };
  }
  const darkFg = { L: 0.25, C: Math.min(C, 0.11), h };
  let fg = ensureFgContrastLums(darkFg, [init[3]], minRatio, true);
  if (lumRatio(relativeLuminance(fg), init[3]) >= minRatio) return { bg: rgbToHex(init[0], init[1], init[2]), fg };
  const lifted = bisectL(L, 0.96, (m) => { const c = oklchToSrgbLum(m, C, h); return lumRatio(0, c[3]) >= minRatio ? c : null; }, false) ?? init;
  return { bg: rgbToHex(lifted[0], lifted[1], lifted[2]), fg: ensureFgContrastLums(darkFg, [lifted[3]], minRatio, true) };
}

function makeFixed(name, h, cFixed, cDim, cOn, cOnVar) {
  const base = oklchToHex(0.90, cFixed, h), dim = oklchToHex(0.81, cDim, h), bgs = [base, dim];
  return {
    [`${name}-fixed`]: base, [`${name}-fixed-dim`]: dim,
    [`on-${name}-fixed`]: ensureFgContrast({ L: 0.20, C: cOn, h }, bgs, 4.5, true),
    [`on-${name}-fixed-variant`]: ensureFgContrast({ L: 0.36, C: cOnVar, h }, bgs, 4.5, true),
  };
}

function buildModeRoles(isLight, p, fixed, c, h) {
  const { h1, h2, h3, hErr } = h, { c1, c2, c3, cN, cNV, cErr } = c, { bg, inv } = p, mn = Math.min;
  const fg = (L, dL, ch, dCh, hue, bgs, d = isLight) => ensureFgContrast({ L: isLight ? L : dL, C: isLight ? ch : dCh, h: hue }, bgs, 4.5, d);
  return {
    primary: p.pri.bg, 'on-primary': p.pri.fg,
    'primary-container': p.pc, 'on-primary-container': fg(0.24, 0.91, mn(c1, 0.12), mn(c1 * 0.45, 0.07), h1, [p.pc]),
    secondary: p.sec.bg, 'on-secondary': p.sec.fg,
    'secondary-container': p.sc, 'on-secondary-container': fg(0.24, 0.91, c2, c2 * 0.6, h2, [p.sc]),
    tertiary: p.ter.bg, 'on-tertiary': p.ter.fg,
    'tertiary-container': p.tc, 'on-tertiary-container': fg(0.24, 0.91, mn(c3, 0.10), mn(c3 * 0.5, 0.07), h3, [p.tc]),
    error: p.err.bg, 'on-error': p.err.fg,
    'error-container': p.ec, 'on-error-container': fg(0.25, 0.91, mn(cErr, 0.14), 0.05, hErr, [p.ec]),
    background: bg, 'on-background': fg(0.21, 0.92, cN, cN * 0.6, h1, [bg]),
    surface: bg, 'on-surface': fg(0.21, 0.92, cN, cN * 0.6, h1, [bg, p.sDim, p.sBright, p.sLow0, p.sHigh2]),
    'surface-variant': p.sVar, 'on-surface-variant': fg(0.40, 0.82, cNV, cNV * 0.85, h1, [bg, p.sVar, p.sHigh2]),
    'surface-dim': p.sDim, 'surface-bright': p.sBright,
    'surface-container-lowest': p.sLow0, 'surface-container-low': p.sLow1,
    'surface-container': p.sCont, 'surface-container-high': p.sHigh1, 'surface-container-highest': p.sHigh2,
    'surface-tint': p.pri.bg, outline: p.out, 'outline-variant': p.outVar,
    shadow: '#000000', scrim: '#000000',
    'inverse-surface': inv,
    'inverse-on-surface': fg(0.96, 0.27, cN * 0.5, cN, h1, [inv], !isLight),
    'inverse-primary': fg(0.80, 0.48, mn(c1, 0.14), c1, h1, [inv], !isLight),
    ...fixed,
  };
}

function formatCssBlock(selector, tokens, indent = '  ', scheme = null) {
  const out = [`${indent}${selector} {`];
  if (scheme) out.push(`${indent}  color-scheme: ${scheme};`);
  for (const role of M3_COLOR_ROLES) out.push(`${indent}  --md-sys-color-${role}: ${tokens[role]};`);
  out.push(`${indent}}`);
  return out.join('\n');
}

function formatThemeCss(seedHex, light, dark, live = false) {
  if (live) {
    return [
      `/* M3X Live Custom Seed: ${seedHex} */`,
      formatCssBlock(':root[data-m3-scheme="custom"],\n[data-m3-scheme="custom"][data-m3-theme="light"]', light, '', 'light'),
      formatCssBlock('[data-m3-scheme="custom"][data-m3-theme="dark"],\n[data-m3-theme="dark"] [data-m3-scheme="custom"]:not([data-m3-theme="light"])', dark, '', 'dark'),
      '@media (prefers-color-scheme: dark) {',
      formatCssBlock(':root[data-m3-scheme="custom"]:not([data-m3-theme="light"])', dark, '  ', 'dark'),
      '}',
    ].join('\n');
  }
  return [
    `/* M3X UI Custom Color Theme — Seed: ${seedHex} */`,
    '@layer m3.tokens {',
    formatCssBlock(':root,\n  [data-m3-theme="light"]', light, '  ', 'light'),
    '',
    formatCssBlock('[data-m3-theme="dark"]', dark, '  ', 'dark'),
    '',
    '  @media (prefers-color-scheme: dark) {',
    formatCssBlock(':root:not([data-m3-theme="light"])', dark, '    ', 'dark'),
    '  }',
    '}',
    '',
  ].join('\n');
}

/**
 * Generates accessible Light & Dark M3 color token maps (49 roles each) and CSS text from any 6-digit hex seed.
 * Pass `{ variant: 'monochrome' }` (or an achromatic seed) for pure C=0 grayscale M3E monochrome ramps.
 * Guarantees all paired `on-*` roles meet >= 4.5:1 WCAG AA contrast.
 */
export function generateThemeFromSeed(hex, options = {}) {
  const seed = normalizeHex(hex);
  if (!seed) return null;
  const forceMono = options?.variant === 'monochrome';
  const cacheKey = `${seed}|${forceMono ? 'mono' : 'exp'}`;
  const cached = seedThemeCache.get(cacheKey);
  if (cached) {
    seedThemeCache.delete(cacheKey);
    seedThemeCache.set(cacheKey, cached);
    return cached;
  }
  const ok = hexToOklch(seed);
  if (!ok) return null;

  const neutral = forceMono || ok.C < 0.015;
  const h = { h1: ok.h, h2: ok.h, h3: (ok.h + 60) % 360, hErr: 27 };
  const c = {
    c1: neutral ? 0 : Math.min(0.22, Math.max(0.10, ok.C)),
    c2: neutral ? 0 : Math.min(0.065, Math.max(0.025, ok.C * 0.35)),
    c3: neutral ? 0 : Math.min(0.14, Math.max(0.055, ok.C * 0.65)),
    cN: neutral ? 0 : Math.min(0.014, ok.C * 0.07),
    cNV: neutral ? 0 : Math.min(0.032, ok.C * 0.16),
    cErr: 0.19,
  };

  const mn = Math.min, okh = oklchToHex, saf = solveAccentFill, { h1, h2, h3, hErr } = h, { c1, c2, c3, cN, cNV, cErr } = c;
  const g = (b) => `#${b}${b}${b}`;
  const mf = (n, a, b, x, d) => ({ [`${n}-fixed`]: g(a), [`${n}-fixed-dim`]: g(b), [`on-${n}-fixed`]: g(x), [`on-${n}-fixed-variant`]: g(d) });
  const mp = (str) => {
    const r = str.split(' ').map(g);
    return {
      pri: { bg: r[0], fg: r[1] }, sec: { bg: r[2], fg: r[3] }, ter: { bg: r[4], fg: r[5] },
      pc: r[6], sc: r[7], tc: r[8], bg: r[9], sDim: r[10], sBright: r[11],
      sLow0: r[12], sLow1: r[13], sCont: r[14], sHigh1: r[15], sHigh2: r[16], sVar: r[17], out: r[18], outVar: r[19], inv: r[20],
    };
  };
  const fixed = neutral
    ? { ...mf('primary', 'BE', 'A8', '11', '2E'), ...mf('secondary', 'CE', 'B8', '14', '38'), ...mf('tertiary', 'D8', 'C4', '18', '3E') }
    : {
      ...makeFixed('primary', h1, mn(c1 * 0.45, 0.075), mn(c1 * 0.70, 0.12), mn(c1, 0.11), mn(c1, 0.12)),
      ...makeFixed('secondary', h2, mn(c2 * 0.65, 0.045), mn(c2 * 0.85, 0.055), c2, c2),
      ...makeFixed('tertiary', h3, mn(c3 * 0.50, 0.07), mn(c3 * 0.75, 0.105), mn(c3, 0.10), mn(c3, 0.11)),
    };
  const lErr = saf({ L: 0.47, C: cErr, h: hErr }, true), lEc = okh(0.91, 0.055, hErr), lBg = neutral ? '#FAFAFA' : okh(0.985, cN * 0.6, h1);
  const light = buildModeRoles(true, neutral ? {
    ...mp('11 FF 47 FF 33 FF BE CE D8 FA DC FA FF F3 EB E3 DA DE 6E BD 26'), err: lErr, ec: lEc,
  } : {
    pri: saf({ L: 0.48, C: c1, h: h1 }, true), sec: saf({ L: 0.48, C: c2, h: h2 }, true), ter: saf({ L: 0.48, C: c3, h: h3 }, true), err: lErr,
    pc: fixed['primary-fixed'], sc: fixed['secondary-fixed'], tc: fixed['tertiary-fixed'], ec: lEc,
    bg: lBg, sDim: okh(0.895, cN * 1.1, h1), sBright: lBg, sLow0: '#FFFFFF', sLow1: okh(0.968, cN * 0.85, h1), sCont: okh(0.950, cN, h1),
    sHigh1: okh(0.932, cN * 1.05, h1), sHigh2: okh(0.912, cN * 1.1, h1), sVar: okh(0.905, cNV, h1),
    out: okh(0.56, cNV * 0.9, h1), outVar: okh(0.82, cNV * 0.8, h1), inv: okh(0.30, cN, h1),
  }, fixed, c, h);
  const dErr = saf({ L: 0.79, C: 0.13, h: hErr }, false), dEc = okh(0.35, 0.15, hErr), dBg = neutral ? '#111111' : okh(0.18, cN, h1);
  const dark = buildModeRoles(false, neutral ? {
    ...mp('FF 11 C8 1C DC 18 48 3B 34 11 11 3A 0A 18 1E 26 2E 44 8E 44 EB'), err: dErr, ec: dEc,
  } : {
    pri: saf({ L: 0.80, C: mn(c1 * 0.78, 0.15), h: h1 }, false), sec: saf({ L: 0.80, C: mn(c2 * 0.9, 0.06), h: h2 }, false),
    ter: saf({ L: 0.80, C: mn(c3 * 0.8, 0.12), h: h3 }, false), err: dErr,
    pc: okh(0.36, mn(c1 * 0.8, 0.14), h1), sc: okh(0.36, c2, h2), tc: okh(0.36, mn(c3 * 0.8, 0.11), h3), ec: dEc,
    bg: dBg, sDim: dBg, sBright: okh(0.34, cN * 1.1, h1), sLow0: okh(0.145, cN, h1), sLow1: okh(0.205, cN, h1), sCont: okh(0.225, cN * 1.05, h1),
    sHigh1: okh(0.260, cN * 1.1, h1), sHigh2: okh(0.295, cN * 1.15, h1), sVar: okh(0.39, cNV, h1),
    out: okh(0.66, cNV * 0.8, h1), outVar: okh(0.39, cNV * 0.9, h1), inv: okh(0.92, cN * 0.6, h1),
  }, fixed, c, h);

  const result = Object.freeze({
    seed,
    light: Object.freeze(light),
    dark: Object.freeze(dark),
    cssText: formatThemeCss(seed, light, dark, false),
  });
  if (seedThemeCache.size >= MAX_SEED_CACHE) seedThemeCache.delete(seedThemeCache.keys().next().value);
  seedThemeCache.set(cacheKey, result);
  return result;
}

const docEl = () => (typeof document !== 'undefined' ? document.documentElement : null);
const getDoc = (t) => t?.ownerDocument || (typeof document !== 'undefined' ? document : null);
const getWin = (doc) => doc?.defaultView || (typeof window !== 'undefined' ? window : null);
const resolveMode = (mode, doc = null) =>
  mode === 'light' || mode === 'dark' ? mode : getWin(doc)?.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
const snapState = (s, t) => ({ mode: s.mode, resolvedMode: resolveMode(s.mode, getDoc(t)), scheme: s.scheme, motion: s.motion, material: s.material, seedColor: s.seedColor });

function getState(target) {
  let s = stateStore.get(target);
  if (!s) {
    s = { storageKey: null, mode: 'system', scheme: 'baseline', motion: 'expressive', material: 'glass', seedColor: null, seedTheme: null, hasInlineTokens: false, handleCount: 0 };
    stateStore.set(target, s);
  }
  return s;
}

function detachDocSync(docKey, sync) {
  if (docSyncStore.get(docKey) !== sync) return;
  docSyncStore.delete(docKey);
  typeof sync.mql.removeEventListener === 'function' ? sync.mql.removeEventListener('change', sync.listener) : sync.mql.removeListener?.(sync.listener);
}

function acquireDocMqlSync(target, state) {
  const doc = getDoc(target), win = getWin(doc);
  if (!win || typeof win.matchMedia !== 'function') return () => {};
  const docKey = doc || FALLBACK_DOC_KEY;
  let sync = docSyncStore.get(docKey);
  if (!sync) {
    const mql = win.matchMedia('(prefers-color-scheme: dark)');
    if (!mql) return () => {};
    sync = { mql, totalRefs: 0, targets: new Set(), refs: new WeakMap(), listener: null };
    sync.listener = () => {
      for (const entry of Array.from(sync.targets)) {
        const t = typeof entry.deref === 'function' ? entry.deref() : entry, ts = t && stateStore.get(t);
        if (!ts || ts.handleCount <= 0) { sync.targets.delete(entry); if (t) sync.refs.delete(t); }
        else if (ts.mode === 'system') applyThemeInternal('system', t, false);
      }
      if (!sync.targets.size || sync.totalRefs <= 0) detachDocSync(docKey, sync);
    };
    typeof mql.addEventListener === 'function' ? mql.addEventListener('change', sync.listener) : mql.addListener?.(sync.listener);
    docSyncStore.set(docKey, sync);
  }
  sync.totalRefs += 1; state.handleCount += 1;
  if (!sync.refs.has(target)) {
    const ref = typeof WeakRef === 'function' ? new WeakRef(target) : target;
    sync.refs.set(target, ref); sync.targets.add(ref);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (state.handleCount > 0) state.handleCount -= 1;
    if (state.handleCount === 0) { const ref = sync.refs.get(target); if (ref) { sync.refs.delete(target); sync.targets.delete(ref); } }
    if (sync.totalRefs > 0) sync.totalRefs -= 1;
    if (sync.totalRefs <= 0 || !sync.targets.size) detachDocSync(docKey, sync);
  };
}

const isTargetNode = (v) => Boolean(v && typeof v === 'object' && ('nodeType' in v || 'style' in v || 'setAttribute' in v));

function withInstantSwitch(target, fn) {
  if (!target?.setAttribute) return fn();
  const prev = switchRafs.get(target), raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
  if (prev) cancelAnimationFrame?.(prev);
  target.setAttribute('data-m3-switching', '');
  const res = fn();
  if (raf) {
    const id = raf(() => {
      const id2 = raf(() => { if (switchRafs.get(target) === id2) switchRafs.delete(target); target.removeAttribute?.('data-m3-switching'); });
      switchRafs.set(target, id2);
    });
    switchRafs.set(target, id);
  } else target.removeAttribute?.('data-m3-switching');
  return res;
}
const sw = (ok, t, fn) => (t && ok ? withInstantSwitch(t, fn) : null);

const setAttr = (t, k, v) => { if (t.getAttribute?.(k) !== v) t.setAttribute(k, v); };
function readPrefs(key) {
  if (!key || typeof window === 'undefined') return null;
  try { const raw = window.localStorage?.getItem(key), p = raw ? JSON.parse(raw) : null; return p && typeof p === 'object' ? p : null; }
  catch { return null; }
}
function savePrefs(s) {
  if (!s.storageKey || typeof window === 'undefined') return;
  try { window.localStorage?.setItem(s.storageKey, JSON.stringify({ mode: s.mode, scheme: s.scheme, motion: s.motion, material: s.material, seedColor: s.seedColor })); }
  catch { /* ignore quota / sandbox restrictions */ }
}

function setInline(target, tokens, state) {
  if (!target?.style || (!tokens && state && !state.hasInlineTokens)) return;
  for (const r of M3_COLOR_ROLES) tokens ? target.style.setProperty(`--md-sys-color-${r}`, tokens[r]) : target.style.removeProperty(`--md-sys-color-${r}`);
  if (state) state.hasInlineTokens = Boolean(tokens);
}

function syncSeedStyleEl(theme, doc) {
  if (!theme || !doc?.getElementById) return null;
  let el = doc.getElementById(CUSTOM_STYLE_ID);
  if (!el) {
    const mount = doc.head || doc.documentElement;
    if (!mount) return null;
    el = doc.createElement('style'); el.setAttribute('id', CUSTOM_STYLE_ID); mount.appendChild(el);
  }
  const css = formatThemeCss(theme.seed, theme.light, theme.dark, true);
  if (el.textContent !== css) el.textContent = css;
  return el;
}

function syncCustomSeedPresentation(target, state, theme) {
  const doc = getDoc(target), styleEl = doc && target === doc.documentElement ? syncSeedStyleEl(theme, doc) : null;
  if (styleEl) { setInline(target, null, state); return; }
  const attr = target.getAttribute?.('data-m3-theme') || target.getAttribute?.('data-theme');
  setInline(target, theme[attr === 'dark' || attr === 'light' ? attr : resolveMode(state.mode, doc)], state);
}

/** Updates or creates `<style id="m3x-custom-seed-style">` with light/dark custom seed CSS rules. */
export const updateCustomSeedStyle = (hex, doc = typeof document !== 'undefined' ? document : null) => syncSeedStyleEl(generateThemeFromSeed(hex), doc);

function applyThemeInternal(mode, target, persist) {
  if (!target || !VALID_MODES.has(mode)) return null;
  const resolved = resolveMode(mode, getDoc(target)), state = getState(target);
  state.mode = mode;
  setAttr(target, 'data-m3-theme', resolved); setAttr(target, 'data-m3-theme-mode', mode);
  if (target.style && target.style.colorScheme !== resolved) target.style.colorScheme = resolved;
  if (state.scheme === 'custom' && state.seedTheme && state.hasInlineTokens) setInline(target, state.seedTheme[resolved], state);
  if (persist) savePrefs(state);
  return resolved;
}

export const setTheme = (mode, target = docEl()) => sw(VALID_MODES.has(mode), target, () => applyThemeInternal(mode, target, true));

function applySchemeInternal(scheme, target, persist) {
  if (!target || !VALID_SCHEMES.has(scheme)) return null;
  const state = getState(target);
  state.scheme = scheme; setAttr(target, 'data-m3-scheme', scheme);
  if (scheme !== 'custom') setInline(target, null, state);
  else {
    if (!state.seedTheme) {
      const seed = state.seedColor || normalizeHex(target.getAttribute?.('data-m3-seed-color'));
      if (seed) { state.seedColor = seed; state.seedTheme = generateThemeFromSeed(seed); }
    }
    if (state.seedTheme) syncCustomSeedPresentation(target, state, state.seedTheme);
  }
  if (persist) savePrefs(state);
  return scheme;
}

export const setScheme = (scheme, target = docEl()) => sw(VALID_SCHEMES.has(scheme), target, () => applySchemeInternal(scheme, target, true));

function applyAttrState(key, val, valid, target, persist) {
  if (!target || !valid.has(val)) return null;
  const state = getState(target);
  state[key] = val; setAttr(target, `data-m3-${key}`, val);
  if (persist) {
    savePrefs(state);
    if (key === 'material' && typeof target.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      target.dispatchEvent(new CustomEvent('m3:theme-change', { bubbles: true, detail: snapState(state, target) }));
    }
  }
  return val;
}

export const setMotion = (motion, target = docEl()) => applyAttrState('motion', motion, VALID_MOTIONS, target, true);
export const setMaterial = (material, target = docEl()) => sw(VALID_MATERIALS.has(material), target, () => applyAttrState('material', material, VALID_MATERIALS, target, true));

function applySeedColorInternal(hex, target, persist) {
  const theme = generateThemeFromSeed(hex);
  if (!theme || !target) return null;
  const state = getState(target);
  state.seedColor = theme.seed; state.seedTheme = theme; state.scheme = 'custom';
  setAttr(target, 'data-m3-scheme', 'custom'); setAttr(target, 'data-m3-seed-color', theme.seed);
  syncCustomSeedPresentation(target, state, theme);
  if (persist) savePrefs(state);
  return theme;
}

export function applySeedColor(hex, targetOrOpts = docEl(), options = {}) {
  const hasOpts = !isTargetNode(targetOrOpts) && targetOrOpts && typeof targetOrOpts === 'object';
  return applySeedColorInternal(hex, hasOpts ? (targetOrOpts.target ?? docEl()) : targetOrOpts, (hasOpts ? targetOrOpts : (options || {})).persist !== false);
}

export function clearSeedColor(target = docEl()) {
  if (!target) return;
  const state = getState(target);
  state.seedColor = null; state.seedTheme = null; setInline(target, null, state);
  target.removeAttribute('data-m3-seed-color');
  getDoc(target)?.getElementById?.(CUSTOM_STYLE_ID)?.remove();
  if (target.getAttribute?.('data-m3-scheme') === 'custom' || state.scheme === 'custom') { state.scheme = 'baseline'; setAttr(target, 'data-m3-scheme', 'baseline'); }
  savePrefs(state);
}

/** Initializes saved or attribute-based theme mode, scheme, motion, and optional seed color. */
export function initTheme(optionsOrTarget = {}, maybeOptions = {}) {
  const isNode = isTargetNode(optionsOrTarget), opts = (isNode ? maybeOptions : optionsOrTarget) || {};
  const target = isNode ? optionsOrTarget : (opts.target !== undefined ? opts.target : docEl());
  const storageKey = opts.storageKey === undefined ? 'm3x-theme-prefs' : opts.storageKey, preserve = Boolean(opts.preserveExisting);
  if (!target) {
    const n = () => null;
    return { getState: () => ({ mode: 'system', resolvedMode: 'light', scheme: 'baseline', motion: 'expressive', material: 'glass', seedColor: null }), setTheme: n, setScheme: n, setMotion: n, setMaterial: n, applySeedColor: n, clearSeedColor: () => {}, destroy: () => {} };
  }
  const hasState = stateStore.has(target), state = getState(target);
  state.storageKey = storageKey || null;
  const saved = readPrefs(state.storageKey), ga = (a) => target.getAttribute?.(a);
  const pick = (valid, key, savedVal, def, ...attrs) => {
    const attrVal = attrs.map(ga).find((v) => valid.has(v));
    if (preserve && (hasState || attrVal)) return attrVal ?? (hasState ? state[key] : def);
    return valid.has(savedVal) ? savedVal : (attrVal ?? def);
  };
  const initialMode = pick(VALID_MODES, 'mode', saved?.mode, 'system', 'data-m3-theme-mode', 'data-m3-theme', 'data-theme-mode', 'data-theme');
  const initialScheme = pick(VALID_SCHEMES, 'scheme', saved?.scheme, 'baseline', 'data-m3-scheme', 'data-scheme');
  const initialMotion = pick(VALID_MOTIONS, 'motion', saved?.motion, 'expressive', 'data-m3-motion', 'data-motion');
  const initialMaterial = pick(VALID_MATERIALS, 'material', saved?.material, 'glass', 'data-m3-material', 'data-material');
  const attrSeed = normalizeHex(ga('data-m3-seed-color') || ga('data-seed-color'));
  const initialSeed = preserve && (hasState || attrSeed || ga('data-m3-scheme')) ? (attrSeed ?? (hasState ? state.seedColor : null)) : (normalizeHex(saved?.seedColor) ?? attrSeed);
  const resolvedScheme = initialScheme === 'custom' && !initialSeed ? 'baseline' : initialScheme;

  Object.assign(state, { mode: initialMode, scheme: resolvedScheme, motion: initialMotion, material: initialMaterial, seedColor: initialSeed });
  applyThemeInternal(initialMode, target, false);
  applyAttrState('motion', initialMotion, VALID_MOTIONS, target, false);
  applyAttrState('material', initialMaterial, VALID_MATERIALS, target, false);
  if (initialSeed && resolvedScheme === 'custom') applySeedColorInternal(initialSeed, target, false);
  else applySchemeInternal(resolvedScheme, target, false);
  savePrefs(state);

  const release = acquireDocMqlSync(target, state);
  return {
    getState: () => snapState(state, target),
    setTheme: (m) => setTheme(m, target), setScheme: (s) => setScheme(s, target),
    setMotion: (m) => setMotion(m, target), setMaterial: (m) => setMaterial(m, target),
    applySeedColor: (h, o) => applySeedColor(h, target, o), clearSeedColor: () => clearSeedColor(target),
    destroy: release,
  };
}
