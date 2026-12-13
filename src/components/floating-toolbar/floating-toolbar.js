/**
 * M3X UI — Floating Toolbar Controller
 * Manages active toggle buttons (`aria-pressed`), roving arrow-key navigation
 * (horizontal or vertical), companion `.m3-fab` visibility sync, and optional
 * scroll-aware hide/show behavior via `[data-m3-scroll-target]`.
 */

import {
  registerComponent,
  getInstance,
  setInstance,
  deleteInstance,
  createScope,
  createRovingTabindex,
  announce,
  isDisabledElement,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'floating-toolbar';
const SELECTOR = '.m3-floating-toolbar';
const BUTTON_SELECTOR = '.m3-floating-toolbar__button';

function isToggleButton(btn) {
  return btn.hasAttribute('aria-pressed') || btn.hasAttribute('data-m3-toggle');
}

function getScrollOffset(target) {
  if (!target) return 0;
  if (typeof Window !== 'undefined' && target instanceof Window) {
    return target.scrollY ?? target.pageYOffset ?? 0;
  }
  if (typeof window !== 'undefined' && target === window) {
    return window.scrollY ?? window.pageYOffset ?? 0;
  }
  return target.scrollTop ?? 0;
}

function resolveScrollTarget(el, selectorOrTarget) {
  if (!selectorOrTarget) return null;
  if (typeof selectorOrTarget !== 'string') return selectorOrTarget;
  const trimmed = selectorOrTarget.trim();
  if (!trimmed) return null;
  if (trimmed === 'window') {
    return typeof window !== 'undefined' ? window : null;
  }
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  return doc ? doc.querySelector(trimmed) : null;
}

/**
 * Enhances a `.m3-floating-toolbar` element with toggles, roving focus, and scroll hide/show.
 * @param {HTMLElement} el
 * @param {{
 *   orientation?: 'horizontal' | 'vertical',
 *   selection?: 'single' | 'multi',
 *   scrollTarget?: string | Window | HTMLElement | null,
 *   hideThreshold?: number,
 *   onChange?: (detail: { button: HTMLElement, pressed: boolean, activeButtons: HTMLElement[] }) => void,
 * }} [opts]
 */
export function createFloatingToolbar(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || document;
  const isVertical =
    opts.orientation === 'vertical' ||
    el.classList.contains('m3-floating-toolbar--vertical') ||
    el.getAttribute('aria-orientation') === 'vertical';

  const selectionMode =
    opts.selection ?? (el.dataset.selection === 'single' ? 'single' : 'multi');
  const hideThreshold = opts.hideThreshold ?? 12;

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'toolbar');
  }
  if (isVertical && !el.hasAttribute('aria-orientation')) {
    el.setAttribute('aria-orientation', 'vertical');
  }

  for (const btn of el.querySelectorAll(BUTTON_SELECTOR)) {
    if (btn.hasAttribute('data-m3-toggle') && !btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  const roving = createRovingTabindex(el, BUTTON_SELECTOR, {
    orientation: isVertical ? 'vertical' : 'horizontal',
    wrap: true,
  });

  function getCompanionFab() {
    return el.closest('.m3-floating-toolbar-layout')?.querySelector('.m3-fab') || null;
  }

  function syncHiddenAttributes(hidden) {
    const companionFab = getCompanionFab();
    if (hidden) {
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('inert', '');
      if (companionFab) {
        companionFab.dataset.hidden = 'true';
        companionFab.setAttribute('aria-hidden', 'true');
        companionFab.setAttribute('inert', '');
      }
    } else {
      el.removeAttribute('aria-hidden');
      el.removeAttribute('inert');
      if (companionFab) {
        companionFab.dataset.hidden = 'false';
        companionFab.removeAttribute('aria-hidden');
        companionFab.removeAttribute('inert');
      }
    }
  }

  if (el.dataset.hidden === 'true') {
    syncHiddenAttributes(true);
  }

  function show() {
    if (el.dataset.hidden === 'false' || !el.hasAttribute('data-hidden')) return;
    el.dataset.hidden = 'false';
    syncHiddenAttributes(false);
    el.dispatchEvent(new CustomEvent('m3:show', { bubbles: true, detail: { target: el } }));
  }

  function hide() {
    if (el.dataset.hidden === 'true') return;
    const companionFab = getCompanionFab();
    const active = doc.activeElement;
    if (active && (el.contains(active) || companionFab?.contains(active))) {
      return;
    }
    el.dataset.hidden = 'true';
    syncHiddenAttributes(true);
    el.dispatchEvent(new CustomEvent('m3:hide', { bubbles: true, detail: { target: el } }));
  }

  function getActiveButtons() {
    return Array.from(el.querySelectorAll(`${BUTTON_SELECTOR}[aria-pressed="true"]`));
  }

  function toggleButton(btn) {
    if (!isToggleButton(btn) || isDisabledElement(btn)) return;

    const currentlyPressed = btn.getAttribute('aria-pressed') === 'true';
    if (selectionMode === 'single') {
      if (currentlyPressed) return;
      for (const sibling of el.querySelectorAll(BUTTON_SELECTOR)) {
        if (isToggleButton(sibling)) {
          sibling.setAttribute('aria-pressed', String(sibling === btn));
        }
      }
    } else {
      btn.setAttribute('aria-pressed', String(!currentlyPressed));
    }

    const pressed = btn.getAttribute('aria-pressed') === 'true';
    const detail = {
      button: btn,
      pressed,
      activeButtons: getActiveButtons(),
    };

    if (typeof opts.onChange === 'function') {
      opts.onChange(detail);
    }
    el.dispatchEvent(new CustomEvent('m3:change', { bubbles: true, detail }));

    if (opts.announceToggle) {
      const label = btn.getAttribute('aria-label') || btn.textContent?.trim() || 'Tool';
      announce(`${label} ${pressed ? 'active' : 'inactive'}`);
    }
  }

  function isPlainLink(btn) {
    return btn.tagName === 'A' && btn.hasAttribute('href') && !isToggleButton(btn) && !btn.hasAttribute('role');
  }

  scope.on(el, 'click', (event) => {
    const btn = event.target?.closest?.(BUTTON_SELECTOR);
    if (!btn || !el.contains(btn)) return;

    if (isDisabledElement(btn)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    if (isToggleButton(btn)) {
      toggleButton(btn);
    } else {
      el.dispatchEvent(
        new CustomEvent('m3:action', {
          bubbles: true,
          detail: { button: btn, value: btn.dataset.value ?? null },
        }),
      );
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const btn = event.target?.closest?.(BUTTON_SELECTOR);
    if (!btn || !el.contains(btn)) return;
    if (event.key === ' ' && isPlainLink(btn)) return;

    if (isDisabledElement(btn)) {
      event.preventDefault();
      return;
    }

    btn.dataset.pressing = 'true';
    if (btn.tagName !== 'BUTTON') {
      if (event.key === ' ') {
        event.preventDefault();
      } else if (!(btn.tagName === 'A' && btn.hasAttribute('href'))) {
        event.preventDefault();
        if (!event.repeat) btn.click();
      }
    }
  });

  scope.on(el, 'keyup', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const btn = event.target?.closest?.(BUTTON_SELECTOR);
    if (!btn || !el.contains(btn)) return;
    delete btn.dataset.pressing;
    if (event.key === ' ' && isPlainLink(btn)) return;
    if (event.key === ' ' && btn.tagName !== 'BUTTON' && !isDisabledElement(btn)) {
      btn.click();
    }
  });

  scope.on(el, 'focusout', (event) => {
    const btn = event.target?.closest?.(BUTTON_SELECTOR);
    if (btn) delete btn.dataset.pressing;
  });

  // Optional scroll hide/show via [data-m3-scroll-target] or opts.scrollTarget
  const scrollTargetSpec = opts.scrollTarget ?? el.dataset.m3ScrollTarget;
  const scrollTarget = resolveScrollTarget(el, scrollTargetSpec);
  if (scrollTarget) {
    let lastY = getScrollOffset(scrollTarget);
    let accumulated = 0;
    let rafId = 0;

    const processScroll = () => {
      rafId = 0;
      const currentY = getScrollOffset(scrollTarget);
      const delta = currentY - lastY;
      lastY = currentY;

      if (currentY <= 8) {
        accumulated = 0;
        show();
        return;
      }

      if ((delta > 0 && accumulated < 0) || (delta < 0 && accumulated > 0)) {
        accumulated = 0;
      }
      accumulated += delta;

      if (accumulated >= hideThreshold) {
        accumulated = 0;
        hide();
      } else if (accumulated <= -hideThreshold) {
        accumulated = 0;
        show();
      }
    };

    scope.on(
      scrollTarget,
      'scroll',
      () => {
        if (typeof requestAnimationFrame === 'function') {
          if (!rafId) rafId = requestAnimationFrame(processScroll);
        } else {
          processScroll();
        }
      },
      { passive: true },
    );

    scope.add(() => {
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    });
  }

  scope.add(() => {
    for (const btn of el.querySelectorAll(BUTTON_SELECTOR)) {
      delete btn.dataset.pressing;
    }
    roving.destroy();
    deleteInstance(el, COMPONENT_NAME);
  });

  const instance = {
    el,
    show,
    hide,
    getActiveButtons,
    refresh: () => roving.refresh(),
    destroy: () => scope.cleanup(),
  };

  return setInstance(el, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-floating-toolbar` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initFloatingToolbar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.(SELECTOR)) {
    const inst = createFloatingToolbar(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll(SELECTOR)) {
    const inst = createFloatingToolbar(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initFloatingToolbar, SELECTOR);
