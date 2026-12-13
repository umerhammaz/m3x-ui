/**
 * M3X UI Core Runtime Helpers
 * Zero-dependency vanilla ES6+ utilities for component lifecycle,
 * accessibility, focus management, floating positioning, and safe DOM creation.
 */

const componentRegistry = new Map();
const instanceStore = new WeakMap();
const trackedTargets = new Set();
const trackedRefByTarget = new WeakMap();
const trackedRegistry =
  typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry((ref) => {
        trackedTargets.delete(ref);
      })
    : null;
const scrollLockMap = new WeakMap();
const escapeHandlers = [];
const activeFocusTraps = [];

let escapeListenerAttached = false;
let uidCounter = 0;
let liveRegions = null;
let liveSeq = { polite: 0, assertive: 0 };
let supportsDisplayTransitionCache;
let supportsTopLayerExitCache;
let supportsUserInvalidCache;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'details > summary:first-of-type',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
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

function isObjectLike(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function');
}

function isDomContainer(root) {
  return Boolean(
    root &&
      typeof root.querySelectorAll === 'function' &&
      (root.nodeType === 1 || root.nodeType === 9 || root.nodeType === 11),
  );
}

function trackTarget(el) {
  if (typeof WeakRef !== 'function' || trackedRefByTarget.has(el)) return;
  const ref = new WeakRef(el);
  trackedRefByTarget.set(el, ref);
  trackedTargets.add(ref);
  trackedRegistry?.register(el, ref, ref);
}

function untrackTarget(el) {
  const ref = trackedRefByTarget.get(el);
  if (!ref) return;
  trackedRefByTarget.delete(el);
  trackedTargets.delete(ref);
  trackedRegistry?.unregister(ref);
}

function isTargetInRoot(root, target) {
  if (!root || !target) return false;
  if (target === root) return true;
  if (typeof target.nodeType === 'number') {
    if (typeof root.contains === 'function') {
      return root.contains(target);
    }
    let cur = target.parentNode;
    while (cur) {
      if (cur === root) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  return root.nodeType === 9;
}

/**
 * Registers a named component initializer function with an optional presence CSS selector.
 * When `selector` is provided, `initAll(root)` performs an O(1) presence check and skips
 * calling `initFn(root)` when no matching element exists inside `root`.
 * @param {string} name
 * @param {(root: ParentNode) => unknown} initFn
 * @param {string | null} [selector=null]
 * @returns {(root: ParentNode) => unknown}
 */
export function registerComponent(name, initFn, selector = null) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new TypeError('[m3x] Component name must be a non-empty string.');
  }
  if (typeof initFn !== 'function') {
    throw new TypeError(`[m3x] Component "${name}" initializer must be a function.`);
  }
  const normalizedSelector =
    typeof selector === 'string' && selector.trim() !== '' ? selector.trim() : null;
  componentRegistry.set(name, { initFn, selector: normalizedSelector });
  return initFn;
}

/**
 * Returns a snapshot array of all registered component names.
 * @returns {string[]}
 */
export function getRegisteredComponents() {
  return Array.from(componentRegistry.keys());
}

/**
 * Runs registered component initializers within `root` using per-component
 * error isolation and selector pre-filtering so absent components are skipped cleanly.
 * @param {ParentNode} [root=document]
 * @returns {{ initialized: string[], errors: Array<{ name: string, error: unknown }> }}
 */
export function initAll(root = typeof document !== 'undefined' ? document : null) {
  const initialized = [];
  const errors = [];

  if (!isDomContainer(root)) {
    return { initialized, errors };
  }

  const isElementRoot = root.nodeType === 1;

  for (const [name, { initFn, selector }] of componentRegistry.entries()) {
    try {
      if (selector) {
        const hasMatch =
          (isElementRoot && typeof root.matches === 'function' && root.matches(selector)) ||
          root.querySelector(selector) !== null;
        if (!hasMatch) continue;
      }
      initFn(root);
      initialized.push(name);
    } catch (error) {
      errors.push({ name, error });
      console.error(`[m3x] Failed to initialize component "${name}":`, error);
    }
  }

  return { initialized, errors };
}

/**
 * Cleanly destroys all tracked component instances inside `root` without `querySelectorAll('*')`,
 * pruning detached/GC'd WeakRefs automatically.
 * @param {ParentNode} [root=document]
 * @returns {{ destroyed: number }}
 */
export function destroyAll(root = typeof document !== 'undefined' ? document : null) {
  let destroyed = 0;
  if (!root) return { destroyed };

  for (const ref of Array.from(trackedTargets)) {
    const target = ref.deref();
    if (!target) {
      trackedTargets.delete(ref);
      continue;
    }
    const map = instanceStore.get(target);
    if (!map || map.size === 0) {
      untrackTarget(target);
      continue;
    }
    if (!isTargetInRoot(root, target)) continue;

    for (const [name, instance] of Array.from(map.entries())) {
      if (instanceStore.get(target)?.get(name) !== instance) continue;
      if (instance && typeof instance.destroy === 'function') {
        try {
          instance.destroy();
          destroyed += 1;
        } catch (error) {
          console.error(`[m3x] Failed to destroy component "${name}":`, error);
        }
      }
      deleteInstance(target, name);
    }
  }

  return { destroyed };
}

/**
 * Retrieves an existing component instance associated with an element.
 * @template T
 * @param {Element | object} el
 * @param {string} name
 * @returns {T | undefined}
 */
export function getInstance(el, name) {
  if (!isObjectLike(el) || typeof name !== 'string') return undefined;
  return instanceStore.get(el)?.get(name);
}

/**
 * Associates a component instance with an element in a WeakMap for idempotent init
 * and WeakRef-safe `destroyAll()` tracking.
 * @template T
 * @param {Element | object} el
 * @param {string} name
 * @param {T} instance
 * @returns {T}
 */
export function setInstance(el, name, instance) {
  if (!isObjectLike(el)) {
    throw new TypeError('[m3x] setInstance requires an object or DOM Element.');
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw new TypeError('[m3x] setInstance requires a non-empty component name.');
  }
  let map = instanceStore.get(el);
  if (!map) {
    map = new Map();
    instanceStore.set(el, map);
    trackTarget(el);
  }
  map.set(name, instance);
  return instance;
}

/**
 * Deletes a tracked component instance from an element.
 * @param {Element | object} el
 * @param {string} name
 * @returns {boolean}
 */
export function deleteInstance(el, name) {
  if (!isObjectLike(el) || typeof name !== 'string') return false;
  const map = instanceStore.get(el);
  if (!map) return false;
  const removed = map.delete(name);
  if (map.size === 0) {
    instanceStore.delete(el);
    untrackTarget(el);
  }
  return removed;
}

/**
 * Creates a leak-free event & cleanup scope backed by an AbortController.
 * Calling `cleanup()` (or `destroy()`) aborts listeners and runs custom cleanups once.
 */
export function createScope() {
  const controller = new AbortController();
  const cleanups = new Set();
  let cleaned = false;

  function on(target, event, handler, options) {
    if (!target || typeof target.addEventListener !== 'function' || typeof handler !== 'function') {
      return () => {};
    }
    if (cleaned || controller.signal.aborted) {
      return () => {};
    }

    const baseOpts =
      typeof options === 'boolean'
        ? { capture: options }
        : options && typeof options === 'object'
          ? { ...options }
          : {};

    let signal = controller.signal;
    let detachFallbackSignals = null;
    if (baseOpts.signal) {
      if (baseOpts.signal.aborted) {
        return () => {};
      }
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
        signal = AbortSignal.any([controller.signal, baseOpts.signal]);
      } else {
        const externalSignal = baseOpts.signal;
        const localController = new AbortController();
        const detach = () => {
          controller.signal.removeEventListener('abort', abortLocal);
          externalSignal.removeEventListener('abort', abortLocal);
        };
        const abortLocal = () => {
          detach();
          localController.abort();
        };
        controller.signal.addEventListener('abort', abortLocal, { once: true });
        externalSignal.addEventListener('abort', abortLocal, { once: true });
        detachFallbackSignals = detach;
        signal = localController.signal;
      }
    }

    const listenerOptions = { ...baseOpts, signal };
    target.addEventListener(event, handler, listenerOptions);

    return () => {
      detachFallbackSignals?.();
      target.removeEventListener(event, handler, Boolean(baseOpts.capture));
    };
  }

  function add(cleanupFn) {
    if (typeof cleanupFn !== 'function') {
      return () => {};
    }
    if (cleaned) {
      try {
        cleanupFn();
      } catch (err) {
        console.error('[m3x] Scope cleanup error:', err);
      }
      return () => {};
    }
    cleanups.add(cleanupFn);
    return () => cleanups.delete(cleanupFn);
  }

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    controller.abort();
    const pending = Array.from(cleanups);
    cleanups.clear();
    for (const fn of pending) {
      try {
        fn();
      } catch (err) {
        console.error('[m3x] Scope cleanup error:', err);
      }
    }
  }

  return {
    get signal() {
      return controller.signal;
    },
    get aborted() {
      return cleaned || controller.signal.aborted;
    },
    on,
    add,
    cleanup,
    destroy: cleanup,
  };
}

function documentHasLayout(doc) {
  const docEl = doc?.documentElement;
  if (!docEl || typeof docEl.getClientRects !== 'function' || typeof docEl.getBoundingClientRect !== 'function') {
    return false;
  }
  if (docEl.getClientRects().length === 0) return false;
  const rect = docEl.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0;
}

function isElementVisibleForFocus(element, getHasLayout = null) {
  if (!element || element.nodeType !== 1) return false;
  if (element.hasAttribute('disabled') || element.hidden) return false;
  try {
    if (typeof element.matches === 'function' && element.matches(':disabled')) return false;
  } catch {
    // Ignore environments without :disabled matcher support.
  }
  if (element.closest?.('[hidden], [inert], [aria-hidden="true"]')) return false;

  // Exclude elements nested inside a closed <details> except its own <summary>.
  let parentDetails = element.parentElement?.closest?.('details');
  while (parentDetails) {
    if (!parentDetails.open) {
      const firstSummary = parentDetails.querySelector(':scope > summary');
      if (firstSummary !== element && !firstSummary?.contains(element)) {
        return false;
      }
    }
    parentDetails = parentDetails.parentElement?.closest?.('details');
  }

  const win = element.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (win && typeof win.getComputedStyle === 'function') {
    const style = win.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    if (style.display !== 'contents') {
      const hasLayout =
        typeof getHasLayout === 'function'
          ? getHasLayout()
          : getHasLayout === null
            ? documentHasLayout(element.ownerDocument)
            : getHasLayout;
      if (hasLayout && element.getClientRects().length === 0) {
        return false;
      }
    }
  }

  return true;
}

function getFocusableDescendants(container) {
  if (!isDomContainer(container)) return [];
  if (
    container.nodeType === 1 &&
    (container.hidden ||
      container.hasAttribute?.('inert') ||
      container.closest?.('[hidden], [inert], [aria-hidden="true"]'))
  ) {
    return [];
  }
  const doc = container.ownerDocument || (typeof document !== 'undefined' ? document : null);
  let cachedHasLayout = null;
  const getHasLayout = () => (cachedHasLayout ??= documentHasLayout(doc));
  const candidates = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
  const visible = candidates.filter((node) => {
    const rawTab = node.getAttribute('tabindex');
    if (rawTab !== null && Number.parseInt(rawTab, 10) < 0) return false;
    return isElementVisibleForFocus(node, getHasLayout);
  });

  // Match native browser Tab order for radio groups: only the checked radio (or first enabled radio)
  // per radio group (scoped by form owner) is a sequential Tab stop.
  const formIds = new Map();
  let nextFormId = 1;
  const radioKey = (node) => {
    if (!node.form) return `doc:${node.name}`;
    let fid = formIds.get(node.form);
    if (!fid) {
      fid = nextFormId++;
      formIds.set(node.form, fid);
    }
    return `f${fid}:${node.name}`;
  };

  const checkedRadios = new Map();
  const seenRadioGroup = new Set();
  for (const node of visible) {
    if (node.tagName === 'INPUT' && node.type === 'radio' && node.name) {
      const groupKey = radioKey(node);
      if (node.checked && !checkedRadios.has(groupKey)) {
        checkedRadios.set(groupKey, node);
      }
    }
  }

  return visible.filter((node) => {
    if (node.tagName === 'INPUT' && node.type === 'radio' && node.name) {
      const groupKey = radioKey(node);
      const checked = checkedRadios.get(groupKey);
      if (checked) return node === checked;
      if (seenRadioGroup.has(groupKey)) return false;
      seenRadioGroup.add(groupKey);
    }
    return true;
  });
}

function resolveInitialFocusTarget(container, initialFocus, focusables) {
  let candidate = null;
  if (typeof initialFocus === 'function') {
    candidate = initialFocus(container, focusables);
  } else if (typeof initialFocus === 'string') {
    candidate = container.querySelector(initialFocus);
  } else if (initialFocus && initialFocus.nodeType === 1) {
    candidate = initialFocus;
  }

  if (candidate && container.contains(candidate) && isElementVisibleForFocus(candidate)) {
    return candidate;
  }
  return focusables[0] ?? container;
}

/**
 * Traps keyboard Tab navigation inside `container` and restores focus on release.
 * Safely handles empty containers by focusing the container itself.
 * @param {HTMLElement} container
 * @param {{
 *   initialFocus?: HTMLElement | string | ((container: HTMLElement, focusables: HTMLElement[]) => HTMLElement | null),
 *   restoreFocus?: boolean,
 *   returnFocusTo?: HTMLElement | null,
 *   preventScroll?: boolean,
 * }} [options]
 */
export function trapFocus(container, options = {}) {
  if (!container || container.nodeType !== 1) {
    return { activate() {}, release() {} };
  }

  const {
    initialFocus = null,
    restoreFocus = true,
    returnFocusTo = null,
    preventScroll = false,
  } = options;

  let active = false;
  let scope = null;
  let previouslyFocused = null;
  let addedTabIndex = false;
  let previousTabIndex = null;
  const trapToken = {};

  function isTopmostTrap() {
    return activeFocusTraps.length > 0 && activeFocusTraps[activeFocusTraps.length - 1] === trapToken;
  }

  function removeFromTrapStack() {
    const idx = activeFocusTraps.lastIndexOf(trapToken);
    if (idx !== -1) activeFocusTraps.splice(idx, 1);
  }

  function ensureContainerFocusable() {
    if (!container.hasAttribute('tabindex')) {
      previousTabIndex = null;
      addedTabIndex = true;
      container.setAttribute('tabindex', '-1');
    } else if (!addedTabIndex) {
      previousTabIndex = container.getAttribute('tabindex');
    }
  }

  function focusElement(target) {
    if (!target || typeof target.focus !== 'function') return;
    if (target === container) {
      ensureContainerFocusable();
    }
    try {
      target.focus({ preventScroll });
    } catch {
      target.focus();
    }
  }

  function handleKeydown(event) {
    if (event.key !== 'Tab' || !isTopmostTrap()) return;
    if (container.isConnected === false) {
      release();
      return;
    }

    const focusables = getFocusableDescendants(container);
    if (focusables.length === 0) {
      event.preventDefault();
      focusElement(container);
      return;
    }

    const doc = container.ownerDocument || document;
    const current = doc.activeElement;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (!container.contains(current) || current === container) {
      event.preventDefault();
      focusElement(event.shiftKey ? last : first);
      return;
    }

    if (event.shiftKey && current === first) {
      event.preventDefault();
      focusElement(last);
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      focusElement(first);
    }
  }

  function handleFocusIn(event) {
    if (!isTopmostTrap()) return;
    if (container.isConnected === false) {
      release();
      return;
    }
    const target = event.target;
    if (!target || container.contains(target)) return;
    const focusables = getFocusableDescendants(container);
    focusElement(focusables[0] ?? container);
  }

  function activate() {
    if (active) return;
    active = true;
    removeFromTrapStack();
    activeFocusTraps.push(trapToken);

    const doc = container.ownerDocument || document;
    previouslyFocused = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;

    scope = createScope();
    scope.on(doc, 'keydown', handleKeydown, true);
    scope.on(doc, 'focusin', handleFocusIn, true);

    const focusables = getFocusableDescendants(container);
    const target = resolveInitialFocusTarget(container, initialFocus, focusables);
    focusElement(target);
  }

  function release() {
    if (!active) return;
    active = false;
    removeFromTrapStack();

    scope?.cleanup();
    scope = null;

    if (addedTabIndex) {
      if (previousTabIndex === null) {
        container.removeAttribute('tabindex');
      } else {
        container.setAttribute('tabindex', previousTabIndex);
      }
      addedTabIndex = false;
      previousTabIndex = null;
    }

    if (restoreFocus) {
      const returnTarget = returnFocusTo ?? previouslyFocused;
      if (returnTarget && returnTarget.isConnected && typeof returnTarget.focus === 'function') {
        try {
          returnTarget.focus({ preventScroll });
        } catch {
          returnTarget.focus();
        }
      }
    }
    previouslyFocused = null;
  }

  return { activate, release };
}

/**
 * Returns `true` if the element is disabled or inside a `[hidden]`/`[inert]` subtree.
 * @param {Element | null | undefined} el
 * @returns {boolean}
 */
export function isDisabledElement(el) {
  if (
    !el ||
    el.nodeType !== 1 ||
    el.hasAttribute?.('disabled') ||
    el.getAttribute?.('aria-disabled') === 'true' ||
    el.hidden ||
    Boolean(el.closest?.('[hidden], [inert]'))
  ) {
    return true;
  }
  try {
    return typeof el.matches === 'function' && el.matches(':disabled');
  } catch {
    return false;
  }
}

/**
 * Returns `true` when `el` resolves to RTL text direction.
 * @param {Element | null | undefined} el
 * @returns {boolean}
 */
export function isRtl(el) {
  if (!el || el.nodeType !== 1) return false;
  const doc = el.ownerDocument;
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  if (el.isConnected !== false && win && typeof win.getComputedStyle === 'function') {
    const dir = win.getComputedStyle(el)?.direction;
    if (dir) return dir === 'rtl';
  }
  return el.closest?.('[dir]')?.getAttribute?.('dir')?.toLowerCase() === 'rtl';
}

/**
 * Memoized feature probe for `transition-behavior: allow-discrete` on `display`.
 * @returns {boolean}
 */
export function canTransitionDisplay() {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const getCS = window.getComputedStyle || globalThis.getComputedStyle;
  if (typeof getCS !== 'function') return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getCS(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getCS(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

/**
 * Memoized feature probe for native CSS top-layer exit transitions (`overlay: auto` + discrete `display`).
 * @returns {boolean}
 */
export function supportsTopLayerExit() {
  if (supportsTopLayerExitCache !== undefined) return supportsTopLayerExitCache;
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) {
    return false;
  }
  supportsTopLayerExitCache = Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
  return supportsTopLayerExitCache;
}

/**
 * Memoized feature probe for CSS `:user-invalid` pseudo-class support.
 * @returns {boolean}
 */
export function supportsUserInvalid() {
  if (supportsUserInvalidCache !== undefined) return supportsUserInvalidCache;
  const cssApi = typeof CSS !== 'undefined' ? CSS : typeof window !== 'undefined' ? window.CSS : undefined;
  if (!cssApi || typeof cssApi.supports !== 'function') {
    return false;
  }
  supportsUserInvalidCache = Boolean(cssApi.supports('selector(:user-invalid)'));
  return supportsUserInvalidCache;
}

/**
 * Resolves once all active WAAPI animations on `el` settle or `fallbackMs` elapses.
 * @param {Element | null | undefined} el
 * @param {number} [fallbackMs=350]
 * @param {{ subtree?: boolean }} [options]
 * @returns {Promise<void>}
 */
export function waitForAnimations(el, fallbackMs = 350, options = {}) {
  if (!el || typeof el.getAnimations !== 'function') {
    return Promise.resolve();
  }
  const anims = options?.subtree ? el.getAnimations({ subtree: true }) : el.getAnimations();
  if (!anims || anims.length === 0) {
    return Promise.resolve();
  }
  const ms = Number.isFinite(fallbackMs) && fallbackMs >= 0 ? fallbackMs : 350;
  let timerId = 0;
  return Promise.race([
    Promise.allSettled(anims.map((a) => a?.finished).filter(Boolean)),
    new Promise((resolve) => {
      timerId = setTimeout(resolve, ms);
    }),
  ]).finally(() => {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
  });
}

/**
 * Decrements the per-document scroll lock reference count and restores scroll when zero.
 * @param {Document | null} [doc=document]
 */
export function releaseScrollLock(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return;
  const state = scrollLockMap.get(doc);
  if (!state || state.count <= 0) return;
  state.count -= 1;
  if (state.count === 0) {
    scrollLockMap.delete(doc);
    const docEl = doc.documentElement;
    if (docEl?.style) {
      docEl.style.overflow = state.overflow;
      docEl.style.paddingInlineEnd = state.paddingInlineEnd;
    }
  }
}

/**
 * Acquires a ref-counted document scroll lock with scrollbar-gutter layout compensation.
 * Returns an idempotent `release()` function.
 * @param {Document | null} [doc=document]
 * @returns {() => void}
 */
export function acquireScrollLock(doc = typeof document !== 'undefined' ? document : null) {
  const docEl = doc?.documentElement;
  if (!docEl?.style) return () => {};

  let state = scrollLockMap.get(doc);
  if (!state) {
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const scrollbarWidth = win ? Math.max(0, (win.innerWidth || 0) - (docEl.clientWidth || 0)) : 0;
    state = {
      count: 0,
      overflow: docEl.style.overflow ?? '',
      paddingInlineEnd: docEl.style.paddingInlineEnd ?? '',
    };

    if (scrollbarWidth > 0) {
      if (win && typeof win.getComputedStyle === 'function') {
        const computed = win.getComputedStyle(docEl);
        const gutter = computed?.scrollbarGutter || '';
        if (!gutter.includes('stable')) {
          const basePad = Number.parseFloat(computed?.paddingInlineEnd) || 0;
          docEl.style.paddingInlineEnd = `${basePad + scrollbarWidth}px`;
        }
      } else {
        const basePad = Number.parseFloat(docEl.style.paddingInlineEnd) || 0;
        docEl.style.paddingInlineEnd = `${basePad + scrollbarWidth}px`;
      }
    }
    docEl.style.overflow = 'hidden';
    scrollLockMap.set(doc, state);
  }

  state.count += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseScrollLock(doc);
  };
}

/**
 * Creates a typeahead controller supporting multi-character prefix matching and
 * repeated single-character cycling (`"s"`, `"s"` -> next S item).
 * @template T
 * @param {{
 *   getItems: () => T[],
 *   getLabel?: (item: T) => string,
 *   onMatch?: (item: T, index: number) => void,
 *   getActiveIndex?: ((items: T[]) => number) | null,
 *   timeoutMs?: number,
 * }} [options]
 * @returns {{ handleKey: (key: string, fromIndex?: number) => boolean, reset: () => void }}
 */
export function createTypeahead({
  getItems,
  getLabel = (item) => String(item?.textContent ?? '').trim(),
  onMatch,
  getActiveIndex = null,
  timeoutMs = 500,
} = {}) {
  let buffer = '';
  let timerId = 0;
  let lastMatchedIndex = -1;

  function reset() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
    buffer = '';
    lastMatchedIndex = -1;
  }

  function scheduleReset() {
    if (timerId) clearTimeout(timerId);
    timerId = setTimeout(() => {
      timerId = 0;
      buffer = '';
      lastMatchedIndex = -1;
    }, timeoutMs);
  }

  function handleKey(key, fromIndex = -1) {
    if (typeof key !== 'string' || key.length !== 1 || /\s/.test(key)) {
      return false;
    }
    const items = typeof getItems === 'function' ? getItems() : [];
    if (!items || items.length === 0) return false;

    const char = key.toLowerCase();
    const isRepeatChar = buffer.length > 0 && buffer === char;
    buffer = isRepeatChar ? char : buffer + char;
    scheduleReset();

    const rawActive =
      typeof fromIndex === 'number' && fromIndex >= 0
        ? fromIndex
        : typeof getActiveIndex === 'function'
          ? getActiveIndex(items)
          : -1;
    const currentIndex = rawActive >= 0 && rawActive < items.length ? rawActive : lastMatchedIndex;

    const findMatchIndex = (query, start) => {
      const len = items.length;
      for (let i = 0; i < len; i += 1) {
        const idx = (start + i) % len;
        const label = String(getLabel(items[idx]) ?? '').trim().toLowerCase();
        if (label.startsWith(query)) {
          return idx;
        }
      }
      return -1;
    };

    const startIndex =
      buffer.length === 1
        ? (currentIndex + 1 + items.length) % items.length
        : currentIndex >= 0
          ? currentIndex
          : 0;

    let matchIndex = findMatchIndex(buffer, startIndex);
    if (matchIndex === -1 && buffer.length > 1) {
      buffer = char;
      const fallbackStart = (currentIndex + 1 + items.length) % items.length;
      matchIndex = findMatchIndex(char, fallbackStart);
    }

    if (matchIndex === -1) return false;
    lastMatchedIndex = matchIndex;
    onMatch?.(items[matchIndex], matchIndex);
    return true;
  }

  return { handleKey, reset };
}

function isTextEditableTarget(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.isContentEditable) return true;
  if (node.tagName === 'TEXTAREA') return true;
  if (node.tagName === 'INPUT') {
    const type = String(node.type || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

/**
 * Manages roving tabindex across composite widgets (tabs, toolbars, menus, radio groups).
 * Skips `[disabled]` and `[aria-disabled="true"]` items and respects RTL direction.
 * @param {HTMLElement} container
 * @param {string} itemSelector
 * @param {{
 *   orientation?: 'horizontal' | 'vertical' | 'both',
 *   wrap?: boolean,
 *   onSelect?: (el: HTMLElement) => void,
 * }} [options]
 */
export function createRovingTabindex(container, itemSelector, options = {}) {
  if (!container || container.nodeType !== 1 || typeof itemSelector !== 'string' || !itemSelector.trim()) {
    return { refresh() {}, setActive() {}, destroy() {} };
  }

  const {
    orientation = 'horizontal',
    wrap = true,
    onSelect = null,
  } = options;

  const scope = createScope();
  let activeEl = null;

  function queryItems() {
    return Array.from(container.querySelectorAll(itemSelector));
  }

  function queryEnabledItems() {
    return queryItems().filter((item) => !isDisabledElement(item));
  }

  function syncTabIndices(target) {
    const allItems = queryItems();
    const enabled = allItems.filter((item) => !isDisabledElement(item));
    if (enabled.length === 0) {
      for (const item of allItems) {
        if (item.getAttribute('tabindex') !== '-1') {
          item.setAttribute('tabindex', '-1');
        }
      }
      activeEl = null;
      return null;
    }

    const nextActive = target && enabled.includes(target)
      ? target
      : activeEl && enabled.includes(activeEl)
        ? activeEl
        : enabled.find((item) => item.getAttribute('tabindex') === '0') ?? enabled[0];

    activeEl = nextActive;
    for (const item of allItems) {
      const desired = item === nextActive ? '0' : '-1';
      if (item.getAttribute('tabindex') !== desired) {
        item.setAttribute('tabindex', desired);
      }
    }
    return nextActive;
  }

  function setActive(el, { focus = false } = {}) {
    const next = syncTabIndices(el);
    if (focus && next && typeof next.focus === 'function') {
      next.focus();
    }
    return next;
  }

  function refresh() {
    return syncTabIndices(activeEl);
  }

  function handleKeydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const item = event.target?.closest?.(itemSelector);
    if (!item || !container.contains(item)) return;
    if (event.target !== item && isTextEditableTarget(event.target)) return;

    const enabled = queryEnabledItems();
    if (enabled.length === 0) return;

    const rtl = isRtl(container);
    const allowHorizontal = orientation === 'horizontal' || orientation === 'both';
    const allowVertical = orientation === 'vertical' || orientation === 'both';

    let step = 0;
    let jumpTo = null;

    switch (event.key) {
      case 'ArrowRight':
        if (allowHorizontal) step = rtl ? -1 : 1;
        break;
      case 'ArrowLeft':
        if (allowHorizontal) step = rtl ? 1 : -1;
        break;
      case 'ArrowDown':
        if (allowVertical) step = 1;
        break;
      case 'ArrowUp':
        if (allowVertical) step = -1;
        break;
      case 'Home':
        jumpTo = 0;
        break;
      case 'End':
        jumpTo = enabled.length - 1;
        break;
      default:
        return;
    }

    if (step === 0 && jumpTo === null) return;

    event.preventDefault();

    const currentIndex = enabled.indexOf(item);
    let targetIndex;

    if (jumpTo !== null) {
      targetIndex = jumpTo;
    } else if (currentIndex === -1) {
      targetIndex = step > 0 ? 0 : enabled.length - 1;
    } else {
      targetIndex = currentIndex + step;
      if (wrap) {
        targetIndex = (targetIndex + enabled.length) % enabled.length;
      } else {
        targetIndex = Math.max(0, Math.min(enabled.length - 1, targetIndex));
      }
    }

    const nextItem = enabled[targetIndex];
    if (nextItem) {
      setActive(nextItem, { focus: true });
      if (typeof onSelect === 'function') {
        onSelect(nextItem);
      }
    }
  }

  function handleFocusIn(event) {
    const item = event.target?.closest?.(itemSelector);
    if (!item || !container.contains(item) || isDisabledElement(item)) return;
    syncTabIndices(item);
  }

  syncTabIndices(null);
  scope.on(container, 'keydown', handleKeydown);
  scope.on(container, 'focusin', handleFocusIn);

  return {
    refresh,
    setActive,
    destroy: () => scope.cleanup(),
  };
}

function parsePlacement(placement) {
  const validSides = new Set(['top', 'bottom', 'left', 'right']);
  const validAligns = new Set(['start', 'center', 'end']);
  const [rawSide = 'bottom', rawAlign = 'center'] = String(placement || 'bottom-start').split('-');
  const side = validSides.has(rawSide) ? rawSide : 'bottom';
  const align = validAligns.has(rawAlign) ? rawAlign : 'center';
  return { side, align };
}

function computeCoords(anchorRect, floatingSize, side, align, offset, isRtl = false) {
  let x = 0;
  let y = 0;

  if (side === 'bottom') {
    y = anchorRect.bottom + offset;
  } else if (side === 'top') {
    y = anchorRect.top - floatingSize.height - offset;
  } else if (side === 'right') {
    x = anchorRect.right + offset;
  } else {
    x = anchorRect.left - floatingSize.width - offset;
  }

  if (side === 'top' || side === 'bottom') {
    const resolvedAlign = isRtl
      ? align === 'start'
        ? 'end'
        : align === 'end'
          ? 'start'
          : 'center'
      : align;
    if (resolvedAlign === 'start') {
      x = anchorRect.left;
    } else if (resolvedAlign === 'end') {
      x = anchorRect.right - floatingSize.width;
    } else {
      x = anchorRect.left + (anchorRect.width - floatingSize.width) / 2;
    }
  } else {
    if (align === 'start') {
      y = anchorRect.top;
    } else if (align === 'end') {
      y = anchorRect.bottom - floatingSize.height;
    } else {
      y = anchorRect.top + (anchorRect.height - floatingSize.height) / 2;
    }
  }

  return { x, y };
}

function isInTopLayer(element) {
  if (!element || typeof element.matches !== 'function') return false;
  if (element.hasAttribute?.('popover')) {
    try {
      if (element.matches(':popover-open')) return true;
    } catch {
      // Ignore browsers lacking :popover-open selector support.
    }
  }
  if (element.tagName === 'DIALOG') {
    try {
      if (element.matches(':modal')) return true;
    } catch {
      // Ignore browsers lacking :modal selector support.
    }
  }
  return false;
}

function isFixedContainingBlock(el, win) {
  const s = win.getComputedStyle(el);
  if (!s) return false;
  if (s.transform && s.transform !== 'none') return true;
  if (s.perspective && s.perspective !== 'none') return true;
  if (s.filter && s.filter !== 'none') return true;
  if (s.backdropFilter && s.backdropFilter !== 'none') return true;
  if (s.translate && s.translate !== 'none') return true;
  if (s.scale && s.scale !== 'none') return true;
  if (s.rotate && s.rotate !== 'none') return true;
  if (s.contain && FIXED_CONTAIN_RE.test(s.contain)) return true;
  if (s.willChange && FIXED_WILL_CHANGE_RE.test(s.willChange)) return true;
  if (s.contentVisibility === 'auto') return true;
  return false;
}

function findFixedContainingBlock(element, win) {
  let parent = element.parentElement;
  const doc = element.ownerDocument;
  while (parent && parent !== doc?.documentElement && parent !== doc?.body) {
    if (isFixedContainingBlock(parent, win)) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Lightweight viewport-aware floating positioning helper with axis flipping,
 * clamping, RTL logical alignment, top-layer (:popover-open) awareness,
 * containing-block compensation, and rAF-coalesced scroll/resize updates.
 * @param {HTMLElement} anchor
 * @param {HTMLElement} floating
 * @param {{
 *   placement?: 'bottom-start' | 'bottom' | 'bottom-end' | 'top' | 'top-start' | 'top-end' | 'right' | 'right-start' | 'right-end' | 'left' | 'left-start' | 'left-end',
 *   offset?: number,
 *   padding?: number,
 *   autoUpdate?: boolean,
 * }} [options]
 */
export function positionFloating(anchor, floating, options = {}) {
  if (!anchor || !floating || anchor.nodeType !== 1 || floating.nodeType !== 1) {
    return { update() {}, destroy() {} };
  }

  const {
    placement = 'bottom-start',
    offset = 8,
    padding = 12,
    autoUpdate = true,
  } = options;

  const scope = createScope();
  const { side: preferredSide, align } = parsePlacement(placement);
  let pendingRaf = 0;

  function update() {
    if (anchor.isConnected === false || floating.isConnected === false) return;

    const doc = floating.ownerDocument || document;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const style = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(floating) : null;
    if (style && style.display === 'none') return;

    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 0;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 0;

    const anchorRect = anchor.getBoundingClientRect();

    // Prefer untransformed layout box dimensions so CSS entry scale animations
    // (e.g. transform: scale(0.94)) do not cause mis-alignment or viewport overflow.
    const hasOffsetBox =
      typeof floating.offsetWidth === 'number' &&
      floating.offsetWidth > 0 &&
      typeof floating.offsetHeight === 'number' &&
      floating.offsetHeight > 0;
    let fw = hasOffsetBox ? floating.offsetWidth : 0;
    let fh = hasOffsetBox ? floating.offsetHeight : 0;
    if (!hasOffsetBox) {
      const floatingRect = floating.getBoundingClientRect();
      fw = typeof floating.offsetWidth === 'number' && floating.offsetWidth > 0 ? floating.offsetWidth : floatingRect.width;
      fh = typeof floating.offsetHeight === 'number' && floating.offsetHeight > 0 ? floating.offsetHeight : floatingRect.height;
    }
    if (fw === 0 && fh === 0) return;

    const floatingSize = { width: fw, height: fh };
    const rtl = style?.direction ? style.direction === 'rtl' : isRtl(anchor);

    let side = preferredSide;
    let { x, y } = computeCoords(anchorRect, floatingSize, side, align, offset, rtl);

    // Flip primary axis if clipped by viewport and opposite side fits or offers more room.
    if (side === 'bottom' && y + fh > vh - padding) {
      const spaceAbove = anchorRect.top - padding;
      const spaceBelow = vh - padding - anchorRect.bottom;
      if (anchorRect.top - fh - offset >= padding || spaceAbove > spaceBelow) {
        side = 'top';
        ({ x, y } = computeCoords(anchorRect, floatingSize, side, align, offset, rtl));
      }
    } else if (side === 'top' && y < padding) {
      const spaceAbove = anchorRect.top - padding;
      const spaceBelow = vh - padding - anchorRect.bottom;
      if (anchorRect.bottom + fh + offset <= vh - padding || spaceBelow > spaceAbove) {
        side = 'bottom';
        ({ x, y } = computeCoords(anchorRect, floatingSize, side, align, offset, rtl));
      }
    } else if (side === 'right' && x + fw > vw - padding) {
      const spaceLeft = anchorRect.left - padding;
      const spaceRight = vw - padding - anchorRect.right;
      if (anchorRect.left - fw - offset >= padding || spaceLeft > spaceRight) {
        side = 'left';
        ({ x, y } = computeCoords(anchorRect, floatingSize, side, align, offset, rtl));
      }
    } else if (side === 'left' && x < padding) {
      const spaceLeft = anchorRect.left - padding;
      const spaceRight = vw - padding - anchorRect.right;
      if (anchorRect.right + fw + offset <= vw - padding || spaceRight > spaceLeft) {
        side = 'right';
        ({ x, y } = computeCoords(anchorRect, floatingSize, side, align, offset, rtl));
      }
    }

    const maxX = Math.max(padding, vw - fw - padding);
    const maxY = Math.max(padding, vh - fh - padding);
    let finalX = Math.max(padding, Math.min(maxX, x));
    let finalY = Math.max(padding, Math.min(maxY, y));

    const topLayer = isInTopLayer(floating);

    if (!topLayer && style && win) {
      if (style.position === 'fixed') {
        const cb = findFixedContainingBlock(floating, win);
        if (cb) {
          const cbRect = cb.getBoundingClientRect();
          const scaleX = cb.offsetWidth > 0 ? cbRect.width / cb.offsetWidth : 1;
          const scaleY = cb.offsetHeight > 0 ? cbRect.height / cb.offsetHeight : 1;
          finalX = (finalX - cbRect.left) / (scaleX || 1) - (cb.clientLeft || 0);
          finalY = (finalY - cbRect.top) / (scaleY || 1) - (cb.clientTop || 0);
        }
      } else if (style.position === 'absolute') {
        const op = floating.offsetParent;
        if (op && op !== doc.documentElement) {
          if (op === doc.body && win.getComputedStyle(op).position === 'static') {
            finalX += win.scrollX || 0;
            finalY += win.scrollY || 0;
          } else {
            const opRect = op.getBoundingClientRect();
            const scaleX = op.offsetWidth > 0 ? opRect.width / op.offsetWidth : 1;
            const scaleY = op.offsetHeight > 0 ? opRect.height / op.offsetHeight : 1;
            finalX = (finalX - opRect.left) / (scaleX || 1) - (op.clientLeft || 0) + (op.scrollLeft || 0);
            finalY = (finalY - opRect.top) / (scaleY || 1) - (op.clientTop || 0) + (op.scrollTop || 0);
          }
        } else {
          finalX += win.scrollX || 0;
          finalY += win.scrollY || 0;
        }
      }
    }

    // Clear opposite inset properties so RTL `inset-inline-start: 0` or UA `[popover]`
    // `inset: 0; margin: auto` cannot fight explicit left/top coordinates.
    const nextLeft = `${Math.round(finalX)}px`;
    const nextTop = `${Math.round(finalY)}px`;
    const nextPlacement = align === 'center' ? side : `${side}-${align}`;
    if (floating.style.right !== 'auto') floating.style.right = 'auto';
    if (floating.style.bottom !== 'auto') floating.style.bottom = 'auto';
    if (topLayer && floating.style.margin !== '0' && floating.style.margin !== '0px') {
      floating.style.margin = '0';
    }
    if (floating.style.left !== nextLeft) floating.style.left = nextLeft;
    if (floating.style.top !== nextTop) floating.style.top = nextTop;
    if (floating.dataset.placement !== nextPlacement) floating.dataset.placement = nextPlacement;
  }

  function scheduleUpdate() {
    if (pendingRaf || scope.aborted) return;
    if (typeof requestAnimationFrame === 'function') {
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0;
        if (!scope.aborted) update();
      });
    } else {
      update();
    }
  }

  scope.add(() => {
    if (pendingRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pendingRaf);
      pendingRaf = 0;
    }
  });

  update();

  if (autoUpdate && typeof window !== 'undefined') {
    scope.on(window, 'resize', scheduleUpdate, { passive: true });
    scope.on(window, 'scroll', scheduleUpdate, { capture: true, passive: true });
    if (window.visualViewport) {
      scope.on(window.visualViewport, 'resize', scheduleUpdate, { passive: true });
      scope.on(window.visualViewport, 'scroll', scheduleUpdate, { passive: true });
    }
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(scheduleUpdate);
      ro.observe(anchor);
      ro.observe(floating);
      scope.add(() => ro.disconnect());
    }
  }

  return {
    update,
    destroy: () => scope.cleanup(),
  };
}

function handleGlobalEscape(event) {
  if (
    event.key !== 'Escape' ||
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.keyCode === 229 ||
    escapeHandlers.length === 0
  ) {
    return;
  }

  const topHandler = escapeHandlers.pop();
  syncEscapeListener();

  if (typeof topHandler !== 'function') return;

  try {
    const result = topHandler(event);
    if (result === false && !escapeHandlers.includes(topHandler)) {
      escapeHandlers.push(topHandler);
      syncEscapeListener();
    }
  } catch (err) {
    console.error('[m3x] escapeStack handler error:', err);
  }
}

function syncEscapeListener() {
  if (typeof document === 'undefined') return;

  if (escapeHandlers.length > 0 && !escapeListenerAttached) {
    document.addEventListener('keydown', handleGlobalEscape);
    escapeListenerAttached = true;
  } else if (escapeHandlers.length === 0 && escapeListenerAttached) {
    document.removeEventListener('keydown', handleGlobalEscape);
    escapeListenerAttached = false;
  }
}

/**
 * LIFO Escape stack ensuring pressing Escape dismisses only the topmost open overlay.
 */
export const escapeStack = {
  /**
   * Pushes a dismiss handler onto the top of the Escape stack.
   * @param {(event: KeyboardEvent) => unknown} fn
   * @returns {() => void}
   */
  push(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('[m3x] escapeStack.push expects a function.');
    }
    const existingIndex = escapeHandlers.indexOf(fn);
    if (existingIndex !== -1) {
      escapeHandlers.splice(existingIndex, 1);
    }
    escapeHandlers.push(fn);
    syncEscapeListener();
    return () => escapeStack.remove(fn);
  },

  /**
   * Removes a handler from the Escape stack.
   * @param {(event: KeyboardEvent) => unknown} fn
   * @returns {boolean}
   */
  remove(fn) {
    const index = escapeHandlers.indexOf(fn);
    if (index === -1) return false;
    escapeHandlers.splice(index, 1);
    syncEscapeListener();
    return true;
  },

  get size() {
    return escapeHandlers.length;
  },
};

function ensureLiveRegions() {
  if (typeof document === 'undefined' || !document.body) return null;

  if (liveRegions && liveRegions.polite.isConnected && liveRegions.assertive.isConnected) {
    return liveRegions;
  }

  const createRegion = (politeness) => {
    const node = document.createElement('div');
    node.setAttribute('role', politeness === 'assertive' ? 'alert' : 'status');
    node.setAttribute('aria-live', politeness);
    node.setAttribute('aria-atomic', 'true');
    node.setAttribute('data-m3x-announcer', politeness);
    Object.assign(node.style, {
      position: 'fixed',
      width: '1px',
      height: '1px',
      margin: '-1px',
      padding: '0',
      border: '0',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
      pointerEvents: 'none',
    });
    document.body.appendChild(node);
    return node;
  };

  liveRegions = {
    polite: createRegion('polite'),
    assertive: createRegion('assertive'),
  };
  return liveRegions;
}

/**
 * Announces a status message via lazy singleton visually-hidden ARIA live regions.
 * @param {string} message
 * @param {'polite' | 'assertive'} [politeness='polite']
 */
export function announce(message, politeness = 'polite') {
  const text = message == null ? '' : String(message).trim();
  if (!text) return;

  const regions = ensureLiveRegions();
  if (!regions) return;

  const level = politeness === 'assertive' ? 'assertive' : 'polite';
  const region = regions[level];
  const seq = ++liveSeq[level];

  // Clear first and delay briefly so repeated messages re-trigger reliably
  // and do not collide with immediate focus speech announcements.
  region.textContent = '';
  setTimeout(() => {
    if (liveSeq[level] === seq && region.isConnected) {
      region.textContent = text;
    }
  }, 32);
}

/**
 * Generates a unique DOM-safe identifier with an optional prefix.
 * @param {string} [prefix='m3x']
 * @returns {string}
 */
export function uid(prefix = 'm3x') {
  const safePrefix =
    typeof prefix === 'string' && /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(prefix)
      ? prefix
      : 'm3x';
  let id = `${safePrefix}-${++uidCounter}`;
  if (typeof document !== 'undefined') {
    while (document.getElementById(id)) {
      id = `${safePrefix}-${++uidCounter}`;
    }
  }
  return id;
}

function appendChildren(parent, children) {
  if (children == null || typeof children === 'boolean') return;
  if (Array.isArray(children)) {
    for (const child of children) {
      appendChildren(parent, child);
    }
    return;
  }
  if (typeof Node !== 'undefined' && children instanceof Node) {
    parent.appendChild(children);
  } else {
    const doc = parent.ownerDocument || document;
    parent.appendChild(doc.createTextNode(String(children)));
  }
}

/**
 * Safe DOM element factory that constructs elements without `innerHTML`,
 * strips string `on*` event attributes, binds function listeners via `addEventListener`,
 * and inserts text via `document.createTextNode`.
 * @param {string} tag
 * @param {Record<string, unknown>} [attrs]
 * @param {unknown} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  if (typeof document === 'undefined') {
    throw new Error('[m3x] el() requires a browser document.');
  }
  if (typeof tag !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(tag)) {
    throw new TypeError(`[m3x] Invalid tag name "${String(tag)}".`);
  }
  if (BLOCKED_TAGS.has(tag.toLowerCase())) {
    throw new TypeError(`[m3x] Disallowed tag name "${tag}".`);
  }

  const node = document.createElement(tag);

  if (attrs && typeof attrs === 'object') {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;

      const lower = key.toLowerCase();
      if (BLOCKED_ATTRS.has(lower)) continue;

      if (lower.startsWith('on')) {
        if (lower.length > 2 && typeof value === 'function') {
          node.addEventListener(lower.slice(2), value);
        }
        continue;
      }

      if (key === 'class' || key === 'className') {
        node.setAttribute('class', String(value));
        continue;
      }

      if (key === 'text' || key === 'textContent') {
        node.textContent = String(value);
        continue;
      }

      if (key === 'style') {
        if (typeof value === 'string') {
          if (!UNSAFE_STYLE_RE.test(value.replace(/[\u0000-\u0020]+/g, ''))) {
            node.setAttribute('style', value);
          }
        } else if (typeof value === 'object') {
          for (const [prop, propVal] of Object.entries(value)) {
            if (propVal == null || FORBIDDEN_KEYS.has(prop)) continue;
            const strVal = String(propVal);
            if (UNSAFE_STYLE_RE.test(strVal.replace(/[\u0000-\u0020]+/g, ''))) continue;
            if (prop.startsWith('--')) {
              node.style.setProperty(prop, strVal);
            } else {
              node.style[prop] = strVal;
            }
          }
        }
        continue;
      }

      if (key === 'dataset' && typeof value === 'object') {
        for (const [dataKey, dataVal] of Object.entries(value)) {
          if (dataVal != null && !FORBIDDEN_KEYS.has(dataKey)) {
            node.dataset[dataKey] = String(dataVal);
          }
        }
        continue;
      }

      if (URI_ATTRS.has(lower) && UNSAFE_URI_RE.test(String(value).replace(/[\u0000-\u0020]+/g, ''))) {
        continue;
      }

      if (key === 'value' || key === 'checked' || key === 'selected' || key === 'disabled') {
        node[key] = value;
        if (typeof value === 'boolean') {
          if (value) node.setAttribute(key, '');
        } else {
          node.setAttribute(key, String(value));
        }
        continue;
      }

      node.setAttribute(key, value === true ? '' : String(value));
    }
  }

  appendChildren(node, children);
  return node;
}

/**
 * Checks whether the user prefers reduced motion via media query.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
