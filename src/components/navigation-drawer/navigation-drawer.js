import {
  acquireScrollLock,
  createScope,
  deleteInstance,
  emit,
  escapeStack,
  getInstance,
  isDisabledElement,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  safeFocus,
  setInstance,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'navigation-drawer';
const EXIT_TIMEOUT_MS = 360;
const rootTriggers = new WeakMap();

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
 * backdrop click dismissal, Escape interception on modal/dismissible drawers, focus restoration,
 * and active destination state.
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
  const isModal = isDialog || el.classList.contains('m3-navigation-drawer--modal');
  const isDismissibleNonDialog =
    !isDialog &&
    (el.classList.contains('m3-navigation-drawer--modal') ||
      el.classList.contains('m3-navigation-drawer--dismissible') ||
      el.hasAttribute('data-m3-drawer-dismissible'));

  let activeTrigger = null;
  let removeEscapeHandler = null;
  let releaseLock = null;
  let pressedOutside = false;
  let isClosing = false;
  let closeFrame = 0;

  function syncTriggerExpanded(expanded) {
    if (!el.id || !doc) return;
    const escapedId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(el.id) : el.id;
    try {
      const triggers = doc.querySelectorAll(
        `[data-m3-drawer-open="#${escapedId}"], [aria-controls="${escapedId}"]`,
      );
      for (const trigger of triggers) {
        trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      }
    } catch {
      // Ignore query failures if synthetic document lacks CSS.escape support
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
      safeFocus(activeTrigger, { preventScroll: true });
    }
    activeTrigger = null;
  }

  function open(trigger = null) {
    if (isDisabledElement(el) || (trigger && isDisabledElement(trigger))) return;
    if (!isOpen()) {
      if (trigger && trigger.nodeType === 1) {
        activeTrigger = trigger;
      } else if (!isClosing && doc?.activeElement && doc.activeElement !== doc.body) {
        activeTrigger = doc.activeElement;
      }
    }

    if (closeFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(closeFrame);
      closeFrame = 0;
    }
    isClosing = false;
    el.removeAttribute('data-closing');

    if (isModal && !releaseLock && doc) {
      releaseLock = acquireScrollLock(doc);
    }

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
      if (isDismissibleNonDialog) {
        removeEscapeHandler?.();
        removeEscapeHandler = escapeStack.push(() => close());
      }
    }

    syncTriggerExpanded(true);
    if (typeof onOpen === 'function') onOpen();
    emit(el, 'm3:navigation-drawer-open');
  }

  function finalizeDialogClose() {
    if (closeFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(closeFrame);
      closeFrame = 0;
    }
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

      const startWait = () => {
        closeFrame = 0;
        if (!isClosing) return;
        waitForAnimations(el, EXIT_TIMEOUT_MS).then(finalizeDialogClose);
      };

      if (typeof requestAnimationFrame === 'function') {
        closeFrame = requestAnimationFrame(startWait);
      } else {
        startWait();
      }
      return;
    }

    el.setAttribute('data-open', 'false');
    el.hidden = true;
    removeEscapeHandler?.();
    removeEscapeHandler = null;
    handleCloseCleanup();
  }

  function handleCloseCleanup() {
    if (closeFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(closeFrame);
      closeFrame = 0;
    }
    isClosing = false;
    el.removeAttribute('data-closing');
    releaseLock?.();
    releaseLock = null;
    if (isDialog && 'returnValue' in el) {
      el.returnValue = '';
    }
    syncTriggerExpanded(false);
    restoreFocusIfNeeded();
    if (typeof onClose === 'function') onClose();
    emit(el, 'm3:navigation-drawer-close');
  }

  function getItems() {
    return Array.from(el.querySelectorAll('.m3-navigation-drawer__item'));
  }

  function setActive(target, { emit: shouldEmit = true } = {}) {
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

    if (!activeItem || isDisabledElement(activeItem)) return null;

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

    if (shouldEmit) {
      if (typeof onChange === 'function') {
        onChange({ index, item: activeItem, value });
      }
      emit(el, 'm3:navigation-drawer-change', { index, item: activeItem, value });
    }

    return activeItem;
  }

  scope.on(el, 'click', (event) => {
    const closeTrigger = event.target?.closest?.('[data-m3-drawer-close]');
    if (closeTrigger && el.contains(closeTrigger)) {
      if (isDisabledElement(closeTrigger)) {
        event.preventDefault();
        return;
      }
      close();
      return;
    }

    const item = event.target?.closest?.('.m3-navigation-drawer__item');
    if (item && el.contains(item)) {
      if (isDisabledElement(item)) {
        event.preventDefault();
        return;
      }
      if (item.tagName === 'A') {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          (typeof event.button === 'number' && event.button !== 0)
        ) {
          return;
        }
        const href = item.getAttribute('href');
        if (preventAnchorDefault || !href || href.startsWith('#')) {
          event.preventDefault();
        }
      }
      setActive(item, { emit: true });
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const item = event.target?.closest?.('.m3-navigation-drawer__item');
    if (!item || !el.contains(item)) return;
    const enabled = getItems().filter((entry) => !isDisabledElement(entry));
    if (!enabled.length) return;
    const idx = enabled.indexOf(item);
    if (idx === -1) return;
    let nextIdx = -1;
    if (event.key === 'ArrowDown') nextIdx = (idx + 1) % enabled.length;
    else if (event.key === 'ArrowUp') nextIdx = (idx - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = enabled.length - 1;
    else return;
    event.preventDefault();
    safeFocus(enabled[nextIdx]);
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
        if (!el.open || isClosing || (typeof event.button === 'number' && event.button !== 0)) {
          pressedOutside = false;
          return;
        }
        pressedOutside = event.target === el && isPointOutsideRect(event, el.getBoundingClientRect());
      });
      scope.on(el, 'pointerup', (event) => {
        if (!el.open || isClosing || (typeof event.button === 'number' && event.button !== 0)) {
          pressedOutside = false;
          return;
        }
        if (pressedOutside && event.target === el && isPointOutsideRect(event, el.getBoundingClientRect())) {
          close();
        }
        pressedOutside = false;
      });
    }
  }

  scope.add(() => {
    if (closeFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(closeFrame);
      closeFrame = 0;
    }
    releaseLock?.();
    releaseLock = null;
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
    try {
      return doc.querySelector(raw);
    } catch {
      return null;
    }
  }
  if (raw) {
    const byId = doc.getElementById(raw);
    if (byId) return byId;
    try {
      return doc.querySelector(raw);
    } catch {
      return null;
    }
  }
  const controls = trigger.getAttribute('aria-controls');
  if (controls) {
    return doc.getElementById(controls);
  }
  return trigger.closest('.m3-navigation-drawer');
}

function attachRootTriggers(root, doc) {
  let entry = rootTriggers.get(root);
  if (!entry) {
    const triggerScope = createScope();
    triggerScope.on(root, 'click', (event) => {
      const openBtn = event.target?.closest?.('[data-m3-drawer-open]');
      if (openBtn) {
        if (isDisabledElement(openBtn)) return;
        const target = resolveTargetDrawer(openBtn, 'data-m3-drawer-open', doc);
        if (target && target.classList.contains('m3-navigation-drawer')) {
          createNavigationDrawer(target).open(openBtn);
        }
        return;
      }

      const closeBtn = event.target?.closest?.('[data-m3-drawer-close]');
      if (closeBtn && !closeBtn.closest('.m3-navigation-drawer')) {
        if (isDisabledElement(closeBtn)) return;
        const target = resolveTargetDrawer(closeBtn, 'data-m3-drawer-close', doc);
        if (target && target.classList.contains('m3-navigation-drawer')) {
          createNavigationDrawer(target).close();
        }
      }
    });
    entry = { scope: triggerScope, refs: new Set() };
    rootTriggers.set(root, entry);
  }
  return entry;
}

/**
 * Initializes all `.m3-navigation-drawer` elements and `[data-m3-drawer-open]` triggers
 * within `root`, ref-counting root trigger delegation so `destroyAll()` cleans up zero-leak.
 * @param {ParentNode | null} [root=document]
 */
export function initNavigationDrawer(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const doc = root.nodeType === 9 ? root : root.ownerDocument || document;
  const instances = queryElements(root, '.m3-navigation-drawer').map((el) => createNavigationDrawer(el));
  const openTriggers = queryElements(root, '[data-m3-drawer-open]');

  if (openTriggers.length > 0 || instances.length > 0) {
    const entry = attachRootTriggers(root, doc);

    for (const triggerEl of openTriggers) {
      if (triggerEl.classList.contains('m3-navigation-drawer') || getInstance(triggerEl, COMPONENT_NAME)) {
        continue;
      }
      entry.refs.add(triggerEl);
      setInstance(triggerEl, COMPONENT_NAME, {
        el: triggerEl,
        destroy() {
          entry.refs.delete(triggerEl);
          deleteInstance(triggerEl, COMPONENT_NAME);
          if (entry.refs.size === 0) {
            entry.scope.cleanup();
            rootTriggers.delete(root);
          }
        },
      });
    }

    for (const inst of instances) {
      if (!entry.refs.has(inst.el)) {
        entry.refs.add(inst.el);
        const origDestroy = inst.destroy;
        inst.destroy = () => {
          entry.refs.delete(inst.el);
          origDestroy();
          if (entry.refs.size === 0) {
            entry.scope.cleanup();
            rootTriggers.delete(root);
          }
        };
      }
    }
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initNavigationDrawer, '.m3-navigation-drawer, [data-m3-drawer-open]');
