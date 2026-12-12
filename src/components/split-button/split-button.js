/**
 * M3X UI — Split Button Controller
 * Manages primary action click, morphing chevron dropdown trigger (`aria-expanded`),
 * viewport-aware floating menu placement (`positionFloating`), vertical roving tabindex
 * (`createRovingTabindex`), and LIFO `escapeStack` dismissal.
 */

import {
  registerComponent,
  getInstance,
  setInstance,
  deleteInstance,
  createScope,
  createRovingTabindex,
  positionFloating,
  escapeStack,
  uid,
  announce,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'split-button';
const MENUITEM_SELECTOR = '.m3-split-button__menuitem, [role="menuitem"]';

function isDisabled(el) {
  return !el || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
}

/**
 * Enhances a `.m3-split-button` container with accessible menu popup management.
 * @param {HTMLElement} el
 * @param {{
 *   placement?: string,
 *   offset?: number,
 *   syncLabel?: boolean,
 *   onAction?: (el: HTMLElement) => void,
 *   onSelect?: (detail: { item: HTMLElement, value: string, label: string }) => void,
 * }} [opts]
 */
export function createSplitButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const actionBtn = el.querySelector('.m3-split-button__action');
  const triggerBtn = el.querySelector('.m3-split-button__trigger');
  const menu = el.querySelector('.m3-split-button__menu');

  if (!triggerBtn || !menu) return null;

  const scope = createScope();
  const placement = opts.placement ?? el.dataset.placement ?? 'bottom-end';
  const offset = opts.offset ?? 6;
  const syncLabel = opts.syncLabel ?? el.hasAttribute('data-sync-label');

  if (!triggerBtn.id) triggerBtn.id = uid('m3-split-trigger');
  if (!menu.id) menu.id = uid('m3-split-menu');

  triggerBtn.setAttribute('aria-haspopup', 'menu');
  triggerBtn.setAttribute('aria-controls', menu.id);
  triggerBtn.setAttribute('aria-expanded', 'false');
  if (!menu.hasAttribute('role')) menu.setAttribute('role', 'menu');
  if (!menu.hasAttribute('aria-labelledby')) menu.setAttribute('aria-labelledby', triggerBtn.id);
  menu.hidden = true;
  delete menu.dataset.open;

  let isOpen = false;
  let openScope = null;
  let floatingCtrl = null;
  let rovingCtrl = null;
  let removeEscape = null;

  function getEnabledItems() {
    return Array.from(menu.querySelectorAll(MENUITEM_SELECTOR)).filter((item) => !isDisabled(item));
  }

  function close({ restoreFocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;

    triggerBtn.setAttribute('aria-expanded', 'false');
    delete menu.dataset.open;
    menu.hidden = true;

    removeEscape?.();
    removeEscape = null;
    floatingCtrl?.destroy();
    floatingCtrl = null;
    rovingCtrl?.destroy();
    rovingCtrl = null;
    openScope?.cleanup();
    openScope = null;

    if (restoreFocus && typeof triggerBtn.focus === 'function') {
      triggerBtn.focus();
    }

    el.dispatchEvent(new CustomEvent('m3:close', { bubbles: true, detail: { target: el } }));
  }

  function open({ focusTarget = null } = {}) {
    if (isDisabled(triggerBtn)) return;
    if (isOpen) {
      if (focusTarget === 'first') {
        const items = getEnabledItems();
        if (items[0]) rovingCtrl?.setActive(items[0], { focus: true });
      } else if (focusTarget === 'last') {
        const items = getEnabledItems();
        const last = items[items.length - 1];
        if (last) rovingCtrl?.setActive(last, { focus: true });
      }
      return;
    }

    isOpen = true;
    menu.hidden = false;
    triggerBtn.setAttribute('aria-expanded', 'true');

    floatingCtrl = positionFloating(triggerBtn, menu, { placement, offset, padding: 12 });
    rovingCtrl = createRovingTabindex(menu, MENUITEM_SELECTOR, {
      orientation: 'vertical',
      wrap: true,
    });

    // Trigger transition on the next frame after un-hiding and positioning.
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (isOpen) menu.dataset.open = 'true';
      });
    } else {
      menu.dataset.open = 'true';
    }

    openScope = createScope();
    const doc = el.ownerDocument || document;

    openScope.on(doc, 'pointerdown', (event) => {
      const target = event.target;
      if (!target || menu.contains(target) || triggerBtn.contains(target)) return;
      close({ restoreFocus: false });
    }, true);

    openScope.on(menu, 'keydown', (event) => {
      if (event.key === 'Tab') {
        close({ restoreFocus: false });
      }
    });

    openScope.on(el, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (next && !el.contains(next) && !menu.contains(next)) {
        close({ restoreFocus: false });
      }
    });

    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      close({ restoreFocus: true });
    });

    const enabledItems = getEnabledItems();
    if (focusTarget === 'first' && enabledItems[0]) {
      rovingCtrl.setActive(enabledItems[0], { focus: true });
    } else if (focusTarget === 'last' && enabledItems.length > 0) {
      rovingCtrl.setActive(enabledItems[enabledItems.length - 1], { focus: true });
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

  if (actionBtn) {
    scope.on(actionBtn, 'click', (event) => {
      if (isDisabled(actionBtn)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (typeof opts.onAction === 'function') {
        opts.onAction(actionBtn);
      }
      el.dispatchEvent(
        new CustomEvent('m3:action', {
          bubbles: true,
          detail: { target: el, action: actionBtn },
        }),
      );
    });
  }

  scope.on(triggerBtn, 'click', (event) => {
    if (isDisabled(triggerBtn)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    // Keyboard click (Enter/Space) yields detail === 0 -> move focus to first menu item.
    const isKeyboardActivation = event.detail === 0;
    if (isOpen) {
      close({ restoreFocus: false });
    } else {
      open({ focusTarget: isKeyboardActivation ? 'first' : null });
    }
  });

  scope.on(triggerBtn, 'keydown', (event) => {
    if (isDisabled(triggerBtn)) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      open({ focusTarget: 'first' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      open({ focusTarget: 'last' });
    }
  });

  scope.on(menu, 'click', (event) => {
    const item = event.target?.closest?.(MENUITEM_SELECTOR);
    if (!item || !menu.contains(item) || isDisabled(item)) return;

    const label = item.querySelector('.m3-split-button__label')?.textContent?.trim() || item.textContent?.trim() || '';
    const value = item.dataset.value ?? item.getAttribute('value') ?? label;

    if (syncLabel && actionBtn) {
      const actionLabel = actionBtn.querySelector('.m3-split-button__label');
      if (actionLabel) {
        actionLabel.textContent = label;
      } else {
        actionBtn.textContent = label;
      }
    }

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
 * Initializes all `.m3-split-button` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSplitButton(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  for (const el of root.querySelectorAll('.m3-split-button')) {
    const inst = createSplitButton(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initSplitButton);
