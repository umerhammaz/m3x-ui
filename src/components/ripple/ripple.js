import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'ripple';
const EXPAND_DURATION_MS = 380;
const FADE_DURATION_MS = 220;

function isDisabledHost(element) {
  return (
    element.hasAttribute('disabled') ||
    element.getAttribute('aria-disabled') === 'true' ||
    element.dataset.m3Ripple === 'false'
  );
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

  function removeWave(waveState) {
    if (!waveState || waveState.removed) return;
    waveState.removed = true;
    activeWaves.delete(waveState);
    if (pressedWave === waveState) pressedWave = null;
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
        [{ opacity: 'var(--m3-ripple-opacity, 0.14)' }, { opacity: 0 }],
        {
          duration: FADE_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        },
      );
      waveState.fadeAnim = fadeAnim;
      if (fadeAnim.finished && typeof fadeAnim.finished.then === 'function') {
        fadeAnim.finished.then(() => removeWave(waveState), () => removeWave(waveState));
      } else {
        scheduleTimer(() => removeWave(waveState), FADE_DURATION_MS + 16);
      }
    } else {
      node.style.transition = `opacity ${FADE_DURATION_MS}ms ease-out`;
      node.style.opacity = '0';
      scheduleTimer(() => removeWave(waveState), FADE_DURATION_MS + 16);
    }
  }

  function releaseWave(waveState) {
    if (!waveState || waveState.removed) return;
    waveState.released = true;
    if (waveState.expanded) {
      startFadeOut(waveState);
    }
  }

  function spawnWave(clientX, clientY, forceCentered = false) {
    if (isDisabledHost(element) || prefersReducedMotion()) return null;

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

    const waveState = {
      node: waveNode,
      expanded: false,
      released: false,
      fading: false,
      removed: false,
      expandAnim: null,
      fadeAnim: null,
    };
    activeWaves.add(waveState);

    const onExpandDone = () => {
      if (waveState.removed) return;
      waveState.expanded = true;
      if (waveState.released) {
        startFadeOut(waveState);
      }
    };

    if (typeof waveNode.animate === 'function') {
      const expandAnim = waveNode.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 'var(--m3-ripple-opacity, 0.14)' },
          { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 'var(--m3-ripple-opacity, 0.14)' },
        ],
        {
          duration: EXPAND_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        },
      );
      waveState.expandAnim = expandAnim;
      if (expandAnim.finished && typeof expandAnim.finished.then === 'function') {
        expandAnim.finished.then(onExpandDone, () => removeWave(waveState));
      } else {
        scheduleTimer(onExpandDone, EXPAND_DURATION_MS);
      }
    } else {
      waveNode.style.transform = 'translate(-50%, -50%) scale(1)';
      scheduleTimer(onExpandDone, EXPAND_DURATION_MS);
    }

    return waveState;
  }

  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pressedWave) releaseWave(pressedWave);
    pressedWave = spawnWave(event.clientX, event.clientY, false);
  }

  function handlePointerRelease() {
    if (!pressedWave) return;
    const wave = pressedWave;
    pressedWave = null;
    releaseWave(wave);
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
          scheduleTimer(() => releaseWave(wave), 90);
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

  scope.on(element, 'pointerdown', handlePointerDown);
  scope.on(element, 'pointerup', handlePointerRelease);
  scope.on(element, 'pointercancel', handlePointerRelease);
  scope.on(element, 'pointerleave', handlePointerRelease);
  scope.on(element, 'keydown', handleKeyDown);
  scope.on(element, 'keyup', handleKeyUp);
  scope.on(element, 'blur', handlePointerRelease);

  scope.add(() => {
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
