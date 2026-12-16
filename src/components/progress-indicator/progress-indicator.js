/**
 * M3X Progress Indicator Component
 * Supports Linear & Circular, Determinate & Indeterminate, and M3 Expressive Wavy tracks
 * with 4px track/indicator gap, 4px end stop dot, seamless linear cubic-Bezier wave,
 * typed-array r="20" circular wavy animation, and declarative aria-valuenow sync.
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
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'progress-indicator';
const SELECTOR = '.m3-progress';
const SVG_NS = 'http://www.w3.org/2000/svg';
const CIRCLE_RADIUS = 20;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;
const GAP_CENTER_TO_CENTER = 8; // 4px visual gap + 2 * 2px round stroke-linecap radius

const MAX_CIRC_PTS = 40;
const CIRC_X = new Float64Array(MAX_CIRC_PTS);
const CIRC_Y = new Float64Array(MAX_CIRC_PTS);

let sharedWavePhase = 0;
let lastPhaseNow = 0;
let cachedLinearWaveTilePath = null;

function clampPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function buildLinearWavePath(periods = 3, wavelength = 40, midY = 6, amplitude = 3.2, startX = -40) {
  const half = wavelength / 2;
  const ctrlX = half * 0.4244;
  const ctrlAmp = amplitude * (4 / 3);
  const yUp = (midY - ctrlAmp).toFixed(2);
  const yDown = (midY + ctrlAmp).toFixed(2);
  const parts = [`M ${startX} ${midY}`];
  for (let i = 0; i < periods; i += 1) {
    const x0 = startX + i * wavelength;
    const xMid = x0 + half;
    const xEnd = x0 + wavelength;
    parts.push(
      `C ${(x0 + ctrlX).toFixed(2)} ${yUp}, ${(xMid - ctrlX).toFixed(2)} ${yUp}, ${xMid.toFixed(2)} ${midY}`,
      `C ${(xMid + ctrlX).toFixed(2)} ${yDown}, ${(xEnd - ctrlX).toFixed(2)} ${yDown}, ${xEnd.toFixed(2)} ${midY}`,
    );
  }
  return parts.join(' ');
}

function getLinearWaveTilePath() {
  if (!cachedLinearWaveTilePath) {
    cachedLinearWaveTilePath = buildLinearWavePath(3, 40, 6, 3.2, -40);
  }
  return cachedLinearWaveTilePath;
}

function ensureLinearWaveSvg(svgEl) {
  if (!svgEl || svgEl.dataset?.m3WavePrepared === 'true') return;
  const doc = svgEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElementNS !== 'function') return;

  const patId = uid('m3-wave-pat');
  const defs = doc.createElementNS(SVG_NS, 'defs');
  const pattern = doc.createElementNS(SVG_NS, 'pattern');
  pattern.setAttribute('id', patId);
  pattern.setAttribute('x', '0');
  pattern.setAttribute('y', '0');
  pattern.setAttribute('width', '40');
  pattern.setAttribute('height', '12');
  pattern.setAttribute('patternUnits', 'userSpaceOnUse');

  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'm3-progress__wave-path');
  path.setAttribute('d', getLinearWaveTilePath());
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'var(--m3-progress-color, currentColor)');
  path.setAttribute('stroke-width', 'var(--m3-progress-thickness, 4)');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  pattern.appendChild(path);
  defs.appendChild(pattern);

  const rect = doc.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '0');
  rect.setAttribute('y', '0');
  rect.setAttribute('width', '100%');
  rect.setAttribute('height', '12');
  rect.setAttribute('fill', `url(#${patId})`);
  rect.setAttribute('stroke', 'none');

  svgEl.removeAttribute('viewBox');
  svgEl.removeAttribute('width');
  svgEl.setAttribute('height', '12');
  svgEl.replaceChildren?.(defs, rect);

  if (svgEl.dataset) {
    svgEl.dataset.m3WavePrepared = 'true';
  }
}

function computeCircularAmplitude(ratio, indeterminate, baseAmp = 1.55) {
  if (indeterminate) return baseAmp;
  if (ratio <= 0.005 || ratio >= 0.995) return 0;
  const env = Math.min(1, ratio / 0.1, (1 - ratio) / 0.1);
  return baseAmp * env * env * (3 - 2 * env);
}

function buildCircularWavyPath({
  cx = 24,
  cy = 24,
  radius = CIRCLE_RADIUS,
  amplitude = 1.55,
  cycles = 9,
  ratio = 1,
  phase = 0,
  indeterminate = false,
} = {}) {
  const spanRatio = Math.max(0, Math.min(1, ratio));
  if (spanRatio <= 0.005) return '';

  const effAmp = computeCircularAmplitude(spanRatio, indeterminate, amplitude);
  const fullCircle = spanRatio >= 0.999;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + spanRatio * Math.PI * 2;
  const steps = Math.min(MAX_CIRC_PTS - 1, Math.max(12, Math.round(36 * spanRatio)));

  let count = 0;
  for (let i = 0; i <= steps; i += 1) {
    if (fullCircle && i === steps) continue;
    const t = i / steps;
    const theta = startAngle + t * (endAngle - startAngle);
    const wave = effAmp * Math.sin(cycles * theta - phase);
    const r = radius + wave;
    CIRC_X[count] = cx + r * Math.cos(theta);
    CIRC_Y[count] = cy + r * Math.sin(theta);
    count += 1;
  }

  if (count < 2) return '';

  let d = `M${CIRC_X[0].toFixed(1)} ${CIRC_Y[0].toFixed(1)}`;
  const segCount = fullCircle ? count : count - 1;

  for (let i = 0; i < segCount; i += 1) {
    const i0 = fullCircle ? (i - 1 + count) % count : Math.max(0, i - 1);
    const i2 = fullCircle ? (i + 1) % count : Math.min(count - 1, i + 1);
    const i3 = fullCircle ? (i + 2) % count : Math.min(count - 1, i + 2);

    const x1 = CIRC_X[i];
    const y1 = CIRC_Y[i];
    const x2 = CIRC_X[i2];
    const y2 = CIRC_Y[i2];

    const c1x = x1 + (x2 - CIRC_X[i0]) / 6;
    const c1y = y1 + (y2 - CIRC_Y[i0]) / 6;
    const c2x = x2 - (CIRC_X[i3] - x1) / 6;
    const c2y = y2 - (CIRC_Y[i3] - y1) / 6;

    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  return fullCircle ? `${d}Z` : d;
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
  let isVisible = !(typeof document !== 'undefined' && document.hidden);
  let stopWaveRaf = null;
  let lastWaveD = '';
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
    ensureLinearWaveSvg(linearWaveSvg);
  }

  const circularTrack = el.querySelector('.m3-progress__circle-track');
  const circularActive = el.querySelector('.m3-progress__circle-active');
  const circularWavy = el.querySelector('.m3-progress__circle-wavy');

  function applyCircularTrackGap(ratio) {
    if (!circularTrack) return;
    if (ratio <= 0) {
      circularTrack.style.strokeDasharray = `${CIRCLE_CIRCUMFERENCE.toFixed(2)} ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
      circularTrack.style.strokeDashoffset = '0';
    } else if (ratio >= 1) {
      circularTrack.style.strokeDasharray = `0 ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
      circularTrack.style.strokeDashoffset = '0';
    } else {
      const activeLen = ratio * CIRCLE_CIRCUMFERENCE;
      const trackStart = activeLen + GAP_CENTER_TO_CENTER;
      const trackLen = Math.max(0, CIRCLE_CIRCUMFERENCE - activeLen - GAP_CENTER_TO_CENTER * 2);
      circularTrack.style.strokeDasharray = `${trackLen.toFixed(2)} ${CIRCLE_CIRCUMFERENCE.toFixed(2)}`;
      circularTrack.style.strokeDashoffset = `${(-trackStart).toFixed(2)}`;
    }
  }

  function stopCircularWaveLoop() {
    stopWaveRaf?.();
    stopWaveRaf = null;
  }

  function updateCircularWave(phase = 0, nowMs = 0) {
    if (!circularWavy || !el.isConnected || !isVisible) {
      if (!el.isConnected) stopCircularWaveLoop();
      return;
    }
    if (!el.classList.contains('m3-progress--circular') || !isWavy) return;

    let ratio = currentValue / 100;
    if (isIndeterminate) {
      const breath = prefersReducedMotion()
        ? 0.85
        : 0.5 - 0.5 * Math.cos((nowMs / 1500) * Math.PI * 2);
      ratio = 0.16 + 0.58 * breath;
      applyCircularTrackGap(ratio);
    }

    const d = buildCircularWavyPath({
      ratio,
      phase,
      indeterminate: isIndeterminate,
    });
    if (d !== lastWaveD) {
      lastWaveD = d;
      if (d) circularWavy.setAttribute('d', d);
      else circularWavy.removeAttribute('d');
    }
  }

  function onWaveTick(nowMs, dtSec) {
    if (!isVisible || prefersReducedMotion()) {
      stopCircularWaveLoop();
      return;
    }
    if (nowMs !== lastPhaseNow) {
      lastPhaseNow = nowMs;
      sharedWavePhase = (sharedWavePhase + dtSec * 4.2) % (Math.PI * 2);
    }
    updateCircularWave(sharedWavePhase, nowMs);
  }

  function syncCircularWaveLoop() {
    const isCircular = el.classList.contains('m3-progress--circular');
    const needsLoop =
      isVisible &&
      isCircular &&
      isWavy &&
      (isIndeterminate || (currentValue > 0 && currentValue < 100)) &&
      !prefersReducedMotion();
    if (needsLoop) {
      stopWaveRaf ??= addRafTask(onWaveTick);
    } else {
      stopCircularWaveLoop();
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
      ensureLinearWaveSvg(linearWaveSvg);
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

    // Drain self-triggered attribute mutations before the microtask checkpoint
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
      if (isIndeterminate && !isWavy) {
        circularTrack.style.strokeDasharray = '';
        circularTrack.style.strokeDashoffset = '';
      } else if (!isIndeterminate) {
        applyCircularTrackGap(ratio);
      }
    }

    updateCircularWave(sharedWavePhase, typeof performance !== 'undefined' ? performance.now() : 0);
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

  scope.add(observeVisibility(el, (visible) => {
    if (visible === isVisible) return;
    isVisible = visible;
    if (visible) el.removeAttribute('data-m3-offscreen');
    else el.setAttribute('data-m3-offscreen', 'true');
    syncCircularWaveLoop();
  }));

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    scope.on(mq, 'change', syncCircularWaveLoop);
  }
  scope.add(stopCircularWaveLoop);
  render();

  const api = {
    el,
    setValue,
    getValue,
    setIndeterminate,
    setWavy,
    destroy: () => {
      runLinkedCleanups(el);
      stopCircularWaveLoop();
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

  const instances = queryElements(root, SELECTOR).map((node) => createProgressIndicator(node));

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
    if (getInstance(trigger, COMPONENT_NAME)) continue;
    const scope = createScope();
    const selector = trigger.getAttribute('data-m3-progress-target');
    const initialTargets = resolveProgressTargets(selector);

    if (trigger.tagName === 'INPUT') {
      scope.on(trigger, 'input', () => {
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

    const teardownTrigger = () => {
      scope.cleanup();
      deleteInstance(trigger, COMPONENT_NAME);
    };
    setInstance(trigger, COMPONENT_NAME, { destroy: teardownTrigger });
    if (initialTargets.length > 0) {
      let alive = initialTargets.length;
      for (const t of initialTargets) linkCleanup(t, () => { if (--alive <= 0) teardownTrigger(); });
    }
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initProgressIndicator, SELECTOR);
