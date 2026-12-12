import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'navigation-drawer';
const TRIGGER_SCOPE_NAME = 'navigation-drawer-triggers';
const EXIT_TIMEOUT_MS = 360;

function isPointOutsideRect(event, rect) {
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Enhances a Material 3 Expressive Navigation Drawer (standard 360px or modal `<dialog>`-backed)
 * with trigger wiring (`data-m3-drawer-open`, `data-m3-drawer-close`), silky cross-browser enter
 * & exit slide animations (including `[data-closing]` top-layer exit choreography for Firefox/Safari),
 * backdrop click dismissal, Escape interception, focus restoration, and active destination state.
 *
 * @param {HTMLElement} el
 * @param {{
 *   preventAnchorDefault?: boolean,
 *   onOpen?: () => void,
 *   onClose?: () => void,
 *   onChange?: (detail: { index: number, item: HTMLElement, value: string }) => void,
 * }} [opts]
 */
export function createNavigationDrawer(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/navigation-drawer] createNavigationDrawer requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    preventAnchorDefault = false,
    onOpen = null,
    onClose = null,
    onChange = null,
  } = opts;

  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const scope = createScope();
  const isDialog = el.tagName === 'DIALOG';

  let activeTrigger = null;
  let removeEscapeHandler = null;
  let pressedOutside = false;
  let isClosing = false;
  let closeTimer = 0;

  function syncTriggerExpanded(expanded) {
    if (!el.id || !doc) return;
    const triggers = doc.querySelectorAll(
      `[data-m3-drawer-open="#${CSS.escape(el.id)}"], [aria-controls="${CSS.escape(el.id)}"]`,
    );
    for (const trigger of triggers) {
      trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
  }

  function isOpen() {
    if (isDialog) return Boolean(el.open) && !isClosing;
    return !el.hidden && el.getAttribute('data-open') !== 'false';
  }

  function restoreFocusIfNeeded() {
    if (
      activeTrigger &&
      activeTrigger.isConnected &&
      typeof activeTrigger.focus === 'function' &&
      doc?.activeElement !== activeTrigger
    ) {
      try {
        activeTrigger.focus({ preventScroll: true });
      } catch {
        activeTrigger.focus();
      }
    }
    activeTrigger = null;
  }

  function open(trigger = null) {
    if (trigger && trigger.nodeType === 1) {
      activeTrigger = trigger;
    } else if (doc?.activeElement && doc.activeElement !== doc.body) {
      activeTrigger = doc.activeElement;
    }

    clearTimeout(closeTimer);
    isClosing = false;
    el.removeAttribute('data-closing');

    if (isDialog) {
      if (!el.open) {
        if (typeof el.showModal === 'function') {
          el.showModal();
        } else {
          el.setAttribute('open', '');
        }
      }
    } else {
      el.hidden = false;
      el.setAttribute('data-open', 'true');
      removeEscapeHandler?.();
      removeEscapeHandler = escapeStack.push(() => close());
    }

    syncTriggerExpanded(true);
    if (typeof onOpen === 'function') onOpen();
    el.dispatchEvent(new CustomEvent('m3:navigation-drawer-open', { bubbles: true }));
  }

  function finalizeDialogClose() {
    clearTimeout(closeTimer);
    if (!isClosing) return;
    isClosing = false;
    el.removeAttribute('data-closing');

    if (el.open) {
      if (typeof el.close === 'function') {
        el.close();
      } else {
        el.removeAttribute('open');
        handleCloseCleanup();
      }
    }
  }

  function close() {
    if (isDialog) {
      if (!el.open || isClosing) return;

      const canAnimateExit =
        !prefersReducedMotion() &&
        typeof el.getAnimations === 'function' &&
        typeof el.close === 'function';

      if (!canAnimateExit) {
        el.removeAttribute('data-closing');
        if (typeof el.close === 'function') {
          el.close();
        } else {
          el.removeAttribute('open');
          handleCloseCleanup();
        }
        return;
      }

      isClosing = true;
      el.setAttribute('data-closing', '');
      // Force transition start while element remains in the top layer (works in Chrome, FF & Safari)
      void el.offsetWidth;

      const animations = el.getAnimations();
      if (animations.length === 0) {
        finalizeDialogClose();
        return;
      }

      closeTimer = setTimeout(finalizeDialogClose, EXIT_TIMEOUT_MS);
      Promise.allSettled(animations.map((anim) => anim.finished)).then(() => {
        finalizeDialogClose();
      });
      return;
    }

    el.setAttribute('data-open', 'false');
    el.hidden = true;
    removeEscapeHandler?.();
    removeEscapeHandler = null;
    handleCloseCleanup();
  }

  function handleCloseCleanup() {
    clearTimeout(closeTimer);
    isClosing = false;
    el.removeAttribute('data-closing');
    if (isDialog && 'returnValue' in el) {
      el.returnValue = '';
    }
    syncTriggerExpanded(false);
    restoreFocusIfNeeded();
    if (typeof onClose === 'function') onClose();
    el.dispatchEvent(new CustomEvent('m3:navigation-drawer-close', { bubbles: true }));
  }

  function getItems() {
    return Array.from(el.querySelectorAll('.m3-navigation-drawer__item'));
  }

  function setActive(target, { emit = true } = {}) {
    const items = getItems();
    if (items.length === 0) return null;

    let activeItem = null;
    if (typeof target === 'number') {
      activeItem = items[target] ?? null;
    } else if (typeof target === 'string') {
      activeItem = items.find((item) => item.dataset.value === target) ?? null;
    } else if (target && items.includes(target)) {
      activeItem = target;
    }

    if (!activeItem) return null;

    for (const item of items) {
      const selected = item === activeItem;
      item.classList.toggle('is-active', selected);
      if (selected) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    }

    const index = items.indexOf(activeItem);
    const value = activeItem.dataset.value || activeItem.getAttribute('href') || String(index);

    if (emit) {
      if (typeof onChange === 'function') {
        onChange({ index, item: activeItem, value });
      }
      el.dispatchEvent(
        new CustomEvent('m3:navigation-drawer-change', {
          bubbles: true,
          detail: { index, item: activeItem, value },
        }),
      );
    }

    return activeItem;
  }

  scope.on(el, 'click', (event) => {
    const closeTrigger = event.target?.closest?.('[data-m3-drawer-close]');
    if (closeTrigger && el.contains(closeTrigger)) {
      close();
      return;
    }

    const item = event.target?.closest?.('.m3-navigation-drawer__item');
    if (item && el.contains(item)) {
      if (item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
        return;
      }
      if (item.tagName === 'A') {
        const href = item.getAttribute('href');
        if (preventAnchorDefault || !href || href.startsWith('#')) {
          event.preventDefault();
        }
      }
      setActive(item, { emit: true });
    }
  });

  if (isDialog) {
    scope.on(el, 'close', handleCloseCleanup);

    // Intercept Escape and native `closedby="any"` requests so the exit slide animation always plays
    scope.on(el, 'cancel', (event) => {
      if (event.cancelable) {
        event.preventDefault();
        close();
      }
    });

    // Universal backdrop click light-dismiss across Chrome, Firefox, and Safari
    if (el.getAttribute('closedby') !== 'none') {
      scope.on(el, 'pointerdown', (event) => {
        if (!el.open || isClosing) return;
        pressedOutside = event.target === el && isPointOutsideRect(event, el.getBoundingClientRect());
      });
      scope.on(el, 'pointerup', (event) => {
        if (!el.open || isClosing) return;
        if (pressedOutside && event.target === el && isPointOutsideRect(event, el.getBoundingClientRect())) {
          close();
        }
        pressedOutside = false;
      });
    }
  }

  scope.add(() => {
    clearTimeout(closeTimer);
    removeEscapeHandler?.();
    removeEscapeHandler = null;
  });

  const instance = {
    el,
    isOpen,
    open,
    close,
    toggle(trigger = null) {
      if (isOpen()) close();
      else open(trigger);
    },
    setActive,
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Resolves a drawer target from `[data-m3-drawer-open]` or `[data-m3-drawer-close]`.
 */
function resolveTargetDrawer(trigger, attrName, doc) {
  const raw = trigger.getAttribute(attrName);
  if (raw && raw.startsWith('#')) {
    return doc.querySelector(raw);
  }
  if (raw) {
    return doc.getElementById(raw) || doc.querySelector(raw);
  }
  const controls = trigger.getAttribute('aria-controls');
  if (controls) {
    return doc.getElementById(controls);
  }
  return trigger.closest('.m3-navigation-drawer');
}

/**
 * Initializes all `.m3-navigation-drawer` elements within `root` and binds
 * delegated `[data-m3-drawer-open]` / `[data-m3-drawer-close]` triggers once per root.
 * @param {ParentNode | null} [root=document]
 */
export function initNavigationDrawer(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = Array.from(root.querySelectorAll('.m3-navigation-drawer')).map((el) =>
    createNavigationDrawer(el),
  );

  const doc = root.nodeType === 9 ? root : root.ownerDocument || document;
  if (!getInstance(root, TRIGGER_SCOPE_NAME)) {
    const triggerScope = createScope();
    triggerScope.on(root, 'click', (event) => {
      const openBtn = event.target?.closest?.('[data-m3-drawer-open]');
      if (openBtn) {
        const target = resolveTargetDrawer(openBtn, 'data-m3-drawer-open', doc);
        if (target && target.classList.contains('m3-navigation-drawer')) {
          createNavigationDrawer(target).open(openBtn);
        }
        return;
      }

      const closeBtn = event.target?.closest?.('[data-m3-drawer-close]');
      if (closeBtn && !closeBtn.closest('.m3-navigation-drawer')) {
        const target = resolveTargetDrawer(closeBtn, 'data-m3-drawer-close', doc);
        if (target && target.classList.contains('m3-navigation-drawer')) {
          createNavigationDrawer(target).close();
        }
      }
    });
    setInstance(root, TRIGGER_SCOPE_NAME, triggerScope);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initNavigationDrawer);
