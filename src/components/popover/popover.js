/**
 * M3X Popover Component
 * Expressive floating popover supporting native HTML [popover] Top-Layer API
 * alongside JS-managed fallback (positionFloating, escapeStack, outside click,
 * beforetoggle pre-paint placement, light-dismiss double-toggle guard,
 * and [data-m3-popover-target] / [popovertarget] / [data-m3-popover-close]).
 */

import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'popover';
const POPOVER_SELECTOR = '.m3-popover';
const TARGET_SELECTOR = '[data-m3-popover-target]';
const NATIVE_TARGET_SELECTOR = '[popovertarget]';
const SELECTOR = `${POPOVER_SELECTOR}, ${TARGET_SELECTOR}, ${NATIVE_TARGET_SELECTOR}`;

const popoverTriggerCleanups = new WeakMap();

function linkPopoverTrigger(popEl, fn) {
  if (!popEl) return;
  let set = popoverTriggerCleanups.get(popEl);
  if (!set) {
    set = new Set();
    popoverTriggerCleanups.set(popEl, set);
  }
  set.add(fn);
}

function hasNativePopover(el) {
  return (
    Object.hasOwn(HTMLElement.prototype, 'popover') &&
    typeof el.showPopover === 'function' &&
    typeof el.hidePopover === 'function'
  );
}

function preassignPlacement(anchor, floating, placement = 'bottom-start', offset = 8, padding = 12, estW = 280, estH = 220) {
  if (!anchor || !floating || typeof anchor.getBoundingClientRect !== 'function') return;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  const rect = anchor.getBoundingClientRect();
  const [rawSide = 'bottom', rawAlign = 'center'] = String(placement || 'bottom-start').split('-');
  let side = rawSide === 'top' || rawSide === 'bottom' || rawSide === 'left' || rawSide === 'right' ? rawSide : 'bottom';
  const align = rawAlign === 'start' || rawAlign === 'end' || rawAlign === 'center' ? rawAlign : 'center';
  if (vw > 0 && vh > 0 && (rect.width > 0 || rect.height > 0)) {
    const fw = floating.offsetWidth > 0 ? floating.offsetWidth : estW;
    const fh = floating.offsetHeight > 0 ? floating.offsetHeight : estH;
    if (side === 'bottom' && rect.bottom + fh + offset > vh - padding && rect.top - padding > vh - padding - rect.bottom) {
      side = 'top';
    } else if (side === 'top' && rect.top - fh - offset < padding && vh - padding - rect.bottom > rect.top - padding) {
      side = 'bottom';
    } else if (side === 'right' && rect.right + fw + offset > vw - padding && rect.left - padding > vw - padding - rect.right) {
      side = 'left';
    } else if (side === 'left' && rect.left - fw - offset < padding && vw - padding - rect.right > rect.left - padding) {
      side = 'right';
    }
  }
  const next = align === 'center' ? side : `${side}-${align}`;
  if (floating.dataset && floating.dataset.placement !== next) {
    floating.dataset.placement = next;
  }
}

/**
 * Enhances a `.m3-popover` element with floating positioning, native popover sync,
 * and cross-browser Escape / outside-click fallback.
 * @param {HTMLElement} el
 * @param {{ placement?: string, offset?: number }} [options]
 */
export function createPopover(el, options = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/popover] createPopover requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const nativeSupported = hasNativePopover(el);

  const addedPopover = nativeSupported && !el.hasAttribute('popover');
  if (addedPopover) {
    el.setAttribute('popover', 'auto');
  }

  const popoverMode = el.getAttribute('popover') || 'auto';
  let triggerEl = null;
  let floatingHandle = null;
  let removeEscape = null;
  let outsideScope = null;
  let isOpenState = false;
  let isClosing = false;
  let programmaticClosing = false;
  let closeSeq = 0;
  let lastTriggerPointerDownAt = 0;
  let dismissedFromTrigger = false;

  function isCurrentlyOpen() {
    if (nativeSupported && el.hasAttribute('popover')) {
      try {
        return el.matches(':popover-open');
      } catch {
        return isOpenState;
      }
    }
    return isOpenState;
  }

  function syncExpanded(openFlag) {
    if (triggerEl) {
      triggerEl.setAttribute('aria-expanded', String(openFlag));
    }
  }

  function positionToTrigger(anchor = triggerEl) {
    if (!anchor) return;
    el.setAttribute('data-m3-positioned', 'true');
    const placement =
      anchor.getAttribute('data-m3-popover-placement') ||
      el.getAttribute('data-m3-popover-placement') ||
      options.placement ||
      'bottom-start';
    const offset = Number(el.getAttribute('data-m3-popover-offset') ?? options.offset ?? 8);

    floatingHandle?.destroy();
    floatingHandle = positionFloating(anchor, el, {
      placement,
      offset: Number.isFinite(offset) ? offset : 8,
      padding: 12,
      autoUpdate: true,
    });
  }

  function attachDismissHandlers() {
    if ((!nativeSupported || popoverMode === 'manual') && !removeEscape) {
      removeEscape = escapeStack.push((event) => {
        event.preventDefault();
        event.stopPropagation();
        close({ restoreFocus: true });
      });
    }

    if (!nativeSupported && popoverMode !== 'manual') {
      outsideScope?.cleanup();
      outsideScope = createScope();
      if (doc) {
        outsideScope.on(
          doc,
          'pointerdown',
          (event) => {
            if (!el.contains(event.target) && (!triggerEl || !triggerEl.contains(event.target))) {
              close({ restoreFocus: false });
            }
          },
          true,
        );
      }
    }
  }

  function cleanupOpenState({ restoreFocus = false, silent = false } = {}) {
    const wasOpen = isOpenState;
    isOpenState = false;
    isClosing = false;
    programmaticClosing = false;
    el.removeAttribute('data-closing');
    el.classList.remove('m3-popover--open');

    floatingHandle?.destroy();
    floatingHandle = null;

    outsideScope?.cleanup();
    outsideScope = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (!nativeSupported || !el.hasAttribute('popover')) {
      el.hidden = true;
    }

    syncExpanded(false);

    if (restoreFocus && triggerEl && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
      try {
        triggerEl.focus({ preventScroll: true });
      } catch {
        triggerEl.focus();
      }
    }

    if (wasOpen && !silent) {
      el.dispatchEvent(new CustomEvent('m3x:popover-close', { bubbles: true }));
    }
  }

  function open(invoker = triggerEl) {
    if (invoker) triggerEl = invoker;
    dismissedFromTrigger = false;

    if (isCurrentlyOpen() && !isClosing) {
      positionToTrigger(triggerEl);
      return;
    }

    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    programmaticClosing = false;
    isOpenState = true;
    el.hidden = false;
    el.classList.add('m3-popover--open');

    if (triggerEl) {
      const placement =
        triggerEl.getAttribute('data-m3-popover-placement') ||
        el.getAttribute('data-m3-popover-placement') ||
        options.placement ||
        'bottom-start';
      const rawOffset = Number(el.getAttribute('data-m3-popover-offset') ?? options.offset ?? 8);
      preassignPlacement(triggerEl, el, placement, Number.isFinite(rawOffset) ? rawOffset : 8, 12);
    }

    if (nativeSupported && el.hasAttribute('popover')) {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover(triggerEl ? { source: triggerEl } : undefined);
        }
      } catch {
        // Fallback already handled below
      }
    }

    positionToTrigger(triggerEl);
    syncExpanded(true);
    attachDismissHandlers();

    el.dispatchEvent(new CustomEvent('m3x:popover-open', { bubbles: true }));
  }

  function hideNativePopover() {
    if (nativeSupported && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore
      }
    }
  }

  async function close({ restoreFocus = false, immediate = false } = {}) {
    if (!isCurrentlyOpen() && !isOpenState) return;
    if (isClosing && !immediate) return;

    const seq = ++closeSeq;
    programmaticClosing = true;

    if (immediate) {
      hideNativePopover();
      cleanupOpenState({ restoreFocus });
      return;
    }

    if (!supportsTopLayerExit()) {
      isClosing = true;
      el.setAttribute('data-closing', '');
      await waitForAnimations(el, 400);
      if (seq !== closeSeq || !el.hasAttribute('data-closing')) {
        isClosing = false;
        programmaticClosing = false;
        return;
      }
    }

    hideNativePopover();
    cleanupOpenState({ restoreFocus });
  }

  // Synchronize before first paint to avoid (0, 0) flash on native [popovertarget]
  scope.on(el, 'beforetoggle', (event) => {
    if (event.newState === 'open') {
      closeSeq += 1;
      isClosing = false;
      programmaticClosing = false;
      dismissedFromTrigger = false;
      el.removeAttribute('data-closing');
      el.hidden = false;
      el.classList.add('m3-popover--open');
      if (event.source && event.source.nodeType === 1) {
        triggerEl = event.source;
      }
      positionToTrigger(triggerEl);
    } else if (event.newState === 'closed' && !programmaticClosing) {
      if (typeof performance !== 'undefined' && performance.now() - lastTriggerPointerDownAt < 80) {
        dismissedFromTrigger = true;
      }
    }
  });

  scope.on(el, 'toggle', (event) => {
    if (event.newState === 'open') {
      const wasOpen = isOpenState;
      closeSeq += 1;
      isOpenState = true;
      isClosing = false;
      el.removeAttribute('data-closing');
      el.hidden = false;
      el.classList.add('m3-popover--open');
      if (event.source && event.source.nodeType === 1) {
        triggerEl = event.source;
      }
      if (!floatingHandle) {
        positionToTrigger(triggerEl);
      }
      syncExpanded(true);
      attachDismissHandlers();
      if (!wasOpen) {
        el.dispatchEvent(new CustomEvent('m3x:popover-open', { bubbles: true }));
      }
    } else if (event.newState === 'closed') {
      cleanupOpenState({ restoreFocus: false });
    }
  });

  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.('[data-m3-popover-close]');
    if (closeBtn && el.contains(closeBtn)) {
      event.preventDefault();
      close({ restoreFocus: true });
    }
  });

  scope.add(() => {
    closeSeq += 1;
    dismissedFromTrigger = false;
    programmaticClosing = true;
    hideNativePopover();
    cleanupOpenState({ restoreFocus: false, silent: true });
    if (addedPopover) {
      el.removeAttribute('popover');
    }
  });

  const api = {
    el,
    open,
    close,
    toggle: (invoker = triggerEl) => {
      if (isCurrentlyOpen()) {
        close({ restoreFocus: true });
      } else {
        open(invoker);
      }
    },
    isOpen: isCurrentlyOpen,
    setTrigger: (trigger) => {
      triggerEl = trigger;
    },
    _markTriggerPointerDown: () => {
      lastTriggerPointerDownAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    },
    _consumeLightDismissGuard: () => {
      if (!dismissedFromTrigger) return false;
      dismissedFromTrigger = false;
      return true;
    },
    _clearLightDismissGuard: () => {
      dismissedFromTrigger = false;
    },
    destroy: () => {
      const linked = popoverTriggerCleanups.get(el);
      if (linked) {
        for (const fn of [...linked]) fn();
        linked.clear();
      }
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolvePopover(selector, root) {
  const doc = root?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!selector) return null;
  try {
    return root?.querySelector?.(selector) || doc?.querySelector?.(selector) || null;
  } catch {
    return null;
  }
}

function bindTargetTrigger(trigger, root) {
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const selector = trigger.getAttribute('data-m3-popover-target');
  const popEl = resolvePopover(selector, root);
  if (!popEl) return;

  const api = getInstance(popEl, COMPONENT_NAME) || createPopover(popEl);
  api.setTrigger(trigger);
  trigger.setAttribute('aria-expanded', String(api.isOpen()));
  if (popEl.id && !trigger.hasAttribute('aria-controls')) {
    trigger.setAttribute('aria-controls', popEl.id);
  }

  const scope = createScope();
  if (!trigger.hasAttribute('popovertarget')) {
    scope.on(
      trigger,
      'pointerdown',
      () => {
        api.setTrigger(trigger);
        if (api.isOpen()) {
          api._markTriggerPointerDown();
        } else {
          api._clearLightDismissGuard();
        }
      },
      true,
    );

    scope.on(trigger, 'pointercancel', () => api._clearLightDismissGuard());

    scope.on(trigger, 'click', (event) => {
      event.preventDefault();
      if (api._consumeLightDismissGuard()) {
        return;
      }
      api.toggle(trigger);
    });
  }

  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  linkPopoverTrigger(popEl, teardown);
  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

function bindNativeTrigger(nativeTrigger, root) {
  if (getInstance(nativeTrigger, COMPONENT_NAME)) return;
  const doc = nativeTrigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const targetId = nativeTrigger.getAttribute('popovertarget');
  const popEl = targetId && doc ? doc.getElementById(targetId) : null;
  if (!popEl || !popEl.classList.contains('m3-popover')) return;

  const api = getInstance(popEl, COMPONENT_NAME) || createPopover(popEl);
  api.setTrigger(nativeTrigger);
  nativeTrigger.setAttribute('aria-expanded', String(api.isOpen()));

  const scope = createScope();
  scope.on(nativeTrigger, 'pointerdown', () => api.setTrigger(nativeTrigger));
  scope.on(nativeTrigger, 'keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      api.setTrigger(nativeTrigger);
    }
  });

  const teardown = () => {
    scope.cleanup();
    deleteInstance(nativeTrigger, COMPONENT_NAME);
  };
  linkPopoverTrigger(popEl, teardown);
  setInstance(nativeTrigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-popover` elements and declarative `[data-m3-popover-target]` / `[popovertarget]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initPopover(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1) {
    if (root.matches(POPOVER_SELECTOR)) instances.push(createPopover(root));
    if (root.matches(TARGET_SELECTOR)) bindTargetTrigger(root, root.ownerDocument || document);
    if (root.matches(NATIVE_TARGET_SELECTOR)) bindNativeTrigger(root, root.ownerDocument || document);
  }

  for (const popEl of root.querySelectorAll(POPOVER_SELECTOR)) {
    instances.push(createPopover(popEl));
  }
  for (const trigger of root.querySelectorAll(TARGET_SELECTOR)) {
    bindTargetTrigger(trigger, root);
  }
  for (const nativeTrigger of root.querySelectorAll(NATIVE_TARGET_SELECTOR)) {
    bindNativeTrigger(nativeTrigger, root);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initPopover, SELECTOR);
