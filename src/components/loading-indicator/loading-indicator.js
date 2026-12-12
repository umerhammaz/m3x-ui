/**
 * M3X Loading Indicator Component (Material 3 Expressive)
 * Smoothly morphs SVG polygon geometries (soft-burst, cookie-9, pentagon,
 * pill, sunny, clover-4) with analytical spring physics and rhythmic rotation.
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
const TRIGGER_KEY = 'loading-indicator-trigger';
const POINT_COUNT = 60;
const CENTER = 24;
const MORPH_STEP_SECONDS = 0.65;
const MORPH_SPRING = { stiffness: 360, damping: 0.76 };

const SHAPE_NAMES = ['soft-burst', 'cookie-9', 'pentagon', 'pill', 'sunny', 'clover-4'];

function computeRadius(shapeName, theta) {
  switch (shapeName) {
    case 'soft-burst':
      return 15.6 + 2.9 * Math.cos(10 * theta);
    case 'cookie-9':
      return 14.0 + 4.4 * Math.pow(Math.abs(Math.cos(4.5 * theta)), 0.72);
    case 'pentagon':
      return 15.8 + 2.2 * Math.cos(5 * theta) + 0.35 * Math.cos(10 * theta);
    case 'pill': {
      const phi = theta - Math.PI / 4;
      const cx = Math.abs(Math.cos(phi)) / 18.2;
      const sy = Math.abs(Math.sin(phi)) / 11.0;
      return 1 / Math.pow(Math.pow(cx, 2.4) + Math.pow(sy, 2.4), 1 / 2.4);
    }
    case 'sunny':
      return 15.5 + 2.9 * Math.cos(12 * theta);
    case 'clover-4':
      return 12.6 + 5.8 * Math.pow(Math.abs(Math.cos(2 * theta)), 0.78);
    default:
      return 15.6 + 2.9 * Math.cos(10 * theta);
  }
}

function sampleShapeRadii(shapeName) {
  const radii = new Float64Array(POINT_COUNT);
  for (let i = 0; i < POINT_COUNT; i += 1) {
    const theta = (Math.PI * 2 * i) / POINT_COUNT;
    radii[i] = computeRadius(shapeName, theta);
  }
  return radii;
}

const SHAPE_RADII = Object.fromEntries(
  SHAPE_NAMES.map((name) => [name, sampleShapeRadii(name)]),
);

const UNIT_COS = new Float64Array(POINT_COUNT);
const UNIT_SIN = new Float64Array(POINT_COUNT);
for (let i = 0; i < POINT_COUNT; i += 1) {
  const theta = (Math.PI * 2 * i) / POINT_COUNT;
  UNIT_COS[i] = Math.cos(theta);
  UNIT_SIN[i] = Math.sin(theta);
}

const ptsX = new Float64Array(POINT_COUNT);
const ptsY = new Float64Array(POINT_COUNT);

function radiiToSmoothSvgPath(radiiA, radiiB, t) {
  const n = POINT_COUNT;
  for (let i = 0; i < n; i += 1) {
    const r = radiiA[i] + (radiiB[i] - radiiA[i]) * t;
    ptsX[i] = CENTER + r * UNIT_COS[i];
    ptsY[i] = CENTER + r * UNIT_SIN[i];
  }

  let d = `M ${ptsX[0].toFixed(2)} ${ptsY[0].toFixed(2)}`;
  for (let i = 0; i < n; i += 1) {
    const i0 = (i - 1 + n) % n;
    const i1 = i;
    const i2 = (i + 1) % n;
    const i3 = (i + 2) % n;

    const c1x = ptsX[i1] + (ptsX[i2] - ptsX[i0]) / 6;
    const c1y = ptsY[i1] + (ptsY[i2] - ptsY[i0]) / 6;
    const c2x = ptsX[i2] - (ptsX[i3] - ptsX[i1]) / 6;
    const c2y = ptsY[i2] - (ptsY[i3] - ptsY[i1]) / 6;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${ptsX[i2].toFixed(2)} ${ptsY[i2].toFixed(2)}`;
  }
  return `${d} Z`;
}

export const STATIC_SOFT_BURST_PATH = radiiToSmoothSvgPath(
  SHAPE_RADII['soft-burst'],
  SHAPE_RADII['soft-burst'],
  0,
);

/**
 * Enhances a `.m3-loading` element with spring-driven M3 Expressive polygon morphing.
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

  let paused = Boolean(options.paused ?? el.classList.contains('m3-loading--paused'));
  let fixedShape = options.shape && SHAPE_RADII[options.shape] ? options.shape : null;
  let rafId = 0;
  let startTimeMs = 0;
  let pausedElapsedSec = 0;

  function renderStatic(shapeName = fixedShape || 'soft-burst') {
    const radii = SHAPE_RADII[shapeName] ?? SHAPE_RADII['soft-burst'];
    if (pathEl) {
      pathEl.setAttribute('d', radiiToSmoothSvgPath(radii, radii, 0));
    }
    if (svg) {
      svg.style.transform = '';
    }
  }

  function stopLoop() {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    el.removeAttribute('data-m3-loading-active');
  }

  function frame(now) {
    if (!el.isConnected || paused || fixedShape || prefersReducedMotion()) {
      stopLoop();
      if (prefersReducedMotion() || fixedShape) {
        renderStatic(fixedShape || 'soft-burst');
      }
      return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      stopLoop();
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
      pathEl.setAttribute(
        'd',
        radiiToSmoothSvgPath(SHAPE_RADII[fromName], SHAPE_RADII[toName], springT),
      );
    }

    if (svg) {
      // Combine discrete spring-driven 60deg turn per beat with slow continuous spin
      const angleDeg = (beatIndex + springT) * 60 + elapsedSec * 28;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
    }

    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (paused || fixedShape || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stopLoop();
      renderStatic(fixedShape || 'soft-burst');
      return;
    }
    if (rafId) return;
    el.setAttribute('data-m3-loading-active', 'true');
    startTimeMs = 0;
    rafId = requestAnimationFrame(frame);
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
      } else if (!paused && !fixedShape && !prefersReducedMotion()) {
        startLoop();
      }
    });
  }

  scope.add(stopLoop);
  startLoop();

  const api = {
    el,
    pause,
    resume,
    isPaused: () => paused,
    setShape,
    setContained,
    destroy: () => {
      stopLoop();
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

/**
 * Initializes all `.m3-loading` elements and declarative demo triggers.
 * @param {ParentNode} [root=document]
 */
export function initLoadingIndicator(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const el of root.querySelectorAll('.m3-loading')) {
    instances.push(createLoadingIndicator(el));
  }

  for (const trigger of root.querySelectorAll('[data-m3-loading-target]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(trigger, 'click', () => {
      const selector = trigger.getAttribute('data-m3-loading-target');
      if (!selector) return;
      let targets = [];
      try {
        targets = Array.from(root.querySelectorAll(selector));
        if (targets.length === 0 && typeof document !== 'undefined') {
          targets = Array.from(document.querySelectorAll(selector));
        }
      } catch {
        return;
      }

      const action = trigger.getAttribute('data-m3-loading-action');
      const shape = trigger.getAttribute('data-m3-loading-shape');

      for (const target of targets) {
        const inst = getInstance(target, COMPONENT_NAME) || createLoadingIndicator(target);
        if (action === 'toggle-pause') {
          if (inst.isPaused()) {
            inst.resume();
            trigger.setAttribute('aria-pressed', 'false');
          } else {
            inst.pause();
            trigger.setAttribute('aria-pressed', 'true');
          }
        } else if (action === 'toggle-contained') {
          inst.setContained(!target.classList.contains('m3-loading--contained'));
        } else if (shape) {
          inst.setShape(shape === 'auto' ? null : shape);
        }
      }
    });
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initLoadingIndicator);
