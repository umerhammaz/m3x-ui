import {
  announce,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  safeFocus,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'navigation-rail';

/**
 * Enhances a Material 3 Expressive Navigation Rail with collapsible/expandable
 * width morphing (80px <-> 220px), `aria-expanded` synchronization, and active destination tracking.
 *
 * @param {HTMLElement} el
 * @param {{
 *   expanded?: boolean,
 *   preventAnchorDefault?: boolean,
 *   onToggle?: (expanded: boolean) => void,
 *   onChange?: (detail: { index: number, item: HTMLElement, value: string }) => void,
 * }} [opts]
 */
export function createNavigationRail(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/navigation-rail] createNavigationRail requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    expanded: initialExpanded = el.classList.contains('m3-navigation-rail--expanded') || el.getAttribute('data-expanded') === 'true',
    preventAnchorDefault = false,
    onToggle = null,
    onChange = null,
  } = opts;

  const scope = createScope();
  let expanded = Boolean(initialExpanded);

  function getToggles() {
    return Array.from(el.querySelectorAll('[data-m3-rail-toggle]'));
  }

  function getItems() {
    return Array.from(el.querySelectorAll('.m3-navigation-rail__item'));
  }

  function getActiveIndex() {
    return getItems().findIndex(
      (item) => item.classList.contains('is-active') || item.getAttribute('aria-current') === 'page',
    );
  }

  function syncExpandedState({ emit: shouldEmit = false, announceChange = false } = {}) {
    el.classList.toggle('m3-navigation-rail--expanded', expanded);
    el.setAttribute('data-expanded', expanded ? 'true' : 'false');

    for (const toggleBtn of getToggles()) {
      toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      const currentLabel = toggleBtn.getAttribute('aria-label') || '';
      if (/^(toggle|expand|collapse)\s+navigation\s+rail$/i.test(currentLabel)) {
        toggleBtn.setAttribute(
          'aria-label',
          expanded ? 'Collapse navigation rail' : 'Expand navigation rail',
        );
      }
    }

    if (announceChange) {
      announce(expanded ? 'Navigation rail expanded' : 'Navigation rail collapsed');
    }

    if (shouldEmit) {
      if (typeof onToggle === 'function') onToggle(expanded);
      emit(el, 'm3:navigation-rail-toggle', { expanded });
    }
  }

  function setExpanded(next, { emit: shouldEmit = true, announceChange = false } = {}) {
    if (isDisabledElement(el)) return expanded;
    expanded = Boolean(next);
    syncExpandedState({ emit: shouldEmit, announceChange });
    return expanded;
  }

  function setActive(target, { emit: shouldEmit = true } = {}) {
    if (isDisabledElement(el)) return null;
    const items = getItems();
    if (items.length === 0) return null;

    let activeItem = null;
    if (typeof target === 'number') {
      activeItem = items[target] ?? null;
    } else if (typeof target === 'string') {
      activeItem = items.find((item) => item.dataset.value === target) ?? null;
    } else if (target && items.includes(target)) {
      activeItem = target;
    }

    if (!activeItem || isDisabledElement(activeItem)) return null;

    for (const item of items) {
      const isSelected = item === activeItem;
      item.classList.toggle('is-active', isSelected);
      if (isSelected) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    }

    const index = items.indexOf(activeItem);
    const value = activeItem.dataset.value || activeItem.getAttribute('href') || String(index);

    if (shouldEmit) {
      if (typeof onChange === 'function') onChange({ index, item: activeItem, value });
      emit(el, 'm3:navigation-rail-change', { index, item: activeItem, value });
    }

    return activeItem;
  }

  scope.on(el, 'click', (event) => {
    const toggleBtn = event.target?.closest?.('[data-m3-rail-toggle]');
    if (toggleBtn && el.contains(toggleBtn)) {
      if (isDisabledElement(toggleBtn)) {
        event.preventDefault();
        return;
      }
      setExpanded(!expanded, { emit: true, announceChange: true });
      return;
    }

    const item = event.target?.closest?.('.m3-navigation-rail__item');
    if (item && el.contains(item)) {
      if (isDisabledElement(item)) {
        event.preventDefault();
        return;
      }
      if (item.tagName === 'A') {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          (typeof event.button === 'number' && event.button !== 0)
        ) {
          return;
        }
        const href = item.getAttribute('href');
        if (preventAnchorDefault || !href || href.startsWith('#')) {
          event.preventDefault();
        }
      }
      setActive(item, { emit: true });
    }
  });

  scope.on(el, 'keydown', (event) => {
    const item = event.target?.closest?.('.m3-navigation-rail__item');
    if (!item || !el.contains(item)) return;
    const enabled = getItems().filter((entry) => !isDisabledElement(entry));
    if (!enabled.length) return;
    const idx = enabled.indexOf(item);
    if (idx === -1) return;
    let nextIdx = -1;
    if (event.key === 'ArrowDown') nextIdx = (idx + 1) % enabled.length;
    else if (event.key === 'ArrowUp') nextIdx = (idx - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = enabled.length - 1;
    else return;
    event.preventDefault();
    safeFocus(enabled[nextIdx]);
  });

  syncExpandedState({ emit: false, announceChange: false });

  const instance = {
    el,
    isExpanded: () => expanded,
    expand: () => setExpanded(true, { emit: true }),
    collapse: () => setExpanded(false, { emit: true }),
    toggle: () => setExpanded(!expanded, { emit: true }),
    setExpanded,
    getActiveIndex,
    getActiveItem: () => {
      const idx = getActiveIndex();
      return idx >= 0 ? getItems()[idx] ?? null : null;
    },
    setActive,
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-navigation-rail` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initNavigationRail(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, '.m3-navigation-rail').map((el) => createNavigationRail(el));
}

registerComponent(COMPONENT_NAME, initNavigationRail, '.m3-navigation-rail');
