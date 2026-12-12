/**
 * M3X Menu Component (Standard, Vibrant, Grouped & Nested Submenus)
 * Supports positionFloating viewport flipping, createRovingTabindex vertical keyboard nav,
 * printable-character typeahead, LIFO escapeStack, checkable/radio items, and [data-m3-menu-trigger].
 */

import {
  createRovingTabindex,
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'menu';
const TRIGGER_KEY = 'menu-trigger';

function isItemDisabled(item) {
  return (
    !item ||
    item.hasAttribute('disabled') ||
    item.getAttribute('aria-disabled') === 'true' ||
    item.hidden
  );
}

function getItemLabel(item) {
  const labelNode = item.querySelector('.m3-menu__label');
  return (labelNode ? labelNode.textContent : item.textContent || '').trim();
}

function isRtl(el) {
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    return window.getComputedStyle(el).direction === 'rtl';
  }
  return el.closest('[dir]')?.getAttribute('dir') === 'rtl';
}

/**
 * Enhances a `.m3-menu` element with floating placement, keyboard roving,
 * typeahead, submenus, checkable items, and Escape/outside dismissal.
 * @param {HTMLElement} el
 * @param {{ placement?: string, trigger?: HTMLElement | null, parentMenu?: object | null }} [options]
 */
export function createMenu(el, options = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/menu] createMenu requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'menu');
  }
  if (Object.hasOwn(HTMLElement.prototype, 'popover') && !el.hasAttribute('popover')) {
    el.setAttribute('popover', 'manual');
  }

  let triggerEl = options.trigger || null;
  let parentMenuApi = options.parentMenu || null;
  let activeSubmenu = null;
  let floatingHandle = null;
  let removeEscape = null;
  let outsideScope = null;
  let isOpen = false;
  let hoverSubmenuTimer = 0;
  let typeaheadQuery = '';
  let typeaheadTimer = 0;

  const roving = createRovingTabindex(el, '.m3-menu__item', {
    orientation: 'vertical',
    wrap: true,
  });

  function getOwnItems() {
    return Array.from(el.querySelectorAll('.m3-menu__item')).filter(
      (item) => item.closest('.m3-menu') === el,
    );
  }

  function getEnabledItems() {
    return getOwnItems().filter((item) => !isItemDisabled(item));
  }

  function resolveSubmenuElement(item) {
    const subSel = item.getAttribute('data-m3-menu-submenu');
    const ctrlId = item.getAttribute('aria-controls');
    if (subSel) {
      try {
        return document.querySelector(subSel);
      } catch {
        return null;
      }
    }
    if (ctrlId) {
      return document.getElementById(ctrlId);
    }
    return null;
  }

  function closeSubmenu() {
    if (hoverSubmenuTimer) {
      clearTimeout(hoverSubmenuTimer);
      hoverSubmenuTimer = 0;
    }
    if (activeSubmenu) {
      const sub = activeSubmenu;
      activeSubmenu = null;
      sub.close({ restoreFocus: false });
    }
  }

  function openSubmenuForItem(item, { focusFirst = false } = {}) {
    const submenuEl = resolveSubmenuElement(item);
    if (!submenuEl) return null;

    if (activeSubmenu && activeSubmenu.el !== submenuEl) {
      closeSubmenu();
    }

    const subApi = getInstance(submenuEl, COMPONENT_NAME) || createMenu(submenuEl);
    activeSubmenu = subApi;
    subApi._setParent(api, item);
    subApi.open(item, {
      focusMode: focusFirst ? 'first' : 'none',
      placement: isRtl(el) ? 'left-start' : 'right-start',
      offset: 4,
    });
    return subApi;
  }

  function containsTarget(node) {
    if (!node) return false;
    if (el.contains(node) || (triggerEl && triggerEl.contains(node))) return true;
    if (activeSubmenu && activeSubmenu._containsTarget(node)) return true;
    return false;
  }

  function open(invoker = triggerEl, openOpts = {}) {
    const {
      focusMode = 'first',
      placement = el.getAttribute('data-m3-menu-placement') || openOpts.placement || 'bottom-start',
      offset = openOpts.offset ?? 6,
    } = openOpts;

    if (invoker) {
      triggerEl = invoker;
    }

    if (isOpen) {
      floatingHandle?.update();
      return;
    }

    isOpen = true;
    el.hidden = false;
    el.classList.add('m3-menu--open');

    if (typeof el.showPopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } catch {
        // Fallback to fixed overlay CSS
      }
    }

    if (triggerEl) {
      triggerEl.setAttribute('aria-expanded', 'true');
      floatingHandle?.destroy();
      floatingHandle = positionFloating(triggerEl, el, {
        placement,
        offset,
        padding: 12,
        autoUpdate: true,
      });
    }

    roving.refresh();

    if (focusMode === 'first') {
      const enabled = getEnabledItems();
      if (enabled[0]) roving.setActive(enabled[0], { focus: true });
    } else if (focusMode === 'last') {
      const enabled = getEnabledItems();
      if (enabled[enabled.length - 1]) {
        roving.setActive(enabled[enabled.length - 1], { focus: true });
      }
    }

    removeEscape = escapeStack.push((event) => {
      event.stopPropagation();
      close({ restoreFocus: true });
    });

    outsideScope?.cleanup();
    outsideScope = createScope();
    if (typeof document !== 'undefined') {
      outsideScope.on(
        document,
        'pointerdown',
        (event) => {
          if (!containsTarget(event.target)) {
            closeTree();
          }
        },
        true,
      );
      outsideScope.on(document, 'focusin', (event) => {
        if (isOpen && !containsTarget(event.target)) {
          closeTree({ restoreFocus: false });
        }
      });
    }

    el.dispatchEvent(new CustomEvent('m3x:menu-open', { bubbles: true }));
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    closeSubmenu();
    isOpen = false;
    el.classList.remove('m3-menu--open');

    floatingHandle?.destroy();
    floatingHandle = null;

    outsideScope?.cleanup();
    outsideScope = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (typeof el.hidePopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore
      }
    }
    el.hidden = true;

    if (triggerEl) {
      triggerEl.setAttribute('aria-expanded', 'false');
      if (restoreFocus && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
        try {
          triggerEl.focus({ preventScroll: true });
        } catch {
          triggerEl.focus();
        }
      }
    }

    el.dispatchEvent(new CustomEvent('m3x:menu-close', { bubbles: true }));
  }

  function closeTree({ restoreFocus = false } = {}) {
    if (parentMenuApi) {
      parentMenuApi.closeTree({ restoreFocus });
    } else {
      close({ restoreFocus });
    }
  }

  function activateItem(item, { fromSpace = false } = {}) {
    if (!item || isItemDisabled(item)) return;

    if (resolveSubmenuElement(item)) {
      openSubmenuForItem(item, { focusFirst: true });
      return;
    }

    const role = item.getAttribute('role');
    if (role === 'menuitemcheckbox') {
      const nextChecked = item.getAttribute('aria-checked') !== 'true';
      item.setAttribute('aria-checked', String(nextChecked));
      el.dispatchEvent(
        new CustomEvent('m3x:menu-select', {
          bubbles: true,
          detail: { item, label: getItemLabel(item), checked: nextChecked },
        }),
      );
      if (fromSpace || item.hasAttribute('data-m3-keep-open')) {
        return;
      }
    } else if (role === 'menuitemradio') {
      const group = item.closest('[role="group"]') || el;
      for (const radio of group.querySelectorAll('[role="menuitemradio"]')) {
        if (radio.closest('.m3-menu') === el) {
          radio.setAttribute('aria-checked', String(radio === item));
        }
      }
      el.dispatchEvent(
        new CustomEvent('m3x:menu-select', {
          bubbles: true,
          detail: { item, label: getItemLabel(item), checked: true },
        }),
      );
      if (item.hasAttribute('data-m3-keep-open')) {
        return;
      }
    } else {
      el.dispatchEvent(
        new CustomEvent('m3x:menu-select', {
          bubbles: true,
          detail: { item, label: getItemLabel(item) },
        }),
      );
    }

    closeTree({ restoreFocus: true });
  }

  // Click handling on menu items
  scope.on(el, 'click', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el || isItemDisabled(item)) return;
    activateItem(item, { fromSpace: false });
  });

  // Hover submenu preview & focus sync
  scope.on(el, 'pointermove', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el || isItemDisabled(item)) return;

    if (hoverSubmenuTimer) {
      clearTimeout(hoverSubmenuTimer);
      hoverSubmenuTimer = 0;
    }

    if (resolveSubmenuElement(item)) {
      hoverSubmenuTimer = setTimeout(() => {
        if (isOpen) openSubmenuForItem(item, { focusFirst: false });
      }, 120);
    } else if (activeSubmenu) {
      hoverSubmenuTimer = setTimeout(() => {
        closeSubmenu();
      }, 120);
    }
  });

  // Keyboard navigation: submenus, Tab close, Space/Enter activation, and Typeahead
  scope.on(el, 'keydown', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el) return;

    const rtl = isRtl(el);
    const openSubKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const closeSubKey = rtl ? 'ArrowRight' : 'ArrowLeft';

    if (event.key === openSubKey && resolveSubmenuElement(item)) {
      event.preventDefault();
      event.stopPropagation();
      openSubmenuForItem(item, { focusFirst: true });
      return;
    }

    if (event.key === closeSubKey && parentMenuApi) {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }

    if (event.key === 'Tab') {
      closeTree({ restoreFocus: false });
      return;
    }

    if (event.key === ' ') {
      event.preventDefault();
      activateItem(item, { fromSpace: true });
      return;
    }

    if (event.key === 'Enter' && item.tagName !== 'A') {
      event.preventDefault();
      activateItem(item, { fromSpace: false });
      return;
    }

    // Printable character typeahead (excluding Space)
    if (
      event.key.length === 1 &&
      event.key !== ' ' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const enabled = getEnabledItems();
      if (enabled.length === 0) return;

      typeaheadQuery += event.key.toLowerCase();
      if (typeaheadTimer) clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => {
        typeaheadQuery = '';
      }, 500);

      const currentIndex = enabled.indexOf(item);
      const startIndex =
        typeaheadQuery.length === 1
          ? (currentIndex + 1) % enabled.length
          : Math.max(0, currentIndex);

      for (let i = 0; i < enabled.length; i += 1) {
        const candidate = enabled[(startIndex + i) % enabled.length];
        if (getItemLabel(candidate).toLowerCase().startsWith(typeaheadQuery)) {
          roving.setActive(candidate, { focus: true });
          break;
        }
      }
    }
  });

  scope.add(() => {
    if (hoverSubmenuTimer) clearTimeout(hoverSubmenuTimer);
    if (typeaheadTimer) clearTimeout(typeaheadTimer);
    roving.destroy();
    floatingHandle?.destroy();
    outsideScope?.cleanup();
    removeEscape?.();
  });

  const api = {
    el,
    open,
    close,
    closeTree,
    toggle: (invoker = triggerEl, openOpts = {}) => {
      if (isOpen) {
        close({ restoreFocus: true });
      } else {
        open(invoker, openOpts);
      }
    },
    isOpen: () => isOpen,
    refresh: () => roving.refresh(),
    _setParent: (parentApi, parentItem) => {
      parentMenuApi = parentApi;
      triggerEl = parentItem;
    },
    _containsTarget: containsTarget,
    destroy: () => {
      if (isOpen) close({ restoreFocus: false });
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolveMenuForTrigger(trigger, root) {
  const selector = trigger.getAttribute('data-m3-menu-trigger');
  if (selector) {
    try {
      return root.querySelector(selector) || document.querySelector(selector);
    } catch {
      return null;
    }
  }
  const controlsId = trigger.getAttribute('aria-controls');
  if (controlsId) {
    return document.getElementById(controlsId);
  }
  return null;
}

/**
 * Initializes all `.m3-menu` instances and `[data-m3-menu-trigger]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initMenu(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const menuEl of root.querySelectorAll('.m3-menu')) {
    instances.push(createMenu(menuEl));
  }

  for (const trigger of root.querySelectorAll('[data-m3-menu-trigger], [aria-haspopup="menu"]')) {
    if (trigger.classList.contains('m3-menu__item')) continue;
    if (getInstance(trigger, TRIGGER_KEY)) continue;

    const menuEl = resolveMenuForTrigger(trigger, root);
    if (!menuEl) continue;

    const menuInst = getInstance(menuEl, COMPONENT_NAME) || createMenu(menuEl);
    trigger.setAttribute('aria-haspopup', 'menu');
    if (!trigger.hasAttribute('aria-expanded')) {
      trigger.setAttribute('aria-expanded', String(menuInst.isOpen()));
    }
    if (menuEl.id && !trigger.hasAttribute('aria-controls')) {
      trigger.setAttribute('aria-controls', menuEl.id);
    }

    const scope = createScope();
    scope.on(trigger, 'click', (event) => {
      event.preventDefault();
      menuInst.toggle(trigger, { focusMode: event.detail === 0 ? 'first' : 'none' });
    });

    scope.on(trigger, 'keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        menuInst.open(trigger, { focusMode: 'first' });
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        menuInst.open(trigger, { focusMode: 'last' });
      }
    });

    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initMenu);
