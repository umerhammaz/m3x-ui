/**
 * M3X Popover Component
 * Expressive floating popover supporting native HTML [popover] Top-Layer API
 * alongside JS-managed fallback (positionFloating, escapeStack, outside click,
 * beforetoggle pre-paint placement, light-dismiss double-toggle guard,
 * and [data-m3-popover-target] / [popovertarget] / [data-m3-popover-close]).
 */

import {
  closeTopLayer,
  createScope,
  deleteInstance,
  emit,
  escapeStack,
  getInstance,
  linkCleanup,
  openTopLayer,
  positionFloating,
  preassignPlacement,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  safeFocus,
  setInstance,
  supportsPopover,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'popover';
const POPOVER_SELECTOR = '.m3-popover';
const TARGET_SELECTOR = '[data-m3-popover-target]';
const NATIVE_TARGET_SELECTOR = '[popovertarget]';
const SELECTOR = `${POPOVER_SELECTOR}, ${TARGET_SELECTOR}, ${NATIVE_TARGET_SELECTOR}`;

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
  const nativeSupported = supportsPopover(el);

  const addedPopover = nativeSupported && !el.hasAttribute('popover');
  if (addedPopover) el.setAttribute('popover', 'auto');

  const popoverMode = el.getAttribute('popover') || 'auto';
  let triggerEl = null;
  let floatingHandle = null;
  let removeEscape = null;
  let outsideScope = null;
  let isOpenState = false;
  let isClosing = false;
  let programmaticClosing = false;
  let restoreOnNativeClose = false;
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
    if (triggerEl) triggerEl.setAttribute('aria-expanded', String(openFlag));
  }

  function setActiveTrigger(next) {
    if (!next || next.nodeType !== 1) return;
    if (triggerEl && triggerEl !== next) {
      triggerEl.setAttribute('aria-expanded', 'false');
    }
    triggerEl = next;
  }

  function getPlacementSpec(anchor = triggerEl) {
    const placement =
      anchor?.getAttribute?.('data-m3-popover-placement') ||
      el.getAttribute('data-m3-popover-placement') ||
      options.placement ||
      'bottom-start';
    const rawOffset = Number(el.getAttribute('data-m3-popover-offset') ?? options.offset ?? 8);
    return { placement, offset: Number.isFinite(rawOffset) ? rawOffset : 8, padding: 12 };
  }

  function assignPlacement(anchor = triggerEl) {
    if (!anchor) return;
    preassignPlacement(anchor, el, getPlacementSpec(anchor));
  }

  function positionToTrigger(anchor = triggerEl) {
    if (!anchor) return;
    el.setAttribute('data-m3-positioned', 'true');
    const spec = getPlacementSpec(anchor);
    floatingHandle?.destroy();
    floatingHandle = positionFloating(anchor, el, { ...spec, autoUpdate: true });
  }

  function attachDismissHandlers() {
    outsideScope?.cleanup();
    outsideScope = createScope();

    if ((!nativeSupported || popoverMode === 'manual') && !removeEscape) {
      removeEscape = escapeStack.push((event) => {
        event.preventDefault();
        event.stopPropagation();
        close({ restoreFocus: true });
      });
    } else if (nativeSupported && popoverMode !== 'manual' && doc) {
      outsideScope.on(
        doc,
        'keydown',
        (event) => {
          if (event.key === 'Escape' && isCurrentlyOpen()) {
            const active = doc.activeElement;
            if (!active || active === doc.body || el.contains(active) || active === triggerEl) {
              restoreOnNativeClose = true;
            }
          }
        },
        true,
      );
      outsideScope.on(doc, 'pointerdown', () => { restoreOnNativeClose = false; }, true);
    }

    if (!nativeSupported && popoverMode !== 'manual' && doc) {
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

  function cleanupOpenState({ restoreFocus = false, silent = false } = {}) {
    const wasOpen = isOpenState;
    isOpenState = false;
    isClosing = false;
    programmaticClosing = false;
    restoreOnNativeClose = false;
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
    if (restoreFocus && triggerEl?.isConnected) safeFocus(triggerEl);
    if (wasOpen && !silent) emit(el, 'm3x:popover-close');
  }

  function open(invoker = triggerEl) {
    if (invoker) setActiveTrigger(invoker);
    dismissedFromTrigger = false;

    if (isCurrentlyOpen() && !isClosing) {
      positionToTrigger(triggerEl);
      syncExpanded(true);
      return;
    }

    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    programmaticClosing = false;
    restoreOnNativeClose = false;
    isOpenState = true;
    el.hidden = false;

    assignPlacement(triggerEl);

    const promoted = openTopLayer(el, { source: triggerEl || undefined });
    if (!promoted) el.classList.add('m3-popover--open');

    if (!floatingHandle?.isPositioned?.()) positionToTrigger(triggerEl);
    syncExpanded(true);
    attachDismissHandlers();

    emit(el, 'm3x:popover-open');
  }

  async function close({ restoreFocus = false, immediate = false } = {}) {
    if (!isCurrentlyOpen() && !isOpenState) return;
    if (isClosing && !immediate) return;

    const seq = ++closeSeq;
    programmaticClosing = true;
    restoreOnNativeClose = false;

    if (immediate) {
      closeTopLayer(el, { openClass: 'm3-popover--open' });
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

    closeTopLayer(el, { openClass: 'm3-popover--open' });
    cleanupOpenState({ restoreFocus });
  }

  // Pre-assign placement attribute before first paint; wait for `toggle` to measure in top layer.
  scope.on(el, 'beforetoggle', (event) => {
    if (event.newState === 'open') {
      closeSeq += 1;
      isClosing = false;
      programmaticClosing = false;
      restoreOnNativeClose = false;
      dismissedFromTrigger = false;
      el.removeAttribute('data-closing');
      el.hidden = false;
      if (event.source && event.source.nodeType === 1) setActiveTrigger(event.source);
      assignPlacement(triggerEl);
    } else if (event.newState === 'closed') {
      el.classList.remove('m3-popover--open');
      if (!programmaticClosing && typeof performance !== 'undefined' && performance.now() - lastTriggerPointerDownAt < 80) {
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
      if (event.source && event.source.nodeType === 1) setActiveTrigger(event.source);
      if (!floatingHandle?.isPositioned?.()) positionToTrigger(triggerEl);
      syncExpanded(true);
      attachDismissHandlers();
      if (!wasOpen) emit(el, 'm3x:popover-open');
    } else if (event.newState === 'closed') {
      cleanupOpenState({ restoreFocus: !programmaticClosing && restoreOnNativeClose });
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
    closeTopLayer(el, { openClass: 'm3-popover--open' });
    cleanupOpenState({ restoreFocus: false, silent: true });
    if (addedPopover) el.removeAttribute('popover');
  });

  const api = {
    el,
    open,
    close,
    toggle: (invoker = triggerEl) => {
      if (isCurrentlyOpen() && (!invoker || invoker === triggerEl)) {
        close({ restoreFocus: true });
      } else {
        open(invoker);
      }
    },
    isOpen: isCurrentlyOpen,
    setTrigger: setActiveTrigger,
    _initDefaultTrigger: (trigger) => {
      if (!triggerEl) triggerEl = trigger;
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
      runLinkedCleanups(el);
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
    const found = root?.querySelector?.(selector) || doc?.querySelector?.(selector);
    if (found) return found;
  } catch { /* fall back to bare ID lookup */ }
  return doc?.getElementById?.(selector) || null;
}

function bindTargetTrigger(trigger, root) {
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const selector = trigger.getAttribute('data-m3-popover-target');
  const popEl = resolvePopover(selector, root);
  if (!popEl) return;

  const api = getInstance(popEl, COMPONENT_NAME) || createPopover(popEl);
  api._initDefaultTrigger(trigger);
  trigger.setAttribute('aria-expanded', 'false');
  if (popEl.id && !trigger.hasAttribute('aria-controls')) {
    trigger.setAttribute('aria-controls', popEl.id);
  }

  const scope = createScope();
  if (!trigger.hasAttribute('popovertarget')) {
    scope.on(
      trigger,
      'pointerdown',
      () => {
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
      if (api._consumeLightDismissGuard()) return;
      api.toggle(trigger);
    });
  }

  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  linkCleanup(popEl, teardown);
  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

function bindNativeTrigger(nativeTrigger) {
  if (getInstance(nativeTrigger, COMPONENT_NAME)) return;
  const doc = nativeTrigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const targetId = nativeTrigger.getAttribute('popovertarget');
  const popEl = targetId && doc ? doc.getElementById(targetId) : null;
  if (!popEl || !popEl.classList.contains('m3-popover')) return;

  const api = getInstance(popEl, COMPONENT_NAME) || createPopover(popEl);
  api._initDefaultTrigger(nativeTrigger);
  nativeTrigger.setAttribute('aria-expanded', 'false');

  const scope = createScope();
  scope.on(nativeTrigger, 'pointerdown', () => api.setTrigger(nativeTrigger));
  scope.on(nativeTrigger, 'keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') api.setTrigger(nativeTrigger);
  });

  const teardown = () => {
    scope.cleanup();
    deleteInstance(nativeTrigger, COMPONENT_NAME);
  };
  linkCleanup(popEl, teardown);
  setInstance(nativeTrigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-popover` elements and declarative `[data-m3-popover-target]` / `[popovertarget]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initPopover(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const docRoot = root.nodeType === 1 ? root.ownerDocument || document : root;
  const instances = queryElements(root, POPOVER_SELECTOR).map((popEl) => createPopover(popEl));
  for (const trigger of queryElements(root, TARGET_SELECTOR)) bindTargetTrigger(trigger, root === trigger ? docRoot : root);
  for (const nativeTrigger of queryElements(root, NATIVE_TARGET_SELECTOR)) bindNativeTrigger(nativeTrigger);
  return instances;
}

registerComponent(COMPONENT_NAME, initPopover, SELECTOR);
