/**
 * M3X UI Theme & Color Engine
 * Zero-dependency theme state manager, OKLCH seed theme generator,
 * and WCAG 2.1 contrast auditing utilities.
 */

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const VALID_MODES = new Set(['light', 'dark', 'system']);
const VALID_SCHEMES = new Set(['baseline', 'berry', 'ocean', 'forest', 'custom']);
const VALID_MOTIONS = new Set(['expressive', 'standard']);
const CUSTOM_STYLE_ID = 'm3x-custom-seed-style';
const MAX_SEED_CACHE = 16;

const stateStore = new WeakMap();
const seedThemeCache = new Map();
const docSyncStore = new WeakMap();
const FALLBACK_DOC_KEY = {};

/**
 * Complete ordered list of Material 3 color token keys (49 roles).
 */
export const M3_COLOR_ROLES = Object.freeze([
  'primary',
  'on-primary',
  'primary-container',
  'on-primary-container',
  'secondary',
  'on-secondary',
  'secondary-container',
  'on-secondary-container',
  'tertiary',
  'on-tertiary',
  'tertiary-container',
  'on-tertiary-container',
  'error',
  'on-error',
  'error-container',
  'on-error-container',
  'background',
  'on-background',
  'surface',
  'on-surface',
  'surface-variant',
  'on-surface-variant',
  'surface-dim',
  'surface-bright',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
  'surface-tint',
  'outline',
  'outline-variant',
  'shadow',
  'scrim',
  'inverse-surface',
  'inverse-on-surface',
  'inverse-primary',
  'primary-fixed',
  'primary-fixed-dim',
  'on-primary-fixed',
  'on-primary-fixed-variant',
  'secondary-fixed',
  'secondary-fixed-dim',
  'on-secondary-fixed',
  'on-secondary-fixed-variant',
  'tertiary-fixed',
  'tertiary-fixed-dim',
  'on-tertiary-fixed',
  'on-tertiary-fixed-variant',
]);

/**
 * Strictly validates a 6-digit hex color (`/^[#]?[0-9a-fA-F]{6}$/`)
 * and returns uppercase `#RRGGBB` or `null` if invalid.
 * @param {unknown} hex
 * @returns {string | null}
 */
export function normalizeHex(hex) {
  if (typeof hex !== 'string' || !HEX_RE.test(hex)) {
    return null;
  }
  const body = hex.startsWith('#') ? hex.slice(1) : hex;
  return `#${body.toUpperCase()}`;
}

function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

function rgbToHex(r, g, b) {
  const toByte = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function srgbChannelToLinear(c8) {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearChannelToSrgb(c) {
  const clamped = Math.max(0, Math.min(1, c));
  const v = clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
  return Math.round(v * 255);
}

/**
 * Computes WCAG 2.1 relative luminance for a hex color.
 * @param {string} hex
 * @returns {number | null}
 */
function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const r = srgbChannelToLinear(rgb[0]);
  const g = srgbChannelToLinear(rgb[1]);
  const b = srgbChannelToLinear(rgb[2]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes the exact WCAG 2.1 contrast ratio between two hex colors (1 to 21).
 * Returns `null` if either color is invalid.
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number | null}
 */
export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Evaluates a contrast ratio against WCAG 2.1 thresholds.
 * @param {number | null} ratio
 * @param {boolean} [isLarge=false]
 * @returns {'AAA' | 'AA' | 'Fail'}
 */
export function wcagLevel(ratio, isLarge = false) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return 'Fail';
  if (isLarge) {
    if (ratio >= 4.5) return 'AAA';
    if (ratio >= 3.0) return 'AA';
    return 'Fail';
  }
  if (ratio >= 7.0) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'Fail';
}

function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;

  const r = srgbChannelToLinear(rgb[0]);
  const g = srgbChannelToLinear(rgb[1]);
  const b = srgbChannelToLinear(rgb[2]);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bOk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  const C = Math.hypot(a, bOk);
  let h = C < 1e-6 ? 0 : (Math.atan2(bOk, a) * 180) / Math.PI;
  if (h < 0) h += 360;

  return { L, C, h };
}

function oklchToLinearRgb(L, C, h) {
  const rad = (h * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const bOk = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * bOk;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * bOk;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * bOk;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function inGamut(r, g, b) {
  const eps = 1e-6;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

function oklchToHex(L, C, h) {
  const clampedL = Math.max(0, Math.min(1, L));
  if (clampedL <= 0.0001) return '#000000';
  if (clampedL >= 0.9999) return '#FFFFFF';

  const targetC = Math.max(0, C);
  let rgb = oklchToLinearRgb(clampedL, targetC, h);

  if (targetC > 0 && !inGamut(rgb[0], rgb[1], rgb[2])) {
    let lo = 0;
    let hi = targetC;
    let bestRgb = null;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) * 0.5;
      const test = oklchToLinearRgb(clampedL, mid, h);
      if (inGamut(test[0], test[1], test[2])) {
        lo = mid;
        bestRgb = test;
      } else {
        hi = mid;
      }
    }
    rgb = bestRgb ?? oklchToLinearRgb(clampedL, 0, h);
  }

  return rgbToHex(
    linearChannelToSrgb(rgb[0]),
    linearChannelToSrgb(rgb[1]),
    linearChannelToSrgb(rgb[2]),
  );
}

function minContrastAgainst(fgHex, bgHexList) {
  let min = Infinity;
  for (const bg of bgHexList) {
    const ratio = contrastRatio(fgHex, bg);
    if (ratio !== null && ratio < min) {
      min = ratio;
    }
  }
  return min;
}

/**
 * Adjusts foreground OKLCH lightness toward dark (0) or light (1) so it meets `minRatio`
 * against every background in `bgHexList`. Falls back to pure black/white if needed.
 */
function ensureFgContrast(fgOklch, bgHexList, minRatio = 4.5, preferDarkFg = true) {
  const initialHex = oklchToHex(fgOklch.L, fgOklch.C, fgOklch.h);
  if (minContrastAgainst(initialHex, bgHexList) >= minRatio) {
    return initialHex;
  }

  let lo = preferDarkFg ? 0 : fgOklch.L;
  let hi = preferDarkFg ? fgOklch.L : 1;
  let bestHex = null;

  for (let i = 0; i < 15; i++) {
    const mid = (lo + hi) * 0.5;
    const candidate = oklchToHex(mid, fgOklch.C, fgOklch.h);
    const passes = minContrastAgainst(candidate, bgHexList) >= minRatio;
    if (preferDarkFg) {
      if (passes) {
        bestHex = candidate;
        lo = mid;
      } else {
        hi = mid;
      }
    } else {
      if (passes) {
        bestHex = candidate;
        hi = mid;
      } else {
        lo = mid;
      }
    }
  }

  if (bestHex) return bestHex;

  const extreme = preferDarkFg ? '#000000' : '#FFFFFF';
  if (minContrastAgainst(extreme, bgHexList) >= minRatio) {
    return extreme;
  }

  // Last resort: choose higher-contrast neutral extreme.
  const blackMin = minContrastAgainst('#000000', bgHexList);
  const whiteMin = minContrastAgainst('#FFFFFF', bgHexList);
  return blackMin >= whiteMin ? '#000000' : '#FFFFFF';
}

/**
 * Ensures an accent fill color (`primary`, `secondary`, `tertiary`, `error`) keeps
 * sufficient contrast against its paired `on-*` text color by adjusting lightness if needed.
 */
function solveAccentFill({ L, C, h }, isLightMode, minRatio = 4.5) {
  if (isLightMode) {
    const initialBg = oklchToHex(L, C, h);
    if (contrastRatio('#FFFFFF', initialBg) >= minRatio) {
      return { bg: initialBg, fg: '#FFFFFF' };
    }
    let lo = 0;
    let hi = L;
    let bestBg = initialBg;
    for (let i = 0; i < 15; i++) {
      const mid = (lo + hi) * 0.5;
      const candidate = oklchToHex(mid, C, h);
      if (contrastRatio('#FFFFFF', candidate) >= minRatio) {
        bestBg = candidate;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    if (contrastRatio('#FFFFFF', bestBg) >= minRatio) {
      return { bg: bestBg, fg: '#FFFFFF' };
    }
    return {
      bg: initialBg,
      fg: ensureFgContrast({ L: 0.15, C: 0, h }, [initialBg], minRatio, true),
    };
  }

  // Dark mode: high-lightness accent with dark `on-*`
  const darkFgSeed = { L: 0.25, C: Math.min(C, 0.11), h };
  let bg = oklchToHex(L, C, h);
  let fg = ensureFgContrast(darkFgSeed, [bg], minRatio, true);
  if (contrastRatio(fg, bg) >= minRatio) {
    return { bg, fg };
  }
  let lo = L;
  let hi = 0.96;
  for (let i = 0; i < 15; i++) {
    const mid = (lo + hi) * 0.5;
    const candidate = oklchToHex(mid, C, h);
    if (contrastRatio('#000000', candidate) >= minRatio) {
      bg = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  fg = ensureFgContrast(darkFgSeed, [bg], minRatio, true);
  return { bg, fg };
}

function formatCssBlock(selector, tokens, indent = '  ', colorScheme = null) {
  const lines = [`${indent}${selector} {`];
  if (colorScheme) {
    lines.push(`${indent}  color-scheme: ${colorScheme};`);
  }
  for (const role of M3_COLOR_ROLES) {
    lines.push(`${indent}  --md-sys-color-${role}: ${tokens[role]};`);
  }
  lines.push(`${indent}}`);
  return lines.join('\n');
}

function buildExportCssText(seedHex, light, dark) {
  return [
    `/* M3X UI Custom Color Theme — Seed: ${seedHex} */`,
    `@layer m3.tokens {`,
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

function buildLiveCustomSeedCss(seedHex, light, dark) {
  return [
    `/* M3X Live Custom Seed: ${seedHex} */`,
    formatCssBlock(':root[data-m3-scheme="custom"],\n[data-m3-scheme="custom"][data-m3-theme="light"]', light, '', 'light'),
    formatCssBlock('[data-m3-scheme="custom"][data-m3-theme="dark"]', dark, '', 'dark'),
    '@media (prefers-color-scheme: dark) {',
    formatCssBlock(':root[data-m3-scheme="custom"]:not([data-m3-theme="light"])', dark, '  ', 'dark'),
    '}',
  ].join('\n');
}

/**
 * Generates complete accessible Light & Dark Material 3 color token maps and formatted CSS
 * from any valid 6-digit hex seed using pure sRGB <-> linear RGB <-> OKLab <-> OKLCH math.
 * Guarantees all `on-*` roles meet >= 4.5:1 WCAG AA contrast against their paired containers.
 *
 * @param {string} hex
 * @returns {{
 *   seed: string,
 *   light: Record<string, string>,
 *   dark: Record<string, string>,
 *   cssText: string,
 * } | null}
 */
export function generateThemeFromSeed(hex) {
  const seed = normalizeHex(hex);
  if (!seed) return null;

  const cached = seedThemeCache.get(seed);
  if (cached) {
    // Refresh recency for bounded LRU eviction.
    seedThemeCache.delete(seed);
    seedThemeCache.set(seed, cached);
    return cached;
  }

  const ok = hexToOklch(seed);
  if (!ok) return null;

  const isNeutral = ok.C < 0.015;
  const h1 = ok.h;
  const h2 = ok.h;
  const h3 = (ok.h + 60) % 360;
  const hErr = 27;

  const c1 = isNeutral ? 0 : Math.min(0.22, Math.max(0.10, ok.C));
  const c2 = isNeutral ? 0 : Math.min(0.065, Math.max(0.025, ok.C * 0.35));
  const c3 = isNeutral ? 0 : Math.min(0.14, Math.max(0.055, ok.C * 0.65));
  const cN = isNeutral ? 0 : Math.min(0.014, ok.C * 0.07);
  const cNV = isNeutral ? 0 : Math.min(0.032, ok.C * 0.16);
  const cErr = 0.19;

  // Shared M3 Fixed accents (constant across light & dark)
  const primaryFixed = oklchToHex(0.90, Math.min(c1 * 0.45, 0.075), h1);
  const primaryFixedDim = oklchToHex(0.81, Math.min(c1 * 0.70, 0.12), h1);
  const onPrimaryFixed = ensureFgContrast(
    { L: 0.20, C: Math.min(c1, 0.11), h: h1 },
    [primaryFixed, primaryFixedDim],
    4.5,
    true,
  );
  const onPrimaryFixedVariant = ensureFgContrast(
    { L: 0.36, C: Math.min(c1, 0.12), h: h1 },
    [primaryFixed, primaryFixedDim],
    4.5,
    true,
  );

  const secondaryFixed = oklchToHex(0.90, Math.min(c2 * 0.65, 0.045), h2);
  const secondaryFixedDim = oklchToHex(0.81, Math.min(c2 * 0.85, 0.055), h2);
  const onSecondaryFixed = ensureFgContrast(
    { L: 0.20, C: c2, h: h2 },
    [secondaryFixed, secondaryFixedDim],
    4.5,
    true,
  );
  const onSecondaryFixedVariant = ensureFgContrast(
    { L: 0.36, C: c2, h: h2 },
    [secondaryFixed, secondaryFixedDim],
    4.5,
    true,
  );

  const tertiaryFixed = oklchToHex(0.90, Math.min(c3 * 0.50, 0.07), h3);
  const tertiaryFixedDim = oklchToHex(0.81, Math.min(c3 * 0.75, 0.105), h3);
  const onTertiaryFixed = ensureFgContrast(
    { L: 0.20, C: Math.min(c3, 0.10), h: h3 },
    [tertiaryFixed, tertiaryFixedDim],
    4.5,
    true,
  );
  const onTertiaryFixedVariant = ensureFgContrast(
    { L: 0.36, C: Math.min(c3, 0.11), h: h3 },
    [tertiaryFixed, tertiaryFixedDim],
    4.5,
    true,
  );

  // --- Light Theme ---
  const lPrimaryPair = solveAccentFill({ L: 0.48, C: c1, h: h1 }, true, 4.5);
  const lSecondaryPair = solveAccentFill({ L: 0.48, C: c2, h: h2 }, true, 4.5);
  const lTertiaryPair = solveAccentFill({ L: 0.48, C: c3, h: h3 }, true, 4.5);
  const lErrorPair = solveAccentFill({ L: 0.47, C: cErr, h: hErr }, true, 4.5);

  const lPrimaryContainer = primaryFixed;
  const lSecondaryContainer = secondaryFixed;
  const lTertiaryContainer = tertiaryFixed;
  const lErrorContainer = oklchToHex(0.91, 0.055, hErr);

  const lBg = oklchToHex(0.985, cN * 0.6, h1);
  const lSurface = lBg;
  const lSurfaceDim = oklchToHex(0.895, cN * 1.1, h1);
  const lSurfaceBright = lBg;
  const lSurfaceLowest = '#FFFFFF';
  const lSurfaceLow = oklchToHex(0.968, cN * 0.85, h1);
  const lSurfaceCont = oklchToHex(0.950, cN, h1);
  const lSurfaceHigh = oklchToHex(0.932, cN * 1.05, h1);
  const lSurfaceHighest = oklchToHex(0.912, cN * 1.1, h1);
  const lSurfaceVariant = oklchToHex(0.905, cNV, h1);
  const lInverseSurface = oklchToHex(0.30, cN, h1);

  const light = {
    primary: lPrimaryPair.bg,
    'on-primary': lPrimaryPair.fg,
    'primary-container': lPrimaryContainer,
    'on-primary-container': ensureFgContrast({ L: 0.24, C: Math.min(c1, 0.12), h: h1 }, [lPrimaryContainer], 4.5, true),

    secondary: lSecondaryPair.bg,
    'on-secondary': lSecondaryPair.fg,
    'secondary-container': lSecondaryContainer,
    'on-secondary-container': ensureFgContrast({ L: 0.24, C: c2, h: h2 }, [lSecondaryContainer], 4.5, true),

    tertiary: lTertiaryPair.bg,
    'on-tertiary': lTertiaryPair.fg,
    'tertiary-container': lTertiaryContainer,
    'on-tertiary-container': ensureFgContrast({ L: 0.24, C: Math.min(c3, 0.10), h: h3 }, [lTertiaryContainer], 4.5, true),

    error: lErrorPair.bg,
    'on-error': lErrorPair.fg,
    'error-container': lErrorContainer,
    'on-error-container': ensureFgContrast({ L: 0.25, C: 0.14, h: hErr }, [lErrorContainer], 4.5, true),

    background: lBg,
    'on-background': ensureFgContrast({ L: 0.21, C: cN, h: h1 }, [lBg], 4.5, true),
    surface: lSurface,
    'on-surface': ensureFgContrast(
      { L: 0.21, C: cN, h: h1 },
      [lSurface, lSurfaceDim, lSurfaceBright, lSurfaceLowest, lSurfaceHighest],
      4.5,
      true,
    ),
    'surface-variant': lSurfaceVariant,
    'on-surface-variant': ensureFgContrast(
      { L: 0.40, C: cNV, h: h1 },
      [lSurface, lSurfaceVariant, lSurfaceHighest],
      4.5,
      true,
    ),
    'surface-dim': lSurfaceDim,
    'surface-bright': lSurfaceBright,
    'surface-container-lowest': lSurfaceLowest,
    'surface-container-low': lSurfaceLow,
    'surface-container': lSurfaceCont,
    'surface-container-high': lSurfaceHigh,
    'surface-container-highest': lSurfaceHighest,
    'surface-tint': lPrimaryPair.bg,
    outline: oklchToHex(0.56, cNV * 0.9, h1),
    'outline-variant': oklchToHex(0.82, cNV * 0.8, h1),
    shadow: '#000000',
    scrim: '#000000',
    'inverse-surface': lInverseSurface,
    'inverse-on-surface': ensureFgContrast({ L: 0.96, C: cN * 0.5, h: h1 }, [lInverseSurface], 4.5, false),
    'inverse-primary': ensureFgContrast({ L: 0.80, C: Math.min(c1, 0.14), h: h1 }, [lInverseSurface], 4.5, false),

    'primary-fixed': primaryFixed,
    'primary-fixed-dim': primaryFixedDim,
    'on-primary-fixed': onPrimaryFixed,
    'on-primary-fixed-variant': onPrimaryFixedVariant,
    'secondary-fixed': secondaryFixed,
    'secondary-fixed-dim': secondaryFixedDim,
    'on-secondary-fixed': onSecondaryFixed,
    'on-secondary-fixed-variant': onSecondaryFixedVariant,
    'tertiary-fixed': tertiaryFixed,
    'tertiary-fixed-dim': tertiaryFixedDim,
    'on-tertiary-fixed': onTertiaryFixed,
    'on-tertiary-fixed-variant': onTertiaryFixedVariant,
  };

  // --- Dark Theme ---
  const dPrimaryPair = solveAccentFill({ L: 0.80, C: Math.min(c1 * 0.78, 0.15), h: h1 }, false, 4.5);
  const dSecondaryPair = solveAccentFill({ L: 0.80, C: Math.min(c2 * 0.9, 0.06), h: h2 }, false, 4.5);
  const dTertiaryPair = solveAccentFill({ L: 0.80, C: Math.min(c3 * 0.8, 0.12), h: h3 }, false, 4.5);
  const dErrorPair = solveAccentFill({ L: 0.79, C: 0.13, h: hErr }, false, 4.5);

  const dPrimaryContainer = oklchToHex(0.36, Math.min(c1 * 0.8, 0.14), h1);
  const dSecondaryContainer = oklchToHex(0.36, c2, h2);
  const dTertiaryContainer = oklchToHex(0.36, Math.min(c3 * 0.8, 0.11), h3);
  const dErrorContainer = oklchToHex(0.35, 0.15, hErr);

  const dBg = oklchToHex(0.18, cN, h1);
  const dSurface = dBg;
  const dSurfaceDim = dBg;
  const dSurfaceBright = oklchToHex(0.34, cN * 1.1, h1);
  const dSurfaceLowest = oklchToHex(0.145, cN, h1);
  const dSurfaceLow = oklchToHex(0.205, cN, h1);
  const dSurfaceCont = oklchToHex(0.225, cN * 1.05, h1);
  const dSurfaceHigh = oklchToHex(0.260, cN * 1.1, h1);
  const dSurfaceHighest = oklchToHex(0.295, cN * 1.15, h1);
  const dSurfaceVariant = oklchToHex(0.39, cNV, h1);
  const dInverseSurface = oklchToHex(0.92, cN * 0.6, h1);

  const dark = {
    primary: dPrimaryPair.bg,
    'on-primary': dPrimaryPair.fg,
    'primary-container': dPrimaryContainer,
    'on-primary-container': ensureFgContrast({ L: 0.91, C: Math.min(c1 * 0.45, 0.07), h: h1 }, [dPrimaryContainer], 4.5, false),

    secondary: dSecondaryPair.bg,
    'on-secondary': dSecondaryPair.fg,
    'secondary-container': dSecondaryContainer,
    'on-secondary-container': ensureFgContrast({ L: 0.91, C: c2 * 0.6, h: h2 }, [dSecondaryContainer], 4.5, false),

    tertiary: dTertiaryPair.bg,
    'on-tertiary': dTertiaryPair.fg,
    'tertiary-container': dTertiaryContainer,
    'on-tertiary-container': ensureFgContrast({ L: 0.91, C: Math.min(c3 * 0.5, 0.07), h: h3 }, [dTertiaryContainer], 4.5, false),

    error: dErrorPair.bg,
    'on-error': dErrorPair.fg,
    'error-container': dErrorContainer,
    'on-error-container': ensureFgContrast({ L: 0.91, C: 0.05, h: hErr }, [dErrorContainer], 4.5, false),

    background: dBg,
    'on-background': ensureFgContrast({ L: 0.92, C: cN * 0.6, h: h1 }, [dBg], 4.5, false),
    surface: dSurface,
    'on-surface': ensureFgContrast(
      { L: 0.92, C: cN * 0.6, h: h1 },
      [dSurface, dSurfaceDim, dSurfaceBright, dSurfaceLowest, dSurfaceHighest],
      4.5,
      false,
    ),
    'surface-variant': dSurfaceVariant,
    'on-surface-variant': ensureFgContrast(
      { L: 0.82, C: cNV * 0.85, h: h1 },
      [dSurface, dSurfaceVariant, dSurfaceHighest],
      4.5,
      false,
    ),
    'surface-dim': dSurfaceDim,
    'surface-bright': dSurfaceBright,
    'surface-container-lowest': dSurfaceLowest,
    'surface-container-low': dSurfaceLow,
    'surface-container': dSurfaceCont,
    'surface-container-high': dSurfaceHigh,
    'surface-container-highest': dSurfaceHighest,
    'surface-tint': dPrimaryPair.bg,
    outline: oklchToHex(0.66, cNV * 0.8, h1),
    'outline-variant': oklchToHex(0.39, cNV * 0.9, h1),
    shadow: '#000000',
    scrim: '#000000',
    'inverse-surface': dInverseSurface,
    'inverse-on-surface': ensureFgContrast({ L: 0.27, C: cN, h: h1 }, [dInverseSurface], 4.5, true),
    'inverse-primary': ensureFgContrast({ L: 0.48, C: c1, h: h1 }, [dInverseSurface], 4.5, true),

    'primary-fixed': primaryFixed,
    'primary-fixed-dim': primaryFixedDim,
    'on-primary-fixed': onPrimaryFixed,
    'on-primary-fixed-variant': onPrimaryFixedVariant,
    'secondary-fixed': secondaryFixed,
    'secondary-fixed-dim': secondaryFixedDim,
    'on-secondary-fixed': onSecondaryFixed,
    'on-secondary-fixed-variant': onSecondaryFixedVariant,
    'tertiary-fixed': tertiaryFixed,
    'tertiary-fixed-dim': tertiaryFixedDim,
    'on-tertiary-fixed': onTertiaryFixed,
    'on-tertiary-fixed-variant': onTertiaryFixedVariant,
  };

  const result = Object.freeze({
    seed,
    light: Object.freeze(light),
    dark: Object.freeze(dark),
    cssText: buildExportCssText(seed, light, dark),
  });

  if (seedThemeCache.size >= MAX_SEED_CACHE) {
    const oldestKey = seedThemeCache.keys().next().value;
    if (oldestKey !== undefined) seedThemeCache.delete(oldestKey);
  }
  seedThemeCache.set(seed, result);

  return result;
}

function getSystemPrefersDark(doc = null) {
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  return Boolean(
    win &&
      typeof win.matchMedia === 'function' &&
      win.matchMedia('(prefers-color-scheme: dark)').matches,
  );
}

function resolveMode(mode, doc = null) {
  if (mode === 'light' || mode === 'dark') return mode;
  return getSystemPrefersDark(doc) ? 'dark' : 'light';
}

function getOrCreateState(target) {
  let state = stateStore.get(target);
  if (!state) {
    state = {
      storageKey: null,
      mode: 'system',
      scheme: 'baseline',
      motion: 'expressive',
      seedColor: null,
      seedTheme: null,
      hasInlineTokens: false,
      handleCount: 0,
    };
    stateStore.set(target, state);
  }
  return state;
}

function detachDocSync(docKey, sync) {
  if (docSyncStore.get(docKey) !== sync) return;
  docSyncStore.delete(docKey);
  if (typeof sync.mql.removeEventListener === 'function') {
    sync.mql.removeEventListener('change', sync.listener);
  } else if (typeof sync.mql.removeListener === 'function') {
    sync.mql.removeListener(sync.listener);
  }
}

function acquireDocMqlSync(target, state) {
  const doc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!win || typeof win.matchMedia !== 'function') {
    return () => {};
  }

  const docKey = doc || FALLBACK_DOC_KEY;
  let sync = docSyncStore.get(docKey);
  if (!sync) {
    const mql = win.matchMedia('(prefers-color-scheme: dark)');
    if (!mql) return () => {};

    const nextSync = {
      mql,
      totalRefs: 0,
      targets: new Set(),
      refByTarget: new WeakMap(),
      listener: null,
    };

    nextSync.listener = () => {
      for (const entry of Array.from(nextSync.targets)) {
        const t = typeof entry.deref === 'function' ? entry.deref() : entry;
        if (!t) {
          nextSync.targets.delete(entry);
          continue;
        }
        const tState = stateStore.get(t);
        if (!tState || tState.handleCount <= 0) {
          nextSync.targets.delete(entry);
          nextSync.refByTarget.delete(t);
          continue;
        }
        if (tState.mode === 'system') {
          applyThemeInternal('system', t, false);
        }
      }
      if (nextSync.targets.size === 0 || nextSync.totalRefs <= 0) {
        detachDocSync(docKey, nextSync);
      }
    };

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', nextSync.listener);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(nextSync.listener);
    }
    docSyncStore.set(docKey, nextSync);
    sync = nextSync;
  }

  sync.totalRefs += 1;
  state.handleCount += 1;
  if (!sync.refByTarget.has(target)) {
    const ref = typeof WeakRef === 'function' ? new WeakRef(target) : target;
    sync.refByTarget.set(target, ref);
    sync.targets.add(ref);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (state.handleCount > 0) {
      state.handleCount -= 1;
    }
    if (state.handleCount === 0) {
      const ref = sync.refByTarget.get(target);
      if (ref) {
        sync.refByTarget.delete(target);
        sync.targets.delete(ref);
      }
    }
    if (sync.totalRefs > 0) {
      sync.totalRefs -= 1;
    }
    if (sync.totalRefs <= 0 || sync.targets.size === 0) {
      detachDocSync(docKey, sync);
    }
  };
}

function setAttrIfChanged(target, name, value) {
  if (target.getAttribute?.(name) !== value) {
    target.setAttribute(name, value);
  }
}

function readStoredPrefs(storageKey) {
  if (!storageKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function saveStoredPrefs(state) {
  if (!state.storageKey || typeof window === 'undefined') return;
  try {
    const payload = {
      mode: state.mode,
      scheme: state.scheme,
      motion: state.motion,
      seedColor: state.seedColor,
    };
    window.localStorage?.setItem(state.storageKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

function applyInlineTokens(target, tokenMap, state) {
  if (!target?.style) return;
  for (const role of M3_COLOR_ROLES) {
    target.style.setProperty(`--md-sys-color-${role}`, tokenMap[role]);
  }
  if (state) state.hasInlineTokens = true;
}

function removeInlineTokens(target, state) {
  if (!target?.style) return;
  if (state && !state.hasInlineTokens) return;
  for (const role of M3_COLOR_ROLES) {
    target.style.removeProperty(`--md-sys-color-${role}`);
  }
  if (state) state.hasInlineTokens = false;
}

function syncCustomSeedStyleElement(theme, doc) {
  if (!theme || !doc || typeof doc.getElementById !== 'function') return null;

  let styleEl = doc.getElementById(CUSTOM_STYLE_ID);
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.setAttribute('id', CUSTOM_STYLE_ID);
    const mount = doc.head || doc.documentElement;
    if (!mount) return null;
    mount.appendChild(styleEl);
  }

  const nextCss = buildLiveCustomSeedCss(theme.seed, theme.light, theme.dark);
  if (styleEl.textContent !== nextCss) {
    styleEl.textContent = nextCss;
  }
  return styleEl;
}

/**
 * Updates or creates the document `<style id="m3x-custom-seed-style">` element
 * so both light and dark custom seed CSS rules stay synchronized.
 *
 * @param {string} hex
 * @param {Document} [doc=document]
 * @returns {HTMLStyleElement | null}
 */
export function updateCustomSeedStyle(hex, doc = typeof document !== 'undefined' ? document : null) {
  const theme = generateThemeFromSeed(hex);
  return syncCustomSeedStyleElement(theme, doc);
}

function applyThemeInternal(mode, target, persist) {
  if (!target || !VALID_MODES.has(mode)) return null;

  const resolved = resolveMode(mode, target.ownerDocument || null);
  const state = getOrCreateState(target);
  state.mode = mode;

  setAttrIfChanged(target, 'data-m3-theme', resolved);
  setAttrIfChanged(target, 'data-m3-theme-mode', mode);
  if (target.style && target.style.colorScheme !== resolved) {
    target.style.colorScheme = resolved;
  }

  if (state.scheme === 'custom' && state.seedTheme && state.hasInlineTokens) {
    applyInlineTokens(target, state.seedTheme[resolved], state);
  }

  if (persist) saveStoredPrefs(state);
  return resolved;
}

/**
 * Sets theme mode (`'light' | 'dark' | 'system'`) on `target`, updates `color-scheme`,
 * persists preferences if initialized, and refreshes active custom seed tokens.
 *
 * @param {'light' | 'dark' | 'system'} mode
 * @param {HTMLElement} [target=document.documentElement]
 * @returns {'light' | 'dark' | null}
 */
export function setTheme(mode, target = typeof document !== 'undefined' ? document.documentElement : null) {
  return applyThemeInternal(mode, target, true);
}

function applySchemeInternal(scheme, target, persist) {
  if (!target || !VALID_SCHEMES.has(scheme)) return null;

  const state = getOrCreateState(target);
  state.scheme = scheme;
  setAttrIfChanged(target, 'data-m3-scheme', scheme);

  if (scheme !== 'custom') {
    removeInlineTokens(target, state);
  } else {
    if (!state.seedTheme) {
      const seed = state.seedColor || normalizeHex(target.getAttribute?.('data-m3-seed-color'));
      if (seed) {
        state.seedColor = seed;
        state.seedTheme = generateThemeFromSeed(seed);
      }
    }
    if (state.seedTheme) {
      const doc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
      const isRootTarget = Boolean(doc && target === doc.documentElement);
      const styleEl = isRootTarget ? syncCustomSeedStyleElement(state.seedTheme, doc) : null;
      if (styleEl) {
        removeInlineTokens(target, state);
      } else {
        const resolved = resolveMode(state.mode, doc);
        applyInlineTokens(target, state.seedTheme[resolved], state);
      }
    }
  }

  if (persist) saveStoredPrefs(state);
  return scheme;
}

/**
 * Sets the active color scheme (`'baseline' | 'berry' | 'ocean' | 'forest' | 'custom'`).
 * Clears inline seed overrides when switching away from `'custom'`.
 *
 * @param {'baseline' | 'berry' | 'ocean' | 'forest' | 'custom'} scheme
 * @param {HTMLElement} [target=document.documentElement]
 * @returns {string | null}
 */
export function setScheme(scheme, target = typeof document !== 'undefined' ? document.documentElement : null) {
  return applySchemeInternal(scheme, target, true);
}

function applyMotionInternal(motion, target, persist) {
  if (!target || !VALID_MOTIONS.has(motion)) return null;

  const state = getOrCreateState(target);
  state.motion = motion;
  setAttrIfChanged(target, 'data-m3-motion', motion);
  if (persist) saveStoredPrefs(state);
  return motion;
}

/**
 * Sets the active motion flavor (`'expressive' | 'standard'`) on `target`.
 *
 * @param {'expressive' | 'standard'} motion
 * @param {HTMLElement} [target=document.documentElement]
 * @returns {string | null}
 */
export function setMotion(motion, target = typeof document !== 'undefined' ? document.documentElement : null) {
  return applyMotionInternal(motion, target, true);
}

function applySeedColorInternal(hex, target, persist) {
  const theme = generateThemeFromSeed(hex);
  if (!theme || !target) return null;

  const state = getOrCreateState(target);
  state.seedColor = theme.seed;
  state.seedTheme = theme;
  state.scheme = 'custom';

  setAttrIfChanged(target, 'data-m3-scheme', 'custom');
  setAttrIfChanged(target, 'data-m3-seed-color', theme.seed);

  const doc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const isRootTarget = Boolean(doc && target === doc.documentElement);
  const styleEl = syncCustomSeedStyleElement(theme, doc);

  // On `:root`, the single atomic `<style id="m3x-custom-seed-style">` updates all 49
  // light/dark roles in one style pass with zero inline style thrash. Scoped non-root
  // targets (or headless mocks without a document mount) fall back to inline tokens.
  if (isRootTarget && styleEl) {
    removeInlineTokens(target, state);
  } else {
    const attrTheme = target.getAttribute?.('data-m3-theme') || target.getAttribute?.('data-theme');
    const activeMode = attrTheme === 'dark' || attrTheme === 'light'
      ? attrTheme
      : resolveMode(state.mode, doc);
    applyInlineTokens(target, theme[activeMode], state);
  }

  if (persist) saveStoredPrefs(state);
  return theme;
}

/**
 * Generates an accessible M3 color theme from `hex` and applies `--md-sys-color-*`
 * properties cleanly via a single atomic `<style id="m3x-custom-seed-style">` on `:root`
 * (or inline tokens for scoped non-root containers).
 *
 * @param {string} hex
 * @param {HTMLElement} [target=document.documentElement]
 * @returns {ReturnType<typeof generateThemeFromSeed>}
 */
export function applySeedColor(hex, target = typeof document !== 'undefined' ? document.documentElement : null) {
  return applySeedColorInternal(hex, target, true);
}

/**
 * Clears custom seed inline `--md-sys-color-*` properties and live custom style tag,
 * cleanly resetting back to the baseline scheme.
 *
 * @param {HTMLElement} [target=document.documentElement]
 */
export function clearSeedColor(target = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!target) return;

  const state = getOrCreateState(target);
  state.seedColor = null;
  state.seedTheme = null;

  removeInlineTokens(target, state);
  target.removeAttribute('data-m3-seed-color');

  const doc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
  doc?.getElementById?.(CUSTOM_STYLE_ID)?.remove();

  if (target.getAttribute?.('data-m3-scheme') === 'custom' || state.scheme === 'custom') {
    state.scheme = 'baseline';
    setAttrIfChanged(target, 'data-m3-scheme', 'baseline');
  }

  saveStoredPrefs(state);
}

/**
 * Initializes saved or attribute-based theme mode, color scheme, motion flavor,
 * and optional seed color on `target`, listening for OS `prefers-color-scheme` changes
 * when in `'system'` mode.
 *
 * @param {{
 *   storageKey?: string | null,
 *   target?: HTMLElement,
 * }} [options]
 */
export function initTheme({
  storageKey = 'm3x-theme-prefs',
  target = typeof document !== 'undefined' ? document.documentElement : null,
} = {}) {
  if (!target) {
    return {
      getState: () => ({ mode: 'system', resolvedMode: 'light', scheme: 'baseline', motion: 'expressive', seedColor: null }),
      setTheme: () => null,
      setScheme: () => null,
      setMotion: () => null,
      applySeedColor: () => null,
      clearSeedColor: () => {},
      destroy: () => {},
    };
  }

  const state = getOrCreateState(target);
  state.storageKey = storageKey || null;

  const saved = readStoredPrefs(state.storageKey);
  const attrMode =
    target.getAttribute('data-m3-theme-mode') ||
    target.getAttribute('data-m3-theme') ||
    target.getAttribute('data-theme-mode') ||
    target.getAttribute('data-theme');
  const attrScheme = target.getAttribute('data-m3-scheme') || target.getAttribute('data-scheme');
  const attrMotion = target.getAttribute('data-m3-motion') || target.getAttribute('data-motion');
  const attrSeed = target.getAttribute('data-m3-seed-color') || target.getAttribute('data-seed-color');

  const initialMode = VALID_MODES.has(saved?.mode)
    ? saved.mode
    : VALID_MODES.has(attrMode)
      ? attrMode
      : 'system';

  const initialScheme = VALID_SCHEMES.has(saved?.scheme)
    ? saved.scheme
    : VALID_SCHEMES.has(attrScheme)
      ? attrScheme
      : 'baseline';

  const initialMotion = VALID_MOTIONS.has(saved?.motion)
    ? saved.motion
    : VALID_MOTIONS.has(attrMotion)
      ? attrMotion
      : 'expressive';

  const initialSeed = normalizeHex(saved?.seedColor) ?? normalizeHex(attrSeed);
  const resolvedScheme = initialScheme === 'custom' && !initialSeed ? 'baseline' : initialScheme;

  state.mode = initialMode;
  state.scheme = resolvedScheme;
  state.motion = initialMotion;
  state.seedColor = initialSeed;

  applyThemeInternal(initialMode, target, false);
  applyMotionInternal(initialMotion, target, false);

  if (initialSeed && resolvedScheme === 'custom') {
    applySeedColorInternal(initialSeed, target, false);
  } else {
    applySchemeInternal(resolvedScheme, target, false);
  }

  saveStoredPrefs(state);

  const releaseMqlSync = acquireDocMqlSync(target, state);

  return {
    getState: () => ({
      mode: state.mode,
      resolvedMode: resolveMode(state.mode, target.ownerDocument || null),
      scheme: state.scheme,
      motion: state.motion,
      seedColor: state.seedColor,
    }),
    setTheme: (mode) => setTheme(mode, target),
    setScheme: (scheme) => setScheme(scheme, target),
    setMotion: (motion) => setMotion(motion, target),
    applySeedColor: (hex) => applySeedColor(hex, target),
    clearSeedColor: () => clearSeedColor(target),
    destroy: releaseMqlSync,
  };
}
