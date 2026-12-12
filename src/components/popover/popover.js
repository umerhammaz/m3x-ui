/**
 * M3X Popover Component
 * Expressive floating popover supporting native HTML [popover] Top-Layer API
 * alongside JS-managed fallback (positionFloating, escapeStack, outside click,
 * and [data-m3-popover-target] / [data-m3-popover-close] declarative triggers).
 */

import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'popover';
const TRIGGER_KEY = 'popover-trigger';

let supportsDisplayTransition;

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

function hasNativePopover(el) {
  return (
    Object.hasOwn(HTMLElement.prototype, 'popover') &&
    typeof el.showPopover === 'function' &&
    typeof el.hidePopover === 'function'
  );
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
  const nativeSupported = hasNativePopover(el);

  if (nativeSupported && !el.hasAttribute('popover')) {
    el.setAttribute('popover', 'auto');
  }

  const popoverMode = el.getAttribute('popover') || 'auto';
  let triggerEl = null;
  let floatingHandle = null;
  let removeEscape = null;
  let outsideScope = null;
  let isOpenState = false;
  let isClosing = false;
  let closeSeq = 0;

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
    if (!removeEscape) {
      removeEscape = escapeStack.push((event) => {
        event.preventDefault();
        event.stopPropagation();
        close({ restoreFocus: true });
      });
    }

    if (!nativeSupported || popoverMode === 'manual') {
      outsideScope?.cleanup();
      outsideScope = createScope();
      if (typeof document !== 'undefined' && popoverMode !== 'manual') {
        outsideScope.on(
          document,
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

  function cleanupOpenState({ restoreFocus = false } = {}) {
    const wasOpen = isOpenState;
    isOpenState = false;
    isClosing = false;
    el.removeAttribute('data-closing');
    el.removeAttribute('data-entering');
    el.removeAttribute('data-m3-measuring');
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

    if (wasOpen) {
      el.dispatchEvent(new CustomEvent('m3x:popover-close', { bubbles: true }));
    }
  }

  function open(invoker = triggerEl) {
    if (invoker) triggerEl = invoker;
    if (isCurrentlyOpen() && !isClosing) {
      positionToTrigger(triggerEl);
      return;
    }

    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    isOpenState = true;
    el.hidden = false;
    el.setAttribute('data-m3-measuring', 'true');
    el.classList.add('m3-popover--open');

    if (nativeSupported && el.hasAttribute('popover')) {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover(triggerEl ? { source: triggerEl } : undefined);
        }
      } catch {
        // Fallback already handled below
      }
    }

    // Measure exact unscaled dimensions & placement before triggering enter transition
    positionToTrigger(triggerEl);
    el.removeAttribute('data-m3-measuring');
    el.setAttribute('data-entering', 'true');
    void el.offsetWidth;
    el.removeAttribute('data-entering');

    syncExpanded(true);
    attachDismissHandlers();

    el.dispatchEvent(new CustomEvent('m3x:popover-open', { bubbles: true }));
  }

  async function close({ restoreFocus = false } = {}) {
    if (!isCurrentlyOpen() && !isOpenState) return;
    if (isClosing) return;

    const seq = ++closeSeq;

    if (!supportsTopLayerExit() && typeof el.getAnimations === 'function') {
      isClosing = true;
      el.setAttribute('data-closing', '');
      const anims = el.getAnimations({ subtree: true });
      if (anims.length > 0) {
        let timerId = 0;
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((resolve) => {
            timerId = setTimeout(resolve, 400);
          }),
        ]);
        if (timerId) clearTimeout(timerId);
      }
      if (seq !== closeSeq || !el.hasAttribute('data-closing')) {
        isClosing = false;
        return;
      }
    }

    if (nativeSupported && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore
      }
    }

    cleanupOpenState({ restoreFocus });
  }

  // Synchronize native `popovertarget` or browser light-dismiss `toggle` events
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
        el.setAttribute('data-m3-measuring', 'true');
        positionToTrigger(triggerEl);
        el.removeAttribute('data-m3-measuring');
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

  // Handle internal close triggers
  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.('[data-m3-popover-close]');
    if (closeBtn && el.contains(closeBtn)) {
      event.preventDefault();
      close({ restoreFocus: true });
    }
  });

  scope.add(() => {
    floatingHandle?.destroy();
    outsideScope?.cleanup();
    removeEscape?.();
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
    destroy: () => {
      if (isCurrentlyOpen()) close({ restoreFocus: false });
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolvePopover(selector, root) {
  if (!selector) return null;
  try {
    return root.querySelector(selector) || document.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Initializes all `.m3-popover` elements and declarative `[data-m3-popover-target]` / `[popovertarget]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initPopover(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const popEl of root.querySelectorAll('.m3-popover')) {
    instances.push(createPopover(popEl));
  }

  for (const trigger of root.querySelectorAll('[data-m3-popover-target]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const selector = trigger.getAttribute('data-m3-popover-target');
    const popEl = resolvePopover(selector, root);
    if (!popEl) continue;

    const api = getInstance(popEl, COMPONENT_NAME) || createPopover(popEl);
    api.setTrigger(trigger);
    trigger.setAttribute('aria-expanded', String(api.isOpen()));
    if (popEl.id && !trigger.hasAttribute('aria-controls')) {
      trigger.setAttribute('aria-controls', popEl.id);
    }

    const scope = createScope();
    // Avoid double-toggling if native popovertarget is also present on the same button
    if (!trigger.hasAttribute('popovertarget')) {
      scope.on(trigger, 'click', (event) => {
        event.preventDefault();
        api.toggle(trigger);
      });
    }
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  for (const nativeTrigger of root.querySelectorAll('[popovertarget]')) {
    if (getInstance(nativeTrigger, TRIGGER_KEY)) continue;
    const targetId = nativeTrigger.getAttribute('popovertarget');
    const popEl = targetId ? document.getElementById(targetId) : null;
    if (!popEl || !popEl.classList.contains('m3-popover')) continue;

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
    setInstance(nativeTrigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initPopover);
