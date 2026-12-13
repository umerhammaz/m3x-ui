/**
 * M3X UI — FAB Menu Controller
 * Manages `.m3-fab` main trigger morphing to circular close button,
 * 2–6 staggered spring action rows, backdrop scrim, roving arrow keys,
 * outside click dismissal, and LIFO `escapeStack`.
 */

import {
  registerComponent,
  getInstance,
  setInstance,
  deleteInstance,
  createScope,
  createRovingTabindex,
  escapeStack,
  uid,
  announce,
  isDisabledElement,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'fab-menu';
const SELECTOR = '.m3-fab-menu';
const ITEM_SELECTOR = '.m3-fab-menu__item';

/**
 * Enhances a `.m3-fab-menu` element with open/close state, scrim dismissal, and keyboard navigation.
 * @param {HTMLElement} el
 * @param {{
 *   openLabel?: string,
 *   closeLabel?: string,
 *   onOpen?: (el: HTMLElement) => void,
 *   onClose?: (el: HTMLElement) => void,
 *   onSelect?: (detail: { item: HTMLElement, value: string, label: string }) => void,
 * }} [opts]
 */
export function createFabMenu(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const trigger = el.querySelector('.m3-fab-menu__trigger');
  const menu = el.querySelector('.m3-fab-menu__items');
  const scrim = el.querySelector('.m3-fab-menu__scrim');

  if (!trigger || !menu) return null;

  const scope = createScope();

  // Guard against menu.js auto-binding [aria-haspopup="menu"] on our trigger/items.
  const foreignTrigger = getInstance(trigger, 'menu-trigger');
  if (foreignTrigger && foreignTrigger.managedBy !== COMPONENT_NAME) {
    foreignTrigger.destroy?.();
    deleteInstance(trigger, 'menu-trigger');
  }
  const foreignMenu = getInstance(menu, 'menu');
  if (foreignMenu) {
    foreignMenu.destroy?.();
    menu.removeAttribute('popover');
    menu.hidden = false;
  }
  setInstance(trigger, 'menu-trigger', { managedBy: COMPONENT_NAME, destroy() {} });

  if (!trigger.id) trigger.id = uid('m3-fab-menu-trigger');
  if (!menu.id) menu.id = uid('m3-fab-menu-list');

  const openAriaLabel =
    opts.openLabel ?? trigger.dataset.openLabel ?? trigger.getAttribute('aria-label') ?? 'Open actions menu';
  const closeAriaLabel =
    opts.closeLabel ?? trigger.dataset.closeLabel ?? 'Close actions menu';

  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-controls', menu.id);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', openAriaLabel);
  if (!menu.hasAttribute('role')) menu.setAttribute('role', 'menu');
  if (!menu.hasAttribute('aria-labelledby') && !menu.hasAttribute('aria-label')) {
    menu.setAttribute('aria-labelledby', trigger.id);
  }

  let isOpen = el.dataset.open === 'true';
  let openScope = null;
  let rovingCtrl = null;
  let removeEscape = null;

  function syncClosedState() {
    el.dataset.open = 'false';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', openAriaLabel);
    menu.setAttribute('aria-hidden', 'true');
    menu.setAttribute('inert', '');
  }

  function getEnabledItems() {
    return Array.from(menu.querySelectorAll(ITEM_SELECTOR)).filter((item) => !isDisabledElement(item));
  }

  function close({ restoreFocus = false } = {}) {
    if (!isOpen && el.dataset.open !== 'true') return;
    isOpen = false;
    syncClosedState();

    removeEscape?.();
    removeEscape = null;
    rovingCtrl?.destroy();
    rovingCtrl = null;
    openScope?.cleanup();
    openScope = null;

    if (restoreFocus && typeof trigger.focus === 'function') {
      try {
        trigger.focus({ preventScroll: true });
      } catch {
        trigger.focus();
      }
    }

    if (typeof opts.onClose === 'function') {
      opts.onClose(el);
    }
    el.dispatchEvent(new CustomEvent('m3:close', { bubbles: true, detail: { target: el } }));
  }

  function open({ focusTarget = null } = {}) {
    if (isDisabledElement(trigger)) return;
    if (isOpen) {
      if (focusTarget === 'first' || focusTarget === 'last') {
        const items = getEnabledItems();
        const target = focusTarget === 'last' ? items[items.length - 1] : items[0];
        if (target) rovingCtrl?.setActive(target, { focus: true });
      }
      return;
    }

    isOpen = true;
    el.dataset.open = 'true';
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-label', closeAriaLabel);
    menu.removeAttribute('aria-hidden');
    menu.removeAttribute('inert');

    rovingCtrl = createRovingTabindex(menu, ITEM_SELECTOR, {
      orientation: 'vertical',
      wrap: true,
    });

    openScope = createScope();
    const doc = el.ownerDocument || document;

    openScope.on(doc, 'pointerdown', (event) => {
      const target = event.target;
      if (!target) return;
      // Let scrim's click handler dismiss so pointerdown doesn't hide the scrim and pass the click through.
      if (scrim && (target === scrim || scrim.contains(target))) return;
      if (!menu.contains(target) && !trigger.contains(target)) {
        close({ restoreFocus: false });
      }
    }, true);

    openScope.on(menu, 'keydown', (event) => {
      if (event.key === 'Tab') {
        // Move focus out of menu before applying `inert`, so browser Tab advances cleanly from trigger.
        if (trigger.isConnected && typeof trigger.focus === 'function') {
          try {
            trigger.focus({ preventScroll: true });
          } catch {
            trigger.focus();
          }
        }
        close({ restoreFocus: false });
        return;
      }

      if (event.key === ' ' || event.key === 'Enter') {
        const item = event.target?.closest?.(ITEM_SELECTOR);
        if (!item || !menu.contains(item)) return;
        if (isDisabledElement(item)) {
          event.preventDefault();
          return;
        }
        if (event.key === ' ' && item.tagName !== 'BUTTON') {
          event.preventDefault();
          item.click();
        } else if (event.key === 'Enter' && item.tagName !== 'BUTTON' && !(item.tagName === 'A' && item.hasAttribute('href'))) {
          event.preventDefault();
          if (!event.repeat) item.click();
        }
      }
    });

    openScope.on(el, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (next && !el.contains(next)) {
        close({ restoreFocus: false });
      }
    });

    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      close({ restoreFocus: true });
    });

    const enabled = getEnabledItems();
    if (focusTarget === 'first' && enabled[0]) {
      rovingCtrl.setActive(enabled[0], { focus: true });
    } else if (focusTarget === 'last' && enabled.length > 0) {
      rovingCtrl.setActive(enabled[enabled.length - 1], { focus: true });
    }

    if (typeof opts.onOpen === 'function') {
      opts.onOpen(el);
    }
    el.dispatchEvent(new CustomEvent('m3:open', { bubbles: true, detail: { target: el } }));
  }

  function toggle() {
    if (isOpen) {
      close({ restoreFocus: false });
    } else {
      open({ focusTarget: null });
    }
  }

  // Initialize starting closed/open state consistently
  if (isOpen) {
    isOpen = false;
    open({ focusTarget: null });
  } else {
    syncClosedState();
  }

  scope.on(trigger, 'click', (event) => {
    if (isDisabledElement(trigger)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const isKeyboardActivation = event.detail === 0;
    if (isOpen) {
      close({ restoreFocus: isKeyboardActivation });
    } else {
      open({ focusTarget: isKeyboardActivation ? 'last' : null });
    }
  });

  scope.on(trigger, 'keydown', (event) => {
    if (isDisabledElement(trigger)) return;
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      open({ focusTarget: 'last' });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      open({ focusTarget: 'first' });
    }
  });

  if (scrim) {
    scope.on(scrim, 'click', (event) => {
      event.stopPropagation();
      close({ restoreFocus: false });
    });
  }

  scope.on(menu, 'click', (event) => {
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (!item || !menu.contains(item)) return;
    if (isDisabledElement(item)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    const label = item.querySelector('.m3-fab-menu__item-label')?.textContent?.trim() || item.textContent?.trim() || '';
    const value = item.dataset.value ?? item.getAttribute('value') ?? label;
    const detail = { item, value, label };

    if (typeof opts.onSelect === 'function') {
      opts.onSelect(detail);
    }
    el.dispatchEvent(new CustomEvent('m3:select', { bubbles: true, detail }));
    announce(`${label} selected`);
    close({ restoreFocus: true });
  });

  scope.add(() => {
    close({ restoreFocus: false });
    if (getInstance(trigger, 'menu-trigger')?.managedBy === COMPONENT_NAME) {
      deleteInstance(trigger, 'menu-trigger');
    }
    deleteInstance(el, COMPONENT_NAME);
  });

  const instance = {
    el,
    open,
    close,
    toggle,
    isOpen: () => isOpen,
    destroy: () => scope.cleanup(),
  };

  return setInstance(el, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-fab-menu` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initFabMenu(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.(SELECTOR)) {
    const inst = createFabMenu(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll(SELECTOR)) {
    const inst = createFabMenu(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initFabMenu, SELECTOR);
