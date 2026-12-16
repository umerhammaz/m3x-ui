/**
 * M3X UI — Floating Toolbar Controller
 * Manages active toggle buttons (`aria-pressed`), roving arrow-key navigation,
 * companion `.m3-fab` visibility sync, and scroll-aware hide/show behavior.
 */

import {
  announce,
  bindPressableKeys,
  createRovingTabindex,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  getScrollOffset,
  isDisabledElement,
  queryElements,
  registerComponent,
  resolveScrollTarget,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'floating-toolbar';
const SELECTOR = '.m3-floating-toolbar';
const BUTTON_SELECTOR = '.m3-floating-toolbar__button, .m3-icon-button, .m3-button';
const isToggleBtn = (btn) => btn.hasAttribute('aria-pressed') || btn.hasAttribute('data-m3-toggle');

/**
 * Enhances a `.m3-floating-toolbar` element with toggles, roving focus, and scroll hide/show.
 * @param {HTMLElement} el
 * @param {{ orientation?: 'horizontal' | 'vertical', selection?: 'single' | 'multi', scrollTarget?: string | Window | HTMLElement | null, hideThreshold?: number, announceToggle?: boolean, onChange?: (detail: { button: HTMLElement, pressed: boolean, activeButtons: HTMLElement[] }) => void }} [opts]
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
  const selectionMode = opts.selection ?? (el.dataset.selection === 'single' ? 'single' : 'multi');
  const hideThreshold = opts.hideThreshold ?? 12;

  if (!el.hasAttribute('role')) el.setAttribute('role', 'toolbar');
  if (isVertical && !el.hasAttribute('aria-orientation')) el.setAttribute('aria-orientation', 'vertical');
  for (const btn of el.querySelectorAll(BUTTON_SELECTOR)) {
    if (btn.hasAttribute('data-m3-toggle') && !btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', 'false');
  }

  const roving = createRovingTabindex(el, BUTTON_SELECTOR, { orientation: isVertical ? 'vertical' : 'horizontal', wrap: true });
  const getCompanionFab = () => el.closest('.m3-floating-toolbar-layout')?.querySelector('.m3-fab') || null;
  const getActiveButtons = () => Array.from(el.querySelectorAll(`${BUTTON_SELECTOR}[aria-pressed="true"]`));

  function syncHidden(hidden) {
    const fab = getCompanionFab();
    const apply = (node) => {
      if (hidden) {
        node.setAttribute('aria-hidden', 'true');
        node.setAttribute('inert', '');
      } else {
        node.removeAttribute('aria-hidden');
        node.removeAttribute('inert');
      }
    };
    apply(el);
    if (fab) { fab.dataset.hidden = String(hidden); apply(fab); }
  }

  if (el.dataset.hidden === 'true') syncHidden(true);

  function show() {
    if (el.dataset.hidden === 'false' || !el.hasAttribute('data-hidden')) return;
    el.dataset.hidden = 'false';
    syncHidden(false);
    emit(el, 'm3:show', { target: el });
  }

  function hide() {
    if (el.dataset.hidden === 'true') return;
    const fab = getCompanionFab();
    const active = doc.activeElement;
    if (active && (el.contains(active) || fab?.contains(active))) return;
    el.dataset.hidden = 'true';
    syncHidden(true);
    emit(el, 'm3:hide', { target: el });
  }

  function toggleButton(btn) {
    if (!isToggleBtn(btn) || isDisabledElement(btn)) return;
    const current = btn.getAttribute('aria-pressed') === 'true';
    if (selectionMode === 'single') {
      if (current) return;
      for (const s of el.querySelectorAll(BUTTON_SELECTOR)) {
        if (isToggleBtn(s)) s.setAttribute('aria-pressed', String(s === btn));
      }
    } else {
      btn.setAttribute('aria-pressed', String(!current));
    }
    const pressed = btn.getAttribute('aria-pressed') === 'true';
    const detail = { button: btn, pressed, activeButtons: getActiveButtons() };
    opts.onChange?.(detail);
    emit(el, 'm3:change', detail);
    if (opts.announceToggle) {
      announce(`${btn.getAttribute('aria-label') || btn.textContent?.trim() || 'Tool'} ${pressed ? 'active' : 'inactive'}`);
    }
  }

  scope.on(el, 'click', (event) => {
    const btn = event.target?.closest?.(BUTTON_SELECTOR);
    if (!btn || !el.contains(btn)) return;
    if (isDisabledElement(btn)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (isToggleBtn(btn)) toggleButton(btn);
    else emit(el, 'm3:action', { button: btn, value: btn.dataset.value ?? null });
  });

  bindPressableKeys(scope, el, BUTTON_SELECTOR, { attr: 'pressing' });

  const scrollTarget = resolveScrollTarget(el, opts.scrollTarget ?? el.dataset.m3ScrollTarget);
  if (scrollTarget) {
    let lastY = getScrollOffset(scrollTarget);
    let acc = 0;
    let rafId = 0;
    const processScroll = () => {
      rafId = 0;
      const y = getScrollOffset(scrollTarget);
      const delta = y - lastY;
      lastY = y;
      if (y <= 8) { acc = 0; show(); return; }
      if ((delta > 0 && acc < 0) || (delta < 0 && acc > 0)) acc = 0;
      acc += delta;
      if (acc >= hideThreshold) { acc = 0; hide(); }
      else if (acc <= -hideThreshold) { acc = 0; show(); }
    };
    scope.on(scrollTarget, 'scroll', () => {
      if (typeof requestAnimationFrame === 'function') { if (!rafId) rafId = requestAnimationFrame(processScroll); }
      else processScroll();
    }, { passive: true });
    scope.add(() => { if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId); });
  }

  scope.add(() => {
    roving.destroy();
    deleteInstance(el, COMPONENT_NAME);
  });

  return setInstance(el, COMPONENT_NAME, {
    el,
    show,
    hide,
    getActiveButtons,
    refresh: () => roving.refresh(),
    destroy: () => scope.cleanup(),
  });
}

/**
 * Initializes all `.m3-floating-toolbar` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initFloatingToolbar(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).map((el) => createFloatingToolbar(el)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initFloatingToolbar, SELECTOR);
