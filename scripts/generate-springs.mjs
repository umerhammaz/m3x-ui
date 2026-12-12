#!/usr/bin/env node
/**
 * Material 3 Expressive Spring Physics Generator
 *
 * Uses exact closed-form analytical solutions of the damped harmonic oscillator
 * ODE: x''(t) + 2 * zeta * omega_0 * x'(t) + omega_0^2 * (x(t) - 1) = 0
 * with unit mass (m = 1), omega_0 = sqrt(stiffness), zeta = damping ratio,
 * initial conditions x(0) = 0, x'(0) = 0.
 *
 * Generates CSS `linear(...)` timing functions, settle durations (ms),
 * `@supports not` cubic-bezier fallbacks, and `prefers-reduced-motion` rules
 * into `src/tokens/motion.css`.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const OUTPUT_PATH = resolve(ROOT_DIR, 'src/tokens/motion.css');

const SETTLE_THRESHOLD = 0.004;
const VELOCITY_THRESHOLD = 0.012;
const TAIL_BLEND_START = 0.92;
const MIN_STOPS = 32;
const MAX_STOPS = 48;
const TARGET_STOPS = 38;

/**
 * All 9 unique physical M3 Expressive spring configurations covering all 12 logical tokens
 * (Expressive Spatial [3], Standard Spatial [3], Expressive Effects [3], Standard Effects [3]).
 */
export const M3_SPRINGS = [
  // Expressive Spatial (playful bounce / overshoot, damping < 1)
  {
    id: 'expressive-fast-spatial',
    cssVar: '--md-sys-motion-spring-expressive-fast-spatial',
    durationVar: '--md-sys-motion-spring-expressive-fast-spatial-duration',
    scheme: 'expressive',
    category: 'spatial',
    speed: 'fast',
    stiffness: 800,
    damping: 0.6,
  },
  {
    id: 'expressive-default-spatial',
    cssVar: '--md-sys-motion-spring-expressive-default-spatial',
    durationVar: '--md-sys-motion-spring-expressive-default-spatial-duration',
    scheme: 'expressive',
    category: 'spatial',
    speed: 'default',
    stiffness: 380,
    damping: 0.8,
  },
  {
    id: 'expressive-slow-spatial',
    cssVar: '--md-sys-motion-spring-expressive-slow-spatial',
    durationVar: '--md-sys-motion-spring-expressive-slow-spatial-duration',
    scheme: 'expressive',
    category: 'spatial',
    speed: 'slow',
    stiffness: 200,
    damping: 0.8,
  },

  // Standard Spatial (minimal subtle overshoot)
  {
    id: 'standard-fast-spatial',
    cssVar: '--md-sys-motion-spring-standard-fast-spatial',
    durationVar: '--md-sys-motion-spring-standard-fast-spatial-duration',
    scheme: 'standard',
    category: 'spatial',
    speed: 'fast',
    stiffness: 1400,
    damping: 0.9,
  },
  {
    id: 'standard-default-spatial',
    cssVar: '--md-sys-motion-spring-standard-default-spatial',
    durationVar: '--md-sys-motion-spring-standard-default-spatial-duration',
    scheme: 'standard',
    category: 'spatial',
    speed: 'default',
    stiffness: 700,
    damping: 0.9,
  },
  {
    id: 'standard-slow-spatial',
    cssVar: '--md-sys-motion-spring-standard-slow-spatial',
    durationVar: '--md-sys-motion-spring-standard-slow-spatial-duration',
    scheme: 'standard',
    category: 'spatial',
    speed: 'slow',
    stiffness: 300,
    damping: 0.9,
  },

  // Effects (critically damped, damping = 1.0, identical across Expressive & Standard)
  {
    id: 'fast-effects',
    cssVar: '--md-sys-motion-spring-fast-effects',
    durationVar: '--md-sys-motion-spring-fast-effects-duration',
    scheme: 'shared',
    category: 'effects',
    speed: 'fast',
    stiffness: 3800,
    damping: 1.0,
  },
  {
    id: 'default-effects',
    cssVar: '--md-sys-motion-spring-default-effects',
    durationVar: '--md-sys-motion-spring-default-effects-duration',
    scheme: 'shared',
    category: 'effects',
    speed: 'default',
    stiffness: 1600,
    damping: 1.0,
  },
  {
    id: 'slow-effects',
    cssVar: '--md-sys-motion-spring-slow-effects',
    durationVar: '--md-sys-motion-spring-slow-effects-duration',
    scheme: 'shared',
    category: 'effects',
    speed: 'slow',
    stiffness: 800,
    damping: 1.0,
  },
];

/**
 * Evaluates exact normalized displacement x(t) and velocity v(t) for x(0)=0, x'(0)=0 -> target 1.
 */
export function evaluateSpringState(stiffness, damping, tSeconds) {
  if (tSeconds <= 0) return { x: 0, v: 0 };
  const w0 = Math.sqrt(stiffness);

  if (damping < 1) {
    const root = Math.sqrt(1 - damping * damping);
    const wd = w0 * root;
    const envelope = Math.exp(-damping * w0 * tSeconds);
    const cosW = Math.cos(wd * tSeconds);
    const sinW = Math.sin(wd * tSeconds);
    return {
      x: 1 - envelope * (cosW + (damping / root) * sinW),
      v: (w0 / root) * envelope * sinW,
    };
  }

  if (damping === 1) {
    const wt = w0 * tSeconds;
    const envelope = Math.exp(-wt);
    return {
      x: 1 - envelope * (1 + wt),
      v: w0 * wt * envelope,
    };
  }

  const root = Math.sqrt(damping * damping - 1);
  const gamma = w0 * root;
  const envelope = Math.exp(-damping * w0 * tSeconds);
  const coshG = Math.cosh(gamma * tSeconds);
  const sinhG = Math.sinh(gamma * tSeconds);
  return {
    x: 1 - envelope * (coshG + (damping / root) * sinhG),
    v: (w0 / root) * envelope * sinhG,
  };
}

/**
 * Evaluates exact normalized displacement x(t) for x(0)=0, x'(0)=0 -> target 1.
 */
export function evaluateSpring(stiffness, damping, tSeconds) {
  return evaluateSpringState(stiffness, damping, tSeconds).x;
}

/**
 * Computes perceptual settle duration (seconds) where |x(t) - 1| <= threshold
 * and normalized velocity |v(t) / omega_0| <= velThreshold for all t >= T.
 */
export function findSettleSeconds(
  stiffness,
  damping,
  threshold = SETTLE_THRESHOLD,
  velThreshold = VELOCITY_THRESHOLD,
) {
  const w0 = Math.sqrt(stiffness);

  if (damping === 1 && threshold <= velThreshold) {
    // For critical damping, |v(t)/w0| = wt*e^(-wt) < (1+wt)*e^(-wt) = |x(t)-1|.
    // Solve e^(-u) * (1 + u) = threshold using Newton-Raphson.
    let u = 8.0;
    for (let i = 0; i < 24; i++) {
      const expNegU = Math.exp(-u);
      const f = expNegU * (1 + u) - threshold;
      const df = -u * expNegU;
      u -= f / df;
    }
    return u / w0;
  }

  const envelopeScale = damping < 1 ? 1 / Math.sqrt(1 - damping * damping) : 2;
  const effectiveMin = Math.min(threshold, velThreshold);
  const upperBound = (-Math.log(effectiveMin / (envelopeScale * 4)) / (damping * w0)) * 1.4;
  const scanSteps = 12000;
  const dt = upperBound / scanSteps;

  const isOutside = (t) => {
    const { x, v } = evaluateSpringState(stiffness, damping, t);
    return Math.abs(x - 1) > threshold || Math.abs(v / w0) > velThreshold;
  };

  let lastOutside = 0;
  for (let i = 1; i <= scanSteps; i++) {
    const t = i * dt;
    if (isOutside(t)) {
      lastOutside = t;
    }
  }

  let lo = lastOutside;
  let hi = lastOutside + dt;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) * 0.5;
    if (isOutside(mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return hi;
}

/**
 * Ramer-Douglas-Peucker simplification minimizing exact CSS linear() vertical
 * interpolation error |y(u) - lerp(y0, y1, (u - u0) / (u1 - u0))|.
 */
function rdpSegment(points, epsilon) {
  if (points.length <= 2) return points;
  const start = points[0];
  const end = points[points.length - 1];
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];

  let maxErr = -1;
  let splitIdx = -1;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const frac = dx === 0 ? 0 : (px - start[0]) / dx;
    const interpY = start[1] + frac * dy;
    const err = Math.abs(py - interpY);
    if (err > maxErr) {
      maxErr = err;
      splitIdx = i;
    }
  }

  if (maxErr > epsilon) {
    const left = rdpSegment(points.slice(0, splitIdx + 1), epsilon);
    const right = rdpSegment(points.slice(splitIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/**
 * Simplifies dense samples across locked analytical extrema so overshoot peaks
 * and undershoot troughs are preserved while landing cleanly within [MIN_STOPS, MAX_STOPS].
 */
function simplifyPreservingExtrema(dense, anchorIndices, epsilon) {
  const result = [];
  for (let k = 0; k < anchorIndices.length - 1; k++) {
    const slice = dense.slice(anchorIndices[k], anchorIndices[k + 1] + 1);
    const simplified = rdpSegment(slice, epsilon);
    if (k === 0) {
      result.push(...simplified);
    } else {
      result.push(...simplified.slice(1));
    }
  }
  return result;
}

function sampleValueAtFraction(spring, settleSeconds, u) {
  const raw = evaluateSpring(spring.stiffness, spring.damping, u * settleSeconds);
  if (u <= TAIL_BLEND_START) return raw;
  const k = Math.min(1, (u - TAIL_BLEND_START) / (1 - TAIL_BLEND_START));
  const smooth = k * k * (3 - 2 * k);
  return raw + (1 - raw) * smooth;
}

/**
 * Samples a spring into ~32-48 adaptive CSS linear() stops.
 */
export function sampleSpringCurve(spring) {
  const settleSeconds = findSettleSeconds(
    spring.stiffness,
    spring.damping,
    SETTLE_THRESHOLD,
    VELOCITY_THRESHOLD,
  );
  const settleMs = Math.round(settleSeconds * 1000);
  const w0 = Math.sqrt(spring.stiffness);

  const denseSteps = 1000;
  const dense = [];
  for (let i = 0; i <= denseSteps; i++) {
    const u = i / denseSteps;
    dense.push([u, sampleValueAtFraction(spring, settleSeconds, u), false]);
  }

  // Inject exact analytical local extrema (x'(t) = 0 at t_n = n*pi / wd) for underdamped springs.
  if (spring.damping < 1) {
    const wd = w0 * Math.sqrt(1 - spring.damping * spring.damping);
    for (let n = 1; ; n++) {
      const tn = (n * Math.PI) / wd;
      const u = tn / settleSeconds;
      if (u >= TAIL_BLEND_START) break;
      dense.push([u, evaluateSpring(spring.stiffness, spring.damping, tn), true]);
    }
    dense.sort((a, b) => a[0] - b[0]);
  }

  const anchorIndices = [0];
  for (let i = 1; i < dense.length - 1; i++) {
    if (dense[i][2]) anchorIndices.push(i);
  }
  anchorIndices.push(dense.length - 1);

  let lo = 1e-6;
  let hi = 0.05;
  let best = null;
  for (let iter = 0; iter < 36; iter++) {
    const mid = (lo + hi) * 0.5;
    const candidate = simplifyPreservingExtrema(dense, anchorIndices, mid);
    best = candidate;
    if (candidate.length > TARGET_STOPS + 4) {
      lo = mid;
    } else if (candidate.length < MIN_STOPS) {
      hi = mid;
    } else {
      break;
    }
  }

  // Deduplicate interior percentages after 1-decimal rounding while keeping extrema & bounds.
  const stops = ['0'];
  let prevPct = 0;
  let maxVal = 0;

  for (let i = 1; i < best.length - 1; i++) {
    const pct = Number((best[i][0] * 100).toFixed(1));
    if (pct <= prevPct || pct >= 100) continue;
    prevPct = pct;

    const rawVal = Number(best[i][1].toFixed(4));
    const val = Object.is(rawVal, -0) ? 0 : rawVal;
    if (val > maxVal) maxVal = val;
    stops.push(`${val} ${pct}%`);
  }
  stops.push('1');

  if (stops.length < MIN_STOPS || stops.length > MAX_STOPS) {
    throw new Error(`Stop count ${stops.length} out of [${MIN_STOPS}, ${MAX_STOPS}] for ${spring.id}`);
  }

  return {
    ...spring,
    settleMs,
    stopCount: stops.length,
    peak: Math.max(1, maxVal),
    linearCss: `linear(${stops.join(', ')})`,
    cubicFallback: fitCubicBezierFallback(spring, settleSeconds),
  };
}

/**
 * Evaluates CSS cubic-bezier(x1, y1, x2, y2) at input fraction u in [0, 1].
 */
function evalCubicBezierAtX(x1, y1, x2, y2, u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;

  // Solve Bx(t) = u via Newton + bisection fallback.
  let t = u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mt = 1 - t;
    const bx = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
    const err = bx - u;
    if (Math.abs(err) < 1e-6) break;
    if (err < 0) lo = t;
    else hi = t;
    const dbx = 3 * mt * mt * x1 + 6 * mt * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(dbx) > 1e-6) {
      const next = t - err / dbx;
      t = next > lo && next < hi ? next : (lo + hi) * 0.5;
    } else {
      t = (lo + hi) * 0.5;
    }
  }
  const mt = 1 - t;
  return 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
}

/**
 * Fits a smooth cubic-bezier(x1, y1, x2, y2) fallback for `@supports not (linear())`.
 */
function fitCubicBezierFallback(spring, settleSeconds) {
  if (spring.damping >= 1) {
    // Critically damped effects: monotonic decelerating curve (no overshoot).
    return fitParams(spring, settleSeconds, [0.1, 0.9, 0.0, 1.0], [0.2, 0.85, 0.15, 1.0]);
  }
  if (spring.damping >= 0.9) {
    // Standard spatial: near-critical settle with barely perceptible overshoot.
    return fitParams(spring, settleSeconds, [0.15, 0.85, 0.0, 1.02], [0.25, 0.95, 0.2, 1.0]);
  }
  return fitParams(spring, settleSeconds, [0.15, 0.85, 0.1, 1.45], [0.28, 1.15, 0.32, 1.05]);
}

function fitParams(spring, settleSeconds, [xMin, xMax, yMin, yMax], init) {
  const sampleCount = 32;
  const targets = Array.from({ length: sampleCount }, (_, i) => {
    const u = (i + 1) / (sampleCount + 1);
    return [u, evaluateSpring(spring.stiffness, spring.damping, u * settleSeconds)];
  });

  function loss(p) {
    let sum = 0;
    for (const [u, y] of targets) {
      const d = evalCubicBezierAtX(p[0], p[1], p[2], p[3], u) - y;
      sum += d * d;
    }
    return sum;
  }

  let best = [...init];
  let bestLoss = loss(best);
  const bounds = [
    [xMin, xMax],
    [yMin, yMax],
    [xMin, xMax],
    [yMin, yMax],
  ];

  for (const step of [0.08, 0.03, 0.01]) {
    for (let round = 0; round < 4; round++) {
      for (let dim = 0; dim < 4; dim++) {
        for (const dir of [-1, 1]) {
          const candidate = [...best];
          candidate[dim] = Math.min(bounds[dim][1], Math.max(bounds[dim][0], candidate[dim] + dir * step));
          const cLoss = loss(candidate);
          if (cLoss < bestLoss) {
            best = candidate;
            bestLoss = cLoss;
          }
        }
      }
    }
  }

  const fmt = (n) => Number(n.toFixed(2));
  return `cubic-bezier(${fmt(best[0])}, ${fmt(best[1])}, ${fmt(best[2])}, ${fmt(best[3])})`;
}

export function buildMotionCss(curves) {
  const springTokenLines = [];
  for (const c of curves) {
    springTokenLines.push(
      `    /* stiffness: ${c.stiffness}, damping: ${c.damping} | ${c.stopCount} stops | peak: ${c.peak.toFixed(4)} */`,
      `    ${c.cssVar}: ${c.linearCss};`,
      `    ${c.durationVar}: ${c.settleMs}ms;`,
    );
  }

  const schemeEffectAliases = ['expressive', 'standard']
    .flatMap((scheme) =>
      ['fast', 'default', 'slow'].flatMap((speed) => [
        `    --md-sys-motion-spring-${scheme}-${speed}-effects: var(--md-sys-motion-spring-${speed}-effects);`,
        `    --md-sys-motion-spring-${scheme}-${speed}-effects-duration: var(--md-sys-motion-spring-${speed}-effects-duration);`,
      ]),
    )
    .join('\n');

  const fallbackLines = curves
    .map((c) => `      ${c.cssVar}: ${c.cubicFallback};`)
    .join('\n');

  return `/* ==========================================================================
 * Material 3 Expressive Motion & Spring Physics Tokens
 * AUTO-GENERATED by scripts/generate-springs.mjs — DO NOT EDIT MANUALLY
 * ========================================================================== */

@layer m3.tokens {
  :root {
    /* ----------------------------------------------------------------------
     * Raw Analytical Damped Harmonic Oscillator Spring Tokens
     * ---------------------------------------------------------------------- */
${springTokenLines.join('\n')}

    /* Scheme-qualified aliases for shared critically-damped effects (12-token symmetry) */
${schemeEffectAliases}

    /* Direct scheme-qualified duration & easing aliases (for components targeting explicit flavors) */
    --md-sys-motion-easing-expressive-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial);
    --md-sys-motion-duration-expressive-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial-duration);
    --md-sys-motion-easing-expressive-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial);
    --md-sys-motion-duration-expressive-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial-duration);
    --md-sys-motion-easing-expressive-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial);
    --md-sys-motion-duration-expressive-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial-duration);

    --md-sys-motion-easing-standard-fast-spatial: var(--md-sys-motion-spring-standard-fast-spatial);
    --md-sys-motion-duration-standard-fast-spatial: var(--md-sys-motion-spring-standard-fast-spatial-duration);
    --md-sys-motion-easing-standard-default-spatial: var(--md-sys-motion-spring-standard-default-spatial);
    --md-sys-motion-duration-standard-default-spatial: var(--md-sys-motion-spring-standard-default-spatial-duration);
    --md-sys-motion-easing-standard-slow-spatial: var(--md-sys-motion-spring-standard-slow-spatial);
    --md-sys-motion-duration-standard-slow-spatial: var(--md-sys-motion-spring-standard-slow-spatial-duration);

    /* ----------------------------------------------------------------------
     * Active Motion Aliases (Default: Material 3 Expressive)
     * ---------------------------------------------------------------------- */
    --md-sys-motion-easing-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial);
    --md-sys-motion-duration-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial-duration);

    --md-sys-motion-easing-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial);
    --md-sys-motion-duration-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial-duration);

    --md-sys-motion-easing-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial);
    --md-sys-motion-duration-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial-duration);

    --md-sys-motion-easing-fast-effects: var(--md-sys-motion-spring-fast-effects);
    --md-sys-motion-duration-fast-effects: var(--md-sys-motion-spring-fast-effects-duration);

    --md-sys-motion-easing-default-effects: var(--md-sys-motion-spring-default-effects);
    --md-sys-motion-duration-default-effects: var(--md-sys-motion-spring-default-effects-duration);

    --md-sys-motion-easing-slow-effects: var(--md-sys-motion-spring-slow-effects);
    --md-sys-motion-duration-slow-effects: var(--md-sys-motion-spring-slow-effects-duration);
  }

  /* Standard & Scoped Expressive M3 Motion Scheme Overrides */
  [data-m3-motion="standard"] {
    --md-sys-motion-easing-fast-spatial: var(--md-sys-motion-spring-standard-fast-spatial);
    --md-sys-motion-duration-fast-spatial: var(--md-sys-motion-spring-standard-fast-spatial-duration);

    --md-sys-motion-easing-default-spatial: var(--md-sys-motion-spring-standard-default-spatial);
    --md-sys-motion-duration-default-spatial: var(--md-sys-motion-spring-standard-default-spatial-duration);

    --md-sys-motion-easing-slow-spatial: var(--md-sys-motion-spring-standard-slow-spatial);
    --md-sys-motion-duration-slow-spatial: var(--md-sys-motion-spring-standard-slow-spatial-duration);
  }

  [data-m3-motion="expressive"] {
    --md-sys-motion-easing-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial);
    --md-sys-motion-duration-fast-spatial: var(--md-sys-motion-spring-expressive-fast-spatial-duration);

    --md-sys-motion-easing-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial);
    --md-sys-motion-duration-default-spatial: var(--md-sys-motion-spring-expressive-default-spatial-duration);

    --md-sys-motion-easing-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial);
    --md-sys-motion-duration-slow-spatial: var(--md-sys-motion-spring-expressive-slow-spatial-duration);
  }

  /* Progressive Fallback for Browsers Without CSS linear() Timing Functions */
  @supports not (animation-timing-function: linear(0, 1)) {
    :root {
${fallbackLines}
    }
  }

  /* Accessibility: Respect Reduced Motion Preferences Cleanly */
  @media (prefers-reduced-motion: reduce) {
    :root,
    [data-m3-motion="standard"],
    [data-m3-motion="expressive"] {
      --md-sys-motion-easing-fast-spatial: ease-out;
      --md-sys-motion-easing-default-spatial: ease-out;
      --md-sys-motion-easing-slow-spatial: ease-out;
      --md-sys-motion-easing-fast-effects: ease-out;
      --md-sys-motion-easing-default-effects: ease-out;
      --md-sys-motion-easing-slow-effects: ease-out;
      --md-sys-motion-easing-expressive-fast-spatial: ease-out;
      --md-sys-motion-easing-expressive-default-spatial: ease-out;
      --md-sys-motion-easing-expressive-slow-spatial: ease-out;
      --md-sys-motion-easing-standard-fast-spatial: ease-out;
      --md-sys-motion-easing-standard-default-spatial: ease-out;
      --md-sys-motion-easing-standard-slow-spatial: ease-out;

      --md-sys-motion-duration-fast-spatial: 0ms;
      --md-sys-motion-duration-default-spatial: 0ms;
      --md-sys-motion-duration-slow-spatial: 0ms;
      --md-sys-motion-duration-fast-effects: 0ms;
      --md-sys-motion-duration-default-effects: 0ms;
      --md-sys-motion-duration-slow-effects: 0ms;
      --md-sys-motion-duration-expressive-fast-spatial: 0ms;
      --md-sys-motion-duration-expressive-default-spatial: 0ms;
      --md-sys-motion-duration-expressive-slow-spatial: 0ms;
      --md-sys-motion-duration-standard-fast-spatial: 0ms;
      --md-sys-motion-duration-standard-default-spatial: 0ms;
      --md-sys-motion-duration-standard-slow-spatial: 0ms;
    }
  }
}
`;
}

function main() {
  const curves = M3_SPRINGS.map(sampleSpringCurve);
  const css = buildMotionCss(curves);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, css, 'utf8');

  console.log('Generated Material 3 Expressive springs -> src/tokens/motion.css');
  for (const c of curves) {
    console.log(
      `  ${c.id.padEnd(28)} ${String(c.settleMs).padStart(4)}ms  (${c.stopCount} stops, peak=${c.peak.toFixed(4)}, fallback=${c.cubicFallback})`,
    );
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  typeof process.argv?.[1] === 'string' &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main();
}
