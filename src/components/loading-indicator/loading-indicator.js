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
const MORPH_SPRING_STANDARD = { stiffness: 700, damping: 0.9 };
const LUT_STEPS = 40;

export const SHAPE_NAMES = ['soft-burst', 'cookie-9', 'pentagon', 'pill', 'sunny', 'clover-4', 'oval'];

export const STATIC_SOFT_BURST_PATH = 'M42.6 24.0C42.6 24.6 41.7 25.3 40.8 25.8C39.9 26.2 38.1 26.5 37.2 26.8C36.3 27.1 35.4 27.2 35.2 27.6C35.1 28.1 35.8 28.7 36.3 29.5C36.9 30.3 38.2 31.5 38.6 32.4C39.1 33.4 39.4 34.5 39.0 34.9C38.7 35.4 37.6 35.5 36.6 35.3C35.6 35.2 34.0 34.3 33.0 34.0C32.1 33.7 31.3 33.3 30.9 33.5C30.6 33.8 30.8 34.7 30.8 35.7C30.7 36.7 31.0 38.4 30.9 39.4C30.7 40.4 30.3 41.5 29.7 41.7C29.2 41.9 28.2 41.2 27.5 40.5C26.8 39.8 26.0 38.2 25.4 37.4C24.8 36.6 24.5 35.8 24.0 35.8C23.5 35.8 23.2 36.6 22.6 37.4C22.0 38.2 21.2 39.8 20.5 40.5C19.8 41.2 18.8 41.9 18.3 41.7C17.7 41.5 17.3 40.4 17.1 39.4C17.0 38.4 17.3 36.7 17.3 35.7C17.2 34.7 17.4 33.8 17.1 33.5C16.7 33.3 15.9 33.7 15.0 34.0C14.0 34.3 12.4 35.2 11.4 35.3C10.4 35.5 9.3 35.4 9.0 34.9C8.6 34.5 8.9 33.4 9.4 32.4C9.8 31.5 11.1 30.3 11.7 29.5C12.2 28.7 12.9 28.1 12.8 27.6C12.6 27.2 11.7 27.1 10.8 26.8C9.9 26.5 8.1 26.2 7.2 25.8C6.3 25.3 5.4 24.6 5.4 24.0C5.4 23.4 6.3 22.7 7.2 22.2C8.1 21.8 9.9 21.5 10.8 21.2C11.7 20.9 12.6 20.8 12.8 20.4C12.9 19.9 12.2 19.3 11.7 18.5C11.1 17.7 9.8 16.5 9.4 15.6C8.9 14.6 8.6 13.5 9.0 13.1C9.3 12.6 10.4 12.5 11.4 12.7C12.4 12.8 14.0 13.7 15.0 14.0C15.9 14.3 16.7 14.7 17.1 14.5C17.4 14.2 17.2 13.3 17.3 12.3C17.3 11.3 17.0 9.6 17.1 8.6C17.3 7.6 17.7 6.5 18.3 6.3C18.8 6.1 19.8 6.8 20.5 7.5C21.2 8.2 22.0 9.8 22.6 10.6C23.2 11.4 23.5 12.2 24.0 12.2C24.5 12.2 24.8 11.4 25.4 10.6C26.0 9.8 26.8 8.2 27.5 7.5C28.2 6.8 29.2 6.1 29.7 6.3C30.3 6.5 30.7 7.6 30.9 8.6C31.0 9.6 30.7 11.3 30.7 12.3C30.8 13.3 30.6 14.2 30.9 14.5C31.3 14.7 32.1 14.3 33.0 14.0C34.0 13.7 35.6 12.8 36.6 12.7C37.6 12.5 38.7 12.6 39.0 13.1C39.4 13.5 39.1 14.6 38.6 15.6C38.2 16.5 36.9 17.7 36.3 18.5C35.8 19.3 35.1 19.9 35.2 20.4C35.4 20.8 36.3 20.9 37.2 21.2C38.1 21.5 39.9 21.8 40.8 22.2C41.7 22.7 42.6 23.4 42.6 24.0Z';

const loadingTriggerCleanups = new WeakMap();
const allLoadingInstances = new Set();
const loadingIoRecords = new WeakMap();
let sharedIo = null;
let sharedMotionMq = null;
let sharedListenersBound = false;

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

let UNIT_COS = null;
let UNIT_SIN = null;
let SHAPE_RADII = null;
let ptsX = null;
let ptsY = null;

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
      for (let i = 0; i < POINT_COUNT; i += 1) {
        radii[i] = computeRadius(name, (Math.PI * 2 * i) / POINT_COUNT);
      }
      return [name, radii];
    }),
  );
}

function verticesToSmoothSvgPath(vx, vy) {
  const n = POINT_COUNT;
  let d = `M${vx[0].toFixed(1)} ${vy[0].toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const i0 = (i - 1 + n) % n;
    const i1 = i;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;

    const c1x = vx[i1] + (vx[i2] - vx[i0]) / 6;
    const c1y = vy[i1] + (vy[i2] - vy[i0]) / 6;
    const c2x = vx[i2] - (vx[i3] - vx[i1]) / 6;
    const c2y = vy[i2] - (vy[i3] - vy[i1]) / 6;

    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${vx[i2].toFixed(1)} ${vy[i2].toFixed(1)}`;
  }
  return `${d}Z`;
}

// Lazy-populated static path & Float32 vertex LUT cache for smooth continuous interpolation
const staticPathCache = new Map();
const pairFrameCache = new Map();

function getStaticShapePath(shapeName) {
  if (shapeName === 'soft-burst') return STATIC_SOFT_BURST_PATH;
  ensureTables();
  const key = shapeName && SHAPE_RADII[shapeName] ? shapeName : 'soft-burst';
  let cached = staticPathCache.get(key);
  if (!cached) {
    const radii = SHAPE_RADII[key];
    for (let i = 0; i < POINT_COUNT; i += 1) {
      ptsX[i] = CENTER + radii[i] * UNIT_COS[i];
      ptsY[i] = CENTER + radii[i] * UNIT_SIN[i];
    }
    cached = verticesToSmoothSvgPath(ptsX, ptsY);
    staticPathCache.set(key, cached);
  }
  return cached;
}

function getLutFrame(fromName, toName, idx) {
  const pairKey = `${fromName}:${toName}`;
  let frames = pairFrameCache.get(pairKey);
  if (!frames) {
    frames = new Array(LUT_STEPS + 1);
    pairFrameCache.set(pairKey, frames);
  }
  let frame = frames[idx];
  if (!frame) {
    ensureTables();
    const radiiA = SHAPE_RADII[fromName] ?? SHAPE_RADII['soft-burst'];
    const radiiB = SHAPE_RADII[toName] ?? SHAPE_RADII['soft-burst'];
    const t = idx / LUT_STEPS;
    frame = new Float32Array(POINT_COUNT * 2);
    for (let i = 0; i < POINT_COUNT; i += 1) {
      const r = radiiA[i] + (radiiB[i] - radiiA[i]) * t;
      frame[i * 2] = CENTER + r * UNIT_COS[i];
      frame[i * 2 + 1] = CENTER + r * UNIT_SIN[i];
    }
    frames[idx] = frame;
  }
  return frame;
}

function getInterpolatedMorphPath(fromName, toName, springT) {
  if (springT >= 0.997 && springT <= 1.003) {
    return getStaticShapePath(toName);
  }
  if (springT >= -0.003 && springT <= 0.003) {
    return getStaticShapePath(fromName);
  }
  ensureTables();
  const u = springT * LUT_STEPS;
  const i0 = Math.max(0, Math.min(LUT_STEPS - 1, Math.floor(u)));
  const i1 = i0 + 1;
  const frac = u - i0;
  const f0 = getLutFrame(fromName, toName, i0);
  const f1 = getLutFrame(fromName, toName, i1);
  for (let i = 0; i < POINT_COUNT; i += 1) {
    const o = i * 2;
    ptsX[i] = f0[o] + (f1[o] - f0[o]) * frac;
    ptsY[i] = f0[o + 1] + (f1[o + 1] - f0[o + 1]) * frac;
  }
  return verticesToSmoothSvgPath(ptsX, ptsY);
}

const activeRenderers = new Set();
let sharedRafId = 0;

function handleSharedVisibilityChange() {
  if (typeof document !== 'undefined' && document.hidden) {
    if (sharedRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(sharedRafId);
      sharedRafId = 0;
    }
    for (const rec of allLoadingInstances) rec.onVisibility(false);
  } else {
    for (const rec of allLoadingInstances) rec.onVisibility(true);
  }
}

function handleSharedMotionChange() {
  const reduced = prefersReducedMotion();
  for (const rec of allLoadingInstances) rec.onMotionChange(reduced);
}

function bindSharedListeners() {
  if (sharedListenersBound) return;
  sharedListenersBound = true;
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleSharedVisibilityChange);
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    sharedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    sharedMotionMq?.addEventListener?.('change', handleSharedMotionChange);
  }
}

function unbindSharedListenersIfEmpty() {
  if (allLoadingInstances.size > 0) return;
  if (sharedIo) {
    sharedIo.disconnect();
    sharedIo = null;
  }
  if (sharedListenersBound) {
    sharedListenersBound = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleSharedVisibilityChange);
    }
    sharedMotionMq?.removeEventListener?.('change', handleSharedMotionChange);
    sharedMotionMq = null;
  }
}

function getSharedIo() {
  if (sharedIo) return sharedIo;
  if (typeof IntersectionObserver !== 'function') return null;
  sharedIo = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const rec = loadingIoRecords.get(entry.target);
        if (rec) rec.setVisible(entry.isIntersecting);
      }
    },
    { rootMargin: '60px' },
  );
  return sharedIo;
}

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
  if (!svg && !pathEl) {
    const noopApi = {
      el,
      pause() {},
      resume() {},
      isPaused: () => true,
      setShape() {},
      setContained(contained) {
        el.classList.toggle('m3-loading--contained', Boolean(contained));
      },
      destroy() {
        deleteInstance(el, COMPONENT_NAME);
      },
    };
    return setInstance(el, COMPONENT_NAME, noopApi);
  }

  ensureTables();
  el.setAttribute('data-m3-loading-managed', 'true');

  let paused = Boolean(options.paused ?? el.classList.contains('m3-loading--paused'));
  let fixedShape = options.shape && SHAPE_RADII[options.shape] ? options.shape : null;
  const hasIo = typeof IntersectionObserver === 'function';
  let isVisible = !hasIo;
  let beatIndex = 0;
  let morphStartMs = 0;
  let holdTimer = 0;
  let lastPathStr = pathEl?.getAttribute('d') || '';

  function clearHoldTimer() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
  }

  function isStandardMotion() {
    return el.closest?.('[data-m3-motion]')?.getAttribute('data-m3-motion') === 'standard';
  }

  function syncStaticAttr() {
    if (fixedShape) {
      el.setAttribute('data-m3-loading-static', 'true');
    } else {
      el.removeAttribute('data-m3-loading-static');
    }
  }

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

  function scheduleNextBeat(delayMs) {
    clearHoldTimer();
    if (paused || fixedShape || !isVisible || prefersReducedMotion() || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      if (!el.isConnected || paused || fixedShape || !isVisible || prefersReducedMotion()) {
        stopLoop();
        return;
      }
      beatIndex = (beatIndex + 1) % SHAPE_NAMES.length;
      morphStartMs = 0;
      el.setAttribute('data-m3-loading-active', 'true');
      registerRenderer(step);
    }, Math.max(16, delayMs));
  }

  function step(now) {
    if (!el.isConnected || paused || fixedShape || !isVisible || prefersReducedMotion()) {
      stopLoop();
      if (prefersReducedMotion() || fixedShape) {
        renderStatic(fixedShape || 'soft-burst');
      }
      return;
    }

    if (!morphStartMs) {
      morphStartMs = now;
    }

    const localSec = Math.max(0, (now - morphStartMs) / 1000);
    const standard = isStandardMotion();
    const springCfg = standard ? MORPH_SPRING_STANDARD : MORPH_SPRING;
    const minSettleSec = standard ? 0.2 : 0.36;
    const fromName = SHAPE_NAMES[beatIndex];
    const toName = SHAPE_NAMES[(beatIndex + 1) % SHAPE_NAMES.length];
    const springT = solveSpringDisplacement(localSec, springCfg);

    const settled = localSec >= MORPH_STEP_SECONDS || (localSec >= minSettleSec && Math.abs(springT - 1) < 0.003);
    if (settled) {
      unregisterRenderer(step);
      el.removeAttribute('data-m3-loading-active');
      if (pathEl) {
        const finalPath = getStaticShapePath(toName);
        if (finalPath !== lastPathStr) {
          pathEl.setAttribute('d', finalPath);
          lastPathStr = finalPath;
        }
      }
      const remainingMs = (MORPH_STEP_SECONDS - localSec) * 1000;
      if (remainingMs > 16) {
        scheduleNextBeat(remainingMs);
      } else {
        beatIndex = (beatIndex + 1) % SHAPE_NAMES.length;
        morphStartMs = now;
        el.setAttribute('data-m3-loading-active', 'true');
        registerRenderer(step);
      }
      return;
    }

    if (pathEl) {
      const nextPath = getInterpolatedMorphPath(fromName, toName, springT);
      if (nextPath !== lastPathStr) {
        pathEl.setAttribute('d', nextPath);
        lastPathStr = nextPath;
      }
    }
  }

  function stopLoop() {
    clearHoldTimer();
    unregisterRenderer(step);
    el.removeAttribute('data-m3-loading-active');
  }

  function startLoop() {
    syncStaticAttr();
    if (!pathEl || paused || fixedShape || !isVisible || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stopLoop();
      if (fixedShape || prefersReducedMotion() || (paused && !lastPathStr)) {
        renderStatic(fixedShape || 'soft-burst');
      }
      return;
    }
    clearHoldTimer();
    el.setAttribute('data-m3-loading-active', 'true');
    morphStartMs = 0;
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
      syncStaticAttr();
      stopLoop();
      renderStatic(shapeName);
    } else {
      fixedShape = null;
      syncStaticAttr();
      startLoop();
    }
  }

  function setContained(contained) {
    el.classList.toggle('m3-loading--contained', Boolean(contained));
  }

  const sharedRec = {
    setVisible(nextVis) {
      if (nextVis === isVisible) return;
      isVisible = nextVis;
      if (isVisible) {
        el.removeAttribute('data-m3-offscreen');
        startLoop();
      } else {
        el.setAttribute('data-m3-offscreen', 'true');
        stopLoop();
      }
    },
    onVisibility(visible) {
      if (!visible) {
        stopLoop();
      } else if (!paused && !fixedShape && isVisible && !prefersReducedMotion()) {
        startLoop();
      }
    },
    onMotionChange(reduced) {
      if (reduced) {
        stopLoop();
        renderStatic(fixedShape || 'soft-burst');
      } else {
        startLoop();
      }
    },
  };

  allLoadingInstances.add(sharedRec);
  bindSharedListeners();

  const io = getSharedIo();
  if (io) {
    el.setAttribute('data-m3-offscreen', 'true');
    loadingIoRecords.set(el, sharedRec);
    io.observe(el);
    scope.add(() => {
      io.unobserve(el);
      loadingIoRecords.delete(el);
    });
  }

  scope.add(() => {
    stopLoop();
    allLoadingInstances.delete(sharedRec);
    unbindSharedListenersIfEmpty();
  });

  syncStaticAttr();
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
