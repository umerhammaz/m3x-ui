/**
 * M3X UI Spring Physics Engine
 * Exact closed-form analytical damped harmonic oscillator solver and
 * requestAnimationFrame driver aligned with Material 3 Expressive spring tokens.
 */

import { prefersReducedMotion } from './m3x.js';

const CRITICAL_EPSILON = 1e-6;
const MAX_ANIMATION_SECONDS = 10;
const MAX_FRAME_DT_SECONDS = 0.05;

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

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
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

  validateSpringParams(stiffness, damping);

  if (!Number.isFinite(tSeconds) || tSeconds <= 0) {
    return 0;
  }

  const omega0 = Math.sqrt(stiffness);
  const v0 = Number.isFinite(initialVelocity) ? initialVelocity : 0;
  const y0 = -1;

  if (Math.abs(damping - 1) <= CRITICAL_EPSILON) {
    const env = Math.exp(-omega0 * tSeconds);
    const B = v0 + omega0 * y0;
    return 1 + (y0 + B * tSeconds) * env;
  }

  if (damping < 1) {
    const a = damping * omega0;
    const omegaD = omega0 * Math.sqrt(1 - damping * damping);
    const env = Math.exp(-a * tSeconds);
    const B = (v0 + a * y0) / omegaD;
    const angle = omegaD * tSeconds;
    return 1 + env * (y0 * Math.cos(angle) + B * Math.sin(angle));
  }

  const gamma = omega0 * Math.sqrt(damping * damping - 1);
  const r1 = -damping * omega0 + gamma;
  const r2 = -damping * omega0 - gamma;
  const c1 = (v0 - r2 * y0) / (2 * gamma);
  const c2 = (r1 * y0 - v0) / (2 * gamma);
  return 1 + c1 * Math.exp(r1 * tSeconds) + c2 * Math.exp(r2 * tSeconds);
}

/**
 * Animates a scalar value using precomputed closed-form spring physics on `requestAnimationFrame`.
 * Frame-rate independent with clamped `dt` (50ms cap) so backgrounded tabs never cause
 * spring explosions or skipped motion, and zero heap allocations per frame.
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
    onUpdate,
    onComplete,
  } = options;

  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new RangeError(`[m3x/spring] from and to must be finite numbers, got from=${from}, to=${to}.`);
  }

  const fallbackPreset = M3_SPRINGS[preset] ?? M3_SPRINGS.expressiveDefaultSpatial;
  const stiffness = options.stiffness ?? fallbackPreset.stiffness;
  const damping = options.damping ?? fallbackPreset.damping;
  validateSpringParams(stiffness, damping);

  const span = to - from;
  const defaultPrecision = Math.max(0.001, Math.abs(span) * 0.001);
  const safePrecision =
    options.precision !== undefined && Number.isFinite(options.precision) && options.precision > 0
      ? options.precision
      : defaultPrecision;
  const v0 = Number.isFinite(velocity) ? velocity : 0;

  if (prefersReducedMotion() || (span === 0 && v0 === 0) || typeof requestAnimationFrame !== 'function') {
    onUpdate?.(to);
    onComplete?.();
    return { cancel() {} };
  }

  // Precompute analytical oscillator constants once outside the rAF loop (zero per-frame allocations).
  const y0 = from - to;
  const omega0 = Math.sqrt(stiffness);
  const invOmega0 = 1 / omega0;

  let regime = 0; // 0 = critical, -1 = underdamped, 1 = overdamped
  let a = 0;
  let omegaD = 0;
  let cB = 0;
  let velSinCoeff = 0;
  let r1 = 0;
  let r2 = 0;
  let c1 = 0;
  let c2 = 0;

  if (Math.abs(damping - 1) <= CRITICAL_EPSILON) {
    regime = 0;
    cB = v0 + omega0 * y0;
  } else if (damping < 1) {
    regime = -1;
    a = damping * omega0;
    omegaD = omega0 * Math.sqrt(1 - damping * damping);
    cB = (v0 + a * y0) / omegaD;
    velSinCoeff = a * cB + omegaD * y0;
  } else {
    regime = 1;
    const gamma = omega0 * Math.sqrt(damping * damping - 1);
    r1 = -damping * omega0 + gamma;
    r2 = -damping * omega0 - gamma;
    const invTwoGamma = 0.5 / gamma;
    c1 = (v0 - r2 * y0) * invTwoGamma;
    c2 = (r1 * y0 - v0) * invTwoGamma;
  }

  let finished = false;
  let userCancelled = false;
  let rafId = 0;
  let elapsed = 0;
  let lastMs = nowMs();

  function tick(now) {
    if (finished) return;
    rafId = 0;

    const currentMs = typeof now === 'number' && Number.isFinite(now) ? now : nowMs();
    const rawDt = (currentMs - lastMs) * 0.001;
    lastMs = currentMs;

    if (rawDt > 0) {
      elapsed += rawDt < MAX_FRAME_DT_SECONDS ? rawDt : MAX_FRAME_DT_SECONDS;
    }

    let offset = y0;
    let currentVel = v0;

    if (elapsed > 0) {
      if (regime === 0) {
        const env = Math.exp(-omega0 * elapsed);
        offset = (y0 + cB * elapsed) * env;
        currentVel = (v0 - omega0 * cB * elapsed) * env;
      } else if (regime === -1) {
        const env = Math.exp(-a * elapsed);
        const angle = omegaD * elapsed;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        offset = env * (y0 * cosA + cB * sinA);
        currentVel = env * (v0 * cosA - velSinCoeff * sinA);
      } else {
        const e1 = Math.exp(r1 * elapsed);
        const e2 = Math.exp(r2 * elapsed);
        offset = c1 * e1 + c2 * e2;
        currentVel = c1 * r1 * e1 + c2 * r2 * e2;
      }
    }

    const isSettled =
      elapsed >= MAX_ANIMATION_SECONDS ||
      (elapsed > 0 &&
        Math.abs(offset) <= safePrecision &&
        Math.abs(currentVel * invOmega0) <= safePrecision);

    if (isSettled) {
      finished = true;
      onUpdate?.(to);
      if (!userCancelled) {
        onComplete?.();
      }
      return;
    }

    onUpdate?.(to + offset);
    if (!finished) {
      rafId = requestAnimationFrame(tick);
    }
  }

  rafId = requestAnimationFrame(tick);

  return {
    cancel() {
      if (finished) return;
      finished = true;
      userCancelled = true;
      if (typeof cancelAnimationFrame === 'function' && rafId) {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
    },
  };
}
