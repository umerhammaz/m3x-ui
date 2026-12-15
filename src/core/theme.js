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
const FALLBACK_DOC_KEY = {};
const SRGB_LUT = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Complete ordered list of Material 3 color token keys (49 roles). */
export const M3_COLOR_ROLES = Object.freeze([
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'background', 'on-background', 'surface', 'on-surface',
  'surface-variant', 'on-surface-variant', 'surface-dim', 'surface-bright',
  'surface-container-lowest', 'surface-container-low', 'surface-container',
  'surface-container-high', 'surface-container-highest', 'surface-tint',
  'outline', 'outline-variant', 'shadow', 'scrim',
  'inverse-surface', 'inverse-on-surface', 'inverse-primary',
  'primary-fixed', 'primary-fixed-dim', 'on-primary-fixed', 'on-primary-fixed-variant',
  'secondary-fixed', 'secondary-fixed-dim', 'on-secondary-fixed', 'on-secondary-fixed-variant',
  'tertiary-fixed', 'tertiary-fixed-dim', 'on-tertiary-fixed', 'on-tertiary-fixed-variant',
]);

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
  return n ? [parseInt(n.slice(1, 3), 16), parseInt(n.slice(3, 5), 16), parseInt(n.slice(5, 7), 16)] : null;
}

function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  return rgb ? rgbBytesToLum(rgb[0], rgb[1], rgb[2]) : null;
}

/** Computes exact WCAG 2.1 contrast ratio (1..21) between two hex colors, or `null` if invalid. */
export function contrastRatio(hexA, hexB) {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  return a === null || b === null ? null : lumRatio(a, b);
}

/** Evaluates a contrast ratio against WCAG 2.1 thresholds. */
export function wcagLevel(ratio, isLarge = false) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return 'Fail';
  if (isLarge) return ratio >= 4.5 ? 'AAA' : ratio >= 3.0 ? 'AA' : 'Fail';
  return ratio >= 7.0 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'Fail';
}

function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const r = SRGB_LUT[rgb[0]];
  const g = SRGB_LUT[rgb[1]];
  const b = SRGB_LUT[rgb[2]];
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bOk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  const C = Math.hypot(a, bOk);
  const h = C < 1e-6 ? 0 : (Math.atan2(bOk, a) * 180) / Math.PI;
  return { L, C, h: h < 0 ? h + 360 : h };
}

function oklchToLinearRgb(L, C, h) {
  const rad = (h * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

const inGamut = (r, g, b) =>
  r >= -1e-6 && r <= 1.000001 && g >= -1e-6 && g <= 1.000001 && b >= -1e-6 && b <= 1.000001;

function bisectL(lo, hi, pred, maximize, steps = 15) {
  let best = null;
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) * 0.5;
    const val = pred(mid);
    if (val !== null) {
      best = val;
      if (maximize) lo = mid; else hi = mid;
    } else {
      if (maximize) hi = mid; else lo = mid;
    }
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
    rgb = bisectL(0, tC, (m) => {
      const t = oklchToLinearRgb(cL, m, h);
      return inGamut(t[0], t[1], t[2]) ? t : null;
    }, true, 14) ?? oklchToLinearRgb(cL, 0, h);
  }
  const r = linearToByte(rgb[0]);
  const g = linearToByte(rgb[1]);
  const b = linearToByte(rgb[2]);
  return [r, g, b, rgbBytesToLum(r, g, b)];
}

const oklchToHex = (L, C, h) => {
  const [r, g, b] = oklchToSrgbLum(L, C, h);
  return rgbToHex(r, g, b);
};

function minLumRatio(lum, bgLums) {
  let min = Infinity;
  for (let i = 0; i < bgLums.length; i++) {
    const r = lumRatio(lum, bgLums[i]);
    if (r < min) min = r;
  }
  return min;
}

function ensureFgContrastLums(fg, bgLums, minRatio = 4.5, preferDark = true) {
  const init = oklchToSrgbLum(fg.L, fg.C, fg.h);
  if (minLumRatio(init[3], bgLums) >= minRatio) return rgbToHex(init[0], init[1], init[2]);

  const best = bisectL(
    preferDark ? 0 : fg.L,
    preferDark ? fg.L : 1,
    (m) => {
      const c = oklchToSrgbLum(m, fg.C, fg.h);
      return minLumRatio(c[3], bgLums) >= minRatio ? c : null;
    },
    preferDark,
  );
  if (best) return rgbToHex(best[0], best[1], best[2]);
  const extLum = preferDark ? 0 : 1;
  if (minLumRatio(extLum, bgLums) >= minRatio) return preferDark ? '#000000' : '#FFFFFF';
  return minLumRatio(0, bgLums) >= minLumRatio(1, bgLums) ? '#000000' : '#FFFFFF';
}

const ensureFgContrast = (fg, bgHexList, minRatio = 4.5, preferDark = true) =>
  ensureFgContrastLums(fg, bgHexList.map(relativeLuminance).filter((l) => l !== null), minRatio, preferDark);

function solveAccentFill({ L, C, h }, isLight, minRatio = 4.5) {
  const init = oklchToSrgbLum(L, C, h);
  if (isLight) {
    if (lumRatio(1, init[3]) >= minRatio) return { bg: rgbToHex(init[0], init[1], init[2]), fg: '#FFFFFF' };
    const best = bisectL(0, L, (m) => {
      const c = oklchToSrgbLum(m, C, h);
      return lumRatio(1, c[3]) >= minRatio ? c : null;
    }, true);
    if (best) return { bg: rgbToHex(best[0], best[1], best[2]), fg: '#FFFFFF' };
    return {
      bg: rgbToHex(init[0], init[1], init[2]),
      fg: ensureFgContrastLums({ L: 0.15, C: 0, h }, [init[3]], minRatio, true),
    };
  }
  const darkFg = { L: 0.25, C: Math.min(C, 0.11), h };
  let fg = ensureFgContrastLums(darkFg, [init[3]], minRatio, true);
  if (lumRatio(relativeLuminance(fg), init[3]) >= minRatio) {
    return { bg: rgbToHex(init[0], init[1], init[2]), fg };
  }
  const lifted = bisectL(L, 0.96, (m) => {
    const c = oklchToSrgbLum(m, C, h);
    return lumRatio(0, c[3]) >= minRatio ? c : null;
  }, false) ?? init;
  fg = ensureFgContrastLums(darkFg, [lifted[3]], minRatio, true);
  return { bg: rgbToHex(lifted[0], lifted[1], lifted[2]), fg };
}

function makeFixed(name, h, cFixed, cDim, cOn, cOnVar) {
  const base = oklchToHex(0.90, cFixed, h);
  const dim = oklchToHex(0.81, cDim, h);
  const bgs = [base, dim];
  return {
    [`${name}-fixed`]: base,
    [`${name}-fixed-dim`]: dim,
    [`on-${name}-fixed`]: ensureFgContrast({ L: 0.20, C: cOn, h }, bgs, 4.5, true),
    [`on-${name}-fixed-variant`]: ensureFgContrast({ L: 0.36, C: cOnVar, h }, bgs, 4.5, true),
  };
}

function buildModeRoles(isLight, p, fixed, c, h) {
  const { h1, h2, h3, hErr } = h;
  const { c1, c2, c3, cN, cNV, cErr } = c;
  const preferDark = isLight;
  const bg = p.bg;
  const inv = p.inv;
  const fgOn = (L, ch, hue, bgs, d = preferDark) => ensureFgContrast({ L, C: ch, h: hue }, bgs, 4.5, d);
  return {
    primary: p.pri.bg, 'on-primary': p.pri.fg,
    'primary-container': p.pc, 'on-primary-container': fgOn(isLight ? 0.24 : 0.91, isLight ? Math.min(c1, 0.12) : Math.min(c1 * 0.45, 0.07), h1, [p.pc]),
    secondary: p.sec.bg, 'on-secondary': p.sec.fg,
    'secondary-container': p.sc, 'on-secondary-container': fgOn(isLight ? 0.24 : 0.91, isLight ? c2 : c2 * 0.6, h2, [p.sc]),
    tertiary: p.ter.bg, 'on-tertiary': p.ter.fg,
    'tertiary-container': p.tc, 'on-tertiary-container': fgOn(isLight ? 0.24 : 0.91, isLight ? Math.min(c3, 0.10) : Math.min(c3 * 0.5, 0.07), h3, [p.tc]),
    error: p.err.bg, 'on-error': p.err.fg,
    'error-container': p.ec, 'on-error-container': fgOn(isLight ? 0.25 : 0.91, isLight ? Math.min(cErr, 0.14) : 0.05, hErr, [p.ec]),
    background: bg, 'on-background': fgOn(isLight ? 0.21 : 0.92, isLight ? cN : cN * 0.6, h1, [bg]),
    surface: bg, 'on-surface': fgOn(isLight ? 0.21 : 0.92, isLight ? cN : cN * 0.6, h1, [bg, p.sDim, p.sBright, p.sLow0, p.sHigh2]),
    'surface-variant': p.sVar, 'on-surface-variant': fgOn(isLight ? 0.40 : 0.82, isLight ? cNV : cNV * 0.85, h1, [bg, p.sVar, p.sHigh2]),
    'surface-dim': p.sDim, 'surface-bright': p.sBright,
    'surface-container-lowest': p.sLow0, 'surface-container-low': p.sLow1,
    'surface-container': p.sCont, 'surface-container-high': p.sHigh1, 'surface-container-highest': p.sHigh2,
    'surface-tint': p.pri.bg, outline: p.out, 'outline-variant': p.outVar,
    shadow: '#000000', scrim: '#000000',
    'inverse-surface': inv,
    'inverse-on-surface': fgOn(isLight ? 0.96 : 0.27, isLight ? cN * 0.5 : cN, h1, [inv], !isLight),
    'inverse-primary': fgOn(isLight ? 0.80 : 0.48, isLight ? Math.min(c1, 0.14) : c1, h1, [inv], !isLight),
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
      formatCssBlock('[data-m3-scheme="custom"][data-m3-theme="dark"]', dark, '', 'dark'),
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

  const g = (b) => `#${b}${b}${b}`;
  const mf = (n, a, b, c, d) => ({ [`${n}-fixed`]: g(a), [`${n}-fixed-dim`]: g(b), [`on-${n}-fixed`]: g(c), [`on-${n}-fixed-variant`]: g(d) });
  const mp = (str) => {
    const r = str.split(' ').map((b) => `#${b}${b}${b}`);
    return {
      pri: { bg: r[0], fg: r[1] }, sec: { bg: r[2], fg: r[3] }, ter: { bg: r[4], fg: r[5] },
      pc: r[6], sc: r[7], tc: r[8], bg: r[9], sDim: r[10], sBright: r[11],
      sLow0: r[12], sLow1: r[13], sCont: r[14], sHigh1: r[15], sHigh2: r[16],
      sVar: r[17], out: r[18], outVar: r[19], inv: r[20],
    };
  };
  const fixed = neutral
    ? { ...mf('primary', 'C4', 'B0', '11', '2E'), ...mf('secondary', 'D4', 'C0', '14', '38'), ...mf('tertiary', 'DC', 'C8', '18', '3E') }
    : {
      ...makeFixed('primary', h.h1, Math.min(c.c1 * 0.45, 0.075), Math.min(c.c1 * 0.70, 0.12), Math.min(c.c1, 0.11), Math.min(c.c1, 0.12)),
      ...makeFixed('secondary', h.h2, Math.min(c.c2 * 0.65, 0.045), Math.min(c.c2 * 0.85, 0.055), c.c2, c.c2),
      ...makeFixed('tertiary', h.h3, Math.min(c.c3 * 0.50, 0.07), Math.min(c.c3 * 0.75, 0.105), Math.min(c.c3, 0.10), Math.min(c.c3, 0.11)),
    };
  const lErr = solveAccentFill({ L: 0.47, C: c.cErr, h: h.hErr }, true);
  const lEc = oklchToHex(0.91, 0.055, h.hErr);
  const lBg = neutral ? '#FAFAFA' : oklchToHex(0.985, c.cN * 0.6, h.h1);
  const light = buildModeRoles(true, neutral ? {
    ...mp('11 FF 47 FF 33 FF C4 D4 DC FA DC FA FF F6 F0 EA E4 E5 6E C8 26'), err: lErr, ec: lEc,
  } : {
    pri: solveAccentFill({ L: 0.48, C: c.c1, h: h.h1 }, true), sec: solveAccentFill({ L: 0.48, C: c.c2, h: h.h2 }, true),
    ter: solveAccentFill({ L: 0.48, C: c.c3, h: h.h3 }, true), err: lErr,
    pc: fixed['primary-fixed'], sc: fixed['secondary-fixed'], tc: fixed['tertiary-fixed'], ec: lEc,
    bg: lBg, sDim: oklchToHex(0.895, c.cN * 1.1, h.h1), sBright: lBg,
    sLow0: '#FFFFFF', sLow1: oklchToHex(0.968, c.cN * 0.85, h.h1), sCont: oklchToHex(0.950, c.cN, h.h1),
    sHigh1: oklchToHex(0.932, c.cN * 1.05, h.h1), sHigh2: oklchToHex(0.912, c.cN * 1.1, h.h1), sVar: oklchToHex(0.905, c.cNV, h.h1),
    out: oklchToHex(0.56, c.cNV * 0.9, h.h1), outVar: oklchToHex(0.82, c.cNV * 0.8, h.h1), inv: oklchToHex(0.30, c.cN, h.h1),
  }, fixed, c, h);
  const dErr = solveAccentFill({ L: 0.79, C: 0.13, h: h.hErr }, false);
  const dEc = oklchToHex(0.35, 0.15, h.hErr);
  const dBg = neutral ? '#111111' : oklchToHex(0.18, c.cN, h.h1);
  const dark = buildModeRoles(false, neutral ? {
    ...mp('FF 11 C8 1C DC 18 48 3B 34 11 11 3A 0A 18 1E 26 2E 44 8E 44 EB'), err: dErr, ec: dEc,
  } : {
    pri: solveAccentFill({ L: 0.80, C: Math.min(c.c1 * 0.78, 0.15), h: h.h1 }, false),
    sec: solveAccentFill({ L: 0.80, C: Math.min(c.c2 * 0.9, 0.06), h: h.h2 }, false),
    ter: solveAccentFill({ L: 0.80, C: Math.min(c.c3 * 0.8, 0.12), h: h.h3 }, false), err: dErr,
    pc: oklchToHex(0.36, Math.min(c.c1 * 0.8, 0.14), h.h1), sc: oklchToHex(0.36, c.c2, h.h2),
    tc: oklchToHex(0.36, Math.min(c.c3 * 0.8, 0.11), h.h3), ec: dEc,
    bg: dBg, sDim: dBg, sBright: oklchToHex(0.34, c.cN * 1.1, h.h1),
    sLow0: oklchToHex(0.145, c.cN, h.h1), sLow1: oklchToHex(0.205, c.cN, h.h1), sCont: oklchToHex(0.225, c.cN * 1.05, h.h1),
    sHigh1: oklchToHex(0.260, c.cN * 1.1, h.h1), sHigh2: oklchToHex(0.295, c.cN * 1.15, h.h1), sVar: oklchToHex(0.39, c.cNV, h.h1),
    out: oklchToHex(0.66, c.cNV * 0.8, h.h1), outVar: oklchToHex(0.39, c.cNV * 0.9, h.h1), inv: oklchToHex(0.92, c.cN * 0.6, h.h1),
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
  if (typeof sync.mql.removeEventListener === 'function') sync.mql.removeEventListener('change', sync.listener);
  else if (typeof sync.mql.removeListener === 'function') sync.mql.removeListener(sync.listener);
}

function acquireDocMqlSync(target, state) {
  const doc = getDoc(target);
  const win = getWin(doc);
  if (!win || typeof win.matchMedia !== 'function') return () => {};
  const docKey = doc || FALLBACK_DOC_KEY;
  let sync = docSyncStore.get(docKey);
  if (!sync) {
    const mql = win.matchMedia('(prefers-color-scheme: dark)');
    if (!mql) return () => {};
    sync = { mql, totalRefs: 0, targets: new Set(), refs: new WeakMap(), listener: null };
    sync.listener = () => {
      for (const entry of Array.from(sync.targets)) {
        const t = typeof entry.deref === 'function' ? entry.deref() : entry;
        const ts = t && stateStore.get(t);
        if (!ts || ts.handleCount <= 0) {
          sync.targets.delete(entry);
          if (t) sync.refs.delete(t);
        } else if (ts.mode === 'system') {
          applyThemeInternal('system', t, false);
        }
      }
      if (!sync.targets.size || sync.totalRefs <= 0) detachDocSync(docKey, sync);
    };
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', sync.listener);
    else if (typeof mql.addListener === 'function') mql.addListener(sync.listener);
    docSyncStore.set(docKey, sync);
  }
  sync.totalRefs += 1;
  state.handleCount += 1;
  if (!sync.refs.has(target)) {
    const ref = typeof WeakRef === 'function' ? new WeakRef(target) : target;
    sync.refs.set(target, ref);
    sync.targets.add(ref);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (state.handleCount > 0) state.handleCount -= 1;
    if (state.handleCount === 0) {
      const ref = sync.refs.get(target);
      if (ref) { sync.refs.delete(target); sync.targets.delete(ref); }
    }
    if (sync.totalRefs > 0) sync.totalRefs -= 1;
    if (sync.totalRefs <= 0 || !sync.targets.size) detachDocSync(docKey, sync);
  };
}

const setAttr = (t, k, v) => { if (t.getAttribute?.(k) !== v) t.setAttribute(k, v); };

function readPrefs(key) {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(key);
    const p = raw ? JSON.parse(raw) : null;
    return p && typeof p === 'object' ? p : null;
  } catch { return null; }
}

function savePrefs(state) {
  if (!state.storageKey || typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(state.storageKey, JSON.stringify({
      mode: state.mode, scheme: state.scheme, motion: state.motion, material: state.material, seedColor: state.seedColor,
    }));
  } catch { /* ignore quota / sandbox restrictions */ }
}

function applyInline(target, tokens, state) {
  if (!target?.style) return;
  for (const role of M3_COLOR_ROLES) target.style.setProperty(`--md-sys-color-${role}`, tokens[role]);
  if (state) state.hasInlineTokens = true;
}

function removeInline(target, state) {
  if (!target?.style || (state && !state.hasInlineTokens)) return;
  for (const role of M3_COLOR_ROLES) target.style.removeProperty(`--md-sys-color-${role}`);
  if (state) state.hasInlineTokens = false;
}

function syncSeedStyleEl(theme, doc) {
  if (!theme || !doc?.getElementById) return null;
  let el = doc.getElementById(CUSTOM_STYLE_ID);
  if (!el) {
    const mount = doc.head || doc.documentElement;
    if (!mount) return null;
    el = doc.createElement('style');
    el.setAttribute('id', CUSTOM_STYLE_ID);
    mount.appendChild(el);
  }
  const css = formatThemeCss(theme.seed, theme.light, theme.dark, true);
  if (el.textContent !== css) el.textContent = css;
  return el;
}

function syncCustomSeedPresentation(target, state, theme) {
  const doc = getDoc(target);
  const isRoot = Boolean(doc && target === doc.documentElement);
  const styleEl = isRoot ? syncSeedStyleEl(theme, doc) : null;
  if (styleEl) {
    removeInline(target, state);
    return;
  }
  const attr = target.getAttribute?.('data-m3-theme') || target.getAttribute?.('data-theme');
  const activeMode = attr === 'dark' || attr === 'light' ? attr : resolveMode(state.mode, doc);
  applyInline(target, theme[activeMode], state);
}

/** Updates or creates `<style id="m3x-custom-seed-style">` with light/dark custom seed CSS rules. */
export function updateCustomSeedStyle(hex, doc = typeof document !== 'undefined' ? document : null) {
  return syncSeedStyleEl(generateThemeFromSeed(hex), doc);
}

function applyThemeInternal(mode, target, persist) {
  if (!target || !VALID_MODES.has(mode)) return null;
  const resolved = resolveMode(mode, getDoc(target));
  const state = getState(target);
  state.mode = mode;
  setAttr(target, 'data-m3-theme', resolved);
  setAttr(target, 'data-m3-theme-mode', mode);
  if (target.style && target.style.colorScheme !== resolved) target.style.colorScheme = resolved;
  if (state.scheme === 'custom' && state.seedTheme && state.hasInlineTokens) {
    applyInline(target, state.seedTheme[resolved], state);
  }
  if (persist) savePrefs(state);
  return resolved;
}

export const setTheme = (mode, target = docEl()) => applyThemeInternal(mode, target, true);

function applySchemeInternal(scheme, target, persist) {
  if (!target || !VALID_SCHEMES.has(scheme)) return null;
  const state = getState(target);
  state.scheme = scheme;
  setAttr(target, 'data-m3-scheme', scheme);
  if (scheme !== 'custom') removeInline(target, state);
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

export const setScheme = (scheme, target = docEl()) => applySchemeInternal(scheme, target, true);

function applyAttrState(key, val, valid, target, persist) {
  if (!target || !valid.has(val)) return null;
  const state = getState(target);
  state[key] = val;
  setAttr(target, `data-m3-${key}`, val);
  if (persist) {
    savePrefs(state);
    if (key === 'material' && typeof target.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      target.dispatchEvent(new CustomEvent('m3:theme-change', { bubbles: true, detail: snapState(state, target) }));
    }
  }
  return val;
}

export const setMotion = (motion, target = docEl()) => applyAttrState('motion', motion, VALID_MOTIONS, target, true);
export const setMaterial = (material, target = docEl()) => applyAttrState('material', material, VALID_MATERIALS, target, true);

function applySeedColorInternal(hex, target, persist) {
  const theme = generateThemeFromSeed(hex);
  if (!theme || !target) return null;
  const state = getState(target);
  state.seedColor = theme.seed;
  state.seedTheme = theme;
  state.scheme = 'custom';
  setAttr(target, 'data-m3-scheme', 'custom');
  setAttr(target, 'data-m3-seed-color', theme.seed);
  syncCustomSeedPresentation(target, state, theme);
  if (persist) savePrefs(state);
  return theme;
}

export const applySeedColor = (hex, target = docEl()) => applySeedColorInternal(hex, target, true);

export function clearSeedColor(target = docEl()) {
  if (!target) return;
  const state = getState(target);
  state.seedColor = null;
  state.seedTheme = null;
  removeInline(target, state);
  target.removeAttribute('data-m3-seed-color');
  getDoc(target)?.getElementById?.(CUSTOM_STYLE_ID)?.remove();
  if (target.getAttribute?.('data-m3-scheme') === 'custom' || state.scheme === 'custom') {
    state.scheme = 'baseline';
    setAttr(target, 'data-m3-scheme', 'baseline');
  }
  savePrefs(state);
}

/** Initializes saved or attribute-based theme mode, scheme, motion, and optional seed color. */
export function initTheme({ storageKey = 'm3x-theme-prefs', target = docEl() } = {}) {
  if (!target) {
    const n = () => null;
    return {
      getState: () => ({ mode: 'system', resolvedMode: 'light', scheme: 'baseline', motion: 'expressive', material: 'glass', seedColor: null }),
      setTheme: n, setScheme: n, setMotion: n, setMaterial: n, applySeedColor: n, clearSeedColor: () => {}, destroy: () => {},
    };
  }
  const state = getState(target);
  state.storageKey = storageKey || null;
  const saved = readPrefs(state.storageKey);
  const pick = (valid, savedVal, attrs, fb) =>
    valid.has(savedVal) ? savedVal : (attrs.map((a) => target.getAttribute(a)).find((v) => valid.has(v)) ?? fb);

  const initialMode = pick(VALID_MODES, saved?.mode, ['data-m3-theme-mode', 'data-m3-theme', 'data-theme-mode', 'data-theme'], 'system');
  const initialScheme = pick(VALID_SCHEMES, saved?.scheme, ['data-m3-scheme', 'data-scheme'], 'baseline');
  const initialMotion = pick(VALID_MOTIONS, saved?.motion, ['data-m3-motion', 'data-motion'], 'expressive');
  const initialMaterial = pick(VALID_MATERIALS, saved?.material, ['data-m3-material', 'data-material'], 'glass');
  const initialSeed = normalizeHex(saved?.seedColor) ?? normalizeHex(target.getAttribute('data-m3-seed-color') || target.getAttribute('data-seed-color'));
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
    setTheme: (m) => setTheme(m, target),
    setScheme: (s) => setScheme(s, target),
    setMotion: (m) => setMotion(m, target),
    setMaterial: (m) => setMaterial(m, target),
    applySeedColor: (h) => applySeedColor(h, target),
    clearSeedColor: () => clearSeedColor(target),
    destroy: release,
  };
}
