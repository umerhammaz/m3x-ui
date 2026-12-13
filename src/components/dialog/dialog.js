/**
 * M3X Dialog Component
 * Native <dialog> modal supporting basic & fullscreen variants,
 * cross-browser backdrop light-dismiss, smooth top-layer exit transitions,
 * scroll locking, focus return, and declarative [data-m3-dialog-open] / [data-m3-dialog-close] hooks.
 */

import {
  acquireScrollLock,
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'dialog';
const DIALOG_SELECTOR = '.m3-dialog, dialog.m3-dialog';
const OPEN_SELECTOR = '[data-m3-dialog-open]';
const CLOSE_SELECTOR = '[data-m3-dialog-close]';
const SELECTOR = `${DIALOG_SELECTOR}, ${OPEN_SELECTOR}, ${CLOSE_SELECTOR}`;

const dialogTriggerCleanups = new WeakMap();

function linkTriggerCleanup(dialogEl, fn) {
  if (!dialogEl) return;
  let set = dialogTriggerCleanups.get(dialogEl);
  if (!set) {
    set = new Set();
    dialogTriggerCleanups.set(dialogEl, set);
  }
  set.add(fn);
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
  const doc = el.ownerDocument || document;
  const isPersistent =
    el.getAttribute('closedby') === 'none' ||
    el.getAttribute('data-m3-dialog-persistent') === 'true';

  if (!el.hasAttribute('closedby') && !isPersistent) {
    el.setAttribute('closedby', 'any');
  }

  let pressedOutside = false;
  let lastInvoker = null;
  let isClosing = false;
  let closeSeq = 0;
  let pendingSubmitValue = null;
  let releaseLock = null;

  function unlockScroll() {
    releaseLock?.();
    releaseLock = null;
  }

  async function close(returnValue = '') {
    if (!el.open && !el.hasAttribute('open')) return;
    if (isClosing) return;

    const seq = ++closeSeq;

    if (!supportsTopLayerExit()) {
      isClosing = true;
      el.setAttribute('data-closing', '');
      await waitForAnimations(el, 600);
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
      unlockScroll();
    }
  }

  function open(invoker = null) {
    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    pendingSubmitValue = null;
    lastInvoker = invoker || (typeof doc !== 'undefined' ? doc.activeElement : null);

    if (!releaseLock) {
      releaseLock = acquireScrollLock(doc);
    }

    if (typeof el.showModal === 'function') {
      if (!el.open) {
        el.showModal();
      }
    } else {
      el.setAttribute('open', '');
    }

    el.dispatchEvent(new CustomEvent('m3x:dialog-open', { bubbles: true }));
  }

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

  scope.on(el, 'submit', (event) => {
    const form = event.target;
    if (!form || form.getAttribute('method') !== 'dialog') return;
    const submitter = event.submitter;
    const customVal = submitter?.getAttribute?.('data-m3-dialog-value');
    const submitterVal = customVal != null ? customVal : (submitter?.value ?? '');
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      close(submitterVal);
    } else if (customVal != null) {
      pendingSubmitValue = customVal;
    }
  });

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

  scope.on(el, 'close', () => {
    const result = pendingSubmitValue != null ? pendingSubmitValue : (el.returnValue ?? '');
    pendingSubmitValue = null;
    el.returnValue = '';
    el.removeAttribute('data-closing');
    isClosing = false;
    unlockScroll();

    el.dispatchEvent(
      new CustomEvent('m3x:dialog-close', {
        bubbles: true,
        detail: { returnValue: result },
      }),
    );

    const active = typeof doc !== 'undefined' ? doc.activeElement : null;
    const focusLost =
      !active ||
      active === doc.body ||
      active === doc.documentElement ||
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
      closeSeq += 1;
      isClosing = false;
      pendingSubmitValue = null;
      scope.cleanup();
      const linked = dialogTriggerCleanups.get(el);
      if (linked) {
        for (const fn of [...linked]) fn();
        linked.clear();
      }
      el.removeAttribute('data-closing');
      if (el.open && typeof el.close === 'function') {
        el.close('');
      } else {
        el.removeAttribute('open');
      }
      el.returnValue = '';
      unlockScroll();
      lastInvoker = null;
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolveTargetDialog(selector, root) {
  if (!selector) return null;
  try {
    return root?.querySelector?.(selector) || document.querySelector(selector);
  } catch {
    return null;
  }
}

function bindOpenTrigger(trigger, root) {
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  const targetSel = trigger.getAttribute('data-m3-dialog-open');
  const preResolved = resolveTargetDialog(targetSel, root);
  if (preResolved) linkTriggerCleanup(preResolved, teardown);

  scope.on(trigger, 'click', () => {
    const selector = trigger.getAttribute('data-m3-dialog-open');
    const dialogEl = resolveTargetDialog(selector, root);
    if (!dialogEl) return;
    const inst = getInstance(dialogEl, COMPONENT_NAME) || createDialog(dialogEl);
    linkTriggerCleanup(dialogEl, teardown);
    inst.open(trigger);
  });

  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

function bindCloseTrigger(closeTrigger, root) {
  if (closeTrigger.closest('.m3-dialog, dialog.m3-dialog')) return;
  if (getInstance(closeTrigger, COMPONENT_NAME)) return;
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(closeTrigger, COMPONENT_NAME);
  };
  const targetSel = closeTrigger.getAttribute('data-m3-dialog-close');
  const preResolved = resolveTargetDialog(targetSel, root);
  if (preResolved) linkTriggerCleanup(preResolved, teardown);

  scope.on(closeTrigger, 'click', () => {
    const selector = closeTrigger.getAttribute('data-m3-dialog-close');
    const dialogEl = resolveTargetDialog(selector, root);
    if (!dialogEl) return;
    const inst = getInstance(dialogEl, COMPONENT_NAME) || createDialog(dialogEl);
    linkTriggerCleanup(dialogEl, teardown);
    inst.close(closeTrigger.getAttribute('data-m3-dialog-value') || '');
  });

  setInstance(closeTrigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `dialog.m3-dialog` elements and declarative open/close triggers.
 * @param {ParentNode} [root=document]
 */
export function initDialog(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1) {
    if (root.matches(DIALOG_SELECTOR)) instances.push(createDialog(root));
    if (root.matches(OPEN_SELECTOR)) bindOpenTrigger(root, root.ownerDocument || document);
    if (root.matches(CLOSE_SELECTOR)) bindCloseTrigger(root, root.ownerDocument || document);
  }

  for (const dialogEl of root.querySelectorAll(DIALOG_SELECTOR)) {
    instances.push(createDialog(dialogEl));
  }
  for (const trigger of root.querySelectorAll(OPEN_SELECTOR)) {
    bindOpenTrigger(trigger, root);
  }
  for (const closeTrigger of root.querySelectorAll(CLOSE_SELECTOR)) {
    bindCloseTrigger(closeTrigger, root);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initDialog, SELECTOR);
