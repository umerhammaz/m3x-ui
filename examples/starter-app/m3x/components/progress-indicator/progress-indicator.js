/**
 * M3X Progress Indicator Component
 * Supports Linear & Circular, Determinate & Indeterminate, and M3 Expressive Wavy tracks
 * with 4px track/indicator gap, 4px end stop dot, declarative aria-valuenow sync,
 * and reduced-motion fallbacks.
 */

import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'progress-indicator';
const TRIGGER_KEY = 'progress-indicator-trigger';
const SVG_NS = 'http://www.w3.org/2000/svg';
const CIRCLE_RADIUS = 20;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;
const GAP_CENTER_TO_CENTER = 8; // 4px visual gap + 2 * 2px round stroke-linecap radius
const CIRCULAR_WAVE_INTERVAL_MS = 32; // ~31fps smooth ripple, 60-75% less CPU

const activeCircularWavyInstances = new Set();
let sharedWaveRaf = 0;
let sharedWavePhase = 0;
let lastWaveTimestamp = 0;
let lastWavePaintMs = 0;

function clampPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function buildLinearWavePath(periods = 42, wavelength = 40, midY = 6, amplitude = 3.2) {
  const half = wavelength / 2;
  const ctrlX = half * 0.4244;
  const ctrlAmp = amplitude * (4 / 3);
  const parts = [`M 0 ${midY}`];
  for (let i = 0; i < periods; i += 1) {
    const x0 = i * wavelength;
    const xMid = x0 + half;
    const xEnd = x0 + wavelength;
    const yUp = (midY - ctrlAmp).toFixed(2);
    const yDown = (midY + ctrlAmp).toFixed(2);
    parts.push(
      `C ${(x0 + ctrlX).toFixed(2)} ${yUp}, ${(xMid - ctrlX).toFixed(2)} ${yUp}, ${xMid.toFixed(2)} ${midY}`,
      `C ${(xMid + ctrlX).toFixed(2)} ${yDown}, ${(xEnd - ctrlX).toFixed(2)} ${yDown}, ${xEnd.toFixed(2)} ${midY}`,
    );
  }
  return parts.join(' ');
}

// Single 40px wavelength (2 cubic Bezier curves instead of 84!) for SVG <pattern>
const SINGLE_PERIOD_WAVE_PATH = buildLinearWavePath(1, 40, 6, 3.2);

function upgradeLinearWaveSvgToPattern(svgEl) {
  if (!svgEl || svgEl.dataset.m3WaveUpgraded === 'true') return;
  const doc = svgEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElementNS !== 'function') return;

  const patId = uid('m3-wave-pat');
  svgEl.removeAttribute('viewBox');
  svgEl.removeAttribute('width');
  svgEl.setAttribute('height', '12');

  const defs = doc.createElementNS(SVG_NS, 'defs');
  const pattern = doc.createElementNS(SVG_NS, 'pattern');
  pattern.setAttribute('id', patId);
  pattern.setAttribute('width', '40');
  pattern.setAttribute('height', '12');
  pattern.setAttribute('patternUnits', 'userSpaceOnUse');

  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', SINGLE_PERIOD_WAVE_PATH);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  pattern.appendChild(path);
  defs.appendChild(pattern);

  const rect = doc.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('width', '100%');
  rect.setAttribute('height', '12');
  rect.setAttribute('fill', `url(#${patId})`);
  rect.setAttribute('stroke', 'none');

  svgEl.replaceChildren(defs, rect);
  svgEl.dataset.m3WaveUpgraded = 'true';
}

function buildCircularWavyPath({
  cx = 24,
  cy = 24,
  radius = 18.9,
  amplitude = 1.55,
  cycles = 9,
  ratio = 1,
  phase = 0,
  indeterminate = false,
} = {}) {
  const spanRatio = indeterminate ? 0.72 : Math.max(0, Math.min(1, ratio));
  if (spanRatio <= 0.005) return '';

  const fullCircle = spanRatio >= 0.999;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + spanRatio * Math.PI * 2;
  const steps = Math.max(12, Math.round(48 * spanRatio));
  const points = [];

  for (let i = 0; i <= steps; i += 1) {
    if (fullCircle && i === steps) continue;
    const t = i / steps;
    const theta = startAngle + t * (endAngle - startAngle);
    const wave = amplitude * Math.sin(cycles * theta - phase);
    const r = radius + wave;
    points.push({
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
    });
  }

  if (points.length < 2) return '';

  const n = points.length;
  let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  const segCount = fullCircle ? n : n - 1;

  for (let i = 0; i < segCount; i += 1) {
    const p0 = points[fullCircle ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[fullCircle ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const p3 = points[fullCircle ? (i + 2) % n : Math.min(n - 1, i + 2)];

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return fullCircle ? `${d}Z` : d;
}

function tickCircularWaves(now) {
  if (activeCircularWavyInstances.size === 0 || prefersReducedMotion()) {
    sharedWaveRaf = 0;
    lastWaveTimestamp = 0;
    lastWavePaintMs = 0;
    return;
  }

  if (typeof document !== 'undefined' && document.hidden) {
    sharedWaveRaf = 0;
    lastWaveTimestamp = 0;
    return;
  }

  if (lastWaveTimestamp > 0) {
    const dt = Math.min(0.05, (now - lastWaveTimestamp) / 1000);
    sharedWavePhase = (sharedWavePhase + dt * 4.2) % (Math.PI * 2);
  }
  lastWaveTimestamp = now;

  if (now - lastWavePaintMs >= CIRCULAR_WAVE_INTERVAL_MS) {
    lastWavePaintMs = now;
    for (const updater of Array.from(activeCircularWavyInstances)) {
      updater(sharedWavePhase);
    }
  }

  if (activeCircularWavyInstances.size > 0) {
    sharedWaveRaf = requestAnimationFrame(tickCircularWaves);
  } else {
    sharedWaveRaf = 0;
  }
}

function registerCircularWaveLoop(updater) {
  activeCircularWavyInstances.add(updater);
  if (!sharedWaveRaf && !prefersReducedMotion() && typeof requestAnimationFrame === 'function') {
    lastWaveTimestamp = 0;
    sharedWaveRaf = requestAnimationFrame(tickCircularWaves);
  }
}

function unregisterCircularWaveLoop(updater) {
  activeCircularWavyInstances.delete(updater);
  if (activeCircularWavyInstances.size === 0 && sharedWaveRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(sharedWaveRaf);
    sharedWaveRaf = 0;
    lastWaveTimestamp = 0;
  }
}

/**
 * Enhances a `.m3-progress` element with determinate/indeterminate state control,
 * expressive wavy SVG path updates, and declarative `aria-valuenow` observation.
 *
 * @param {HTMLElement} el
 * @param {{ value?: number, max?: number, indeterminate?: boolean, wavy?: boolean }} [options]
 */
export function createProgressIndicator(el, options = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/progress-indicator] createProgressIndicator requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  let currentMax = Number(options.max ?? el.getAttribute('aria-valuemax')) || 100;
  let currentValue = clampPercent(
    options.value ??
      (el.hasAttribute('aria-valuenow')
        ? (Number(el.getAttribute('aria-valuenow')) / currentMax) * 100
        : 0),
  );
  let isIndeterminate = Boolean(
    options.indeterminate ??
      (el.classList.contains('m3-progress--indeterminate') || !el.hasAttribute('aria-valuenow')),
  );
  let isWavy = Boolean(options.wavy ?? el.classList.contains('m3-progress--wavy'));
  let isVisible = true;
  let mo = null;

  if (el.getAttribute('role') !== 'progressbar') {
    el.setAttribute('role', 'progressbar');
  }
  if (!el.hasAttribute('aria-valuemin')) {
    el.setAttribute('aria-valuemin', '0');
  }
  if (!el.hasAttribute('aria-valuemax')) {
    el.setAttribute('aria-valuemax', String(currentMax));
  }

  const linearWaveSvg = el.querySelector('.m3-progress__wave-svg');
  if (linearWaveSvg && isWavy) {
    upgradeLinearWaveSvgToPattern(linearWaveSvg);
  }

  const circularTrack = el.querySelector('.m3-progress__circle-track');
  const circularActive = el.querySelector('.m3-progress__circle-active');
  const circularWavy = el.querySelector('.m3-progress__circle-wavy');

  function updateCircularWave(phase = 0) {
    if (!circularWavy || !el.isConnected || !isVisible) {
      if (!el.isConnected) unregisterCircularWaveLoop(updateCircularWave);
      return;
    }
    const isCircular = el.classList.contains('m3-progress--circular');
    if (!isCircular || !isWavy) return;
    const ratio = isIndeterminate ? 0.72 : currentValue / 100;
    const d = buildCircularWavyPath({
      ratio,
      phase,
      indeterminate: isIndeterminate,
    });
    if (d) {
      circularWavy.setAttribute('d', d);
    } else {
      circularWavy.removeAttribute('d');
    }
  }

  function syncCircularWaveLoop() {
    const isCircular = el.classList.contains('m3-progress--circular');
    const needsLoop =
      isVisible && isCircular && isWavy && !isIndeterminate && currentValue > 0 && !prefersReducedMotion();
    if (needsLoop) {
      registerCircularWaveLoop(updateCircularWave);
    } else {
      unregisterCircularWaveLoop(updateCircularWave);
    }
  }

  function toggleClassIfNeeded(cls, force) {
    if (el.classList.contains(cls) !== force) {
      el.classList.toggle(cls, force);
    }
  }

  function render() {
    toggleClassIfNeeded('m3-progress--indeterminate', isIndeterminate);
    toggleClassIfNeeded('m3-progress--wavy', isWavy);
    toggleClassIfNeeded('m3-progress--zero', !isIndeterminate && currentValue <= 0);
    toggleClassIfNeeded('m3-progress--complete', !isIndeterminate && currentValue >= 100);
    el.style.setProperty('--_m3-progress-pct', String(currentValue));
    el.style.setProperty('--_m3-progress-ratio', (currentValue / 100).toFixed(4));

    if (linearWaveSvg && isWavy) {
      upgradeLinearWaveSvgToPattern(linearWaveSvg);
    }

    if (isIndeterminate) {
      if (el.hasAttribute('aria-valuenow')) {
        el.removeAttribute('aria-valuenow');
      }
    } else {
      const nextValStr = String(Math.round((currentValue / 100) * currentMax));
      if (el.getAttribute('aria-valuenow') !== nextValStr) {
        el.setAttribute('aria-valuenow', nextValStr);
      }
    }

    // Drain any self-triggered attribute mutations before the microtask checkpoint
    if (mo && typeof mo.takeRecords === 'function') {
      mo.takeRecords();
    }

    const ratio = currentValue / 100;
    const activeLen = ratio * CIRCLE_CIRCUMFERENCE;

    if (circularActive) {
      if (isIndeterminate) {
        circularActive.style.strokeDasharray = '';
        circularActive.style.strokeDashoffset = '';
      } else {
        circularActive.style.strokeDasharray = `${activeLen.toFixed(2)} ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
        circularActive.style.strokeDashoffset = '0';
      }
    }

    if (circularTrack) {
      if (isIndeterminate || ratio <= 0) {
        circularTrack.style.strokeDasharray = isIndeterminate ? '' : `${CIRCLE_CIRCUMFERENCE.toFixed(2)} ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
        circularTrack.style.strokeDashoffset = '0';
      } else if (ratio >= 1) {
        circularTrack.style.strokeDasharray = `0 ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
        circularTrack.style.strokeDashoffset = '0';
      } else {
        const trackStart = activeLen + GAP_CENTER_TO_CENTER;
        const trackLen = Math.max(0, CIRCLE_CIRCUMFERENCE - activeLen - GAP_CENTER_TO_CENTER * 2);
        circularTrack.style.strokeDasharray = `${trackLen.toFixed(2)} ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
        circularTrack.style.strokeDashoffset = `${(-trackStart).toFixed(2)}`;
      }
    }

    updateCircularWave(sharedWavePhase);
    syncCircularWaveLoop();
  }

  function setValue(nextVal) {
    const num = Number(nextVal);
    if (!Number.isFinite(num)) return currentValue;
    isIndeterminate = false;
    currentValue = clampPercent((num / currentMax) * 100);
    render();
    return currentValue;
  }

  function getValue() {
    return isIndeterminate ? null : Math.round((currentValue / 100) * currentMax);
  }

  function setIndeterminate(flag) {
    isIndeterminate = Boolean(flag);
    render();
  }

  function setWavy(flag) {
    isWavy = Boolean(flag);
    render();
  }

  // Observe declarative updates to aria-valuenow / aria-valuemax / class modifiers
  if (typeof MutationObserver === 'function') {
    mo = new MutationObserver((mutations) => {
      let shouldRender = false;
      for (const m of mutations) {
        if (m.attributeName === 'aria-valuemax') {
          const nextMax = Number(el.getAttribute('aria-valuemax')) || 100;
          if (nextMax !== currentMax) {
            currentMax = nextMax;
            shouldRender = true;
          }
        } else if (m.attributeName === 'aria-valuenow') {
          if (el.hasAttribute('aria-valuenow')) {
            const raw = Number(el.getAttribute('aria-valuenow'));
            if (Number.isFinite(raw)) {
              const nextPct = clampPercent((raw / currentMax) * 100);
              if (isIndeterminate || Math.abs(nextPct - currentValue) > 1e-6) {
                isIndeterminate = false;
                currentValue = nextPct;
                shouldRender = true;
              }
            }
          } else if (!isIndeterminate) {
            isIndeterminate = true;
            shouldRender = true;
          }
        } else if (m.attributeName === 'class') {
          const nextIndet = el.classList.contains('m3-progress--indeterminate');
          const nextWavy = el.classList.contains('m3-progress--wavy');
          if (nextIndet !== isIndeterminate || nextWavy !== isWavy) {
            isIndeterminate = nextIndet;
            isWavy = nextWavy;
            shouldRender = true;
          }
        }
      }
      if (shouldRender) render();
    });
    mo.observe(el, { attributes: true, attributeFilter: ['aria-valuenow', 'aria-valuemax', 'class'] });
    scope.add(() => mo.disconnect());
  }

  // Pause CSS wave & JS circular wave loop when scrolled off-screen
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (!latest) return;
        const nextVis = latest.isIntersecting;
        if (nextVis !== isVisible) {
          isVisible = nextVis;
          if (isVisible) {
            el.removeAttribute('data-m3-offscreen');
          } else {
            el.setAttribute('data-m3-offscreen', 'true');
          }
          syncCircularWaveLoop();
        }
      },
      { rootMargin: '60px' },
    );
    io.observe(el);
    scope.add(() => io.disconnect());
  }

  if (typeof document !== 'undefined') {
    scope.on(document, 'visibilitychange', () => {
      if (!document.hidden) syncCircularWaveLoop();
    });
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => syncCircularWaveLoop();
    if (typeof mq.addEventListener === 'function') {
      scope.on(mq, 'change', onMotionChange);
    }
  }

  scope.add(() => unregisterCircularWaveLoop(updateCircularWave));
  render();

  const api = {
    el,
    setValue,
    getValue,
    setIndeterminate,
    setWavy,
    destroy: () => {
      unregisterCircularWaveLoop(updateCircularWave);
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

/**
 * Initializes all `.m3-progress` elements and `[data-m3-progress-target]` declarative demo controls.
 * @param {ParentNode} [root=document]
 */
export function initProgressIndicator(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const el of root.querySelectorAll('.m3-progress')) {
    instances.push(createProgressIndicator(el));
  }

  function resolveProgressTargets(selector) {
    const targets = [];
    if (!selector) return targets;
    try {
      const scoped = root.querySelectorAll(selector);
      if (scoped.length > 0) {
        targets.push(...scoped);
      } else if (typeof document !== 'undefined') {
        targets.push(...document.querySelectorAll(selector));
      }
    } catch {
      return [];
    }
    return targets;
  }

  function syncLinkedControls(selector, value) {
    if (!selector || value === null || !Number.isFinite(value)) return;
    const rounded = Math.round(value);
    for (const ctrl of root.querySelectorAll('[data-m3-progress-target]')) {
      if (ctrl.tagName === 'INPUT' && ctrl.getAttribute('data-m3-progress-target') === selector) {
        if (String(ctrl.value) !== String(rounded)) {
          ctrl.value = String(rounded);
        }
      }
    }
    for (const out of root.querySelectorAll('[data-m3-progress-output]')) {
      if (out.getAttribute('data-m3-progress-output') === selector) {
        out.textContent = `${rounded}%`;
      }
    }
  }

  for (const trigger of root.querySelectorAll('[data-m3-progress-target]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const scope = createScope();

    if (trigger.tagName === 'INPUT') {
      scope.on(trigger, 'input', () => {
        const selector = trigger.getAttribute('data-m3-progress-target');
        const nextVal = Number(trigger.value);
        if (!Number.isFinite(nextVal)) return;
        for (const target of resolveProgressTargets(selector)) {
          const inst = getInstance(target, COMPONENT_NAME) || createProgressIndicator(target);
          inst.setValue(nextVal);
        }
        syncLinkedControls(selector, nextVal);
      });
    } else {
      scope.on(trigger, 'click', () => {
        const selector = trigger.getAttribute('data-m3-progress-target');
        const targets = resolveProgressTargets(selector);
        let lastVal = null;

        for (const target of targets) {
          const inst = getInstance(target, COMPONENT_NAME) || createProgressIndicator(target);
          if (trigger.hasAttribute('data-m3-progress-value')) {
            lastVal = inst.setValue(Number(trigger.getAttribute('data-m3-progress-value')));
          } else if (trigger.hasAttribute('data-m3-progress-delta')) {
            const base = inst.getValue() ?? 0;
            lastVal = inst.setValue(base + Number(trigger.getAttribute('data-m3-progress-delta')));
          }
          const toggleMode = trigger.getAttribute('data-m3-progress-toggle');
          if (toggleMode === 'wavy') {
            inst.setWavy(!target.classList.contains('m3-progress--wavy'));
          } else if (toggleMode === 'indeterminate') {
            inst.setIndeterminate(!target.classList.contains('m3-progress--indeterminate'));
          }
        }
        if (lastVal !== null) {
          syncLinkedControls(selector, lastVal);
        }
      });
    }
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initProgressIndicator);
