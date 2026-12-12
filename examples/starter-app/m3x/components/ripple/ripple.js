import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'ripple';
const EXPAND_DURATION_MS = 280;
const MIN_HOLD_MS = 130;
const FADE_DURATION_MS = 180;
const MAX_ACTIVE_WAVES = 4;

function isDisabledHost(element) {
  if (
    element.hasAttribute('disabled') ||
    element.getAttribute('aria-disabled') === 'true' ||
    element.dataset.m3Ripple === 'false'
  ) {
    return true;
  }
  try {
    return typeof element.matches === 'function' && element.matches(':disabled');
  } catch {
    return false;
  }
}

function readWaveOpacity(element, waveNode) {
  const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (win && typeof win.getComputedStyle === 'function') {
    const raw = Number.parseFloat(win.getComputedStyle(waveNode).opacity);
    if (Number.isFinite(raw) && raw > 0) {
      return Math.min(1, raw);
    }
  }
  return 0.1;
}

/**
 * Attaches an M3 Expressive radial press ripple to `element`.
 * Honors `prefers-reduced-motion: reduce` by bypassing spatial waves cleanly.
 *
 * @param {HTMLElement} element
 * @param {{ centered?: boolean, color?: string }} [options]
 */
export function createRipple(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const activeWaves = new Set();
  const timers = new Set();
  let pressedWave = null;
  let keyboardPressed = false;
  let releaseWindowListeners = null;

  const centeredDefault =
    Boolean(options.centered) || element.dataset.m3RippleCentered === 'true';

  if (options.color && element.style) {
    element.style.setProperty('--m3-ripple-color', String(options.color));
  }

  function clearTimer(id) {
    if (timers.has(id)) {
      clearTimeout(id);
      timers.delete(id);
    }
  }

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!scope.aborted) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function detachWindowRelease() {
    if (releaseWindowListeners) {
      releaseWindowListeners();
      releaseWindowListeners = null;
    }
  }

  function removeWave(waveState) {
    if (!waveState || waveState.removed) return;
    waveState.removed = true;
    activeWaves.delete(waveState);
    if (pressedWave === waveState) pressedWave = null;
    if (waveState.holdTimer) clearTimer(waveState.holdTimer);
    if (waveState.safetyTimer) clearTimer(waveState.safetyTimer);
    try {
      waveState.expandAnim?.cancel?.();
      waveState.fadeAnim?.cancel?.();
    } catch {
      // Ignore canceled WAAPI promises
    }
    waveState.node.remove();
  }

  function startFadeOut(waveState) {
    if (!waveState || waveState.fading || waveState.removed) return;
    waveState.fading = true;

    const node = waveState.node;
    if (typeof node.animate === 'function') {
      const fadeAnim = node.animate(
        [{ opacity: waveState.opacity }, { opacity: 0 }],
        {
          duration: FADE_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        },
      );
      waveState.fadeAnim = fadeAnim;
      // Defensive timer guarantees zero orphaned DOM nodes if an animation is stalled or canceled.
      waveState.safetyTimer = scheduleTimer(() => removeWave(waveState), FADE_DURATION_MS + 120);
      if (fadeAnim.finished && typeof fadeAnim.finished.then === 'function') {
        fadeAnim.finished.then(() => removeWave(waveState), () => removeWave(waveState));
      }
    } else {
      node.style.transition = `opacity ${FADE_DURATION_MS}ms ease-out`;
      node.style.opacity = '0';
      waveState.safetyTimer = scheduleTimer(() => removeWave(waveState), FADE_DURATION_MS + 16);
    }
  }

  function releaseWave(waveState) {
    if (!waveState || waveState.removed) return;
    waveState.released = true;
    if (waveState.readyToFade) {
      startFadeOut(waveState);
    }
  }

  function spawnWave(clientX, clientY, forceCentered = false) {
    if (isDisabledHost(element) || prefersReducedMotion()) return null;

    // Bound concurrent waves so rapid spam-taps never bloat the DOM or compositor layers.
    if (activeWaves.size >= MAX_ACTIVE_WAVES) {
      const oldest = activeWaves.values().next().value;
      if (oldest) removeWave(oldest);
    }

    const doc = element.ownerDocument || document;
    const rect = element.getBoundingClientRect();
    const width = Math.max(rect.width, 1);
    const height = Math.max(rect.height, 1);

    const isCentered = forceCentered || centeredDefault || clientX == null || clientY == null;
    const x = isCentered ? width / 2 : clientX - rect.left;
    const y = isCentered ? height / 2 : clientY - rect.top;

    const maxDx = Math.max(x, width - x);
    const maxDy = Math.max(y, height - y);
    const radius = Math.max(12, Math.hypot(maxDx, maxDy));
    const diameter = radius * 2;

    const waveNode = doc.createElement('span');
    waveNode.className = 'm3-ripple__wave';
    waveNode.setAttribute('aria-hidden', 'true');
    waveNode.style.left = `${x}px`;
    waveNode.style.top = `${y}px`;
    waveNode.style.width = `${diameter}px`;
    waveNode.style.height = `${diameter}px`;

    element.appendChild(waveNode);

    const waveOpacity = readWaveOpacity(element, waveNode);
    const waveState = {
      node: waveNode,
      opacity: waveOpacity,
      readyToFade: false,
      released: false,
      fading: false,
      removed: false,
      expandAnim: null,
      fadeAnim: null,
      holdTimer: null,
      safetyTimer: null,
    };
    activeWaves.add(waveState);

    const markReadyToFade = () => {
      if (waveState.removed || waveState.readyToFade) return;
      waveState.readyToFade = true;
      if (waveState.released) {
        startFadeOut(waveState);
      }
    };

    // Allow crisp fade overlap after minimum visual hold on quick taps while keeping
    // full expansion intact for held presses.
    waveState.holdTimer = scheduleTimer(markReadyToFade, MIN_HOLD_MS);

    if (typeof waveNode.animate === 'function') {
      const expandAnim = waveNode.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.15)', opacity: waveOpacity },
          { transform: 'translate(-50%, -50%) scale(1.04)', opacity: waveOpacity },
        ],
        {
          duration: EXPAND_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        },
      );
      waveState.expandAnim = expandAnim;
      if (expandAnim.finished && typeof expandAnim.finished.then === 'function') {
        expandAnim.finished.then(markReadyToFade, () => {
          if (!waveState.fading) removeWave(waveState);
        });
      } else {
        scheduleTimer(markReadyToFade, EXPAND_DURATION_MS);
      }
    } else {
      waveNode.style.transform = 'translate(-50%, -50%) scale(1)';
      scheduleTimer(markReadyToFade, EXPAND_DURATION_MS);
    }

    return waveState;
  }

  function handlePointerRelease() {
    detachWindowRelease();
    if (!pressedWave) return;
    const wave = pressedWave;
    pressedWave = null;
    releaseWave(wave);
  }

  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pressedWave) releaseWave(pressedWave);
    detachWindowRelease();

    pressedWave = spawnWave(event.clientX, event.clientY, false);
    if (pressedWave) {
      const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
      if (win) {
        const offUp = scope.on(win, 'pointerup', handlePointerRelease, { capture: true });
        const offCancel = scope.on(win, 'pointercancel', handlePointerRelease, { capture: true });
        releaseWindowListeners = () => {
          offUp();
          offCancel();
        };
      }
    }
  }

  function handleKeyDown(event) {
    if (event.repeat || isDisabledHost(element)) return;
    if (event.target !== element && !element.contains(event.target)) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === 'Enter' || event.key === ' ') {
      if (!keyboardPressed) {
        keyboardPressed = true;
        const wave = spawnWave(null, null, true);
        if (event.key === 'Enter' && wave) {
          scheduleTimer(() => {
            keyboardPressed = false;
            releaseWave(wave);
          }, 90);
        } else {
          pressedWave = wave;
        }
      }
    }
  }

  function handleKeyUp(event) {
    if (event.key === ' ' || event.key === 'Enter') {
      keyboardPressed = false;
      handlePointerRelease();
    }
  }

  function handleBlur() {
    keyboardPressed = false;
    handlePointerRelease();
  }

  scope.on(element, 'pointerdown', handlePointerDown);
  scope.on(element, 'pointerup', handlePointerRelease);
  scope.on(element, 'pointercancel', handlePointerRelease);
  scope.on(element, 'pointerleave', handlePointerRelease);
  scope.on(element, 'keydown', handleKeyDown);
  scope.on(element, 'keyup', handleKeyUp);
  scope.on(element, 'blur', handleBlur);

  scope.add(() => {
    detachWindowRelease();
    keyboardPressed = false;
    for (const id of Array.from(timers)) clearTimer(id);
    for (const wave of Array.from(activeWaves)) removeWave(wave);
    activeWaves.clear();
    pressedWave = null;
  });

  const instance = {
    element,
    trigger(clientX = null, clientY = null) {
      const wave = spawnWave(clientX, clientY, clientX == null || clientY == null);
      if (wave) releaseWave(wave);
      return wave;
    },
    destroy() {
      scope.cleanup();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Auto-initializes all `[data-m3-ripple]` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initRipple(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const targets = [];
  if (root.nodeType === 1 && root.matches?.('[data-m3-ripple]')) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll('[data-m3-ripple]'));
  return targets.map((node) => createRipple(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initRipple);
