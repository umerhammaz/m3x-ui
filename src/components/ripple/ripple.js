import {
  createScope,
  deleteInstance,
  getInstance,
  isDisabledElement,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'ripple';
const RIPPLE_SELECTOR = '[data-m3-ripple]:not([data-m3-ripple="false"])';
const EXPAND_MS = 380;
const MIN_HOLD_MS = 160;
const FADE_MS = 200;
const TOUCH_DELAY_MS = 75;
const TOUCH_SLOP_PX = 8;
const MAX_WAVES = 4;

const rootDelegators = new WeakMap();
const delegatedHosts = new WeakSet();

const isDisabledHost = (el) => el.dataset.m3Ripple === 'false' || isDisabledElement(el);

function createHostState(element, options = {}) {
  const waves = new Set();
  const timers = new Set();
  let surface = null;
  let pressedWave = null;
  let pressToken = 0;
  let keyPressed = false;
  let pendingTouch = null;
  let releaseWin = null;
  let destroyed = false;

  if (options.color && element.style) element.style.setProperty('--m3-ripple-color', String(options.color));
  if (options.centered) element.dataset.m3RippleCentered = 'true';
  element.setAttribute('data-m3-ripple-ready', 'true');

  const clearT = (id) => { if (timers.delete(id)) clearTimeout(id); };
  const after = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms);
    timers.add(id);
    return id;
  };
  const detachWin = () => { releaseWin?.(); releaseWin = null; };
  const cancelTouch = () => { if (pendingTouch) { clearT(pendingTouch.timer); pendingTouch = null; } };

  function ensureSurface(doc) {
    if (surface?.isConnected) return surface;
    surface = doc.createElement('span');
    surface.className = 'm3-ripple__surface';
    surface.setAttribute('aria-hidden', 'true');
    element.appendChild(surface);
    return surface;
  }

  function removeWave(w) {
    if (!w || w.removed) return;
    w.removed = true;
    waves.delete(w);
    if (pressedWave === w) pressedWave = null;
    if (w.hold) clearT(w.hold);
    if (w.safety) clearT(w.safety);
    try { w.expand?.cancel?.(); w.fade?.cancel?.(); } catch { /* ignored */ }
    w.node.remove();
    if (!waves.size && surface) { surface.remove(); surface = null; }
  }

  const getRippleOpacity = () => {
    const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
    const val = typeof win?.getComputedStyle === 'function'
      ? parseFloat(win.getComputedStyle(element).getPropertyValue('--m3-ripple-opacity'))
      : Number.NaN;
    return Number.isFinite(val) && val > 0 ? val : 0.12;
  };

  function fadeOut(w) {
    if (!w || w.fading || w.removed) return;
    w.fading = true;
    if (typeof w.node.animate === 'function') {
      const anim = w.node.animate([{ opacity: w.op ?? getRippleOpacity() }, { opacity: 0 }], {
        duration: FADE_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards',
      });
      w.fade = anim;
      w.safety = after(() => removeWave(w), FADE_MS + 100);
      anim.finished?.then?.(() => removeWave(w), () => removeWave(w));
    } else {
      w.node.style.opacity = '0';
      w.safety = after(() => removeWave(w), FADE_MS + 16);
    }
  }

  const releaseWave = (w) => {
    if (!w || w.removed) return;
    w.released = true;
    if (w.ready) fadeOut(w);
  };

  function spawnWave(clientX, clientY, forceCentered = false) {
    if (destroyed || isDisabledHost(element) || prefersReducedMotion()) return null;
    if (waves.size >= MAX_WAVES) removeWave(waves.values().next().value);

    const doc = element.ownerDocument || document;
    const r = element.getBoundingClientRect();
    const width = Math.max(r.width, 1);
    const height = Math.max(r.height, 1);
    const centered = forceCentered || element.dataset.m3RippleCentered === 'true' || clientX == null || clientY == null;
    const x = centered ? width / 2 : clientX - r.left;
    const y = centered ? height / 2 : clientY - r.top;
    const diameter = Math.max(12, Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) * 2;

    const node = doc.createElement('span');
    node.className = 'm3-ripple__wave';
    node.setAttribute('aria-hidden', 'true');
    node.style.cssText = `left:${x}px;top:${y}px;width:${diameter}px;height:${diameter}px;`;
    ensureSurface(doc).appendChild(node);

    const targetOp = getRippleOpacity();
    const w = { node, op: targetOp, ready: false, released: false, fading: false, removed: false, expand: null, fade: null, hold: null, safety: null };
    waves.add(w);
    const ready = () => { if (!w.removed && !w.ready) { w.ready = true; if (w.released) fadeOut(w); } };
    w.hold = after(ready, MIN_HOLD_MS);

    if (typeof node.animate === 'function') {
      const anim = node.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.18)', opacity: 0.04 },
          { transform: 'translate(-50%, -50%) scale(1.04)', opacity: targetOp },
        ],
        { duration: EXPAND_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' },
      );
      w.expand = anim;
      if (anim.finished?.then) anim.finished.then(ready, () => { if (!w.fading) removeWave(w); });
      else after(ready, EXPAND_MS);
    } else {
      node.style.transform = 'translate(-50%, -50%) scale(1)';
      after(ready, EXPAND_MS);
    }
    return w;
  }

  function releaseCurrent(isCancel = false) {
    detachWin();
    if (pendingTouch) {
      const p = pendingTouch;
      cancelTouch();
      if (!isCancel) { const w = spawnWave(p.x, p.y, false); if (w) releaseWave(w); }
      return;
    }
    if (pressedWave) { const w = pressedWave; pressedWave = null; releaseWave(w); }
  }

  function bindWinRelease(watchMove) {
    const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!win) return;
    const onUp = () => releaseCurrent(false);
    const onCancel = () => releaseCurrent(true);
    const onMove = (e) => {
      if (pendingTouch && Math.hypot(e.clientX - pendingTouch.x, e.clientY - pendingTouch.y) > TOUCH_SLOP_PX) releaseCurrent(true);
    };
    win.addEventListener('pointerup', onUp, { capture: true, passive: true });
    win.addEventListener('pointercancel', onCancel, { capture: true, passive: true });
    if (watchMove) win.addEventListener('pointermove', onMove, { capture: true, passive: true });
    releaseWin = () => {
      win.removeEventListener('pointerup', onUp, true);
      win.removeEventListener('pointercancel', onCancel, true);
      if (watchMove) win.removeEventListener('pointermove', onMove, true);
    };
  }

  return {
    onPointerDown(e) {
      if ((e.pointerType === 'mouse' && e.button !== 0) || isDisabledHost(element) || prefersReducedMotion()) return;
      if (pressedWave) releaseWave(pressedWave);
      cancelTouch();
      detachWin();
      if (e.pointerType === 'touch') {
        const p = { x: e.clientX, y: e.clientY, timer: 0 };
        p.timer = after(() => { if (pendingTouch === p) { pendingTouch = null; pressedWave = spawnWave(p.x, p.y, false); } }, TOUCH_DELAY_MS);
        pendingTouch = p;
        bindWinRelease(true);
        return;
      }
      if ((pressedWave = spawnWave(e.clientX, e.clientY, false))) bindWinRelease(false);
    },
    onKeyDown(e) {
      if (e.repeat || isDisabledHost(element) || prefersReducedMotion()) return;
      if (e.target !== element && !element.contains(e.target)) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
      if ((e.key !== 'Enter' && e.key !== ' ') || keyPressed) return;
      keyPressed = true;
      const tok = ++pressToken;
      const w = spawnWave(null, null, true);
      pressedWave = w;
      if (e.key === 'Enter' && w) after(() => { if (pressToken === tok) { keyPressed = false; if (pressedWave === w) pressedWave = null; releaseWave(w); } }, 90);
    },
    onKeyUp(e) { if (e.key === ' ' || e.key === 'Enter') { pressToken += 1; keyPressed = false; releaseCurrent(false); } },
    onBlur() { pressToken += 1; keyPressed = false; releaseCurrent(true); },
    trigger(x = null, y = null) { const w = spawnWave(x, y, x == null || y == null); if (w) releaseWave(w); return w; },
    cleanup() {
      destroyed = true;
      pressToken += 1;
      keyPressed = false;
      detachWin();
      cancelTouch();
      for (const id of Array.from(timers)) clearT(id);
      for (const w of Array.from(waves)) removeWave(w);
      surface?.remove();
      surface = null;
      pressedWave = null;
      element.removeAttribute('data-m3-ripple-ready');
    },
  };
}

function attachDelegatedRoot(root) {
  let entry = rootDelegators.get(root);
  if (entry) return entry;
  const scope = createScope();
  const refs = new Set();

  const registerHost = (host) => {
    let inst = getInstance(host, COMPONENT_NAME);
    if (!inst) {
      delegatedHosts.add(host);
      inst = createRipple(host);
      delegatedHosts.delete(host);
      if (inst) {
        refs.add(host);
        const orig = inst.destroy;
        inst.destroy = () => { orig(); entry.release(host); };
      }
    }
    return inst?._state || null;
  };
  const resolveHost = (target) => {
    const h = target?.closest?.(RIPPLE_SELECTOR);
    return h && (root.nodeType !== 1 || root === h || root.contains(h)) ? h : null;
  };

  scope.on(root, 'pointerdown', (e) => { const h = resolveHost(e.target); if (h) registerHost(h)?.onPointerDown(e); });
  scope.on(root, 'keydown', (e) => { const h = resolveHost(e.target); if (h) registerHost(h)?.onKeyDown(e); });
  scope.on(root, 'keyup', (e) => { const h = resolveHost(e.target); if (h) getInstance(h, COMPONENT_NAME)?._state?.onKeyUp(e); });
  scope.on(root, 'blur', (e) => { const h = resolveHost(e.target); if (h) getInstance(h, COMPONENT_NAME)?._state?.onBlur(e); }, { capture: true });

  entry = {
    scope, refs,
    release(node) {
      refs.delete(node);
      if (!refs.size) { scope.cleanup(); rootDelegators.delete(root); }
    },
  };
  rootDelegators.set(root, entry);
  return entry;
}

/**
 * Attaches or configures an M3 Expressive radial press ripple on `element`.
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

  return setInstance(element, COMPONENT_NAME, {
    element,
    _state: state,
    trigger: state.trigger,
    destroy() {
      state.cleanup();
      directScope?.cleanup();
      releaseRoot?.();
      deleteInstance(element, COMPONENT_NAME);
    },
  });
}

/**
 * Auto-initializes all `[data-m3-ripple]` elements within `root` using O(1) root delegation.
 * @param {ParentNode} [root=document]
 */
export function initRipple(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const rootEntry = attachDelegatedRoot(root);
  return queryElements(root, RIPPLE_SELECTOR).map((node) => {
    const existing = getInstance(node, COMPONENT_NAME);
    if (existing) return existing;
    delegatedHosts.add(node);
    const inst = createRipple(node);
    delegatedHosts.delete(node);
    if (inst) {
      rootEntry.refs.add(node);
      const orig = inst.destroy;
      inst.destroy = () => { orig(); rootEntry.release(node); };
    }
    return inst;
  }).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initRipple, '[data-m3-ripple]');
