import {
  closeTopLayer,
  createScope,
  deleteInstance,
  emit,
  escapeStack,
  getInstance,
  isDisabledElement,
  openTopLayer,
  positionFloating,
  preassignPlacement,
  queryElements,
  registerComponent,
  safeFocus,
  setInstance,
  supportsPopover,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'breadcrumbs';
const OVERFLOW_PLACEMENT = { placement: 'bottom-start', offset: 4, padding: 12 };

/**
 * Enhances Material 3 Expressive Breadcrumbs with viewport-clamped overflow menu
 * positioning, `role="menu"`/`role="menuitem"` ARIA semantics, `aria-expanded` sync,
 * ArrowUp/ArrowDown menu navigation (including opening from trigger), Escape dismissal,
 * and clean navigation events.
 *
 * @param {HTMLElement} el
 * @param {{
 *   preventAnchorDefault?: boolean,
 *   onNavigate?: (detail: { label: string, href: string | null, item: HTMLElement }) => void,
 * }} [opts]
 */
export function createBreadcrumbs(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/breadcrumbs] createBreadcrumbs requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const { preventAnchorDefault = false, onNavigate = null } = opts;
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const scope = createScope();

  const overflowEntries = [];

  function getMenuItems(menu) {
    return Array.from(menu.querySelectorAll('.m3-breadcrumbs__overflow-link, a[href], button:not([disabled])')).filter(
      (item) => !isDisabledElement(item),
    );
  }

  function ensureMenuAria(menu) {
    if (!menu.hasAttribute('role')) {
      menu.setAttribute('role', 'menu');
    }
    for (const child of menu.children) {
      if (child.tagName === 'LI' && !child.hasAttribute('role')) {
        child.setAttribute('role', 'none');
      }
    }
    for (const item of menu.querySelectorAll('.m3-breadcrumbs__overflow-link, a[href], button')) {
      if (!item.hasAttribute('role')) {
        item.setAttribute('role', 'menuitem');
      }
    }
  }

  function handleLinkClick(event) {
    const link = event.target?.closest?.('.m3-breadcrumbs__link, .m3-breadcrumbs__overflow-link');
    if (!link) return;
    if (isDisabledElement(link)) {
      event.preventDefault();
      return;
    }

    const href = link.getAttribute('href');
    if (link.tagName === 'A') {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (typeof event.button === 'number' && event.button !== 0)
      ) {
        return;
      }
      if (preventAnchorDefault || !href || href.startsWith('#')) {
        event.preventDefault();
      }
    }

    // Close overflow menu when an item inside it is selected
    const parentMenu = link.closest('.m3-breadcrumbs__overflow');
    if (parentMenu) {
      const entry = overflowEntries.find((e) => e.menu === parentMenu);
      entry?.close({ restoreFocus: false });
    }

    const label = link.textContent.trim();
    const detail = { label, href, item: link };
    if (typeof onNavigate === 'function') {
      onNavigate(detail);
    }
    emit(el, 'm3:breadcrumbs-navigate', detail);
  }

  function setupOverflowPair(trigger) {
    const targetId = trigger.getAttribute('popovertarget') || trigger.getAttribute('aria-controls');
    let menu = null;
    if (targetId) {
      try {
        const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(targetId) : targetId;
        menu = el.querySelector(`#${escaped}`) || doc?.getElementById(targetId) || null;
      } catch {
        menu = doc?.getElementById(targetId) || null;
      }
    }
    if (!menu) {
      menu = trigger.parentElement?.querySelector('.m3-breadcrumbs__overflow') || null;
    }

    if (!menu) return;

    ensureMenuAria(menu);

    const supportsNativePopover = supportsPopover(menu) && menu.hasAttribute('popover');

    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-expanded', 'false');
    if (menu.id && !trigger.hasAttribute('aria-controls')) {
      trigger.setAttribute('aria-controls', menu.id);
    }

    let floatingCtrl = null;
    let removeEscape = null;
    let openState = false;

    function syncPosition() {
      floatingCtrl?.destroy();
      floatingCtrl = positionFloating(trigger, menu, {
        ...OVERFLOW_PLACEMENT,
        autoUpdate: true,
      });
    }

    function teardownPosition() {
      floatingCtrl?.destroy();
      floatingCtrl = null;
    }

    function closeMenu({ restoreFocus = false } = {}) {
      if (!openState) return;
      openState = false;
      trigger.setAttribute('aria-expanded', 'false');
      teardownPosition();
      removeEscape?.();
      removeEscape = null;
      closeTopLayer(menu, { openClass: 'is-open' });

      if (restoreFocus && trigger.isConnected) {
        safeFocus(trigger);
      }
    }

    function openFallbackMenu() {
      if (openState) return;
      openState = true;
      preassignPlacement(trigger, menu, OVERFLOW_PLACEMENT);
      menu.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      syncPosition();
      removeEscape = escapeStack.push(() => closeMenu({ restoreFocus: true }));
    }

    function openMenuAndFocus(focusLast = false) {
      if (!openState) {
        if (supportsNativePopover) {
          preassignPlacement(trigger, menu, OVERFLOW_PLACEMENT);
          if (!openTopLayer(menu, { source: trigger })) {
            openFallbackMenu();
          }
        } else {
          openFallbackMenu();
        }
      }
      const items = getMenuItems(menu);
      safeFocus(focusLast ? items[items.length - 1] : items[0]);
    }

    if (supportsNativePopover) {
      scope.on(menu, 'beforetoggle', (event) => {
        if (event.newState === 'open') {
          preassignPlacement(trigger, menu, OVERFLOW_PLACEMENT);
        }
      });

      scope.on(menu, 'toggle', (event) => {
        const isNowOpen =
          typeof event.newState === 'string'
            ? event.newState === 'open'
            : menu.matches(':popover-open');
        openState = isNowOpen;
        trigger.setAttribute('aria-expanded', isNowOpen ? 'true' : 'false');
        if (isNowOpen) {
          syncPosition();
        } else {
          menu.classList.remove('is-open');
          teardownPosition();
          removeEscape?.();
          removeEscape = null;
        }
      });
    } else {
      scope.on(trigger, 'click', (event) => {
        event.preventDefault();
        if (isDisabledElement(trigger)) return;
        if (openState) closeMenu();
        else openFallbackMenu();
      });

      if (doc) {
        scope.on(doc, 'pointerdown', (event) => {
          if (!openState) return;
          if (!menu.contains(event.target) && !trigger.contains(event.target)) {
            closeMenu();
          }
        });
      }
    }

    // Bind click delegation directly on menu so top-layer menus outside `el` work seamlessly
    scope.on(menu, 'click', handleLinkClick);

    // Keyboard navigation inside overflow menu (ArrowDown, ArrowUp, Home, End, Escape)
    scope.on(menu, 'keydown', (event) => {
      const items = getMenuItems(menu);
      if (items.length === 0) return;

      const idx = items.indexOf(doc?.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = idx === -1 ? 0 : (idx + 1) % items.length;
        safeFocus(items[nextIdx]);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const nextIdx = idx === -1 ? items.length - 1 : (idx - 1 + items.length) % items.length;
        safeFocus(items[nextIdx]);
      } else if (event.key === 'Home') {
        event.preventDefault();
        safeFocus(items[0]);
      } else if (event.key === 'End') {
        event.preventDefault();
        safeFocus(items[items.length - 1]);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu({ restoreFocus: true });
      }
    });

    scope.on(trigger, 'keydown', (event) => {
      if (isDisabledElement(trigger)) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        openMenuAndFocus(false);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        openMenuAndFocus(true);
      }
    });

    overflowEntries.push({ trigger, menu, close: closeMenu });
    scope.add(() => {
      closeMenu({ restoreFocus: false });
    });
  }

  for (const trigger of el.querySelectorAll('.m3-breadcrumbs__ellipsis, .m3-breadcrumbs__item > [popovertarget]')) {
    setupOverflowPair(trigger);
  }

  // Handle inline breadcrumb link activation (menus already handle their own clicks cleanly)
  scope.on(el, 'click', (event) => {
    if (overflowEntries.some((entry) => entry.menu.contains(event.target))) return;
    handleLinkClick(event);
  });

  const instance = {
    el,
    closeAll() {
      for (const entry of overflowEntries) {
        entry.close({ restoreFocus: false });
      }
    },
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-breadcrumbs` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initBreadcrumbs(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, '.m3-breadcrumbs').map((el) => createBreadcrumbs(el));
}

registerComponent(COMPONENT_NAME, initBreadcrumbs, '.m3-breadcrumbs');
