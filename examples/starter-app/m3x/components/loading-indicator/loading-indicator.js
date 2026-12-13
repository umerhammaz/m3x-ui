/**
 * M3X Loading Indicator Component (Material 3 Expressive)
 * Exact 7-shape M3 Expressive morphing polygon emblem:
 *   - soft-burst (10 lobes), cookie-9 (9 lobes), pentagon, pill, sunny (8 lobes), clover-4, oval
 *   - 60-point polar Catmull-Rom splines (symmetric with zero aliasing, lazy-cached LUT)
 *   - Zero `setAttribute('d')` writes during stationary hold between morphs
 *   - Preserves paused shape & rotation angle across offscreen/onscreen IntersectionObserver cycles
 *   - Single shared requestAnimationFrame loop + linked trigger cleanup scopes
 */

import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';
import { solveSpringDisplacement } from '../../core/spring.js';

const COMPONENT_NAME = 'loading-indicator';
const ROOT_SELECTOR = '.m3-loading';
const TRIGGER_SELECTOR = '[data-m3-loading-target]';
const SELECTOR = `${ROOT_SELECTOR}, ${TRIGGER_SELECTOR}`;
const POINT_COUNT = 60;
const CENTER = 24;
const MORPH_STEP_SECONDS = 0.65;
const MORPH_SPRING = { stiffness: 360, damping: 0.76 };
const LUT_STEPS = 40;

export const SHAPE_NAMES = ['soft-burst', 'cookie-9', 'pentagon', 'pill', 'sunny', 'clover-4', 'oval'];

const loadingTriggerCleanups = new WeakMap();

function linkTriggerToTargets(targets, cleanupFn) {
  let alive = targets.length;
  for (const target of targets) {
    let set = loadingTriggerCleanups.get(target);
    if (!set) {
      set = new Set();
      loadingTriggerCleanups.set(target, set);
    }
    set.add(() => {
      alive -= 1;
      if (alive <= 0) cleanupFn();
    });
  }
}

function computeRadius(shapeName, theta) {
  switch (shapeName) {
    case 'soft-burst':
      return 15.2 + 3.4 * Math.cos(10 * theta);
    case 'cookie-9':
      return 14.5 + 3.9 * Math.pow(Math.abs(Math.cos(4.5 * theta)), 0.58);
    case 'pentagon':
      return 15.8 + 2.2 * Math.cos(5 * theta) + 0.35 * Math.cos(10 * theta);
    case 'pill': {
      const phi = theta - Math.PI / 4;
      const cx = Math.abs(Math.cos(phi)) / 18.0;
      const sy = Math.abs(Math.sin(phi)) / 11.2;
      return 1 / Math.pow(Math.pow(cx, 2.4) + Math.pow(sy, 2.4), 1 / 2.4);
    }
    case 'sunny':
      return 15.3 + 3.1 * Math.cos(8 * theta);
    case 'clover-4':
      return 12.8 + 5.6 * Math.pow(Math.abs(Math.cos(2 * theta)), 0.78);
    case 'oval': {
      const a = 18.4;
      const b = 12.2;
      return (a * b) / Math.hypot(b * Math.cos(theta), a * Math.sin(theta));
    }
    default:
      return 15.2 + 3.4 * Math.cos(10 * theta);
  }
}

const UNIT_COS = new Float64Array(POINT_COUNT);
const UNIT_SIN = new Float64Array(POINT_COUNT);
for (let i = 0; i < POINT_COUNT; i += 1) {
  const theta = (Math.PI * 2 * i) / POINT_COUNT;
  UNIT_COS[i] = Math.cos(theta);
  UNIT_SIN[i] = Math.sin(theta);
}

const SHAPE_RADII = Object.fromEntries(
  SHAPE_NAMES.map((name) => {
    const radii = new Float64Array(POINT_COUNT);
    for (let i = 0; i < POINT_COUNT; i += 1) {
      radii[i] = computeRadius(name, (Math.PI * 2 * i) / POINT_COUNT);
    }
    return [name, radii];
  }),
);

const ptsX = new Float64Array(POINT_COUNT);
const ptsY = new Float64Array(POINT_COUNT);

function radiiToSmoothSvgPath(radiiA, radiiB, t) {
  const n = POINT_COUNT;
  for (let i = 0; i < n; i += 1) {
    const r = radiiA[i] + (radiiB[i] - radiiA[i]) * t;
    ptsX[i] = CENTER + r * UNIT_COS[i];
    ptsY[i] = CENTER + r * UNIT_SIN[i];
  }

  let d = `M${ptsX[0].toFixed(1)} ${ptsY[0].toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const i0 = (i - 1 + n) % n;
    const i1 = i;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;

    const c1x = ptsX[i1] + (ptsX[i2] - ptsX[i0]) / 6;
    const c1y = ptsY[i1] + (ptsY[i2] - ptsY[i0]) / 6;
    const c2x = ptsX[i2] - (ptsX[i3] - ptsX[i1]) / 6;
    const c2y = ptsY[i2] - (ptsY[i3] - ptsY[i1]) / 6;

    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${ptsX[i2].toFixed(1)} ${ptsY[i2].toFixed(1)}`;
  }
  return `${d}Z`;
}

// Lazy-populated morph cache: key `${fromName}:${toName}:${bucket}` -> path string
const morphPathCache = new Map();

function getStaticShapePath(shapeName) {
  const key = `${shapeName}:static`;
  let cached = morphPathCache.get(key);
  if (!cached) {
    const radii = SHAPE_RADII[shapeName] ?? SHAPE_RADII['soft-burst'];
    cached = radiiToSmoothSvgPath(radii, radii, 0);
    morphPathCache.set(key, cached);
  }
  return cached;
}

function getCachedMorphPath(fromName, toName, springT) {
  if (springT >= 0.996 && springT <= 1.004) {
    return getStaticShapePath(toName);
  }
  if (springT <= 0.004) {
    return getStaticShapePath(fromName);
  }
  const bucket = Math.round(springT * LUT_STEPS);
  const key = `${fromName}:${toName}:${bucket}`;
  let cached = morphPathCache.get(key);
  if (!cached) {
    cached = radiiToSmoothSvgPath(
      SHAPE_RADII[fromName],
      SHAPE_RADII[toName],
      bucket / LUT_STEPS,
    );
    morphPathCache.set(key, cached);
  }
  return cached;
}

export const STATIC_SOFT_BURST_PATH = getStaticShapePath('soft-burst');

const activeRenderers = new Set();
let sharedRafId = 0;

function tickSharedLoop(now) {
  if (activeRenderers.size === 0 || prefersReducedMotion()) {
    sharedRafId = 0;
    return;
  }
  if (typeof document !== 'undefined' && document.hidden) {
    sharedRafId = 0;
    return;
  }

  for (const fn of Array.from(activeRenderers)) {
    fn(now);
  }

  if (activeRenderers.size > 0) {
    sharedRafId = requestAnimationFrame(tickSharedLoop);
  } else {
    sharedRafId = 0;
  }
}

function registerRenderer(fn) {
  activeRenderers.add(fn);
  if (
    !sharedRafId &&
    !prefersReducedMotion() &&
    typeof requestAnimationFrame === 'function' &&
    !(typeof document !== 'undefined' && document.hidden)
  ) {
    sharedRafId = requestAnimationFrame(tickSharedLoop);
  }
}

function unregisterRenderer(fn) {
  activeRenderers.delete(fn);
  if (activeRenderers.size === 0 && sharedRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(sharedRafId);
    sharedRafId = 0;
  }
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

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'progressbar');
  }
  if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) {
    el.setAttribute('aria-label', 'Loading');
  }

  const svg = el.querySelector('.m3-loading__svg');
  const pathEl = el.querySelector('.m3-loading__shape');
  el.setAttribute('data-m3-loading-managed', 'true');

  let paused = Boolean(options.paused ?? el.classList.contains('m3-loading--paused'));
  let fixedShape = options.shape && SHAPE_RADII[options.shape] ? options.shape : null;
  let isVisible = true;
  let startTimeMs = 0;
  let pausedElapsedSec = 0;
  let lastPathStr = pathEl?.getAttribute('d') || '';

  function renderStatic(shapeName = fixedShape || 'soft-burst') {
    const nextPath = getStaticShapePath(shapeName);
    if (pathEl && lastPathStr !== nextPath) {
      pathEl.setAttribute('d', nextPath);
      lastPathStr = nextPath;
    }
    if (svg) {
      svg.style.transform = '';
    }
  }

  function step(now) {
    if (!el.isConnected || paused || fixedShape || !isVisible || prefersReducedMotion()) {
      stopLoop();
      if (prefersReducedMotion() || fixedShape) {
        renderStatic(fixedShape || 'soft-burst');
      }
      return;
    }

    if (!startTimeMs) {
      startTimeMs = now - pausedElapsedSec * 1000;
    }

    const elapsedSec = Math.max(0, (now - startTimeMs) / 1000);
    pausedElapsedSec = elapsedSec;

    const totalBeats = elapsedSec / MORPH_STEP_SECONDS;
    const beatIndex = Math.floor(totalBeats);
    const localSec = (totalBeats - beatIndex) * MORPH_STEP_SECONDS;

    const fromName = SHAPE_NAMES[beatIndex % SHAPE_NAMES.length];
    const toName = SHAPE_NAMES[(beatIndex + 1) % SHAPE_NAMES.length];
    const springT = solveSpringDisplacement(localSec, MORPH_SPRING);

    if (pathEl) {
      const nextPath = getCachedMorphPath(fromName, toName, springT);
      if (nextPath !== lastPathStr) {
        pathEl.setAttribute('d', nextPath);
        lastPathStr = nextPath;
      }
    }

    if (svg) {
      const angleDeg = (beatIndex + springT) * 60 + elapsedSec * 28;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
    }
  }

  function stopLoop() {
    unregisterRenderer(step);
    el.removeAttribute('data-m3-loading-active');
  }

  function startLoop() {
    if (paused || fixedShape || !isVisible || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stopLoop();
      if (fixedShape || prefersReducedMotion() || (paused && !lastPathStr)) {
        renderStatic(fixedShape || 'soft-burst');
      }
      return;
    }
    el.setAttribute('data-m3-loading-active', 'true');
    startTimeMs = 0;
    registerRenderer(step);
  }

  function pause() {
    paused = true;
    el.classList.add('m3-loading--paused');
    stopLoop();
  }

  function resume() {
    paused = false;
    fixedShape = null;
    el.classList.remove('m3-loading--paused');
    startLoop();
  }

  function setShape(shapeName) {
    if (shapeName && SHAPE_RADII[shapeName]) {
      fixedShape = shapeName;
      stopLoop();
      renderStatic(shapeName);
    } else {
      fixedShape = null;
      startLoop();
    }
  }

  function setContained(contained) {
    el.classList.toggle('m3-loading--contained', Boolean(contained));
  }

  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (!latest) return;
        const nextVis = latest.isIntersecting;
        if (nextVis !== isVisible) {
          isVisible = nextVis;
          if (isVisible) startLoop();
          else stopLoop();
        }
      },
      { rootMargin: '60px' },
    );
    io.observe(el);
    scope.add(() => io.disconnect());
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof mq.addEventListener === 'function') {
      scope.on(mq, 'change', () => {
        if (prefersReducedMotion()) {
          stopLoop();
          renderStatic(fixedShape || 'soft-burst');
        } else {
          startLoop();
        }
      });
    }
  }

  if (typeof document !== 'undefined') {
    scope.on(document, 'visibilitychange', () => {
      if (document.hidden) {
        stopLoop();
      } else if (!paused && !fixedShape && isVisible && !prefersReducedMotion()) {
        startLoop();
      }
    });
  }

  scope.add(stopLoop);

  if (paused || fixedShape || prefersReducedMotion()) {
    renderStatic(fixedShape || 'soft-burst');
  } else {
    startLoop();
  }

  const api = {
    el,
    pause,
    resume,
    isPaused: () => paused,
    setShape,
    setContained,
    destroy: () => {
      const linked = loadingTriggerCleanups.get(el);
      if (linked) {
        for (const release of [...linked]) release();
        linked.clear();
      }
      stopLoop();
      el.removeAttribute('data-m3-loading-managed');
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

/**
 * Initializes all `.m3-loading` elements and declarative `[data-m3-loading-target]` controls.
 * @param {ParentNode} [root=document]
 */
export function initLoadingIndicator(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1 && root.matches?.(ROOT_SELECTOR)) {
    instances.push(createLoadingIndicator(root));
  }
  for (const el of root.querySelectorAll(ROOT_SELECTOR)) {
    instances.push(createLoadingIndicator(el));
  }

  function resolveTargets(selector) {
    if (!selector) return [];
    try {
      const scoped = root.querySelectorAll(selector);
      if (scoped.length > 0) return Array.from(scoped);
      if (typeof document !== 'undefined') return Array.from(document.querySelectorAll(selector));
    } catch {
      return [];
    }
    return [];
  }

  const triggers = [];
  if (root.nodeType === 1 && root.matches?.(TRIGGER_SELECTOR)) triggers.push(root);
  for (const t of root.querySelectorAll(TRIGGER_SELECTOR)) triggers.push(t);

  for (const trigger of triggers) {
    if (getInstance(trigger, COMPONENT_NAME)) continue;
    const scope = createScope();
    const selector = trigger.getAttribute('data-m3-loading-target');
    const initialTargets = resolveTargets(selector);

    scope.on(trigger, 'click', () => {
      const targets = resolveTargets(selector);
      if (targets.length === 0) return;

      const action = trigger.getAttribute('data-m3-loading-action');
      const shape = trigger.getAttribute('data-m3-loading-shape');

      if (action === 'toggle-pause') {
        const firstInst = getInstance(targets[0], COMPONENT_NAME) || createLoadingIndicator(targets[0]);
        const shouldPause = !firstInst.isPaused();
        for (const target of targets) {
          const inst = getInstance(target, COMPONENT_NAME) || createLoadingIndicator(target);
          if (shouldPause) inst.pause();
          else inst.resume();
        }
        if (trigger.hasAttribute('aria-pressed') && !getInstance(trigger, 'button')) {
          trigger.setAttribute('aria-pressed', String(shouldPause));
        }
        return;
      }

      for (const target of targets) {
        const inst = getInstance(target, COMPONENT_NAME) || createLoadingIndicator(target);
        if (action === 'toggle-contained') {
          inst.setContained(!target.classList.contains('m3-loading--contained'));
        } else if (shape !== null) {
          inst.setShape(shape === 'auto' ? null : shape);
        }
      }
    });

    const teardownTrigger = () => {
      scope.cleanup();
      deleteInstance(trigger, COMPONENT_NAME);
    };
    setInstance(trigger, COMPONENT_NAME, { destroy: teardownTrigger });
    if (initialTargets.length > 0) {
      linkTriggerToTargets(initialTargets, teardownTrigger);
    }
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initLoadingIndicator, SELECTOR);
