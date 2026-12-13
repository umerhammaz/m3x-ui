import {
  createScope,
  deleteInstance,
  getInstance,
  isDisabledElement,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'ripple';
const EXPAND_DURATION_MS = 400;
const MIN_HOLD_MS = 180;
const FADE_DURATION_MS = 220;
const TOUCH_DELAY_MS = 75;
const TOUCH_SCROLL_SLOP_PX = 8;
const MAX_ACTIVE_WAVES = 4;

const rootDelegators = new WeakMap();
const delegatedHosts = new WeakSet();
const RIPPLE_SELECTOR = '[data-m3-ripple]:not([data-m3-ripple="false"])';

function isDisabledHost(element) {
  return element.dataset.m3Ripple === 'false' || isDisabledElement(element);
}

function createHostState(element, options = {}) {
  const activeWaves = new Set();
  const timers = new Set();
  const state = {
    element,
    activeWaves,
    timers,
    pressedWave: null,
    pressToken: 0,
    keyboardPressed: false,
    pendingTouch: null,
    releaseWindowListeners: null,
    destroyed: false,
  };

  if (options.color && element.style) {
    element.style.setProperty('--m3-ripple-color', String(options.color));
  }
  if (options.centered) {
    element.dataset.m3RippleCentered = 'true';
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
      if (!state.destroyed) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function detachWindowRelease() {
    if (state.releaseWindowListeners) {
      state.releaseWindowListeners();
      state.releaseWindowListeners = null;
    }
  }

  function cancelPendingTouch() {
    if (!state.pendingTouch) return;
    clearTimer(state.pendingTouch.timer);
    state.pendingTouch = null;
  }

  function removeWave(waveState) {
    if (!waveState || waveState.removed) return;
    waveState.removed = true;
    activeWaves.delete(waveState);
    if (state.pressedWave === waveState) state.pressedWave = null;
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
        [{ opacity: 1 }, { opacity: 0 }],
        {
          duration: FADE_DURATION_MS,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        },
      );
      waveState.fadeAnim = fadeAnim;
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
    if (state.destroyed || isDisabledHost(element) || prefersReducedMotion()) return null;

    if (activeWaves.size >= MAX_ACTIVE_WAVES) {
      const oldest = activeWaves.values().next().value;
      if (oldest) removeWave(oldest);
    }

    const doc = element.ownerDocument || document;
    const rect = element.getBoundingClientRect();
    const width = Math.max(rect.width, 1);
    const height = Math.max(rect.height, 1);

    const isCentered = forceCentered || element.dataset.m3RippleCentered === 'true' || clientX == null || clientY == null;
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

    waveState.holdTimer = scheduleTimer(markReadyToFade, MIN_HOLD_MS);

    if (typeof waveNode.animate === 'function') {
      const expandAnim = waveNode.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 0.72 },
          { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 1 },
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

  function releaseCurrent() {
    detachWindowRelease();
    if (state.pendingTouch) {
      const pending = state.pendingTouch;
      cancelPendingTouch();
      const quickWave = spawnWave(pending.clientX, pending.clientY, false);
      if (quickWave) releaseWave(quickWave);
      return;
    }
    if (!state.pressedWave) return;
    const wave = state.pressedWave;
    state.pressedWave = null;
    releaseWave(wave);
  }

  function cancelCurrent() {
    detachWindowRelease();
    cancelPendingTouch();
    if (!state.pressedWave) return;
    const wave = state.pressedWave;
    state.pressedWave = null;
    releaseWave(wave);
  }

  function bindWindowRelease(watchTouchMove) {
    const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!win) return;

    const onUp = () => releaseCurrent();
    const onCancel = () => cancelCurrent();
    const onMove = (moveEvt) => {
      if (!state.pendingTouch) return;
      if (Math.hypot(moveEvt.clientX - state.pendingTouch.startX, moveEvt.clientY - state.pendingTouch.startY) > TOUCH_SCROLL_SLOP_PX) {
        cancelCurrent();
      }
    };

    win.addEventListener('pointerup', onUp, { capture: true, passive: true });
    win.addEventListener('pointercancel', onCancel, { capture: true, passive: true });
    if (watchTouchMove) {
      win.addEventListener('pointermove', onMove, { capture: true, passive: true });
    }
    state.releaseWindowListeners = () => {
      win.removeEventListener('pointerup', onUp, { capture: true });
      win.removeEventListener('pointercancel', onCancel, { capture: true });
      if (watchTouchMove) {
        win.removeEventListener('pointermove', onMove, { capture: true });
      }
    };
  }

  state.onPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isDisabledHost(element) || prefersReducedMotion()) return;

    if (state.pressedWave) releaseWave(state.pressedWave);
    cancelPendingTouch();
    detachWindowRelease();

    if (event.pointerType === 'touch') {
      const pending = {
        clientX: event.clientX,
        clientY: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        timer: null,
      };
      pending.timer = scheduleTimer(() => {
        if (state.pendingTouch !== pending) return;
        state.pendingTouch = null;
        state.pressedWave = spawnWave(pending.clientX, pending.clientY, false);
      }, TOUCH_DELAY_MS);
      state.pendingTouch = pending;
      bindWindowRelease(true);
      return;
    }

    state.pressedWave = spawnWave(event.clientX, event.clientY, false);
    if (state.pressedWave) {
      bindWindowRelease(false);
    }
  };

  state.onKeyDown = (event) => {
    if (event.repeat || isDisabledHost(element) || prefersReducedMotion()) return;
    if (event.target !== element && !element.contains(event.target)) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    if (!state.keyboardPressed) {
      state.keyboardPressed = true;
      const token = ++state.pressToken;
      const wave = spawnWave(null, null, true);
      if (event.key === 'Enter' && wave) {
        state.pressedWave = wave;
        scheduleTimer(() => {
          if (state.pressToken !== token) return;
          state.keyboardPressed = false;
          if (state.pressedWave === wave) state.pressedWave = null;
          releaseWave(wave);
        }, 90);
      } else {
        state.pressedWave = wave;
      }
    }
  };

  state.onKeyUp = (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      state.pressToken += 1;
      state.keyboardPressed = false;
      releaseCurrent();
    }
  };

  state.onBlur = () => {
    state.pressToken += 1;
    state.keyboardPressed = false;
    cancelCurrent();
  };

  state.trigger = (clientX = null, clientY = null) => {
    const wave = spawnWave(clientX, clientY, clientX == null || clientY == null);
    if (wave) releaseWave(wave);
    return wave;
  };

  state.cleanup = () => {
    state.destroyed = true;
    state.pressToken += 1;
    state.keyboardPressed = false;
    detachWindowRelease();
    cancelPendingTouch();
    for (const id of Array.from(timers)) clearTimer(id);
    for (const wave of Array.from(activeWaves)) removeWave(wave);
    activeWaves.clear();
    state.pressedWave = null;
  };

  return state;
}

function attachDelegatedRoot(root) {
  let entry = rootDelegators.get(root);
  if (entry) return entry;

  const scope = createScope();
  const refs = new Set();

  function resolveRippleState(eventTarget) {
    const host = eventTarget?.closest?.(RIPPLE_SELECTOR);
    if (!host) return null;
    if (root.nodeType === 1 && !root.contains(host) && root !== host) return null;
    let inst = getInstance(host, COMPONENT_NAME);
    if (!inst) {
      delegatedHosts.add(host);
      inst = createRipple(host);
      delegatedHosts.delete(host);
    }
    return inst?._state || null;
  }

  scope.on(root, 'pointerdown', (event) => {
    resolveRippleState(event.target)?.onPointerDown(event);
  });

  scope.on(root, 'keydown', (event) => {
    resolveRippleState(event.target)?.onKeyDown(event);
  });

  scope.on(root, 'keyup', (event) => {
    const host = event.target?.closest?.(RIPPLE_SELECTOR);
    const inst = host ? getInstance(host, COMPONENT_NAME) : null;
    inst?._state?.onKeyUp(event);
  });

  scope.on(root, 'blur', (event) => {
    const host = event.target?.closest?.(RIPPLE_SELECTOR);
    const inst = host ? getInstance(host, COMPONENT_NAME) : null;
    inst?._state?.onBlur(event);
  }, { capture: true });

  entry = {
    scope,
    refs,
    release(el) {
      refs.delete(el);
      if (refs.size === 0) {
        scope.cleanup();
        rootDelegators.delete(root);
      }
    },
  };
  rootDelegators.set(root, entry);
  return entry;
}

/**
 * Attaches or configures an M3 Expressive radial press ripple on `element`.
 * Honors `prefers-reduced-motion: reduce`, O(1) root delegation when initialized via
 * `initRipple(root)`, touch scroll cancellation, and zero forced reflows.
 *
 * @param {HTMLElement} element
 * @param {{ centered?: boolean, color?: string }} [options]
 */
export function createRipple(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const state = createHostState(element, options);
  let directScope = null;
  let releaseRoot = null;

  if (!delegatedHosts.has(element)) {
    const rootEntry = rootDelegators.get(element.ownerDocument || document);
    if (rootEntry) {
      rootEntry.refs.add(element);
      releaseRoot = () => rootEntry.release(element);
    } else {
      directScope = createScope();
      directScope.on(element, 'pointerdown', state.onPointerDown);
      directScope.on(element, 'keydown', state.onKeyDown);
      directScope.on(element, 'keyup', state.onKeyUp);
      directScope.on(element, 'blur', state.onBlur);
    }
  }

  const instance = {
    element,
    _state: state,
    trigger: state.trigger,
    destroy() {
      state.cleanup();
      directScope?.cleanup();
      releaseRoot?.();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Auto-initializes all `[data-m3-ripple]` elements within `root` using O(1) root delegation.
 * @param {ParentNode} [root=document]
 */
export function initRipple(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const rootEntry = attachDelegatedRoot(root);
  const targets = [];
  if (root.nodeType === 1 && root.matches?.(RIPPLE_SELECTOR)) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll(RIPPLE_SELECTOR));

  return targets
    .map((node) => {
      const existing = getInstance(node, COMPONENT_NAME);
      if (existing) return existing;
      delegatedHosts.add(node);
      const inst = createRipple(node);
      delegatedHosts.delete(node);
      if (inst) {
        rootEntry.refs.add(node);
        const origDestroy = inst.destroy;
        inst.destroy = () => {
          origDestroy();
          rootEntry.release(node);
        };
      }
      return inst;
    })
    .filter(Boolean);
}

registerComponent(COMPONENT_NAME, initRipple, '[data-m3-ripple]');
