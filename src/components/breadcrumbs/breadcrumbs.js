import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'breadcrumbs';

/**
 * Enhances Material 3 Expressive Breadcrumbs with viewport-clamped overflow menu
 * positioning (universal across Chrome, Firefox, and Safari), `aria-expanded` sync,
 * ArrowUp/ArrowDown menu navigation, Escape dismissal, and clean navigation events.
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
    return Array.from(menu.querySelectorAll('.m3-breadcrumbs__overflow-link, a[href], button:not([disabled])'));
  }

  function setupOverflowPair(trigger) {
    const targetId = trigger.getAttribute('popovertarget') || trigger.getAttribute('aria-controls');
    const menu =
      (targetId && (el.querySelector(`#${CSS.escape(targetId)}`) || doc?.getElementById(targetId))) ||
      trigger.parentElement?.querySelector('.m3-breadcrumbs__overflow') ||
      null;

    if (!menu) return;

    const supportsNativePopover =
      typeof HTMLElement !== 'undefined' &&
      'popover' in HTMLElement.prototype &&
      typeof menu.showPopover === 'function' &&
      menu.hasAttribute('popover');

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
        placement: 'bottom-start',
        offset: 6,
        padding: 12,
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

      if (supportsNativePopover) {
        try {
          if (menu.matches(':popover-open')) {
            menu.hidePopover();
          }
        } catch {
          // Ignore if already hidden
        }
      } else {
        menu.classList.remove('is-open');
      }

      if (restoreFocus && trigger.isConnected) {
        trigger.focus();
      }
    }

    function openFallbackMenu() {
      if (openState) return;
      openState = true;
      menu.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      syncPosition();
      removeEscape = escapeStack.push(() => closeMenu({ restoreFocus: true }));
    }

    if (supportsNativePopover) {
      scope.on(menu, 'toggle', (event) => {
        const isNowOpen = event.newState === 'open' || menu.matches(':popover-open');
        openState = isNowOpen;
        trigger.setAttribute('aria-expanded', isNowOpen ? 'true' : 'false');
        if (isNowOpen) {
          syncPosition();
        } else {
          teardownPosition();
        }
      });
    } else {
      scope.on(trigger, 'click', (event) => {
        event.preventDefault();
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

    // Keyboard navigation inside overflow menu (ArrowDown, ArrowUp, Home, End, Escape)
    scope.on(menu, 'keydown', (event) => {
      const items = getMenuItems(menu);
      if (items.length === 0) return;

      const idx = items.indexOf(doc?.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        items[(idx + 1 + items.length) % items.length]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1]?.focus();
      } else if (event.key === 'Escape') {
        closeMenu({ restoreFocus: true });
      }
    });

    scope.on(trigger, 'keydown', (event) => {
      if (event.key === 'ArrowDown' && openState) {
        event.preventDefault();
        getMenuItems(menu)[0]?.focus();
      }
    });

    overflowEntries.push({ trigger, menu, close: closeMenu });
    scope.add(() => {
      teardownPosition();
      removeEscape?.();
    });
  }

  for (const trigger of el.querySelectorAll('.m3-breadcrumbs__ellipsis, [popovertarget]')) {
    setupOverflowPair(trigger);
  }

  // Handle link & overflow-link activation cleanly
  scope.on(el, 'click', (event) => {
    const link = event.target?.closest?.('.m3-breadcrumbs__link, .m3-breadcrumbs__overflow-link');
    if (!link || !el.contains(link)) return;

    const href = link.getAttribute('href');
    if (link.tagName === 'A' && (preventAnchorDefault || !href || href.startsWith('#'))) {
      event.preventDefault();
    }

    // Close overflow menu when an item inside it is selected
    const parentMenu = link.closest('.m3-breadcrumbs__overflow');
    if (parentMenu) {
      const entry = overflowEntries.find((e) => e.menu === parentMenu);
      entry?.close({ restoreFocus: false });
    }

    const label = link.textContent.trim();
    const statusTarget = el.parentElement?.querySelector('[data-m3-breadcrumbs-status]');
    if (statusTarget) {
      statusTarget.textContent = `Navigated to: ${label}`;
    }

    const detail = { label, href, item: link };
    if (typeof onNavigate === 'function') {
      onNavigate(detail);
    }
    el.dispatchEvent(new CustomEvent('m3:breadcrumbs-navigate', { bubbles: true, detail }));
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
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-breadcrumbs')).map((el) => createBreadcrumbs(el));
}

registerComponent(COMPONENT_NAME, initBreadcrumbs);
