/**
 * M3X UI Spring Physics Engine
 * Exact closed-form analytical damped harmonic oscillator solver and
 * requestAnimationFrame driver aligned with Material 3 Expressive spring tokens.
 */

import { prefersReducedMotion } from './m3x.js';

const CRITICAL_EPSILON = 1e-6;
const MAX_ANIMATION_SECONDS = 10;

/**
 * Official Material 3 Expressive & Standard spring physics specifications (unit mass m = 1).
 */
export const M3_SPRINGS = Object.freeze({
  expressiveFastSpatial: Object.freeze({ stiffness: 800, damping: 0.6 }),
  expressiveDefaultSpatial: Object.freeze({ stiffness: 380, damping: 0.8 }),
  expressiveSlowSpatial: Object.freeze({ stiffness: 200, damping: 0.8 }),
  standardFastSpatial: Object.freeze({ stiffness: 1400, damping: 0.9 }),
  standardDefaultSpatial: Object.freeze({ stiffness: 700, damping: 0.9 }),
  standardSlowSpatial: Object.freeze({ stiffness: 300, damping: 0.9 }),
  fastEffects: Object.freeze({ stiffness: 3800, damping: 1.0 }),
  defaultEffects: Object.freeze({ stiffness: 1600, damping: 1.0 }),
  slowEffects: Object.freeze({ stiffness: 800, damping: 1.0 }),
});

function validateSpringParams(stiffness, damping) {
  if (!Number.isFinite(stiffness) || stiffness <= 0) {
    throw new RangeError(`[m3x/spring] stiffness must be a finite positive number, got ${stiffness}.`);
  }
  if (!Number.isFinite(damping) || damping < 0) {
    throw new RangeError(`[m3x/spring] damping must be a finite non-negative number, got ${damping}.`);
  }
}

/**
 * Solves y'' + 2*zeta*w0*y' + w0^2*y = 0 for y(0) = y0, y'(0) = v0 at time t >= 0.
 * Returns { offset: y(t), velocity: y'(t), omega0 }.
 */
function solveOscillator(tSeconds, stiffness, damping, y0, v0) {
  validateSpringParams(stiffness, damping);

  const omega0 = Math.sqrt(stiffness);
  if (!Number.isFinite(tSeconds) || tSeconds <= 0) {
    return { offset: y0, velocity: v0, omega0 };
  }

  const t = tSeconds;

  if (Math.abs(damping - 1) <= CRITICAL_EPSILON) {
    // Critically damped: zeta === 1
    const env = Math.exp(-omega0 * t);
    const B = v0 + omega0 * y0;
    const offset = (y0 + B * t) * env;
    const velocity = (v0 - omega0 * B * t) * env;
    return { offset, velocity, omega0 };
  }

  if (damping < 1) {
    // Underdamped: 0 <= zeta < 1
    const a = damping * omega0;
    const omegaD = omega0 * Math.sqrt(1 - damping * damping);
    const env = Math.exp(-a * t);
    const A = y0;
    const B = (v0 + a * y0) / omegaD;
    const angle = omegaD * t;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const offset = env * (A * cosA + B * sinA);
    const velocity = env * (v0 * cosA - (a * B + omegaD * A) * sinA);
    return { offset, velocity, omega0 };
  }

  // Overdamped: zeta > 1
  const gamma = omega0 * Math.sqrt(damping * damping - 1);
  const r1 = -damping * omega0 + gamma;
  const r2 = -damping * omega0 - gamma;
  const c1 = (v0 - r2 * y0) / (2 * gamma);
  const c2 = (r1 * y0 - v0) / (2 * gamma);
  const e1 = Math.exp(r1 * t);
  const e2 = Math.exp(r2 * t);
  const offset = c1 * e1 + c2 * e2;
  const velocity = c1 * r1 * e1 + c2 * r2 * e2;
  return { offset, velocity, omega0 };
}

/**
 * Exact closed-form analytical displacement for a normalized 0 -> 1 damped harmonic oscillator.
 * Supports underdamped (damping < 1), critically damped (damping === 1), and overdamped (damping > 1).
 *
 * @param {number} tSeconds - Elapsed time in seconds (>= 0).
 * @param {{ stiffness?: number, damping?: number, initialVelocity?: number }} [config]
 * @returns {number} Displacement starting at 0 (at t=0) and settling at 1.
 */
export function solveSpringDisplacement(tSeconds, config = {}) {
  const {
    stiffness = M3_SPRINGS.expressiveDefaultSpatial.stiffness,
    damping = M3_SPRINGS.expressiveDefaultSpatial.damping,
    initialVelocity = 0,
  } = config;

  if (!Number.isFinite(tSeconds) || tSeconds <= 0) {
    validateSpringParams(stiffness, damping);
    return 0;
  }

  const v0 = Number.isFinite(initialVelocity) ? initialVelocity : 0;
  const { offset } = solveOscillator(tSeconds, stiffness, damping, -1, v0);
  return 1 + offset;
}

/**
 * Animates a scalar value using exact closed-form spring physics on `requestAnimationFrame`.
 * Respects `prefers-reduced-motion: reduce` by settling immediately at `to`.
 *
 * @param {{
 *   from?: number,
 *   to?: number,
 *   velocity?: number,
 *   stiffness?: number,
 *   damping?: number,
 *   preset?: keyof typeof M3_SPRINGS,
 *   precision?: number,
 *   onUpdate?: (value: number) => void,
 *   onComplete?: () => void,
 * }} [options]
 * @returns {{ cancel: () => void }}
 */
export function animateSpring(options = {}) {
  const {
    from = 0,
    to = 1,
    velocity = 0,
    preset = 'expressiveDefaultSpatial',
    precision = 0.001,
    onUpdate,
    onComplete,
  } = options;

  const fallbackPreset = M3_SPRINGS[preset] ?? M3_SPRINGS.expressiveDefaultSpatial;
  const stiffness = options.stiffness ?? fallbackPreset.stiffness;
  const damping = options.damping ?? fallbackPreset.damping;
  validateSpringParams(stiffness, damping);

  const safePrecision = Number.isFinite(precision) && precision > 0 ? precision : 0.001;
  const initialVelocity = Number.isFinite(velocity) ? velocity : 0;
  const span = to - from;

  if (prefersReducedMotion() || (span === 0 && initialVelocity === 0) || typeof requestAnimationFrame !== 'function') {
    onUpdate?.(to);
    onComplete?.();
    return { cancel() {} };
  }

  const y0 = from - to;
  let cancelled = false;
  let rafId = 0;

  const startMs = typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

  function tick(now) {
    if (cancelled) return;

    const currentMs = typeof now === 'number'
      ? now
      : typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const tSeconds = Math.max(0, (currentMs - startMs) / 1000);

    const { offset, velocity: currentVel, omega0 } = solveOscillator(
      tSeconds,
      stiffness,
      damping,
      y0,
      initialVelocity,
    );

    const value = to + offset;
    const isSettled =
      tSeconds >= MAX_ANIMATION_SECONDS ||
      (tSeconds > 0 &&
        Math.abs(offset) <= safePrecision &&
        Math.abs(currentVel / omega0) <= safePrecision);

    if (isSettled) {
      cancelled = true;
      onUpdate?.(to);
      onComplete?.();
      return;
    }

    onUpdate?.(value);
    if (!cancelled) {
      rafId = requestAnimationFrame(tick);
    }
  }

  rafId = requestAnimationFrame(tick);

  return {
    cancel() {
      if (cancelled) return;
      cancelled = true;
      if (typeof cancelAnimationFrame === 'function' && rafId) {
        cancelAnimationFrame(rafId);
      }
    },
  };
}
