/**
 * M3X UI Spring Physics Engine
 * Exact closed-form analytical damped harmonic oscillator solver aligned with M3 Expressive tokens.
 */

import { prefersReducedMotion } from './m3x.js';

const CRITICAL_EPS = 1e-6;
const MAX_SECONDS = 10;
const MAX_DT = 0.05;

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

function validate(stiffness, damping) {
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

function buildSpringCoeffs(stiffness, damping, y0, v0) {
  const omega0 = Math.sqrt(stiffness);
  const invOmega0 = 1 / omega0;
  if (Math.abs(damping - 1) <= CRITICAL_EPS) {
    return { regime: 0, omega0, invOmega0, a: 0, omegaD: 0, cB: v0 + omega0 * y0, velSin: 0, r1: 0, r2: 0, c1: 0, c2: 0 };
  }
  if (damping < 1) {
    const a = damping * omega0;
    const omegaD = omega0 * Math.sqrt(1 - damping * damping);
    const cB = (v0 + a * y0) / omegaD;
    return { regime: -1, omega0, invOmega0, a, omegaD, cB, velSin: a * cB + omegaD * y0, r1: 0, r2: 0, c1: 0, c2: 0 };
  }
  const gamma = omega0 * Math.sqrt(damping * damping - 1);
  const r1 = -damping * omega0 + gamma;
  const r2 = -damping * omega0 - gamma;
  const k = 0.5 / gamma;
  return { regime: 1, omega0, invOmega0, a: 0, omegaD: 0, cB: 0, velSin: 0, r1, r2, c1: (v0 - r2 * y0) * k, c2: (r1 * y0 - v0) * k };
}

/**
 * Exact closed-form analytical displacement (0 -> 1) for a unit-mass damped harmonic oscillator.
 * @param {number} tSeconds
 * @param {{ stiffness?: number, damping?: number, initialVelocity?: number }} [config]
 * @returns {number}
 */
export function solveSpringDisplacement(tSeconds, config = {}) {
  const {
    stiffness = M3_SPRINGS.expressiveDefaultSpatial.stiffness,
    damping = M3_SPRINGS.expressiveDefaultSpatial.damping,
    initialVelocity = 0,
  } = config;
  validate(stiffness, damping);
  if (!Number.isFinite(tSeconds) || tSeconds <= 0) return 0;

  const v0 = Number.isFinite(initialVelocity) ? initialVelocity : 0;
  const c = buildSpringCoeffs(stiffness, damping, -1, v0);
  if (c.regime === 0) return 1 + (-1 + c.cB * tSeconds) * Math.exp(-c.omega0 * tSeconds);
  if (c.regime === -1) {
    const ang = c.omegaD * tSeconds;
    return 1 + Math.exp(-c.a * tSeconds) * (-Math.cos(ang) + c.cB * Math.sin(ang));
  }
  return 1 + c.c1 * Math.exp(c.r1 * tSeconds) + c.c2 * Math.exp(c.r2 * tSeconds);
}

/**
 * Animates a scalar value using precomputed closed-form spring physics on `requestAnimationFrame`.
 * Respects `prefers-reduced-motion: reduce` by settling immediately at `to`.
 * @param {{
 *   from?: number, to?: number, velocity?: number,
 *   stiffness?: number, damping?: number, preset?: keyof typeof M3_SPRINGS,
 *   precision?: number, onUpdate?: (value: number) => void, onComplete?: () => void,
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

  const fb = M3_SPRINGS[preset] ?? M3_SPRINGS.expressiveDefaultSpatial;
  const stiffness = options.stiffness ?? fb.stiffness;
  const damping = options.damping ?? fb.damping;
  validate(stiffness, damping);

  const span = to - from;
  const safePrecision =
    Number.isFinite(options.precision) && options.precision > 0
      ? options.precision
      : Math.max(0.001, Math.abs(span) * 0.001);
  const v0 = Number.isFinite(velocity) ? velocity : 0;

  if (prefersReducedMotion() || (span === 0 && v0 === 0) || typeof requestAnimationFrame !== 'function') {
    onUpdate?.(to);
    onComplete?.();
    return { cancel() {} };
  }

  const y0 = from - to;
  const { regime, omega0, invOmega0, a, omegaD, cB, velSin, r1, r2, c1, c2 } =
    buildSpringCoeffs(stiffness, damping, y0, v0);

  let finished = false;
  let cancelled = false;
  let rafId = 0;
  let elapsed = 0;
  let lastMs = nowMs();

  function tick(now) {
    if (finished) return;
    rafId = 0;
    const cur = typeof now === 'number' && Number.isFinite(now) ? now : nowMs();
    const dt = (cur - lastMs) * 0.001;
    lastMs = cur;
    if (dt > 0) elapsed += dt < MAX_DT ? dt : MAX_DT;

    let offset = y0;
    let vel = v0;
    if (elapsed > 0) {
      if (regime === 0) {
        const env = Math.exp(-omega0 * elapsed);
        offset = (y0 + cB * elapsed) * env;
        vel = (v0 - omega0 * cB * elapsed) * env;
      } else if (regime === -1) {
        const env = Math.exp(-a * elapsed);
        const ang = omegaD * elapsed;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        offset = env * (y0 * cosA + cB * sinA);
        vel = env * (v0 * cosA - velSin * sinA);
      } else {
        const e1 = Math.exp(r1 * elapsed);
        const e2 = Math.exp(r2 * elapsed);
        offset = c1 * e1 + c2 * e2;
        vel = c1 * r1 * e1 + c2 * r2 * e2;
      }
    }

    if (
      elapsed >= MAX_SECONDS ||
      (elapsed > 0 && Math.abs(offset) <= safePrecision && Math.abs(vel * invOmega0) <= safePrecision)
    ) {
      finished = true;
      onUpdate?.(to);
      if (!cancelled) onComplete?.();
      return;
    }

    onUpdate?.(to + offset);
    if (!finished) rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);
  return {
    cancel() {
      if (finished) return;
      finished = true;
      cancelled = true;
      if (typeof cancelAnimationFrame === 'function' && rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    },
  };
}

/** Bounded C^infinity hyperbolic asymptote rubber-band resistance curve. */
export function rubberBand(offset, limit, coeff = 0.55) {
  if (!Number.isFinite(offset) || !Number.isFinite(limit) || limit <= 0 || offset === 0) return 0;
  const c = Number.isFinite(coeff) && coeff > 0 ? coeff : 0.55;
  const a = Math.abs(offset);
  return Math.sign(offset) * ((c * a * limit) / (limit + c * a));
}
