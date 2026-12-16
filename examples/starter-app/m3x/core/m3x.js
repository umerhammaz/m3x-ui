/**
 * M3X UI Core Runtime Helpers
 * Zero-dependency vanilla ES6+ utilities for component lifecycle, accessibility,
 * focus management, floating positioning, shared visibility/rAF scheduling, and safe DOM creation.
 */

const componentRegistry = new Map();
const instanceStore = new WeakMap();
const trackedTargets = new Set();
const trackedRefByTarget = new WeakMap();
const trackedRegistry =
  typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry((ref) => trackedTargets.delete(ref))
    : null;
const linkedCleanups = new WeakMap();
const scrollLockMap = new WeakMap();
const escapeHandlers = [];
const activeFocusTraps = [];

let escapeListenerAttached = false;
let uidCounter = 0;
let liveRegions = { polite: null, assertive: null };
const liveSeq = { polite: 0, assertive: 0 };
let supportsDisplayTransitionCache;
let supportsTopLayerExitCache;
let supportsUserInvalidCache;

const FOCUSABLE_SELECTOR = [
  'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', 'details > summary:first-of-type',
  'iframe', 'audio[controls]', 'video[controls]',
  '[contenteditable]:not([contenteditable="false"])', '[tabindex]:not([tabindex="-1"])',
].join(', ');

const BLOCKED_TAGS = new Set(['script', 'object', 'embed', 'applet', 'base']);
const BLOCKED_ATTRS = new Set(['innerhtml', 'outerhtml', 'srcdoc', 'insertadjacenthtml']);
const URI_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction', 'poster', 'data', 'cite', 'background']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:(?:text\/html|application\/xhtml\+xml)\b)/i;
const UNSAFE_STYLE_RE = /(?:javascript:|vbscript:|expression\s*\()/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FIXED_CONTAIN_RE = /\b(?:layout|paint|strict|content)\b/;
const FIXED_WILL_CHANGE_RE = /\b(?:transform|perspective|filter|backdrop-filter)\b/;
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);
const VALID_SIDES = new Set(['top', 'bottom', 'left', 'right']);
const VALID_ALIGNS = new Set(['start', 'center', 'end']);
const BTN_ROLES = new Set(['button', 'radio', 'menuitem', 'menuitemcheckbox', 'menuitemradio']);
const FLIP_SIDE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const LIVE_CSS = 'position:fixed;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none;';

const isObjectLike = (v) => v !== null && (typeof v === 'object' || typeof v === 'function');
const stripCtrl = (s) => s.replace(/[\u0000-\u0020]+/g, '');
const isDomContainer = (r) => Boolean(r && typeof r.querySelectorAll === 'function' && (r.nodeType === 1 || r.nodeType === 9 || r.nodeType === 11));
const isTargetInRoot = (root, target) =>
  Boolean(root && target && (target === root || (typeof target.nodeType === 'number' ? root.contains?.(target) : root.nodeType === 9)));

function trackTarget(node) {
  if (typeof WeakRef !== 'function' || trackedRefByTarget.has(node)) return;
  const ref = new WeakRef(node);
  trackedRefByTarget.set(node, ref);
  trackedTargets.add(ref);
  trackedRegistry?.register(node, ref, ref);
}

function untrackTarget(node) {
  const ref = trackedRefByTarget.get(node);
  if (!ref) return;
  trackedRefByTarget.delete(node);
  trackedTargets.delete(ref);
  trackedRegistry?.unregister(ref);
}

/** Returns matching elements inside `root`, including `root` itself if it matches `selector`. */
export function queryElements(root, selector) {
  if (!isDomContainer(root) || typeof selector !== 'string' || !selector.trim()) return [];
  const out = [];
  if (root.nodeType === 1 && root.matches?.(selector)) out.push(root);
  const found = root.querySelectorAll?.(selector);
  if (found) for (const node of found) out.push(node);
  return out;
}

/** Dispatches a bubbling CustomEvent and returns the `dispatchEvent` boolean. */
export function emit(target, name, detail, opts = {}) {
  if (!target?.dispatchEvent || typeof CustomEvent !== 'function') return true;
  return target.dispatchEvent(new CustomEvent(name, {
    bubbles: true,
    cancelable: Boolean(opts.cancelable),
    composed: Boolean(opts.composed),
    detail,
  }));
}

/** Checks native HTML Popover API support on `el`. */
export function supportsPopover(node) {
  return Boolean(
    node &&
      typeof node.showPopover === 'function' &&
      typeof HTMLElement !== 'undefined' &&
      Object.hasOwn(HTMLElement.prototype, 'popover'),
  );
}

/** Links a cleanup callback to `target` (for trigger/target cross-lifetime teardown). */
export function linkCleanup(target, fn) {
  if (!isObjectLike(target) || typeof fn !== 'function') return () => {};
  let set = linkedCleanups.get(target);
  if (!set) linkedCleanups.set(target, (set = new Set()));
  set.add(fn);
  return () => set.delete(fn);
}

/** Runs and clears all cleanups linked to `target`. */
export function runLinkedCleanups(target) {
  const set = isObjectLike(target) ? linkedCleanups.get(target) : null;
  if (!set) return;
  linkedCleanups.delete(target);
  for (const fn of set) {
    try { fn(); } catch (err) { console.error('[m3x] Linked cleanup error:', err); }
  }
}

export function registerComponent(name, initFn, selector = null) {
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('[m3x] Component name must be a non-empty string.');
  if (typeof initFn !== 'function') throw new TypeError(`[m3x] Component "${name}" initializer must be a function.`);
  componentRegistry.set(name, { initFn, selector: typeof selector === 'string' && selector.trim() ? selector.trim() : null });
  return initFn;
}

export function getRegisteredComponents() {
  return Array.from(componentRegistry.keys());
}

export function initAll(root = typeof document !== 'undefined' ? document : null) {
  const initialized = [];
  const errors = [];
  if (!isDomContainer(root)) return { initialized, errors };
  const isEl = root.nodeType === 1;
  for (const [name, { initFn, selector }] of componentRegistry) {
    try {
      if (selector && !((isEl && root.matches?.(selector)) || root.querySelector(selector) !== null)) continue;
      initFn(root);
      initialized.push(name);
    } catch (error) {
      errors.push({ name, error });
      console.error(`[m3x] Failed to initialize component "${name}":`, error);
    }
  }
  return { initialized, errors };
}

export function destroyAll(root = typeof document !== 'undefined' ? document : null) {
  let destroyed = 0;
  if (!root) return { destroyed };
  for (const ref of Array.from(trackedTargets)) {
    const target = ref.deref();
    if (!target) { trackedTargets.delete(ref); continue; }
    const map = instanceStore.get(target);
    if (!map?.size) { untrackTarget(target); continue; }
    if (!isTargetInRoot(root, target)) continue;
    for (const [name, instance] of Array.from(map.entries())) {
      if (instanceStore.get(target)?.get(name) !== instance) continue;
      if (typeof instance?.destroy === 'function') {
        try { instance.destroy(); destroyed += 1; } catch (error) {
          console.error(`[m3x] Failed to destroy component "${name}":`, error);
        }
      }
      deleteInstance(target, name);
    }
  }
  return { destroyed };
}

export function getInstance(node, name) {
  return isObjectLike(node) && typeof name === 'string' ? instanceStore.get(node)?.get(name) : undefined;
}

export function setInstance(node, name, instance) {
  if (!isObjectLike(node)) throw new TypeError('[m3x] setInstance requires an object or DOM Element.');
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('[m3x] setInstance requires a non-empty component name.');
  let map = instanceStore.get(node);
  if (!map) { instanceStore.set(node, (map = new Map())); trackTarget(node); }
  map.set(name, instance);
  return instance;
}

export function deleteInstance(node, name) {
  if (!isObjectLike(node) || typeof name !== 'string') return false;
  const map = instanceStore.get(node);
  if (!map) return false;
  const removed = map.delete(name);
  if (!map.size) { instanceStore.delete(node); untrackTarget(node); }
  return removed;
}

/** Leak-free AbortController-backed event and cleanup scope. */
export function createScope() {
  const controller = new AbortController();
  const cleanups = new Set();
  let cleaned = false;

  function on(target, event, handler, options) {
    if (!target?.addEventListener || typeof handler !== 'function' || cleaned || controller.signal.aborted) return () => {};
    const base = typeof options === 'boolean' ? { capture: options } : options && typeof options === 'object' ? { ...options } : {};
    let signal = controller.signal, detach = null;
    if (base.signal) {
      if (base.signal.aborted) return () => {};
      if (typeof AbortSignal?.any === 'function') signal = AbortSignal.any([controller.signal, base.signal]);
      else {
        const ext = base.signal, local = new AbortController();
        const abort = () => { detach?.(); local.abort(); };
        detach = () => { controller.signal.removeEventListener('abort', abort); ext.removeEventListener('abort', abort); };
        controller.signal.addEventListener('abort', abort, { once: true });
        ext.addEventListener('abort', abort, { once: true });
        signal = local.signal;
      }
    }
    target.addEventListener(event, handler, { ...base, signal });
    return () => { detach?.(); target.removeEventListener(event, handler, Boolean(base.capture)); };
  }
  function add(fn) {
    if (typeof fn !== 'function') return () => {};
    if (cleaned) { try { fn(); } catch (err) { console.error('[m3x] Scope cleanup error:', err); } return () => {}; }
    cleanups.add(fn);
    return () => cleanups.delete(fn);
  }
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    controller.abort();
    const pending = Array.from(cleanups);
    cleanups.clear();
    for (const fn of pending) { try { fn(); } catch (err) { console.error('[m3x] Scope cleanup error:', err); } }
  }
  return { get signal() { return controller.signal; }, get aborted() { return cleaned || controller.signal.aborted; }, on, add, cleanup, destroy: cleanup };
}

function docHasLayout(doc) {
  const de = doc?.documentElement;
  if (!de?.getClientRects || !de.getBoundingClientRect || !de.getClientRects().length) return false;
  const r = de.getBoundingClientRect();
  return r.width > 0 || r.height > 0;
}

function isVisibleForFocus(node, getHasLayout = null) {
  if (!node || node.nodeType !== 1 || node.hasAttribute('disabled') || node.hidden) return false;
  try { if (node.matches?.(':disabled')) return false; } catch { /* unsupported matcher */ }
  if (node.closest?.('[hidden], [inert], [aria-hidden="true"]')) return false;

  let d = node.parentElement?.closest?.('details');
  while (d) {
    if (!d.open) {
      const s = d.querySelector(':scope > summary');
      if (s !== node && !s?.contains(node)) return false;
    }
    d = d.parentElement?.closest?.('details');
  }

  const win = node.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (win?.getComputedStyle) {
    const st = win.getComputedStyle(node);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    if (st.display !== 'contents') {
      const has = typeof getHasLayout === 'function' ? getHasLayout() : getHasLayout ?? docHasLayout(node.ownerDocument);
      if (has && node.getClientRects().length === 0) return false;
    }
  }
  return true;
}

function getFocusableDescendants(container) {
  if (!isDomContainer(container)) return [];
  if (container.nodeType === 1 && (container.hidden || container.hasAttribute?.('inert') || container.closest?.('[hidden], [inert], [aria-hidden="true"]'))) {
    return [];
  }
  const doc = container.ownerDocument || (typeof document !== 'undefined' ? document : null);
  let hasLayout = null;
  const getHasLayout = () => (hasLayout ??= docHasLayout(doc));
  const out = [];
  const radios = new Map();
  let replaced = false;

  for (const node of container.querySelectorAll(FOCUSABLE_SELECTOR)) {
    const rawTab = node.getAttribute('tabindex');
    if (rawTab !== null && parseInt(rawTab, 10) < 0) continue;
    if (!isVisibleForFocus(node, getHasLayout)) continue;
    if (node.tagName === 'INPUT' && node.type === 'radio' && node.name) {
      const key = node.form || doc;
      let byName = radios.get(key);
      if (!byName) radios.set(key, (byName = new Map()));
      const prev = byName.get(node.name);
      if (!prev) {
        byName.set(node.name, { idx: out.length, checked: Boolean(node.checked) });
        out.push(node);
      } else if (node.checked && !prev.checked) {
        out[prev.idx] = null;
        prev.idx = out.length;
        prev.checked = true;
        replaced = true;
        out.push(node);
      }
      continue;
    }
    out.push(node);
  }
  return replaced ? out.filter(Boolean) : out;
}

/** Traps keyboard Tab focus inside `container` and restores focus on release. */
export function trapFocus(container, options = {}) {
  if (!container || container.nodeType !== 1) return { activate() {}, release() {} };
  const { initialFocus = null, restoreFocus = true, returnFocusTo = null, preventScroll = false } = options;
  const token = {};
  let active = false;
  let scope = null;
  let prevFocused = null;
  let addedTab = false;
  let prevTab = null;

  const isTop = () => activeFocusTraps[activeFocusTraps.length - 1] === token;
  const popToken = () => { const i = activeFocusTraps.lastIndexOf(token); if (i !== -1) activeFocusTraps.splice(i, 1); };
  const focusNode = (t) => {
    if (!t?.focus) return;
    if (t === container) {
      if (!container.hasAttribute('tabindex')) { prevTab = null; addedTab = true; container.setAttribute('tabindex', '-1'); }
      else if (!addedTab) prevTab = container.getAttribute('tabindex');
    }
    safeFocus(t, { preventScroll });
  };
  function onKeydown(e) {
    if (e.key !== 'Tab' || !isTop()) return;
    if (container.isConnected === false) { release(); return; }
    const list = getFocusableDescendants(container);
    if (!list.length) { e.preventDefault(); focusNode(container); return; }
    const cur = (container.ownerDocument || document).activeElement, first = list[0], last = list[list.length - 1];
    if (!container.contains(cur) || cur === container) { e.preventDefault(); focusNode(e.shiftKey ? last : first); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); focusNode(last); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); focusNode(first); }
  }
  function onFocusIn(e) {
    if (!isTop()) return;
    if (container.isConnected === false) { release(); return; }
    if (e.target && !container.contains(e.target)) focusNode(getFocusableDescendants(container)[0] ?? container);
  }
  function activate() {
    if (active) return;
    active = true; popToken(); activeFocusTraps.push(token);
    const doc = container.ownerDocument || document;
    prevFocused = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    scope = createScope(); scope.on(doc, 'keydown', onKeydown, true); scope.on(doc, 'focusin', onFocusIn, true);
    const list = getFocusableDescendants(container);
    const cand = typeof initialFocus === 'function' ? initialFocus(container, list) : typeof initialFocus === 'string' ? container.querySelector(initialFocus) : initialFocus?.nodeType === 1 ? initialFocus : null;
    focusNode(cand && container.contains(cand) && isVisibleForFocus(cand) ? cand : (list[0] ?? container));
  }
  function release() {
    if (!active) return;
    active = false; popToken(); scope?.cleanup(); scope = null;
    if (addedTab) { if (prevTab === null) container.removeAttribute('tabindex'); else container.setAttribute('tabindex', prevTab); addedTab = false; prevTab = null; }
    if (restoreFocus) { const ret = returnFocusTo ?? prevFocused; if (ret?.isConnected) safeFocus(ret, { preventScroll }); }
    prevFocused = null;
  }
  return { activate, release };
}

export function isDisabledElement(node) {
  if (!node || node.nodeType !== 1 || node.hasAttribute?.('disabled') || node.getAttribute?.('aria-disabled') === 'true' || node.hidden || node.closest?.('[hidden], [inert]')) {
    return true;
  }
  try { return Boolean(node.matches?.(':disabled')); } catch { return false; }
}

export function isRtl(node) {
  if (!node || node.nodeType !== 1) return false;
  const win = node.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (node.isConnected !== false && win?.getComputedStyle) {
    const dir = win.getComputedStyle(node)?.direction;
    if (dir) return dir === 'rtl';
  }
  return node.closest?.('[dir]')?.getAttribute?.('dir')?.toLowerCase() === 'rtl';
}

export function canTransitionDisplay() {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (typeof window === 'undefined' || typeof document === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const getCS = window.getComputedStyle || globalThis.getComputedStyle;
  if (typeof getCS !== 'function') return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:-9999px;visibility:hidden;pointer-events:none;contain:strict;display:block;transition:display 1s allow-discrete !important;';
  document.body.appendChild(probe);
  getCS(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getCS(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

export function supportsTopLayerExit() {
  if (supportsTopLayerExitCache !== undefined) return supportsTopLayerExitCache;
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return false;
  return (supportsTopLayerExitCache = Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay());
}

export function supportsUserInvalid() {
  if (supportsUserInvalidCache !== undefined) return supportsUserInvalidCache;
  const css = typeof CSS !== 'undefined' ? CSS : typeof window !== 'undefined' ? window.CSS : undefined;
  if (!css?.supports) return false;
  return (supportsUserInvalidCache = Boolean(css.supports('selector(:user-invalid)')));
}

export function waitForAnimations(node, fallbackMs = 350, options = {}) {
  if (!node?.getAnimations) return Promise.resolve();
  const anims = options?.subtree ? node.getAnimations({ subtree: true }) : node.getAnimations();
  if (!anims?.length) return Promise.resolve();
  let timer = 0;
  return Promise.race([
    Promise.allSettled(anims.map((a) => a?.finished).filter(Boolean)),
    new Promise((r) => { timer = setTimeout(r, Number.isFinite(fallbackMs) && fallbackMs >= 0 ? fallbackMs : 350); }),
  ]).finally(() => { if (timer) { clearTimeout(timer); timer = 0; } });
}

export function releaseScrollLock(doc = typeof document !== 'undefined' ? document : null) {
  const s = doc && scrollLockMap.get(doc);
  if (!s || s.count <= 0) return;
  if ((s.count -= 1) === 0) {
    scrollLockMap.delete(doc);
    if (doc.documentElement?.style) {
      doc.documentElement.style.overflow = s.overflow;
      doc.documentElement.style.paddingInlineEnd = s.paddingInlineEnd;
    }
  }
}

export function acquireScrollLock(doc = typeof document !== 'undefined' ? document : null) {
  const de = doc?.documentElement;
  if (!de?.style) return () => {};
  let s = scrollLockMap.get(doc);
  if (!s) {
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const sbw = win ? Math.max(0, (win.innerWidth || 0) - (de.clientWidth || 0)) : 0;
    s = { count: 0, overflow: de.style.overflow ?? '', paddingInlineEnd: de.style.paddingInlineEnd ?? '' };
    if (sbw > 0) {
      const cs = win?.getComputedStyle?.(de);
      if (!cs?.scrollbarGutter?.includes('stable')) {
        de.style.paddingInlineEnd = `${(parseFloat(cs?.paddingInlineEnd ?? de.style.paddingInlineEnd) || 0) + sbw}px`;
      }
    }
    de.style.overflow = 'hidden';
    scrollLockMap.set(doc, s);
  }
  s.count += 1;
  let released = false;
  return () => { if (!released) { released = true; releaseScrollLock(doc); } };
}

export function createTypeahead({
  getItems,
  getLabel = (item) => String(item?.textContent ?? '').trim(),
  onMatch,
  getActiveIndex = null,
  timeoutMs = 500,
} = {}) {
  let buf = '';
  let timer = 0;
  let last = -1;
  const reset = () => { if (timer) { clearTimeout(timer); timer = 0; } buf = ''; last = -1; };
  const arm = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = 0; buf = ''; last = -1; }, timeoutMs); };

  function handleKey(key, fromIndex = -1) {
    if (typeof key !== 'string' || key.length !== 1 || /\s/.test(key)) return false;
    const items = typeof getItems === 'function' ? getItems() : [];
    if (!items?.length) return false;
    const ch = key.toLowerCase();
    buf = buf === ch ? ch : buf + ch;
    arm();

    const raw = typeof fromIndex === 'number' && fromIndex >= 0 ? fromIndex : typeof getActiveIndex === 'function' ? getActiveIndex(items) : -1;
    const cur = raw >= 0 && raw < items.length ? raw : last;
    const find = (q, start) => {
      for (let i = 0; i < items.length; i += 1) {
        const idx = (start + i) % items.length;
        if (String(getLabel(items[idx]) ?? '').trim().toLowerCase().startsWith(q)) return idx;
      }
      return -1;
    };
    const nextStart = (cur + 1 + items.length) % items.length;
    let idx = find(buf, buf.length === 1 ? nextStart : (cur >= 0 ? cur : 0));
    if (idx === -1 && buf.length > 1) { buf = ch; idx = find(ch, nextStart); }
    if (idx === -1) return false;
    last = idx;
    onMatch?.(items[idx], idx);
    return true;
  }

  return { handleKey, reset };
}

function isTextEditable(node) {
  if (!node || node.nodeType !== 1) return false;
  return Boolean(node.isContentEditable || node.tagName === 'TEXTAREA' || (node.tagName === 'INPUT' && TEXT_INPUT_TYPES.has(String(node.type || 'text').toLowerCase())));
}

/** Manages roving tabindex across composite widgets (tabs, toolbars, menus, radio groups). */
export function createRovingTabindex(container, itemSelector, options = {}) {
  if (!container || container.nodeType !== 1 || typeof itemSelector !== 'string' || !itemSelector.trim()) {
    return { refresh() {}, setActive() {}, destroy() {} };
  }
  const { orientation = 'horizontal', wrap = true, onSelect = null } = options;
  const allowH = orientation === 'horizontal' || orientation === 'both';
  const allowV = orientation === 'vertical' || orientation === 'both';
  const scope = createScope();
  let activeEl = null;

  const queryAll = () => Array.from(container.querySelectorAll(itemSelector));
  function syncTabIndices(target, allItems = queryAll(), enabled = allItems.filter((n) => !isDisabledElement(n))) {
    if (!enabled.length) {
      for (const n of allItems) if (n.getAttribute('tabindex') !== '-1') n.setAttribute('tabindex', '-1');
      activeEl = null;
      return null;
    }
    const next = target && enabled.includes(target) ? target
      : activeEl && enabled.includes(activeEl) ? activeEl
      : enabled.find((n) => n.getAttribute('tabindex') === '0') ?? enabled[0];
    activeEl = next;
    for (const n of allItems) {
      const want = n === next ? '0' : '-1';
      if (n.getAttribute('tabindex') !== want) n.setAttribute('tabindex', want);
    }
    return next;
  }

  function applyActive(target, focus, preventScroll, allItems, enabled) {
    const next = syncTabIndices(target, allItems, enabled);
    if (focus && next) safeFocus(next, preventScroll !== undefined ? { preventScroll } : undefined);
    return next;
  }
  const setActive = (node, { focus = false, preventScroll } = {}) => applyActive(node, focus, preventScroll);
  const refresh = () => syncTabIndices(activeEl);
  function onKeydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const item = e.target?.closest?.(itemSelector);
    if (!item || !container.contains(item) || (e.target !== item && isTextEditable(e.target))) return;
    let step = 0, jump = null;
    if (allowH && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) step = (e.key === 'ArrowRight' ? 1 : -1) * (isRtl(container) ? -1 : 1);
    else if (allowV && e.key === 'ArrowDown') step = 1;
    else if (allowV && e.key === 'ArrowUp') step = -1;
    else if (e.key === 'Home') jump = 0;
    else if (e.key === 'End') jump = -1;
    else return;
    const allItems = queryAll(), enabled = allItems.filter((n) => !isDisabledElement(n));
    if (!enabled.length) return;
    e.preventDefault();
    const cur = enabled.indexOf(item), len = enabled.length;
    const idx = jump !== null ? (jump < 0 ? len - 1 : 0) : cur === -1 ? (step > 0 ? 0 : len - 1) : wrap ? (cur + step + len) % len : Math.max(0, Math.min(len - 1, cur + step));
    const next = enabled[idx];
    if (next) { applyActive(next, true, undefined, allItems, enabled); onSelect?.(next); }
  }
  function onFocusIn(e) {
    const item = e.target?.closest?.(itemSelector);
    if (!item || !container.contains(item) || isDisabledElement(item)) return;
    if (item !== activeEl || item.getAttribute('tabindex') !== '0') syncTabIndices(item);
  }
  syncTabIndices(null);
  scope.on(container, 'keydown', onKeydown); scope.on(container, 'focusin', onFocusIn);
  return { refresh, setActive, destroy: () => scope.cleanup() };
}

/** Handles delegated (or direct) non-button Space/Enter activation and press-feedback attribute toggling. */
export function bindPressableKeys(scope, target, selector, opts = {}) {
  const { attr = 'pressing', isDisabled = isDisabledElement } = opts;
  const active = new Set();
  const clear = (item) => {
    if (item) { delete item.dataset[attr]; active.delete(item); return; }
    for (const n of active) delete n.dataset[attr];
    active.clear();
  };
  const resolve = (e) => {
    const item = selector ? e.target?.closest?.(selector) : target;
    return item && (!selector || target.contains(item)) ? item : null;
  };
  const isBtnRole = (n) => n.tagName === 'BUTTON' || BTN_ROLES.has(n.getAttribute?.('role'));
  scope.on(target, 'keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    const item = resolve(e);
    if (!item || (e.key === ' ' && !isBtnRole(item))) return;
    if (isDisabled(item)) { e.preventDefault(); return; }
    item.dataset[attr] = 'true';
    active.add(item);
    if (item.tagName !== 'BUTTON') {
      if (e.key === ' ') e.preventDefault();
      else if (!(item.tagName === 'A' && item.hasAttribute('href'))) {
        e.preventDefault();
        if (!e.repeat) item.click();
      }
    }
  });
  scope.on(target, 'keyup', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    const item = resolve(e);
    if (!item || (e.key === ' ' && !isBtnRole(item))) return;
    clear(item);
    if (e.key === ' ' && item.tagName !== 'BUTTON' && !isDisabled(item)) item.click();
  });
  scope.on(target, selector ? 'focusout' : 'blur', (e) => clear(resolve(e) || undefined));
  scope.add(() => clear());
  return { clear };
}

/** Resolves a scroll container (Element, Window, `'window'`, `'parent'`/`'closest'`, or CSS selector). */
export function resolveScrollTarget(node, spec, fallback = null) {
  const doc = node?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (spec && typeof spec !== 'string') return spec;
  const sel = typeof spec === 'string' ? spec.trim() : '';
  if (sel === 'window') return win;
  if (sel === 'parent' || sel === 'closest') {
    let cur = node?.parentElement;
    while (cur && cur !== doc?.body && cur !== doc?.documentElement) {
      const ov = win?.getComputedStyle?.(cur)?.overflowY;
      if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') return cur;
      cur = cur.parentElement;
    }
    return win;
  }
  if (sel && doc) {
    try { const m = doc.querySelector(sel); if (m) return m; } catch { /* invalid selector */ }
  }
  return fallback;
}

/** Returns vertical scroll offset for a Window or scrollable Element. */
export function getScrollOffset(target) {
  if (!target) return 0;
  const isWin =
    (typeof Window !== 'undefined' && target instanceof Window) ||
    (typeof window !== 'undefined' && target === window) ||
    (target.document && typeof target.scrollY === 'number');
  return isWin ? (target.scrollY ?? target.pageYOffset ?? 0) : (target.scrollTop ?? 0);
}

function parsePlacement(placement) {
  const [s = 'bottom', a = 'center'] = String(placement || 'bottom-start').split('-');
  return { side: VALID_SIDES.has(s) ? s : 'bottom', align: VALID_ALIGNS.has(a) ? a : 'center' };
}

/** Synchronously sets `floating.dataset.placement` from a cheap anchor rect vs viewport check. */
export function preassignPlacement(anchor, floating, opts = {}) {
  if (!anchor?.getBoundingClientRect || !floating?.dataset) return '';
  const { side: prefSide, align: parsedAlign } = parsePlacement(opts.placement || 'bottom-start');
  const align = opts.align && VALID_ALIGNS.has(opts.align) ? opts.align : parsedAlign;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  let side = prefSide;
  if (opts.flip !== false && (vw > 0 || vh > 0)) {
    const r = anchor.getBoundingClientRect();
    const pad = opts.padding ?? 12;
    const gap = (opts.offset ?? 8) + 48;
    const room = { top: r.top - pad, bottom: vh - pad - r.bottom, left: r.left - pad, right: vw - pad - r.right };
    const opp = FLIP_SIDE[side];
    if (room[side] < gap && room[opp] > room[side]) side = opp;
  }
  const value = align === 'center' ? side : `${side}-${align}`;
  if (floating.dataset.placement !== value) floating.dataset.placement = value;
  return value;
}

function computeCoords(ar, fw, fh, side, align, offset, rtl) {
  const x = side === 'right' ? ar.right + offset
    : side === 'left' ? ar.left - fw - offset
    : (() => {
      const a = rtl ? (align === 'start' ? 'end' : align === 'end' ? 'start' : 'center') : align;
      return a === 'start' ? ar.left : a === 'end' ? ar.right - fw : ar.left + (ar.width - fw) / 2;
    })();
  const y = side === 'bottom' ? ar.bottom + offset
    : side === 'top' ? ar.top - fh - offset
    : align === 'start' ? ar.top : align === 'end' ? ar.bottom - fh : ar.top + (ar.height - fh) / 2;
  return { x, y };
}

function isInTopLayer(node) {
  if (!node?.matches) return false;
  if (node.hasAttribute?.('popover')) {
    try { if (node.matches(':popover-open')) return true; } catch { /* unsupported */ }
  }
  if (node.tagName === 'DIALOG') {
    try { if (node.matches(':modal')) return true; } catch { /* unsupported */ }
  }
  return false;
}

function isFixedContainingBlock(node, win) {
  const s = win.getComputedStyle(node);
  return Boolean(s && (
    (s.transform && s.transform !== 'none') || (s.perspective && s.perspective !== 'none') ||
    (s.filter && s.filter !== 'none') || (s.backdropFilter && s.backdropFilter !== 'none') ||
    (s.translate && s.translate !== 'none') || (s.scale && s.scale !== 'none') ||
    (s.rotate && s.rotate !== 'none') || (s.contain && FIXED_CONTAIN_RE.test(s.contain)) ||
    (s.willChange && FIXED_WILL_CHANGE_RE.test(s.willChange)) || s.contentVisibility === 'auto'
  ));
}

function findFixedCB(node, win) {
  const doc = node.ownerDocument;
  for (let p = node.parentElement; p && p !== doc?.documentElement && p !== doc?.body; p = p.parentElement) {
    if (isFixedContainingBlock(p, win)) return p;
  }
  return null;
}

function toBoxCoords(x, y, box, includeScroll) {
  const br = box.getBoundingClientRect();
  const sx = box.offsetWidth > 0 ? br.width / box.offsetWidth : 1;
  const sy = box.offsetHeight > 0 ? br.height / box.offsetHeight : 1;
  return [
    (x - br.left) / (sx || 1) - (box.clientLeft || 0) + (includeScroll ? box.scrollLeft || 0 : 0),
    (y - br.top) / (sy || 1) - (box.clientTop || 0) + (includeScroll ? box.scrollTop || 0 : 0),
  ];
}

/** Viewport-aware floating positioning supporting DOM and virtual `{ getBoundingClientRect() }` anchors. */
export function positionFloating(anchor, floating, options = {}) {
  if (!anchor || typeof anchor.getBoundingClientRect !== 'function' || !floating || floating.nodeType !== 1) {
    return { update: () => false, destroy() {}, isPositioned: () => false };
  }
  const { placement = 'bottom-start', offset = 8, padding = 12, autoUpdate = true } = options;
  const scope = createScope(), { side: preferredSide, align } = parsePlacement(placement);
  let pendingRaf = 0, positioned = false, metaDirty = true, cachedTopLayer = false, cachedIsFixed = false, cachedFixedCB = null;
  const fail = (dirty = true) => { positioned = false; if (dirty) metaDirty = true; return false; };

  function update(forceRefresh = true) {
    if (anchor.isConnected === false || floating.isConnected === false) return fail();
    const doc = floating.ownerDocument || document, win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const style = win?.getComputedStyle?.(floating) ?? null;
    if (style?.display === 'none') return fail();

    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 0;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 0;
    const ar = anchor.getBoundingClientRect();
    let fw = floating.offsetWidth > 0 ? floating.offsetWidth : 0, fh = floating.offsetHeight > 0 ? floating.offsetHeight : 0;
    if (!fw || !fh) { const fr = floating.getBoundingClientRect(); fw ||= fr.width; fh ||= fr.height; }
    if (!fw && !fh) return fail(false);

    if (forceRefresh || metaDirty) {
      cachedTopLayer = isInTopLayer(floating);
      cachedIsFixed = style?.position === 'fixed';
      cachedFixedCB = !cachedTopLayer && win && cachedIsFixed ? findFixedCB(floating, win) : null;
      metaDirty = false;
    }

    const rtl = style?.direction ? style.direction === 'rtl' : isRtl(anchor);
    let side = preferredSide, { x, y } = computeCoords(ar, fw, fh, side, align, offset, rtl);
    const opp = FLIP_SIDE[side];
    const room = { top: ar.top - padding, bottom: vh - padding - ar.bottom, left: ar.left - padding, right: vw - padding - ar.right };
    const clipped = (side === 'bottom' && y + fh > vh - padding) || (side === 'top' && y < padding) || (side === 'right' && x + fw > vw - padding) || (side === 'left' && x < padding);
    const fitsOpp = opp === 'top' ? ar.top - fh - offset >= padding : opp === 'bottom' ? ar.bottom + fh + offset <= vh - padding : opp === 'left' ? ar.left - fw - offset >= padding : ar.right + fw + offset <= vw - padding;
    if (clipped && (fitsOpp || room[opp] > room[side])) { side = opp; ({ x, y } = computeCoords(ar, fw, fh, side, align, offset, rtl)); }

    let fx = Math.max(padding, Math.min(Math.max(padding, vw - fw - padding), x));
    let fy = Math.max(padding, Math.min(Math.max(padding, vh - fh - padding), y));
    if (!cachedTopLayer && style && win) {
      if (cachedIsFixed) { if (cachedFixedCB) [fx, fy] = toBoxCoords(fx, fy, cachedFixedCB, false); }
      else if (style.position === 'absolute') {
        const op = floating.offsetParent;
        if (op && op !== doc.documentElement && !(op === doc.body && win.getComputedStyle(op).position === 'static')) [fx, fy] = toBoxCoords(fx, fy, op, true);
        else { fx += win.scrollX || 0; fy += win.scrollY || 0; }
      }
    }

    const nextL = `${Math.round(fx)}px`, nextT = `${Math.round(fy)}px`, nextP = align === 'center' ? side : `${side}-${align}`;
    if (floating.style.right !== 'auto') floating.style.right = 'auto';
    if (floating.style.bottom !== 'auto') floating.style.bottom = 'auto';
    if (cachedTopLayer && floating.style.margin !== '0' && floating.style.margin !== '0px') floating.style.margin = '0';
    if (floating.style.left !== nextL) floating.style.left = nextL;
    if (floating.style.top !== nextT) floating.style.top = nextT;
    if (floating.dataset.placement !== nextP) floating.dataset.placement = nextP;
    positioned = true;
    return true;
  }

  const schedule = (refresh = false) => {
    if (refresh) metaDirty = true;
    if (pendingRaf || scope.aborted) return;
    if (typeof requestAnimationFrame === 'function') pendingRaf = requestAnimationFrame(() => { pendingRaf = 0; if (!scope.aborted) update(metaDirty); });
    else update(metaDirty);
  };
  const onScroll = () => schedule(false), onResize = () => schedule(true);
  scope.add(() => { if (pendingRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(pendingRaf); pendingRaf = 0; } });
  update(true);

  if (autoUpdate && typeof window !== 'undefined') {
    scope.on(window, 'resize', onResize, { passive: true });
    scope.on(window, 'scroll', onScroll, { capture: true, passive: true });
    if (window.visualViewport) {
      scope.on(window.visualViewport, 'resize', onResize, { passive: true });
      scope.on(window.visualViewport, 'scroll', onScroll, { passive: true });
    }
    if (anchor.nodeType === 1) scope.add(observeResize(anchor, onResize));
    scope.add(observeResize(floating, onResize));
  }
  return { update, destroy: () => scope.cleanup(), isPositioned: () => positioned };
}

function handleGlobalEscape(e) {
  if (e.key !== 'Escape' || e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229 || !escapeHandlers.length) return;
  const top = escapeHandlers.pop();
  syncEscapeListener();
  if (typeof top !== 'function') return;
  try {
    if (top(e) === false && !escapeHandlers.includes(top)) { escapeHandlers.push(top); syncEscapeListener(); }
  } catch (err) { console.error('[m3x] escapeStack handler error:', err); }
}

function syncEscapeListener() {
  if (typeof document === 'undefined') return;
  if (escapeHandlers.length && !escapeListenerAttached) { document.addEventListener('keydown', handleGlobalEscape); escapeListenerAttached = true; }
  else if (!escapeHandlers.length && escapeListenerAttached) { document.removeEventListener('keydown', handleGlobalEscape); escapeListenerAttached = false; }
}

export const escapeStack = {
  push(fn) {
    if (typeof fn !== 'function') throw new TypeError('[m3x] escapeStack.push expects a function.');
    const i = escapeHandlers.indexOf(fn);
    if (i !== -1) escapeHandlers.splice(i, 1);
    escapeHandlers.push(fn);
    syncEscapeListener();
    return () => escapeStack.remove(fn);
  },
  remove(fn) {
    const i = escapeHandlers.indexOf(fn);
    if (i === -1) return false;
    escapeHandlers.splice(i, 1);
    syncEscapeListener();
    return true;
  },
  get size() { return escapeHandlers.length; },
};

function ensureLiveRegions(level) {
  if (typeof document === 'undefined' || !document.body) return null;
  if (liveRegions[level]?.isConnected) return liveRegions[level];
  const node = document.createElement('div');
  node.setAttribute('role', level === 'assertive' ? 'alert' : 'status');
  node.setAttribute('aria-live', level);
  node.setAttribute('aria-atomic', 'true');
  node.setAttribute('data-m3x-announcer', level);
  node.style.cssText = LIVE_CSS;
  document.body.appendChild(node);
  return (liveRegions[level] = node);
}

export function announce(message, politeness = 'polite') {
  const text = message == null ? '' : String(message).trim();
  if (!text) return;
  const level = politeness === 'assertive' ? 'assertive' : 'polite';
  const region = ensureLiveRegions(level);
  if (!region) return;
  const seq = ++liveSeq[level];
  region.textContent = '';
  setTimeout(() => { if (liveSeq[level] === seq && region.isConnected) region.textContent = text; }, 32);
}

export function uid(prefix = 'm3x') {
  const safe = typeof prefix === 'string' && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(prefix) ? prefix : 'm3x';
  let id = `${safe}-${++uidCounter}`;
  if (typeof document !== 'undefined') while (document.getElementById(id)) id = `${safe}-${++uidCounter}`;
  return id;
}

function appendChildren(parent, children) {
  if (children == null || typeof children === 'boolean') return;
  if (Array.isArray(children)) { for (const c of children) appendChildren(parent, c); return; }
  if (typeof Node !== 'undefined' && children instanceof Node) parent.appendChild(children);
  else parent.appendChild((parent.ownerDocument || document).createTextNode(String(children)));
}

/** Safe DOM element factory blocking unsafe tags/attrs/URIs/styles without innerHTML. */
export function el(tag, attrs = {}, children = []) {
  if (typeof document === 'undefined') throw new Error('[m3x] el() requires a browser document.');
  if (typeof tag !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(tag)) throw new TypeError(`[m3x] Invalid tag name "${String(tag)}".`);
  if (BLOCKED_TAGS.has(tag.toLowerCase())) throw new TypeError(`[m3x] Disallowed tag name "${tag}".`);

  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      const lower = key.toLowerCase();
      if (BLOCKED_ATTRS.has(lower)) continue;
      if (lower.startsWith('on')) { if (lower.length > 2 && typeof value === 'function') node.addEventListener(lower.slice(2), value); continue; }
      if (key === 'class' || key === 'className') { node.setAttribute('class', String(value)); continue; }
      if (key === 'text' || key === 'textContent') { node.textContent = String(value); continue; }
      if (key === 'style') {
        if (typeof value === 'string') { if (!UNSAFE_STYLE_RE.test(stripCtrl(value))) node.setAttribute('style', value); }
        else if (typeof value === 'object') {
          for (const [p, pv] of Object.entries(value)) {
            if (pv == null || FORBIDDEN_KEYS.has(p)) continue;
            const sv = String(pv);
            if (UNSAFE_STYLE_RE.test(stripCtrl(sv))) continue;
            if (p.startsWith('--')) node.style.setProperty(p, sv); else node.style[p] = sv;
          }
        }
        continue;
      }
      if (key === 'dataset' && typeof value === 'object') {
        for (const [dk, dv] of Object.entries(value)) if (dv != null && !FORBIDDEN_KEYS.has(dk)) node.dataset[dk] = String(dv);
        continue;
      }
      if (URI_ATTRS.has(lower) && UNSAFE_URI_RE.test(stripCtrl(String(value)))) continue;
      if (key === 'value' || key === 'checked' || key === 'selected' || key === 'disabled') {
        node[key] = value;
        if (typeof value === 'boolean') { if (value) node.setAttribute(key, ''); }
        else node.setAttribute(key, String(value));
        continue;
      }
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

let rmWin = null, rmMm = null, rmMql = null;
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  if (window !== rmWin || window.matchMedia !== rmMm || !rmMql) {
    rmWin = window; rmMm = window.matchMedia;
    rmMql = rmMm.call(window, '(prefers-reduced-motion: reduce)') || null;
  }
  return Boolean(rmMql?.matches);
}

/** Focuses `node` safely with optional `preventScroll` fallback. */
export function safeFocus(node, { preventScroll = true } = {}) {
  if (!node?.focus) return false;
  try { node.focus({ preventScroll }); return true; }
  catch { try { node.focus(); return true; } catch { return false; } }
}

const canPop = (n) => supportsPopover(n) && n.hasAttribute?.('popover');

/** Promotes a `[popover]` element to the browser top layer and/or adds `openClass`. */
export function openTopLayer(node, { source, repromote = false, openClass } = {}) {
  if (!node) return false;
  let promoted = false;
  if (canPop(node) && typeof node.showPopover === 'function') {
    try {
      const open = Boolean(node.matches?.(':popover-open'));
      if (repromote && open) node.hidePopover?.();
      if (!open || repromote) node.showPopover(source ? { source } : undefined);
      promoted = true;
    } catch { /* fallback */ }
  }
  if (openClass) node.classList?.add(openClass);
  return promoted;
}

/** Closes a top-layer `[popover]` element if open and/or removes `openClass`. */
export function closeTopLayer(node, { openClass } = {}) {
  if (!node) return false;
  let hidden = false;
  if (canPop(node) && typeof node.hidePopover === 'function') {
    try { if (node.matches?.(':popover-open')) { node.hidePopover(); hidden = true; } } catch { /* fallback */ }
  }
  if (openClass) node.classList?.remove(openClass);
  return hidden;
}

/** Builds standard M3 outlined field/select notch DOM (`{ outline, spacer, notch }`). */
export function createNotchOutline(prefix, labelText = '') {
  const spacer = el('span', { class: `${prefix}__outline-spacer`, 'aria-hidden': 'true' }, labelText);
  const notch = el('span', { class: `${prefix}__outline-notch` }, spacer);
  return {
    outline: el('span', { class: `${prefix}__outline`, 'aria-hidden': 'true' }, [
      el('span', { class: `${prefix}__outline-leading` }), notch, el('span', { class: `${prefix}__outline-trailing` }),
    ]),
    spacer, notch,
  };
}

// --- Shared visibility/resize observers & single rAF scheduler (zero per-frame alloc) ---
const visEntries = new Map(), resizeEntries = new Map(), rafTasks = new Set();
let sharedVisIo = null, sharedRo = null, visListenerOn = false, rafId = 0, rafLastMs = 0;

const isDocHidden = () => typeof document !== 'undefined' && Boolean(document.hidden);

function runRafFrame(now) {
  rafId = 0;
  if (!rafTasks.size || isDocHidden()) { rafLastMs = 0; return; }
  const dtSec = rafLastMs > 0 ? Math.min(0.05, Math.max(0, (now - rafLastMs) * 0.001)) : 0;
  rafLastMs = now;
  for (const fn of rafTasks) { try { fn(now, dtSec); } catch (err) { console.error('[m3x] rAF task error:', err); } }
  if (rafTasks.size && !isDocHidden()) rafId = requestAnimationFrame(runRafFrame);
  else rafLastMs = 0;
}

function syncRafLoop() {
  if (!rafTasks.size || isDocHidden()) { if (rafId) cancelAnimationFrame?.(rafId); rafId = 0; rafLastMs = 0; }
  else if (!rafId && typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(runRafFrame);
}

function onDocVisibilityChange() {
  const shown = !isDocHidden();
  for (const rec of visEntries.values()) {
    const next = rec.intersecting && shown;
    if (next !== rec.reported) { rec.reported = next; for (const cb of rec.cbs) cb(next); }
  }
  syncRafLoop();
}

function syncDocVisListener() {
  if (typeof document === 'undefined') return;
  const need = visEntries.size > 0 || rafTasks.size > 0;
  if (need !== visListenerOn) {
    document[need ? 'addEventListener' : 'removeEventListener']('visibilitychange', onDocVisibilityChange);
    visListenerOn = need;
  }
}

function addSharedObs(node, cb, map, makeObs, getObs, setObs, makeRec, onAdd) {
  if (!node || typeof cb !== 'function') return () => {};
  let rec = map.get(node);
  if (!rec) {
    rec = makeRec();
    map.set(node, rec);
    if (node.nodeType === 1) {
      let obs = getObs();
      if (!obs) { obs = makeObs(); if (obs) setObs(obs); }
      obs?.observe(node);
    }
  }
  rec.cbs.add(cb);
  onAdd?.();
  return () => {
    rec.cbs.delete(cb);
    if (!rec.cbs.size) {
      map.delete(node);
      const obs = getObs();
      obs?.unobserve(node);
      if (!map.size && obs) { obs.disconnect(); setObs(null); }
      onAdd?.();
    }
  };
}

/** Observes element viewport + tab visibility via one shared IntersectionObserver({ rootMargin: '60px' }). */
export function observeVisibility(node, onChange) {
  return addSharedObs(
    node, onChange, visEntries,
    () => typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
      const shown = !isDocHidden();
      for (const e of entries) {
        const r = visEntries.get(e.target);
        if (!r) continue;
        r.intersecting = e.isIntersecting !== false;
        const next = r.intersecting && shown;
        if (next !== r.reported) { r.reported = next; for (const cb of r.cbs) cb(next); }
      }
    }, { rootMargin: '60px' }) : null,
    () => sharedVisIo, (o) => { sharedVisIo = o; },
    () => ({ intersecting: true, reported: !isDocHidden(), cbs: new Set() }),
    syncDocVisListener,
  );
}

/** Observes element border-box size changes via one shared ResizeObserver. */
export function observeResize(target, callback) {
  return addSharedObs(
    target, callback, resizeEntries,
    () => typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
      for (const e of entries) { const r = resizeEntries.get(e.target); if (r) for (const cb of r.cbs) cb(e); }
    }) : null,
    () => sharedRo, (o) => { sharedRo = o; },
    () => ({ cbs: new Set() }),
  );
}

/** Registers `(nowMs, dtSec)` on the single shared rAF loop; auto-stops when empty or tab hidden. */
export function addRafTask(fn) {
  if (typeof fn !== 'function') return () => {};
  rafTasks.add(fn); syncDocVisListener(); syncRafLoop();
  return () => { rafTasks.delete(fn); syncRafLoop(); syncDocVisListener(); };
}
