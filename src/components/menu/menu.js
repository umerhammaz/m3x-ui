/**
 * M3X Menu Component (Standard, Vibrant, Grouped & Nested Submenus)
 * Supports positionFloating viewport flipping, createRovingTabindex vertical keyboard nav,
 * createTypeahead character matching, LIFO escapeStack, checkable/radio items,
 * clean submenu tree containment, and [data-m3-menu-trigger] / [data-m3-context-menu].
 */

import {
  createRovingTabindex,
  createScope,
  createTypeahead,
  deleteInstance,
  escapeStack,
  getInstance,
  isDisabledElement,
  isRtl,
  positionFloating,
  registerComponent,
  setInstance,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'menu';
const MENU_SELECTOR = '.m3-menu';
const TRIGGER_SELECTOR = '[data-m3-menu-trigger]';
const CONTEXT_SELECTOR = '[data-m3-context-menu]';
const STATUS_SELECTOR = '[data-m3-menu-status]';
const SELECTOR = `${MENU_SELECTOR}, ${TRIGGER_SELECTOR}, ${CONTEXT_SELECTOR}, ${STATUS_SELECTOR}`;

const menuTriggerCleanups = new WeakMap();

function linkMenuTrigger(menuEl, fn) {
  if (!menuEl) return;
  let set = menuTriggerCleanups.get(menuEl);
  if (!set) {
    set = new Set();
    menuTriggerCleanups.set(menuEl, set);
  }
  set.add(fn);
}

function getItemLabel(item) {
  const labelNode = item.querySelector('.m3-menu__label');
  return (labelNode ? labelNode.textContent : item.textContent || '').trim();
}

function preassignPlacement(anchor, floating, placement = 'bottom-start', offset = 6, padding = 12, estW = 220, estH = 200) {
  if (!anchor || !floating || typeof anchor.getBoundingClientRect !== 'function') return;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  const rect = anchor.getBoundingClientRect();
  const [rawSide = 'bottom', rawAlign = 'center'] = String(placement || 'bottom-start').split('-');
  let side = rawSide === 'top' || rawSide === 'bottom' || rawSide === 'left' || rawSide === 'right' ? rawSide : 'bottom';
  const align = rawAlign === 'start' || rawAlign === 'end' || rawAlign === 'center' ? rawAlign : 'center';
  if (vw > 0 && vh > 0 && (rect.width > 0 || rect.height > 0 || rect.top !== 0 || rect.left !== 0)) {
    const fw = floating.offsetWidth > 0 ? floating.offsetWidth : estW;
    const fh = floating.offsetHeight > 0 ? floating.offsetHeight : estH;
    if (side === 'bottom' && rect.bottom + fh + offset > vh - padding && rect.top - padding > vh - padding - rect.bottom) {
      side = 'top';
    } else if (side === 'top' && rect.top - fh - offset < padding && vh - padding - rect.bottom > rect.top - padding) {
      side = 'bottom';
    } else if (side === 'right' && rect.right + fw + offset > vw - padding && rect.left - padding > vw - padding - rect.right) {
      side = 'left';
    } else if (side === 'left' && rect.left - fw - offset < padding && vw - padding - rect.right > rect.left - padding) {
      side = 'right';
    }
  }
  const next = align === 'center' ? side : `${side}-${align}`;
  if (floating.dataset && floating.dataset.placement !== next) {
    floating.dataset.placement = next;
  }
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
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'menu');
  }
  const addedPopover = supportsPopover && !el.hasAttribute('popover');
  if (addedPopover) {
    el.setAttribute('popover', 'manual');
  }

  let triggerEl = options.trigger || null;
  let parentMenuApi = options.parentMenu || null;
  let activeSubmenu = null;
  let floatingHandle = null;
  let virtualAnchor = null;
  let removeEscape = null;
  let outsideScope = null;
  let manageExpanded = false;
  let isOpen = false;
  let closeSeq = 0;
  let hoverSubmenuTimer = 0;
  let lastHoveredItem = null;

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
    return getOwnItems().filter((item) => !isDisabledElement(item) && !item.hidden);
  }

  const typeahead = createTypeahead({
    getItems: getEnabledItems,
    getLabel: getItemLabel,
    getActiveIndex: () => {
      const enabled = getEnabledItems();
      return enabled.findIndex((item) => item === doc?.activeElement);
    },
    onMatch: (candidate) => {
      roving.setActive(candidate, { focus: true });
    },
  });

  function getRootApi() {
    let cur = api;
    while (cur._getParent()) {
      cur = cur._getParent();
    }
    return cur;
  }

  function resolveSubmenuElement(item) {
    const subSel = item.getAttribute('data-m3-menu-submenu');
    const ctrlId = item.getAttribute('aria-controls');
    if (subSel && doc) {
      try {
        return doc.querySelector(subSel);
      } catch {
        return null;
      }
    }
    if (ctrlId && doc) {
      return doc.getElementById(ctrlId);
    }
    return null;
  }

  function clearHoverTimer() {
    if (hoverSubmenuTimer) {
      clearTimeout(hoverSubmenuTimer);
      hoverSubmenuTimer = 0;
    }
  }

  function closeSubmenu() {
    clearHoverTimer();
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

  function hideTopLayer() {
    if (supportsPopover && typeof el.hidePopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore
      }
    }
  }

  function finishHide() {
    el.removeAttribute('data-closing');
    el.classList.remove('m3-menu--open');
    hideTopLayer();
    el.hidden = true;
    floatingHandle?.destroy();
    floatingHandle = null;
    removeVirtualAnchor();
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
    el.removeAttribute('data-closing');
    isOpen = true;
    el.hidden = false;

    const positionTarget = anchorEl || triggerEl;
    manageExpanded = Boolean(
      triggerEl &&
        !anchorEl &&
        (triggerEl.hasAttribute('aria-haspopup') ||
          triggerEl.hasAttribute('data-m3-menu-trigger') ||
          triggerEl.classList.contains('m3-menu__item')),
    );
    if (manageExpanded && triggerEl) {
      triggerEl.setAttribute('aria-expanded', 'true');
    }

    if (positionTarget) {
      const estH = Math.min(420, Math.max(64, getOwnItems().length * 48 + 16));
      preassignPlacement(positionTarget, el, placement, offset, 12, 220, estH);
    }

    if (supportsPopover && typeof el.showPopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } catch {
        // Fallback to fixed overlay CSS
      }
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

    el.classList.add('m3-menu--open');
    roving.refresh();
    focusEdgeItem(focusMode);

    removeEscape?.();
    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    });

    outsideScope?.cleanup();
    outsideScope = createScope();
    if (doc) {
      const handleOutside = (event) => {
        if (!isOpen) return;
        const target = event.target;
        if (containsTarget(target)) return;
        const rootApi = getRootApi();
        if (parentMenuApi && rootApi._containsTarget(target)) {
          // Interaction moved to ancestor menu (e.g., sibling item in parent menu):
          // close only this submenu branch, keeping ancestor menus open.
          close({ restoreFocus: false });
          return;
        }
        closeTree({ restoreFocus: false });
      };

      outsideScope.on(doc, 'pointerdown', handleOutside, true);
      outsideScope.on(doc, 'focusin', handleOutside);
    }

    el.dispatchEvent(new CustomEvent('m3x:menu-open', { bubbles: true }));
  }

  function openAt(x, y, openOpts = {}) {
    if (!doc || !doc.body) return;
    if (isOpen) {
      close({ restoreFocus: false, immediate: true });
    }
    removeVirtualAnchor();
    const anchor = doc.createElement('span');
    anchor.setAttribute('aria-hidden', 'true');
    Object.assign(anchor.style, {
      position: 'fixed',
      left: `${Math.round(x)}px`,
      top: `${Math.round(y)}px`,
      width: '0px',
      height: '0px',
      pointerEvents: 'none',
    });
    doc.body.appendChild(anchor);
    virtualAnchor = anchor;
    open(openOpts.invoker || triggerEl, {
      placement: 'bottom-start',
      offset: 2,
      focusMode: openOpts.focusMode ?? 'first',
      ...openOpts,
      anchorEl: anchor,
    });
  }

  async function close({ restoreFocus = true, immediate = false } = {}) {
    if (!isOpen && !immediate) return;
    closeSubmenu();
    isOpen = false;
    lastHoveredItem = null;
    typeahead.reset();
    const seq = ++closeSeq;

    outsideScope?.cleanup();
    outsideScope = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (triggerEl) {
      if (manageExpanded) {
        triggerEl.setAttribute('aria-expanded', 'false');
      }
      if (restoreFocus && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
        try {
          triggerEl.focus({ preventScroll: true });
        } catch {
          triggerEl.focus();
        }
      }
    }
    manageExpanded = false;

    if (immediate) {
      finishHide();
    } else {
      el.setAttribute('data-closing', '');
      el.classList.remove('m3-menu--open');
      const topLayerTransitions =
        supportsPopover && el.hasAttribute('popover') && supportsTopLayerExit();
      if (topLayerTransitions) {
        hideTopLayer();
      }
      await waitForAnimations(el, 220);
      if (seq !== closeSeq || isOpen) return;
      finishHide();
    }

    el.dispatchEvent(new CustomEvent('m3x:menu-close', { bubbles: true }));
  }

  function closeTree(closeOpts = { restoreFocus: false }) {
    if (parentMenuApi) {
      parentMenuApi.closeTree(closeOpts);
    } else {
      close(closeOpts);
    }
  }

  function activateItem(item, { fromSpace = false } = {}) {
    if (!item || isDisabledElement(item)) return;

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

  scope.on(el, 'click', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el) return;
    if (isDisabledElement(item)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    activateItem(item, { fromSpace: false });
  });

  // Hover submenu preview using pointerover + item-change guard (prevents timer reset per pixel)
  scope.on(el, 'pointerover', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el || item === lastHoveredItem) return;
    lastHoveredItem = item;
    clearHoverTimer();

    if (isDisabledElement(item)) return;
    if (resolveSubmenuElement(item)) {
      hoverSubmenuTimer = setTimeout(() => {
        if (isOpen && lastHoveredItem === item) {
          openSubmenuForItem(item, { focusFirst: false });
        }
      }, 120);
    } else if (activeSubmenu) {
      hoverSubmenuTimer = setTimeout(() => {
        if (!lastHoveredItem || !resolveSubmenuElement(lastHoveredItem)) {
          closeSubmenu();
        }
      }, 120);
    }
  });

  scope.on(el, 'pointerleave', () => {
    lastHoveredItem = null;
    clearHoverTimer();
  });

  scope.on(el, 'keydown', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el) return;

    const rtl = isRtl(el);
    const openSubKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const closeSubKey = rtl ? 'ArrowRight' : 'ArrowLeft';

    if (event.key === openSubKey && resolveSubmenuElement(item) && !isDisabledElement(item)) {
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
      const rootTrigger = getRootApi()._getTriggerEl();
      if (rootTrigger && rootTrigger.isConnected && typeof rootTrigger.focus === 'function') {
        try {
          rootTrigger.focus({ preventScroll: true });
        } catch {
          rootTrigger.focus();
        }
      }
      closeTree({ restoreFocus: false, immediate: true });
      return;
    }

    if (event.key === ' ') {
      event.preventDefault();
      if (!isDisabledElement(item)) {
        activateItem(item, { fromSpace: true });
      }
      return;
    }

    if (event.key === 'Enter') {
      if (isDisabledElement(item)) {
        event.preventDefault();
        return;
      }
      if (item.tagName !== 'A') {
        event.preventDefault();
        activateItem(item, { fromSpace: false });
      }
      return;
    }

    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      typeahead.handleKey(event.key);
    }
  });

  scope.add(() => {
    clearHoverTimer();
    typeahead.reset();
    roving.destroy();
    outsideScope?.cleanup();
    removeEscape?.();
    finishHide();
    if (addedPopover) {
      el.removeAttribute('popover');
    }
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
    _getParent: () => parentMenuApi,
    _getTriggerEl: () => triggerEl,
    _containsTarget: containsTarget,
    destroy: () => {
      closeSeq += 1;
      const linked = menuTriggerCleanups.get(el);
      if (linked) {
        for (const fn of [...linked]) fn();
        linked.clear();
      }
      isOpen = false;
      closeSubmenu();
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolveMenuForTrigger(trigger, root) {
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const selector = trigger.getAttribute('data-m3-menu-trigger');
  if (selector) {
    try {
      return root?.querySelector?.(selector) || doc?.querySelector?.(selector) || null;
    } catch {
      return null;
    }
  }
  const controlsId = trigger.getAttribute('aria-controls');
  if (controlsId && doc) {
    return doc.getElementById(controlsId);
  }
  return null;
}

function bindMenuTrigger(trigger, root) {
  if (trigger.classList.contains('m3-menu__item')) return;
  if (getInstance(trigger, COMPONENT_NAME)) return;

  const menuEl = resolveMenuForTrigger(trigger, root);
  if (!menuEl) return;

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

  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  linkMenuTrigger(menuEl, teardown);
  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

function bindContextSurface(surface, root) {
  if (getInstance(surface, COMPONENT_NAME)) return;
  const doc = surface.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const selector = surface.getAttribute('data-m3-context-menu');
  let menuEl = null;
  try {
    menuEl = selector ? root?.querySelector?.(selector) || doc?.querySelector?.(selector) : null;
  } catch {
    menuEl = null;
  }
  if (!menuEl) return;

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

  const teardown = () => {
    scope.cleanup();
    deleteInstance(surface, COMPONENT_NAME);
  };
  linkMenuTrigger(menuEl, teardown);
  setInstance(surface, COMPONENT_NAME, { destroy: teardown });
}

function bindStatusReadout(statusEl, root) {
  if (getInstance(statusEl, COMPONENT_NAME)) return;
  const scope = createScope();
  const targetSelectors = statusEl.getAttribute('data-m3-menu-status');
  const queryRoot = root?.querySelectorAll ? root : statusEl.ownerDocument || document;
  let menus = [];
  try {
    menus = targetSelectors
      ? Array.from(queryRoot.querySelectorAll(targetSelectors))
      : Array.from(queryRoot.querySelectorAll(MENU_SELECTOR));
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
  const teardown = () => {
    scope.cleanup();
    deleteInstance(statusEl, COMPONENT_NAME);
  };
  setInstance(statusEl, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-menu` instances and `[data-m3-menu-trigger]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initMenu(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1) {
    if (root.matches(MENU_SELECTOR)) instances.push(createMenu(root));
    if (root.matches(TRIGGER_SELECTOR)) bindMenuTrigger(root, root.ownerDocument || document);
    if (root.matches(CONTEXT_SELECTOR)) bindContextSurface(root, root.ownerDocument || document);
    if (root.matches(STATUS_SELECTOR)) bindStatusReadout(root, root.ownerDocument || document);
  }

  for (const menuEl of root.querySelectorAll(MENU_SELECTOR)) {
    instances.push(createMenu(menuEl));
  }
  for (const trigger of root.querySelectorAll(TRIGGER_SELECTOR)) {
    bindMenuTrigger(trigger, root);
  }
  for (const surface of root.querySelectorAll(CONTEXT_SELECTOR)) {
    bindContextSurface(surface, root);
  }
  for (const statusEl of root.querySelectorAll(STATUS_SELECTOR)) {
    bindStatusReadout(statusEl, root);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initMenu, SELECTOR);
