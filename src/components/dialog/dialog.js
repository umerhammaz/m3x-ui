/**
 * M3X Dialog Component
 * Native <dialog> modal supporting basic & fullscreen variants,
 * cross-browser backdrop light-dismiss, smooth top-layer exit transitions,
 * focus return, and declarative [data-m3-dialog-open] / [data-m3-dialog-close] hooks.
 */

import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'dialog';
const OPEN_TRIGGER_KEY = 'dialog-open-trigger';
const CLOSE_TRIGGER_KEY = 'dialog-close-trigger';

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

function isOutsideDialogBox(event, dialog) {
  const r = dialog.getBoundingClientRect();
  return (
    event.clientX < r.left ||
    event.clientX > r.right ||
    event.clientY < r.top ||
    event.clientY > r.bottom
  );
}

/**
 * Enhances a `<dialog class="m3-dialog">` element.
 * @param {HTMLDialogElement} el
 */
export function createDialog(el) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/dialog] createDialog requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const isPersistent =
    el.getAttribute('closedby') === 'none' ||
    el.getAttribute('data-m3-dialog-persistent') === 'true';

  // Enable declarative light-dismiss by default unless explicitly persistent/closerequest
  if (!el.hasAttribute('closedby') && !isPersistent) {
    el.setAttribute('closedby', 'any');
  }

  let pressedOutside = false;
  let lastInvoker = null;
  let isClosing = false;
  let closeSeq = 0;

  async function close(returnValue = '') {
    if (!el.open && !el.hasAttribute('open')) return;
    if (isClosing) return;

    const seq = ++closeSeq;

    if (!supportsTopLayerExit() && typeof el.getAnimations === 'function') {
      isClosing = true;
      el.setAttribute('data-closing', '');
      const animations = el.getAnimations({ subtree: true });
      if (animations.length > 0) {
        let timerId = 0;
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => {
            timerId = setTimeout(resolve, 600);
          }),
        ]);
        if (timerId) clearTimeout(timerId);
      }
      if (seq !== closeSeq || !el.hasAttribute('data-closing')) {
        isClosing = false;
        return;
      }
      isClosing = false;
      el.removeAttribute('data-closing');
    }

    if (typeof el.close === 'function') {
      if (el.open) {
        el.close(returnValue);
      }
    } else {
      el.removeAttribute('open');
    }
  }

  function open(invoker = null) {
    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    lastInvoker = invoker || (typeof document !== 'undefined' ? document.activeElement : null);

    if (typeof el.showModal === 'function') {
      if (!el.open) {
        el.showModal();
      }
    } else {
      el.setAttribute('open', '');
    }

    el.dispatchEvent(new CustomEvent('m3x:dialog-open', { bubbles: true }));
  }

  // Fallback light-dismiss ONLY for browsers without native closedby support (e.g. Safari)
  const hasNativeClosedBy =
    typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

  if (!hasNativeClosedBy) {
    scope.on(el, 'pointerdown', (event) => {
      if (el.getAttribute('closedby') !== 'any') return;
      pressedOutside = isOutsideDialogBox(event, el);
    });

    scope.on(el, 'pointerup', (event) => {
      if (el.getAttribute('closedby') !== 'any') return;
      if (pressedOutside && isOutsideDialogBox(event, el)) {
        pressedOutside = false;
        close('');
      } else {
        pressedOutside = false;
      }
    });
  }

  // Smooth exit animation for <form method="dialog"> submissions when native top-layer exit is unsupported
  scope.on(el, 'submit', (event) => {
    const form = event.target;
    if (!form || form.getAttribute('method') !== 'dialog') return;
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      const submitterVal = event.submitter?.value ?? '';
      close(submitterVal);
    }
  });

  // Intercept cancel (Escape) to honor persistent dialogs or run smooth exit animation
  scope.on(el, 'cancel', (event) => {
    if (isPersistent || el.getAttribute('closedby') === 'none') {
      if (event.cancelable) event.preventDefault();
      return;
    }

    const cancelEvent = new CustomEvent('m3x:dialog-cancel', {
      bubbles: true,
      cancelable: true,
    });
    if (!el.dispatchEvent(cancelEvent)) {
      if (event.cancelable) event.preventDefault();
      return;
    }

    if (!supportsTopLayerExit() && event.cancelable) {
      event.preventDefault();
      close('');
    }
  });

  // Reset stale returnValue after emitting m3x:dialog-close and ensure focus restoration
  scope.on(el, 'close', () => {
    const result = el.returnValue ?? '';
    el.returnValue = '';
    el.removeAttribute('data-closing');
    isClosing = false;
    el.dispatchEvent(
      new CustomEvent('m3x:dialog-close', {
        bubbles: true,
        detail: { returnValue: result },
      }),
    );

    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const focusLost =
      !active ||
      active === document.body ||
      active === document.documentElement ||
      el.contains(active);

    if (
      focusLost &&
      lastInvoker &&
      lastInvoker.isConnected &&
      typeof lastInvoker.focus === 'function'
    ) {
      try {
        lastInvoker.focus({ preventScroll: true });
      } catch {
        lastInvoker.focus();
      }
    }
    lastInvoker = null;
  });

  // Handle declarative close buttons inside the dialog
  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.('[data-m3-dialog-close]');
    if (!closeBtn || !el.contains(closeBtn)) return;
    const val = closeBtn.getAttribute('data-m3-dialog-value') || closeBtn.value || '';
    if (closeBtn.closest('form[method="dialog"]') && closeBtn.type === 'submit') {
      return;
    }
    event.preventDefault();
    close(val);
  });

  const api = {
    el,
    open,
    close,
    isOpen: () => Boolean(el.open || el.hasAttribute('open')),
    destroy: () => {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolveTargetDialog(selector, root) {
  if (!selector) return null;
  try {
    return root.querySelector(selector) || document.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Initializes all `dialog.m3-dialog` elements and declarative open/close triggers.
 * @param {ParentNode} [root=document]
 */
export function initDialog(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const dialogEl of root.querySelectorAll('.m3-dialog')) {
    instances.push(createDialog(dialogEl));
  }

  for (const trigger of root.querySelectorAll('[data-m3-dialog-open]')) {
    if (getInstance(trigger, OPEN_TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(trigger, 'click', () => {
      const selector = trigger.getAttribute('data-m3-dialog-open');
      const dialogEl = resolveTargetDialog(selector, root);
      if (!dialogEl) return;
      const inst = getInstance(dialogEl, COMPONENT_NAME) || createDialog(dialogEl);
      inst.open(trigger);
    });
    setInstance(trigger, OPEN_TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  for (const closeTrigger of root.querySelectorAll('[data-m3-dialog-close]')) {
    if (closeTrigger.closest('.m3-dialog')) continue;
    if (getInstance(closeTrigger, CLOSE_TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(closeTrigger, 'click', () => {
      const selector = closeTrigger.getAttribute('data-m3-dialog-close');
      const dialogEl = resolveTargetDialog(selector, root);
      if (!dialogEl) return;
      const inst = getInstance(dialogEl, COMPONENT_NAME) || createDialog(dialogEl);
      inst.close(closeTrigger.getAttribute('data-m3-dialog-value') || '');
    });
    setInstance(closeTrigger, CLOSE_TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initDialog);
