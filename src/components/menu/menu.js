/**
 * M3X Menu Component (Standard, Vibrant, Grouped & Nested Submenus)
 * Supports positionFloating viewport flipping, createRovingTabindex vertical keyboard nav,
 * createTypeahead character matching, LIFO escapeStack, checkable/radio items,
 * clean submenu tree containment, and [data-m3-menu-trigger] / [data-m3-context-menu].
 */

import {
  closeTopLayer,
  createRovingTabindex,
  createScope,
  createTypeahead,
  deleteInstance,
  emit,
  escapeStack,
  getInstance,
  isDisabledElement,
  isRtl,
  linkCleanup,
  openTopLayer,
  positionFloating,
  preassignPlacement,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  safeFocus,
  setInstance,
  supportsPopover,
  supportsTopLayerExit,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'menu';
const MENU_SELECTOR = '.m3-menu';
const TRIGGER_SELECTOR = '[data-m3-menu-trigger]';
const CONTEXT_SELECTOR = '[data-m3-context-menu]';
const SELECTOR = `${MENU_SELECTOR}, ${TRIGGER_SELECTOR}, ${CONTEXT_SELECTOR}`;

function getItemLabel(item) {
  const labelNode = item.querySelector('.m3-menu__label');
  return (labelNode ? labelNode.textContent : item.textContent || '').trim();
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
  const canPopover = supportsPopover(el);

  if (!el.hasAttribute('role')) el.setAttribute('role', 'menu');
  const addedPopover = canPopover && !el.hasAttribute('popover');
  if (addedPopover) el.setAttribute('popover', 'manual');

  let triggerEl = options.trigger || null;
  let parentMenuApi = options.parentMenu || null;
  let activeSubmenu = null;
  let floatingHandle = null;
  let removeEscape = null;
  let outsideScope = null;
  let manageExpanded = false;
  let isOpen = false;
  let closeSeq = 0;
  let hoverSubmenuTimer = 0;
  let lastHoveredItem = null;
  let lastAnchor = null;

  const roving = createRovingTabindex(el, '.m3-menu__item', {
    orientation: 'vertical',
    wrap: true,
  });

  const getOwnItems = () =>
    Array.from(el.querySelectorAll('.m3-menu__item')).filter((item) => item.closest('.m3-menu') === el);

  const getEnabledItems = () =>
    getOwnItems().filter((item) => !isDisabledElement(item) && !item.hidden);

  const typeahead = createTypeahead({
    getItems: getEnabledItems,
    getLabel: getItemLabel,
    getActiveIndex: () => getEnabledItems().findIndex((item) => item === doc?.activeElement),
    onMatch: (candidate) => roving.setActive(candidate, { focus: true }),
  });

  function getRootApi() {
    let cur = api;
    while (cur._getParent()) cur = cur._getParent();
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
    return ctrlId && doc ? doc.getElementById(ctrlId) : null;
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
    if (activeSubmenu && activeSubmenu.el !== submenuEl) closeSubmenu();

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
    return Boolean(activeSubmenu && activeSubmenu._containsTarget(node));
  }

  function focusEdgeItem(focusMode) {
    if (focusMode !== 'first' && focusMode !== 'last') return;
    const enabled = getEnabledItems();
    const target = focusMode === 'last' ? enabled[enabled.length - 1] : enabled[0];
    if (target) roving.setActive(target, { focus: true });
  }

  function finishHide() {
    el.removeAttribute('data-closing');
    delete el.dataset.unanchored;
    closeTopLayer(el, { openClass: 'm3-menu--open' });
    el.hidden = true;
    floatingHandle?.destroy();
    floatingHandle = null;
    lastAnchor = null;
  }

  function syncAnchor(positionTarget, placement, offset, isVirtual) {
    if (positionTarget) {
      delete el.dataset.unanchored;
      preassignPlacement(positionTarget, el, { placement, offset, padding: 12 });
      if (floatingHandle && lastAnchor === positionTarget) {
        floatingHandle.update();
      } else {
        floatingHandle?.destroy();
        lastAnchor = positionTarget;
        floatingHandle = positionFloating(positionTarget, el, {
          placement,
          offset,
          padding: 12,
          autoUpdate: !isVirtual,
        });
      }
    } else {
      floatingHandle?.destroy();
      floatingHandle = null;
      lastAnchor = null;
      delete el.dataset.placement;
      el.style.left = '';
      el.style.top = '';
      el.dataset.unanchored = 'true';
    }
  }

  function canManageExpanded(invoker, isVirtual) {
    return Boolean(
      invoker &&
        !isVirtual &&
        (invoker.hasAttribute('aria-haspopup') ||
          invoker.hasAttribute('data-m3-menu-trigger') ||
          invoker.classList.contains('m3-menu__item')),
    );
  }

  function open(invoker = triggerEl, openOpts = {}) {
    const {
      focusMode = 'first',
      placement = openOpts.placement ?? el.getAttribute('data-m3-menu-placement') ?? 'bottom-start',
      offset = openOpts.offset ?? 6,
      anchorEl = null,
    } = openOpts;

    const prevTrigger = triggerEl;
    if (invoker) triggerEl = invoker;

    if (prevTrigger && prevTrigger !== triggerEl && manageExpanded) {
      prevTrigger.setAttribute('aria-expanded', 'false');
    }

    const positionTarget = anchorEl || triggerEl;
    manageExpanded = canManageExpanded(triggerEl, Boolean(anchorEl));
    if (manageExpanded && triggerEl) {
      triggerEl.setAttribute('aria-expanded', 'true');
    }

    if (isOpen) {
      if (positionTarget) preassignPlacement(positionTarget, el, { placement, offset, padding: 12 });
      syncAnchor(positionTarget, placement, offset, Boolean(anchorEl));
      focusEdgeItem(focusMode);
      return;
    }

    closeSeq += 1;
    el.removeAttribute('data-closing');
    isOpen = true;
    el.hidden = false;

    if (positionTarget) {
      delete el.dataset.unanchored;
      preassignPlacement(positionTarget, el, { placement, offset, padding: 12 });
    } else {
      el.dataset.unanchored = 'true';
    }

    openTopLayer(el, { source: !anchorEl && triggerEl ? triggerEl : undefined });
    syncAnchor(positionTarget, placement, offset, Boolean(anchorEl));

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
        if (parentMenuApi && getRootApi()._containsTarget(target)) {
          close({ restoreFocus: false });
          return;
        }
        closeTree({ restoreFocus: false });
      };
      outsideScope.on(doc, 'pointerdown', handleOutside, true);
      outsideScope.on(doc, 'focusin', handleOutside);
    }

    emit(el, 'm3x:menu-open');
  }

  function openAt(x, y, openOpts = {}) {
    if (!doc) return;
    if (isOpen) close({ restoreFocus: false, immediate: true });
    const rx = Math.round(x);
    const ry = Math.round(y);
    const anchor = {
      getBoundingClientRect: () => ({ left: rx, right: rx, top: ry, bottom: ry, width: 0, height: 0, x: rx, y: ry }),
    };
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
    removeEscape?.();
    removeEscape = null;

    if (triggerEl) {
      if (manageExpanded) triggerEl.setAttribute('aria-expanded', 'false');
      if (restoreFocus && triggerEl.isConnected) safeFocus(triggerEl);
    }
    manageExpanded = false;

    if (immediate) {
      finishHide();
    } else {
      el.setAttribute('data-closing', '');
      el.classList.remove('m3-menu--open');
      if (canPopover && el.hasAttribute('popover') && supportsTopLayerExit()) {
        closeTopLayer(el);
      }
      await waitForAnimations(el, 220);
      if (seq !== closeSeq || isOpen) return;
      finishHide();
    }

    emit(el, 'm3x:menu-close');
  }

  function closeTree(closeOpts = { restoreFocus: false }) {
    if (parentMenuApi) parentMenuApi.closeTree(closeOpts);
    else close(closeOpts);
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
      emit(el, 'm3x:menu-select', { item, label: getItemLabel(item), checked: nextChecked });
      if (fromSpace || item.hasAttribute('data-m3-keep-open')) return;
    } else if (role === 'menuitemradio') {
      const group = item.closest('[role="group"]') || el;
      for (const radio of group.querySelectorAll('[role="menuitemradio"]')) {
        if (radio.closest('.m3-menu') === el) {
          radio.setAttribute('aria-checked', String(radio === item));
        }
      }
      emit(el, 'm3x:menu-select', { item, label: getItemLabel(item), checked: true });
      if (item.hasAttribute('data-m3-keep-open')) return;
    } else {
      emit(el, 'm3x:menu-select', { item, label: getItemLabel(item) });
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

  scope.on(el, 'pointerover', (event) => {
    const item = event.target?.closest?.('.m3-menu__item');
    if (!item || item.closest('.m3-menu') !== el || item === lastHoveredItem) return;
    lastHoveredItem = item;
    clearHoverTimer();

    if (isDisabledElement(item)) return;
    if (resolveSubmenuElement(item)) {
      hoverSubmenuTimer = setTimeout(() => {
        if (isOpen && lastHoveredItem === item) openSubmenuForItem(item, { focusFirst: false });
      }, 120);
    } else if (activeSubmenu) {
      hoverSubmenuTimer = setTimeout(() => {
        if (!lastHoveredItem || !resolveSubmenuElement(lastHoveredItem)) closeSubmenu();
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
      if (rootTrigger?.isConnected) safeFocus(rootTrigger);
      closeTree({ restoreFocus: false, immediate: true });
      return;
    }

    if (event.key === ' ') {
      event.preventDefault();
      if (!isDisabledElement(item)) activateItem(item, { fromSpace: true });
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
    if (addedPopover) el.removeAttribute('popover');
  });

  const api = {
    el,
    open,
    openAt,
    close,
    closeTree,
    toggle: (invoker = triggerEl, openOpts = {}) => {
      if (isOpen && (!invoker || invoker === triggerEl)) {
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
      runLinkedCleanups(el);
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
  return controlsId && doc ? doc.getElementById(controlsId) : null;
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
  linkCleanup(menuEl, teardown);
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
  linkCleanup(menuEl, teardown);
  setInstance(surface, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-menu` instances and `[data-m3-menu-trigger]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initMenu(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const docRoot = root.nodeType === 1 ? root.ownerDocument || document : root;
  const instances = queryElements(root, MENU_SELECTOR).map((menuEl) => createMenu(menuEl));
  for (const trigger of queryElements(root, TRIGGER_SELECTOR)) bindMenuTrigger(trigger, root === trigger ? docRoot : root);
  for (const surface of queryElements(root, CONTEXT_SELECTOR)) bindContextSurface(surface, root === surface ? docRoot : root);
  return instances;
}

registerComponent(COMPONENT_NAME, initMenu, SELECTOR);
