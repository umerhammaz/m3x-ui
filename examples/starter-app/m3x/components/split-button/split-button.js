/**
 * M3X UI — Split Button Controller
 * Manages primary action click, morphing chevron dropdown trigger (`aria-expanded`),
 * top-layer popover + viewport-aware floating menu placement (`positionFloating`),
 * vertical roving tabindex (`createRovingTabindex`), typeahead, and LIFO `escapeStack`.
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

function getItemLabel(item) {
  return (
    item.querySelector('.m3-split-button__label')?.textContent?.trim() ||
    item.textContent?.trim() ||
    ''
  );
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

  // Guard against menu.js auto-binding [aria-haspopup="menu"] on our trigger/menu.
  const foreignTrigger = getInstance(triggerBtn, 'menu-trigger');
  if (foreignTrigger && foreignTrigger.managedBy !== COMPONENT_NAME) {
    foreignTrigger.destroy?.();
    deleteInstance(triggerBtn, 'menu-trigger');
  }
  const foreignMenu = getInstance(menu, 'menu');
  if (foreignMenu) {
    foreignMenu.destroy?.();
  }
  setInstance(triggerBtn, 'menu-trigger', { managedBy: COMPONENT_NAME, destroy() {} });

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

  // Promote to top-layer via manual popover when supported so menus never clip inside cards.
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  if (supportsPopover && !menu.hasAttribute('popover')) {
    menu.setAttribute('popover', 'manual');
  }

  menu.hidden = true;
  delete menu.dataset.open;

  let isOpen = false;
  let openScope = null;
  let floatingCtrl = null;
  let rovingCtrl = null;
  let removeEscape = null;
  let typeQuery = '';
  let typeTimer = 0;

  function getEnabledItems() {
    return Array.from(menu.querySelectorAll(MENUITEM_SELECTOR)).filter((item) => !isDisabled(item));
  }

  function close({ restoreFocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;

    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = 0;
    }
    typeQuery = '';

    triggerBtn.setAttribute('aria-expanded', 'false');
    delete menu.dataset.open;

    if (supportsPopover && typeof menu.hidePopover === 'function' && menu.hasAttribute('popover')) {
      try {
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
        }
      } catch {
        // Ignore fallback close error.
      }
    }
    menu.hidden = true;

    removeEscape?.();
    removeEscape = null;
    floatingCtrl?.destroy();
    floatingCtrl = null;
    rovingCtrl?.destroy();
    rovingCtrl = null;
    openScope?.cleanup();
    openScope = null;

    if (restoreFocus && triggerBtn.isConnected && typeof triggerBtn.focus === 'function') {
      try {
        triggerBtn.focus({ preventScroll: true });
      } catch {
        triggerBtn.focus();
      }
    }

    el.dispatchEvent(new CustomEvent('m3:close', { bubbles: true, detail: { target: el } }));
  }

  function open({ focusTarget = null } = {}) {
    if (isDisabled(triggerBtn)) return;
    if (isOpen) {
      floatingCtrl?.update();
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
    delete menu.dataset.open;
    triggerBtn.setAttribute('aria-expanded', 'true');

    if (supportsPopover && typeof menu.showPopover === 'function' && menu.hasAttribute('popover')) {
      try {
        if (!menu.matches(':popover-open')) {
          menu.showPopover();
        }
      } catch {
        // Fallback to fixed overlay CSS.
      }
    }

    // Measure and position BEFORE adding data-open animation so getBoundingClientRect is exact 1.0x.
    floatingCtrl = positionFloating(triggerBtn, menu, {
      placement,
      offset,
      padding: 12,
      autoUpdate: true,
    });
    menu.dataset.open = 'true';

    rovingCtrl = createRovingTabindex(menu, MENUITEM_SELECTOR, {
      orientation: 'vertical',
      wrap: true,
    });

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
        return;
      }

      const item = event.target?.closest?.(MENUITEM_SELECTOR);
      if (item && menu.contains(item) && !isDisabled(item)) {
        if (event.key === ' ' || (event.key === 'Enter' && item.tagName !== 'A')) {
          event.preventDefault();
          selectItem(item);
          return;
        }
      }

      // Printable character typeahead inside menu.
      if (
        event.key.length === 1 &&
        event.key !== ' ' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        const enabled = getEnabledItems();
        if (enabled.length === 0) return;

        typeQuery += event.key.toLowerCase();
        if (typeTimer) clearTimeout(typeTimer);
        typeTimer = setTimeout(() => {
          typeQuery = '';
        }, 500);

        const curIdx = item ? enabled.indexOf(item) : -1;
        const startIdx = typeQuery.length === 1 ? (curIdx + 1) % enabled.length : Math.max(0, curIdx);
        for (let i = 0; i < enabled.length; i += 1) {
          const candidate = enabled[(startIdx + i) % enabled.length];
          if (getItemLabel(candidate).toLowerCase().startsWith(typeQuery)) {
            rovingCtrl?.setActive(candidate, { focus: true });
            break;
          }
        }
      }
    });

    openScope.on(doc, 'focusin', (event) => {
      const target = event.target;
      if (isOpen && target && !el.contains(target) && !menu.contains(target)) {
        close({ restoreFocus: false });
      }
    });

    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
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

  function selectItem(item) {
    if (!item || !menu.contains(item) || isDisabled(item)) return;

    const label = getItemLabel(item);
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
    const isKeyboardActivation = event.detail === 0;
    if (isOpen) {
      close({ restoreFocus: isKeyboardActivation });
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
    selectItem(item);
  });

  scope.add(() => {
    close({ restoreFocus: false });
    if (getInstance(triggerBtn, 'menu-trigger')?.managedBy === COMPONENT_NAME) {
      deleteInstance(triggerBtn, 'menu-trigger');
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
 * Initializes all `.m3-split-button` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSplitButton(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.('.m3-split-button')) {
    const inst = createSplitButton(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll('.m3-split-button')) {
    const inst = createSplitButton(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initSplitButton);
