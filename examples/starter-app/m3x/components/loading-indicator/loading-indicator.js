/**
 * M3X Loading Indicator Component (Material 3 Expressive)
 * 7-shape morphing polygon emblem using 60-point polar Catmull-Rom splines,
 * lazy-memoized quantized path strings, shared IO/rAF scheduling, and linked trigger cleanup.
 */

import {
  addRafTask,
  createScope,
  deleteInstance,
  getInstance,
  linkCleanup,
  observeVisibility,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  setInstance,
} from '../../core/m3x.js';
import { solveSpringDisplacement } from '../../core/spring.js';

const COMPONENT_NAME = 'loading-indicator';
const ROOT_SELECTOR = '.m3-loading';
const TRIGGER_SELECTOR = '[data-m3-loading-target]';
const SELECTOR = `${ROOT_SELECTOR}, ${TRIGGER_SELECTOR}`;
const POINT_COUNT = 60;
const CENTER = 24;
const MORPH_STEP_SECONDS = 0.52;
const HOLD_MS = 80;
const QUANT_STEPS = 28;
const MORPH_SPRING = { stiffness: 360, damping: 0.76 };
const MORPH_SPRING_STANDARD = { stiffness: 700, damping: 0.9 };

export const SHAPE_NAMES = ['soft-burst', 'cookie-9', 'pentagon', 'pill', 'sunny', 'clover-4', 'oval'];

function computeRadius(shapeName, theta) {
  switch (shapeName) {
    case 'soft-burst': return 15.2 + 3.4 * Math.cos(10 * theta);
    case 'cookie-9': return 14.5 + 3.9 * Math.pow(Math.abs(Math.cos(4.5 * theta)), 0.58);
    case 'pentagon': return 15.8 + 2.2 * Math.cos(5 * theta) + 0.35 * Math.cos(10 * theta);
    case 'pill': {
      const phi = theta - Math.PI / 4;
      return 1 / Math.pow(Math.pow(Math.abs(Math.cos(phi)) / 18.0, 2.4) + Math.pow(Math.abs(Math.sin(phi)) / 11.2, 2.4), 1 / 2.4);
    }
    case 'sunny': return 15.3 + 3.1 * Math.cos(8 * theta);
    case 'clover-4': return 12.8 + 5.6 * Math.pow(Math.abs(Math.cos(2 * theta)), 0.78);
    case 'oval': return (18.4 * 12.2) / Math.hypot(12.2 * Math.cos(theta), 18.4 * Math.sin(theta));
    default: return 15.2 + 3.4 * Math.cos(10 * theta);
  }
}

let UNIT_COS = null;
let UNIT_SIN = null;
let SHAPE_RADII = null;
let ptsX = null;
let ptsY = null;
const staticPathCache = new Map();
const morphPathCache = new Map();

function ensureTables() {
  if (SHAPE_RADII) return;
  UNIT_COS = new Float32Array(POINT_COUNT);
  UNIT_SIN = new Float32Array(POINT_COUNT);
  ptsX = new Float32Array(POINT_COUNT);
  ptsY = new Float32Array(POINT_COUNT);
  for (let i = 0; i < POINT_COUNT; i += 1) {
    const theta = (Math.PI * 2 * i) / POINT_COUNT;
    UNIT_COS[i] = Math.cos(theta);
    UNIT_SIN[i] = Math.sin(theta);
  }
  SHAPE_RADII = Object.fromEntries(
    SHAPE_NAMES.map((name) => {
      const radii = new Float32Array(POINT_COUNT);
      for (let i = 0; i < POINT_COUNT; i += 1) radii[i] = computeRadius(name, (Math.PI * 2 * i) / POINT_COUNT);
      return [name, radii];
    }),
  );
}

function verticesToSmoothSvgPath(vx, vy) {
  const n = POINT_COUNT;
  let d = `M${vx[0].toFixed(1)} ${vy[0].toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const i0 = (i - 1 + n) % n;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;
    const c1x = vx[i] + (vx[i2] - vx[i0]) / 6;
    const c1y = vy[i] + (vy[i2] - vy[i0]) / 6;
    const c2x = vx[i2] - (vx[i3] - vx[i]) / 6;
    const c2y = vy[i2] - (vy[i3] - vy[i]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${vx[i2].toFixed(1)} ${vy[i2].toFixed(1)}`;
  }
  return `${d}Z`;
}

function getStaticShapePath(shapeName) {
  ensureTables();
  const key = shapeName && SHAPE_RADII[shapeName] ? shapeName : 'soft-burst';
  let cached = staticPathCache.get(key);
  if (!cached) {
    const radii = SHAPE_RADII[key];
    for (let i = 0; i < POINT_COUNT; i += 1) {
      ptsX[i] = CENTER + radii[i] * UNIT_COS[i];
      ptsY[i] = CENTER + radii[i] * UNIT_SIN[i];
    }
    staticPathCache.set(key, (cached = verticesToSmoothSvgPath(ptsX, ptsY)));
  }
  return cached;
}

export const STATIC_SOFT_BURST_PATH = getStaticShapePath('soft-burst');

function getInterpolatedMorphPath(fromName, toName, springT) {
  const stepIdx = Math.max(-8, Math.min(QUANT_STEPS + 8, Math.round(springT * QUANT_STEPS)));
  if (stepIdx === 0) return getStaticShapePath(fromName);
  if (stepIdx === QUANT_STEPS) return getStaticShapePath(toName);
  const pairKey = `${fromName}:${toName}`;
  let pair = morphPathCache.get(pairKey);
  if (!pair) morphPathCache.set(pairKey, (pair = new Map()));
  let cached = pair.get(stepIdx);
  if (!cached) {
    ensureTables();
    const a = SHAPE_RADII[fromName] ?? SHAPE_RADII['soft-burst'];
    const b = SHAPE_RADII[toName] ?? SHAPE_RADII['soft-burst'];
    const t = stepIdx / QUANT_STEPS;
    for (let i = 0; i < POINT_COUNT; i += 1) {
      const r = a[i] + (b[i] - a[i]) * t;
      ptsX[i] = CENTER + r * UNIT_COS[i];
      ptsY[i] = CENTER + r * UNIT_SIN[i];
    }
    pair.set(stepIdx, (cached = verticesToSmoothSvgPath(ptsX, ptsY)));
  }
  return cached;
}

/**
 * Enhances a `.m3-loading` element with spring-driven 7-shape M3 Expressive polygon morphing.
 * @param {HTMLElement} el
 * @param {{ shape?: string, paused?: boolean }} [options]
 */
export function createLoadingIndicator(el, options = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/loading-indicator] createLoadingIndicator requires a DOM Element.');
  }
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  if (!el.hasAttribute('role')) el.setAttribute('role', 'progressbar');
  if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) el.setAttribute('aria-label', 'Loading');

  const svg = el.querySelector('.m3-loading__svg');
  const pathEl = el.querySelector('.m3-loading__shape');
  if (!svg && !pathEl) {
    return setInstance(el, COMPONENT_NAME, {
      el,
      pause() {},
      resume() {},
      isPaused: () => true,
      setShape() {},
      setContained: (c) => el.classList.toggle('m3-loading--contained', Boolean(c)),
      destroy: () => deleteInstance(el, COMPONENT_NAME),
    });
  }

  ensureTables();
  el.setAttribute('data-m3-loading-managed', 'true');

  let paused = Boolean(options.paused ?? el.classList.contains('m3-loading--paused'));
  let fixedShape = options.shape && SHAPE_RADII[options.shape] ? options.shape : null;
  let isVisible = !(typeof document !== 'undefined' && document.hidden);
  let beatIndex = 0;
  let morphStartMs = 0;
  let holdTimer = 0;
  let stopRaf = null;
  let lastPathStr = pathEl?.getAttribute('d') || '';
  let stdMotion = el.closest?.('[data-m3-motion]')?.getAttribute('data-m3-motion') === 'standard';

  const clearHold = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; } };
  const refreshMotionScheme = () => { stdMotion = el.closest?.('[data-m3-motion]')?.getAttribute('data-m3-motion') === 'standard'; };
  const syncStatic = () => (fixedShape ? el.setAttribute('data-m3-loading-static', 'true') : el.removeAttribute('data-m3-loading-static'));
  const setPath = (d) => { if (pathEl && lastPathStr !== d) { pathEl.setAttribute('d', d); lastPathStr = d; } };
  const renderStatic = (name = fixedShape || 'soft-burst') => { setPath(getStaticShapePath(name)); if (svg) svg.style.transform = ''; };

  function stopLoop() {
    clearHold();
    stopRaf?.();
    stopRaf = null;
    el.removeAttribute('data-m3-loading-active');
  }

  function scheduleNextBeat(delayMs) {
    clearHold();
    if (paused || fixedShape || !isVisible || prefersReducedMotion()) return;
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      if (!el.isConnected || paused || fixedShape || !isVisible || prefersReducedMotion()) { stopLoop(); return; }
      beatIndex = (beatIndex + 1) % SHAPE_NAMES.length;
      morphStartMs = 0;
      el.setAttribute('data-m3-loading-active', 'true');
      stopRaf ??= addRafTask(step);
    }, Math.max(16, Math.min(HOLD_MS, delayMs)));
  }

  function step(now) {
    if (!el.isConnected || paused || fixedShape || !isVisible || prefersReducedMotion()) {
      stopLoop();
      if (prefersReducedMotion() || fixedShape) renderStatic(fixedShape || 'soft-burst');
      return;
    }
    if (!morphStartMs) morphStartMs = now;
    const localSec = Math.max(0, (now - morphStartMs) / 1000);
    const std = stdMotion;
    const fromName = SHAPE_NAMES[beatIndex];
    const toName = SHAPE_NAMES[(beatIndex + 1) % SHAPE_NAMES.length];
    const springT = solveSpringDisplacement(localSec, std ? MORPH_SPRING_STANDARD : MORPH_SPRING);

    if (localSec >= MORPH_STEP_SECONDS || (localSec >= (std ? 0.2 : 0.36) && Math.abs(springT - 1) < 0.005)) {
      stopRaf?.();
      stopRaf = null;
      el.removeAttribute('data-m3-loading-active');
      setPath(getStaticShapePath(toName));
      scheduleNextBeat(Math.min(HOLD_MS, (MORPH_STEP_SECONDS - localSec) * 1000));
      return;
    }
    setPath(getInterpolatedMorphPath(fromName, toName, springT));
  }

  function startLoop() {
    refreshMotionScheme();
    syncStatic();
    if (!pathEl || paused || fixedShape || !isVisible || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stopLoop();
      if (fixedShape || prefersReducedMotion() || (paused && !lastPathStr)) renderStatic(fixedShape || 'soft-burst');
      return;
    }
    clearHold();
    el.setAttribute('data-m3-loading-active', 'true');
    morphStartMs = 0;
    stopRaf ??= addRafTask(step);
  }

  scope.add(observeVisibility(el, (visible) => {
    if (visible === isVisible) return;
    isVisible = visible;
    if (visible) {
      el.removeAttribute('data-m3-offscreen');
      startLoop();
    } else {
      el.setAttribute('data-m3-offscreen', 'true');
      stopLoop();
    }
  }));

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    scope.on(mq, 'change', () => (mq.matches ? (stopLoop(), renderStatic()) : startLoop()));
  }
  scope.add(stopLoop);

  syncStatic();
  if (paused || fixedShape || prefersReducedMotion()) renderStatic(fixedShape || 'soft-burst');
  else startLoop();

  return setInstance(el, COMPONENT_NAME, {
    el,
    pause() { paused = true; el.classList.add('m3-loading--paused'); stopLoop(); },
    resume() { paused = false; fixedShape = null; el.classList.remove('m3-loading--paused'); startLoop(); },
    isPaused: () => paused,
    setShape(shapeName) {
      fixedShape = shapeName && SHAPE_RADII[shapeName] ? shapeName : null;
      syncStatic();
      if (fixedShape) { stopLoop(); renderStatic(fixedShape); } else startLoop();
    },
    setContained: (c) => el.classList.toggle('m3-loading--contained', Boolean(c)),
    destroy() {
      runLinkedCleanups(el);
      stopLoop();
      el.removeAttribute('data-m3-loading-managed');
      el.removeAttribute('data-m3-offscreen');
      el.removeAttribute('data-m3-loading-static');
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  });
}

/**
 * Initializes all `.m3-loading` elements and declarative `[data-m3-loading-target]` controls.
 * @param {ParentNode} [root=document]
 */
export function initLoadingIndicator(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = queryElements(root, ROOT_SELECTOR).map((node) => createLoadingIndicator(node));

  const resolveTargets = (selector) => {
    if (!selector) return [];
    try {
      const scoped = root.querySelectorAll(selector);
      return Array.from(scoped.length ? scoped : (typeof document !== 'undefined' ? document.querySelectorAll(selector) : []));
    } catch { return []; }
  };

  for (const trigger of queryElements(root, TRIGGER_SELECTOR)) {
    if (getInstance(trigger, COMPONENT_NAME)) continue;
    const scope = createScope();
    const selector = trigger.getAttribute('data-m3-loading-target');
    const initialTargets = resolveTargets(selector);

    scope.on(trigger, 'click', () => {
      const targets = resolveTargets(selector);
      if (!targets.length) return;
      const action = trigger.getAttribute('data-m3-loading-action');
      const shape = trigger.getAttribute('data-m3-loading-shape');
      if (action === 'toggle-pause') {
        const shouldPause = !(getInstance(targets[0], COMPONENT_NAME) || createLoadingIndicator(targets[0])).isPaused();
        for (const t of targets) {
          const inst = getInstance(t, COMPONENT_NAME) || createLoadingIndicator(t);
          shouldPause ? inst.pause() : inst.resume();
        }
        if (trigger.hasAttribute('aria-pressed') && !getInstance(trigger, 'button')) {
          trigger.setAttribute('aria-pressed', String(shouldPause));
        }
        return;
      }
      for (const t of targets) {
        const inst = getInstance(t, COMPONENT_NAME) || createLoadingIndicator(t);
        if (action === 'toggle-contained') inst.setContained(!t.classList.contains('m3-loading--contained'));
        else if (shape !== null) inst.setShape(shape === 'auto' ? null : shape);
      }
    });

    const teardown = () => { scope.cleanup(); deleteInstance(trigger, COMPONENT_NAME); };
    setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
    if (initialTargets.length) {
      let alive = initialTargets.length;
      for (const t of initialTargets) linkCleanup(t, () => { if (--alive <= 0) teardown(); });
    }
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initLoadingIndicator, SELECTOR);
