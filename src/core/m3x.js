/**
 * M3X UI Core Runtime Helpers
 * Zero-dependency vanilla ES6+ utilities for component lifecycle,
 * accessibility, focus management, floating positioning, and safe DOM creation.
 */

const componentRegistry = new Map();
const instanceStore = new WeakMap();
const escapeHandlers = [];

let escapeListenerAttached = false;
let uidCounter = 0;
let liveRegions = null;
let liveSeq = { polite: 0, assertive: 0 };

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

const BLOCKED_ATTRS = new Set(['innerhtml', 'outerhtml', 'srcdoc']);
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;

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

/**
 * Registers a named component initializer function.
 * @param {string} name
 * @param {(root: ParentNode) => unknown} initFn
 * @returns {(root: ParentNode) => unknown}
 */
export function registerComponent(name, initFn) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new TypeError('[m3x] Component name must be a non-empty string.');
  }
  if (typeof initFn !== 'function') {
    throw new TypeError(`[m3x] Component "${name}" initializer must be a function.`);
  }
  componentRegistry.set(name, initFn);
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
 * Runs all registered component initializers within `root` using per-component
 * error isolation so a single failure does not break other components.
 * @param {ParentNode} [root=document]
 * @returns {{ initialized: string[], errors: Array<{ name: string, error: unknown }> }}
 */
export function initAll(root = typeof document !== 'undefined' ? document : null) {
  const initialized = [];
  const errors = [];

  if (!isDomContainer(root)) {
    return { initialized, errors };
  }

  for (const [name, initFn] of componentRegistry.entries()) {
    try {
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
 * Associates a component instance with an element in a WeakMap for idempotent init.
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
    if (baseOpts.signal) {
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
        signal = AbortSignal.any([controller.signal, baseOpts.signal]);
      } else {
        const externalSignal = baseOpts.signal;
        if (externalSignal.aborted) {
          return () => {};
        }
        const localController = new AbortController();
        const abortLocal = () => localController.abort();
        controller.signal.addEventListener('abort', abortLocal, { once: true });
        externalSignal.addEventListener('abort', abortLocal, { once: true });
        signal = localController.signal;
      }
    }

    const listenerOptions = { ...baseOpts, signal };
    target.addEventListener(event, handler, listenerOptions);

    return () => {
      target.removeEventListener(event, handler, listenerOptions);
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
    for (const fn of cleanups) {
      try {
        fn();
      } catch (err) {
        console.error('[m3x] Scope cleanup error:', err);
      }
    }
    cleanups.clear();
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

function isElementVisibleForFocus(element) {
  if (!element || element.nodeType !== 1) return false;
  if (element.hasAttribute('disabled') || element.hidden) return false;
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;

  // Exclude elements nested inside a closed <details> except its own <summary>.
  let parentDetails = element.parentElement?.closest('details');
  while (parentDetails) {
    if (!parentDetails.open) {
      const firstSummary = parentDetails.querySelector(':scope > summary');
      if (firstSummary !== element && !firstSummary?.contains(element)) {
        return false;
      }
    }
    parentDetails = parentDetails.parentElement?.closest('details');
  }

  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    // Check geometric boxes only when the document actually has layout geometry.
    const doc = element.ownerDocument;
    const hasLayout = (doc?.documentElement?.getClientRects?.().length ?? 0) > 0 &&
      (doc.documentElement.getBoundingClientRect().width > 0 || doc.documentElement.getBoundingClientRect().height > 0);
    if (hasLayout && style.display !== 'contents' && element.getClientRects().length === 0) {
      return false;
    }
  }

  return true;
}

function getFocusableDescendants(container) {
  if (!isDomContainer(container)) return [];
  const candidates = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
  return candidates.filter((node) => {
    if (!isElementVisibleForFocus(node)) return false;
    const rawTab = node.getAttribute('tabindex');
    if (rawTab !== null && Number.parseInt(rawTab, 10) < 0) return false;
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
    if (event.key !== 'Tab') return;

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
    const target = event.target;
    if (!target || container.contains(target)) return;
    const focusables = getFocusableDescendants(container);
    focusElement(focusables[0] ?? container);
  }

  function activate() {
    if (active) return;
    active = true;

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

function isItemDisabled(el) {
  return (
    !el ||
    el.hasAttribute('disabled') ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.hidden ||
    Boolean(el.closest('[hidden], [inert]'))
  );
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
    return queryItems().filter((item) => !isItemDisabled(item));
  }

  function syncTabIndices(target) {
    const allItems = queryItems();
    const enabled = allItems.filter((item) => !isItemDisabled(item));
    if (enabled.length === 0) {
      for (const item of allItems) {
        item.setAttribute('tabindex', '-1');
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
      item.setAttribute('tabindex', item === nextActive ? '0' : '-1');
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

  function isRtl() {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      return window.getComputedStyle(container).direction === 'rtl';
    }
    return container.closest('[dir]')?.getAttribute('dir') === 'rtl';
  }

  function handleKeydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const item = event.target?.closest?.(itemSelector);
    if (!item || !container.contains(item)) return;

    const enabled = queryEnabledItems();
    if (enabled.length === 0) return;

    const rtl = isRtl();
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
    if (!item || !container.contains(item) || isItemDisabled(item)) return;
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

function computeCoords(anchorRect, floatingRect, side, align, offset) {
  let x = 0;
  let y = 0;

  if (side === 'bottom') {
    y = anchorRect.bottom + offset;
  } else if (side === 'top') {
    y = anchorRect.top - floatingRect.height - offset;
  } else if (side === 'right') {
    x = anchorRect.right + offset;
  } else {
    x = anchorRect.left - floatingRect.width - offset;
  }

  if (side === 'top' || side === 'bottom') {
    if (align === 'start') {
      x = anchorRect.left;
    } else if (align === 'end') {
      x = anchorRect.right - floatingRect.width;
    } else {
      x = anchorRect.left + (anchorRect.width - floatingRect.width) / 2;
    }
  } else {
    if (align === 'start') {
      y = anchorRect.top;
    } else if (align === 'end') {
      y = anchorRect.bottom - floatingRect.height;
    } else {
      y = anchorRect.top + (anchorRect.height - floatingRect.height) / 2;
    }
  }

  return { x, y };
}

/**
 * Lightweight viewport-aware floating positioning helper with axis flipping and clamping.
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

  function update() {
    const doc = floating.ownerDocument || document;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 0;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 0;

    const anchorRect = anchor.getBoundingClientRect();
    const floatingRect = floating.getBoundingClientRect();

    let side = preferredSide;
    let { x, y } = computeCoords(anchorRect, floatingRect, side, align, offset);

    // Flip primary axis if clipped by viewport and opposite side fits or offers more room.
    if (side === 'bottom' && y + floatingRect.height > vh - padding) {
      const spaceAbove = anchorRect.top - padding;
      const spaceBelow = vh - padding - anchorRect.bottom;
      if (anchorRect.top - floatingRect.height - offset >= padding || spaceAbove > spaceBelow) {
        side = 'top';
        ({ x, y } = computeCoords(anchorRect, floatingRect, side, align, offset));
      }
    } else if (side === 'top' && y < padding) {
      const spaceAbove = anchorRect.top - padding;
      const spaceBelow = vh - padding - anchorRect.bottom;
      if (anchorRect.bottom + floatingRect.height + offset <= vh - padding || spaceBelow > spaceAbove) {
        side = 'bottom';
        ({ x, y } = computeCoords(anchorRect, floatingRect, side, align, offset));
      }
    } else if (side === 'right' && x + floatingRect.width > vw - padding) {
      const spaceLeft = anchorRect.left - padding;
      const spaceRight = vw - padding - anchorRect.right;
      if (anchorRect.left - floatingRect.width - offset >= padding || spaceLeft > spaceRight) {
        side = 'left';
        ({ x, y } = computeCoords(anchorRect, floatingRect, side, align, offset));
      }
    } else if (side === 'left' && x < padding) {
      const spaceLeft = anchorRect.left - padding;
      const spaceRight = vw - padding - anchorRect.right;
      if (anchorRect.right + floatingRect.width + offset <= vw - padding || spaceRight > spaceLeft) {
        side = 'right';
        ({ x, y } = computeCoords(anchorRect, floatingRect, side, align, offset));
      }
    }

    const maxX = Math.max(padding, vw - floatingRect.width - padding);
    const maxY = Math.max(padding, vh - floatingRect.height - padding);
    let finalX = Math.max(padding, Math.min(maxX, x));
    let finalY = Math.max(padding, Math.min(maxY, y));

    if (win && typeof win.getComputedStyle === 'function') {
      const style = win.getComputedStyle(floating);
      if (style.position === 'absolute' && floating.offsetParent) {
        const op = floating.offsetParent;
        const opRect = op.getBoundingClientRect();
        finalX = finalX - opRect.left - (op.clientLeft || 0) + (op.scrollLeft || 0);
        finalY = finalY - opRect.top - (op.clientTop || 0) + (op.scrollTop || 0);
      }
    }

    floating.style.left = `${Math.round(finalX)}px`;
    floating.style.top = `${Math.round(finalY)}px`;
    floating.dataset.placement = align === 'center' ? side : `${side}-${align}`;
  }

  update();

  if (autoUpdate && typeof window !== 'undefined') {
    scope.on(window, 'resize', update, { passive: true });
    scope.on(window, 'scroll', update, { capture: true, passive: true });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(update);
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
  if (event.key !== 'Escape' || event.defaultPrevented || escapeHandlers.length === 0) {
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
  const regions = ensureLiveRegions();
  if (!regions) return;

  const level = politeness === 'assertive' ? 'assertive' : 'polite';
  const region = regions[level];
  const text = message == null ? '' : String(message);
  const seq = ++liveSeq[level];

  // Clear first so repeating identical messages still re-trigger AT announcements.
  region.textContent = '';
  const scheduleWrite =
    typeof requestAnimationFrame === 'function'
      ? (cb) => requestAnimationFrame(cb)
      : (cb) => setTimeout(cb, 16);

  scheduleWrite(() => {
    if (liveSeq[level] === seq && region.isConnected) {
      region.textContent = text;
    }
  });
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

  const node = document.createElement(tag);

  if (attrs && typeof attrs === 'object') {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;

      const lower = key.toLowerCase();
      if (BLOCKED_ATTRS.has(lower)) continue;

      if (lower.startsWith('on')) {
        if (typeof value === 'function') {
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
          node.setAttribute('style', value);
        } else if (typeof value === 'object') {
          for (const [prop, propVal] of Object.entries(value)) {
            if (propVal == null) continue;
            if (prop.startsWith('--')) {
              node.style.setProperty(prop, String(propVal));
            } else {
              node.style[prop] = String(propVal);
            }
          }
        }
        continue;
      }

      if (key === 'dataset' && typeof value === 'object') {
        for (const [dataKey, dataVal] of Object.entries(value)) {
          if (dataVal != null) {
            node.dataset[dataKey] = String(dataVal);
          }
        }
        continue;
      }

      if ((lower === 'href' || lower === 'src' || lower === 'action' || lower === 'formaction') &&
          UNSAFE_URI_RE.test(String(value).replace(/[\u0000-\u0020]+/g, ''))) {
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
