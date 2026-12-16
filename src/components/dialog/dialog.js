/**
 * M3X Dialog Component
 * Native `<dialog>` modal supporting basic & fullscreen variants, backdrop light-dismiss,
 * top-layer exit transitions, scroll locking, focus return, and declarative open/close hooks.
 */

import {
  acquireScrollLock,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  linkCleanup,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  safeFocus,
  setInstance,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'dialog';
const DIALOG_SELECTOR = '.m3-dialog, dialog.m3-dialog';
const OPEN_SELECTOR = '[data-m3-dialog-open]';
const CLOSE_SELECTOR = '[data-m3-dialog-close]';

function isOutsideDialogBox(event, dialog) {
  const r = dialog.getBoundingClientRect();
  return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}

/**
 * Enhances a `<dialog class="m3-dialog">` element.
 * @param {HTMLDialogElement} el
 */
export function createDialog(el) {
  if (!el || el.nodeType !== 1) throw new TypeError('[m3x/dialog] createDialog requires a DOM Element.');
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || document;
  const isPersistent = el.getAttribute('closedby') === 'none' || el.getAttribute('data-m3-dialog-persistent') === 'true';
  if (!el.hasAttribute('closedby') && !isPersistent) el.setAttribute('closedby', 'any');

  let pressedOutside = false;
  let lastInvoker = null;
  let isClosing = false;
  let closeSeq = 0;
  let pendingSubmitValue = null;
  let releaseLock = null;

  const unlockScroll = () => {
    releaseLock?.();
    releaseLock = null;
  };

  async function close(returnValue = '') {
    if ((!el.open && !el.hasAttribute('open')) || isClosing) return;
    const seq = ++closeSeq;
    if (!supportsTopLayerExit()) {
      isClosing = true;
      el.setAttribute('data-closing', '');
      await waitForAnimations(el, 600);
      if (seq !== closeSeq || !el.hasAttribute('data-closing')) { isClosing = false; return; }
      isClosing = false;
      el.removeAttribute('data-closing');
    }
    if (typeof el.close === 'function') {
      if (el.open) el.close(returnValue);
    } else {
      el.removeAttribute('open');
      unlockScroll();
    }
  }

  function open(invoker = null) {
    if ((el.open || el.hasAttribute('open')) && !isClosing) return;
    closeSeq += 1;
    el.removeAttribute('data-closing');
    isClosing = false;
    pendingSubmitValue = null;
    lastInvoker = invoker || (typeof doc !== 'undefined' ? doc.activeElement : null);
    releaseLock ??= acquireScrollLock(doc);
    if (typeof el.showModal === 'function') {
      if (!el.open) el.showModal();
    } else {
      el.setAttribute('open', '');
    }
    emit(el, 'm3x:dialog-open');
  }

  const hasNativeClosedBy = typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
  if (!hasNativeClosedBy) {
    scope.on(el, 'pointerdown', (event) => {
      if (el.getAttribute('closedby') !== 'any') return;
      pressedOutside = event.target === el && isOutsideDialogBox(event, el);
    });
    scope.on(el, 'pointerup', (event) => {
      if (el.getAttribute('closedby') !== 'any') return;
      const shouldClose = pressedOutside && event.target === el && isOutsideDialogBox(event, el);
      pressedOutside = false;
      if (shouldClose) close('');
    });
  }

  scope.on(el, 'submit', (event) => {
    const form = event.target;
    if (form?.getAttribute('method') !== 'dialog') return;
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
    if (!emit(el, 'm3x:dialog-cancel', undefined, { cancelable: true })) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (!supportsTopLayerExit() && event.cancelable) {
      event.preventDefault();
      close('');
    }
  });

  scope.on(el, 'close', () => {
    const returnValue = pendingSubmitValue != null ? pendingSubmitValue : (el.returnValue ?? '');
    pendingSubmitValue = null;
    el.returnValue = '';
    el.removeAttribute('data-closing');
    isClosing = false;
    const mySeq = closeSeq;
    if (supportsTopLayerExit() && !prefersReducedMotion() && el.isConnected) {
      waitForAnimations(el, 320).then(() => {
        if (mySeq === closeSeq && !el.open && !el.hasAttribute('open')) unlockScroll();
      });
    } else {
      unlockScroll();
    }
    emit(el, 'm3x:dialog-close', { returnValue });
    const active = typeof doc !== 'undefined' ? doc.activeElement : null;
    const lost = !active || active === doc.body || active === doc.documentElement || el.contains(active);
    if (lost && lastInvoker?.isConnected) {
      safeFocus(lastInvoker, { preventScroll: true });
    }
    lastInvoker = null;
  });

  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.(CLOSE_SELECTOR);
    if (!closeBtn || !el.contains(closeBtn) || isDisabledElement(closeBtn)) return;
    if (closeBtn.closest('form[method="dialog"]') && closeBtn.type === 'submit') return;
    event.preventDefault();
    close(closeBtn.getAttribute('data-m3-dialog-value') || closeBtn.value || '');
  });

  return setInstance(el, COMPONENT_NAME, {
    el,
    open,
    close,
    isOpen: () => Boolean(el.open || el.hasAttribute('open')),
    destroy: () => {
      closeSeq += 1;
      isClosing = false;
      pendingSubmitValue = null;
      scope.cleanup();
      runLinkedCleanups(el);
      el.removeAttribute('data-closing');
      if (el.open && typeof el.close === 'function') el.close('');
      else el.removeAttribute('open');
      el.returnValue = '';
      unlockScroll();
      lastInvoker = null;
      deleteInstance(el, COMPONENT_NAME);
    },
  });
}

function resolveTarget(selector, root) {
  if (!selector) return null;
  try { return root?.querySelector?.(selector) || document.querySelector(selector); }
  catch { return null; }
}

function bindTrigger(trigger, root, attr, isClose) {
  if (isClose && trigger.closest(DIALOG_SELECTOR)) return;
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  const pre = resolveTarget(trigger.getAttribute(attr), root);
  if (pre) linkCleanup(pre, teardown);
  scope.on(trigger, 'click', () => {
    const dialogEl = resolveTarget(trigger.getAttribute(attr), root);
    if (!dialogEl) return;
    const inst = getInstance(dialogEl, COMPONENT_NAME) || createDialog(dialogEl);
    linkCleanup(dialogEl, teardown);
    if (isClose) inst.close(trigger.getAttribute('data-m3-dialog-value') || '');
    else inst.open(trigger);
  });
  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `dialog.m3-dialog` elements and declarative open/close triggers.
 * @param {ParentNode} [root=document]
 */
export function initDialog(root = typeof document !== 'undefined' ? document : null) {
  const instances = queryElements(root, DIALOG_SELECTOR).map((el) => createDialog(el));
  for (const t of queryElements(root, OPEN_SELECTOR)) bindTrigger(t, root, 'data-m3-dialog-open', false);
  for (const t of queryElements(root, CLOSE_SELECTOR)) bindTrigger(t, root, 'data-m3-dialog-close', true);
  return instances;
}

registerComponent(COMPONENT_NAME, initDialog, `${DIALOG_SELECTOR}, ${OPEN_SELECTOR}, ${CLOSE_SELECTOR}`);
