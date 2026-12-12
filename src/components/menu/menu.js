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
const CONTEXT_KEY = 'menu-context-trigger';
const EXIT_TIMEOUT_MS = 220;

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
  let virtualAnchor = null;
  let removeEscape = null;
  let outsideScope = null;
  let isOpen = false;
  let closeSeq = 0;
  let exitTimerId = 0;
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

  function clearExitTimer() {
    if (exitTimerId) {
      clearTimeout(exitTimerId);
      exitTimerId = 0;
    }
  }

  function removeVirtualAnchor() {
    if (virtualAnchor) {
      virtualAnchor.remove();
      virtualAnchor = null;
    }
  }

  function focusEdgeItem(focusMode) {
    if (focusMode === 'first') {
      const enabled = getEnabledItems();
      if (enabled[0]) roving.setActive(enabled[0], { focus: true });
    } else if (focusMode === 'last') {
      const enabled = getEnabledItems();
      if (enabled[enabled.length - 1]) {
        roving.setActive(enabled[enabled.length - 1], { focus: true });
      }
    }
  }

  function open(invoker = triggerEl, openOpts = {}) {
    const {
      focusMode = 'first',
      placement = el.getAttribute('data-m3-menu-placement') || openOpts.placement || 'bottom-start',
      offset = openOpts.offset ?? 6,
      anchorEl = null,
    } = openOpts;

    if (invoker) {
      triggerEl = invoker;
    }

    if (isOpen) {
      floatingHandle?.update();
      focusEdgeItem(focusMode);
      return;
    }

    closeSeq += 1;
    clearExitTimer();
    el.removeAttribute('data-closing');
    isOpen = true;
    el.hidden = false;
    el.setAttribute('data-m3-measuring', 'true');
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

    const positionTarget = anchorEl || triggerEl;
    if (triggerEl && !anchorEl) {
      triggerEl.setAttribute('aria-expanded', 'true');
    }
    if (positionTarget) {
      floatingHandle?.destroy();
      floatingHandle = positionFloating(positionTarget, el, {
        placement,
        offset,
        padding: 12,
        autoUpdate: !anchorEl,
      });
    }

    // Commit exact placement & unscaled coordinates before triggering entry scale+fade
    el.removeAttribute('data-m3-measuring');
    el.setAttribute('data-entering', 'true');
    void el.offsetWidth;
    el.removeAttribute('data-entering');

    roving.refresh();
    focusEdgeItem(focusMode);

    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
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

  function openAt(x, y, openOpts = {}) {
    if (typeof document === 'undefined' || !document.body) return;
    if (isOpen) {
      close({ restoreFocus: false, immediate: true });
    }
    removeVirtualAnchor();
    const anchor = document.createElement('span');
    anchor.setAttribute('aria-hidden', 'true');
    Object.assign(anchor.style, {
      position: 'fixed',
      left: `${Math.round(x)}px`,
      top: `${Math.round(y)}px`,
      width: '0px',
      height: '0px',
      pointerEvents: 'none',
    });
    document.body.appendChild(anchor);
    virtualAnchor = anchor;
    open(openOpts.invoker || triggerEl, {
      placement: 'bottom-start',
      offset: 2,
      focusMode: openOpts.focusMode ?? 'first',
      ...openOpts,
      anchorEl: anchor,
    });
  }

  function close({ restoreFocus = true, immediate = false } = {}) {
    if (!isOpen) return;
    closeSubmenu();
    isOpen = false;
    const seq = ++closeSeq;
    clearExitTimer();

    floatingHandle?.destroy();
    floatingHandle = null;
    removeVirtualAnchor();

    outsideScope?.cleanup();
    outsideScope = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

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

    const finishHide = () => {
      if (seq !== closeSeq) return;
      clearExitTimer();
      el.removeAttribute('data-closing');
      el.removeAttribute('data-entering');
      el.removeAttribute('data-m3-measuring');
      el.classList.remove('m3-menu--open');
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
    };

    el.setAttribute('data-closing', '');
    el.classList.remove('m3-menu--open');

    if (immediate) {
      finishHide();
    } else {
      const anims = typeof el.getAnimations === 'function' ? el.getAnimations() : [];
      if (anims.length > 0) {
        Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => {
            exitTimerId = setTimeout(r, EXIT_TIMEOUT_MS);
          }),
        ]).then(finishHide);
      } else {
        finishHide();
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

  scope.on(el, 'pointerleave', () => {
    if (hoverSubmenuTimer) {
      clearTimeout(hoverSubmenuTimer);
      hoverSubmenuTimer = 0;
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
    clearExitTimer();
    removeVirtualAnchor();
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
    openAt,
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
      if (isOpen) close({ restoreFocus: false, immediate: true });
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
      if (event.key === 'ArrowDown' || (menuInst.isOpen() && event.key === 'Home')) {
        event.preventDefault();
        menuInst.open(trigger, { focusMode: 'first' });
      } else if (event.key === 'ArrowUp' || (menuInst.isOpen() && event.key === 'End')) {
        event.preventDefault();
        menuInst.open(trigger, { focusMode: 'last' });
      }
    });

    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  // Right-click / Shift+F10 context menu surfaces: [data-m3-context-menu="#menu-id"]
  for (const surface of root.querySelectorAll('[data-m3-context-menu]')) {
    if (getInstance(surface, CONTEXT_KEY)) continue;
    const selector = surface.getAttribute('data-m3-context-menu');
    let menuEl = null;
    try {
      menuEl = selector ? root.querySelector(selector) || document.querySelector(selector) : null;
    } catch {
      menuEl = null;
    }
    if (!menuEl) continue;

    const menuInst = getInstance(menuEl, COMPONENT_NAME) || createMenu(menuEl);
    const scope = createScope();
    scope.on(surface, 'contextmenu', (event) => {
      event.preventDefault();
      menuInst.openAt(event.clientX, event.clientY, { invoker: surface, focusMode: 'first' });
    });
    scope.on(surface, 'keydown', (event) => {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        const rect = surface.getBoundingClientRect();
        menuInst.openAt(rect.left + rect.width / 2, rect.top + rect.height / 2, {
          invoker: surface,
          focusMode: 'first',
        });
      }
    });
    setInstance(surface, CONTEXT_KEY, { destroy: () => scope.cleanup() });
  }

  // Optional declarative live status readout: [data-m3-menu-status]
  for (const statusEl of root.querySelectorAll('[data-m3-menu-status]')) {
    if (getInstance(statusEl, 'menu-status')) continue;
    const scope = createScope();
    const targetSelectors = statusEl.getAttribute('data-m3-menu-status');
    let menus = [];
    try {
      menus = targetSelectors
        ? Array.from(root.querySelectorAll(targetSelectors))
        : Array.from(root.querySelectorAll('.m3-menu'));
    } catch {
      menus = [];
    }
    for (const menuEl of menus) {
      scope.on(menuEl, 'm3x:menu-select', (event) => {
        const { label, checked } = event.detail || {};
        if (!label) return;
        statusEl.textContent =
          typeof checked === 'boolean'
            ? `Last action: ${label} (${checked ? 'On' : 'Off'})`
            : `Last action: ${label}`;
      });
    }
    setInstance(statusEl, 'menu-status', { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initMenu);
