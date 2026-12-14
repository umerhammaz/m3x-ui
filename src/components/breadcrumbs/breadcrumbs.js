import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  isDisabledElement,
  positionFloating,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'breadcrumbs';

function preassignPlacement(anchor, floating, placement = 'bottom-start', offset = 6, padding = 12, estW = 200, estH = 180) {
  if (!anchor || !floating || typeof anchor.getBoundingClientRect !== 'function') return;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  const rect = anchor.getBoundingClientRect();
  const [rawSide = 'bottom', rawAlign = 'start'] = String(placement || 'bottom-start').split('-');
  let side = rawSide === 'top' || rawSide === 'bottom' || rawSide === 'left' || rawSide === 'right' ? rawSide : 'bottom';
  const align = rawAlign === 'start' || rawAlign === 'end' || rawAlign === 'center' ? rawAlign : 'center';
  if (vw > 0 && vh > 0 && (rect.width > 0 || rect.height > 0)) {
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
      preassignPlacement(trigger, menu, 'bottom-start', 6, 12);
      menu.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      syncPosition();
      removeEscape = escapeStack.push(() => closeMenu({ restoreFocus: true }));
    }

    function openMenuAndFocus(focusLast = false) {
      if (!openState) {
        if (supportsNativePopover) {
          try {
            if (!menu.matches(':popover-open')) {
              preassignPlacement(trigger, menu, 'bottom-start', 6, 12);
              menu.showPopover();
            }
          } catch {
            openFallbackMenu();
          }
        } else {
          openFallbackMenu();
        }
      }
      const items = getMenuItems(menu);
      (focusLast ? items[items.length - 1] : items[0])?.focus();
    }

    if (supportsNativePopover) {
      scope.on(menu, 'beforetoggle', (event) => {
        if (event.newState === 'open') {
          preassignPlacement(trigger, menu, 'bottom-start', 6, 12);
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
          teardownPosition();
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

    // Keyboard navigation inside overflow menu (ArrowDown, ArrowUp, Home, End, Escape)
    scope.on(menu, 'keydown', (event) => {
      const items = getMenuItems(menu);
      if (items.length === 0) return;

      const idx = items.indexOf(doc?.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = idx === -1 ? 0 : (idx + 1) % items.length;
        items[nextIdx]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const nextIdx = idx === -1 ? items.length - 1 : (idx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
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

registerComponent(COMPONENT_NAME, initBreadcrumbs, '.m3-breadcrumbs');
