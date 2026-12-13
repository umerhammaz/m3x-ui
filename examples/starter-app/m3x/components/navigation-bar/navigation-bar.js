import {
  createScope,
  deleteInstance,
  getInstance,
  isDisabledElement,
  isRtl,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'navigation-bar';

/**
 * Enhances a Material 3 Expressive Navigation Bar with active destination state,
 * `aria-current="page"` synchronization, RTL-aware arrow/Home/End navigation,
 * and spring pill indicator entrance.
 *
 * @param {HTMLElement} el
 * @param {{
 *   preventAnchorDefault?: boolean,
 *   onChange?: (detail: { index: number, item: HTMLElement, value: string }) => void,
 * }} [opts]
 */
export function createNavigationBar(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/navigation-bar] createNavigationBar requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const { preventAnchorDefault = false, onChange = null } = opts;
  const scope = createScope();

  function getItems() {
    return Array.from(el.querySelectorAll('.m3-navigation-bar__item'));
  }

  function getActiveIndex() {
    const items = getItems();
    return items.findIndex(
      (item) => item.classList.contains('is-active') || item.getAttribute('aria-current') === 'page',
    );
  }

  function setActive(target, { emit = true } = {}) {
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

    const shell = el.closest('[data-m3-nav-shell]');
    if (shell) {
      const panels = shell.querySelectorAll('[data-m3-nav-panel]');
      for (const panel of panels) {
        panel.hidden = panel.getAttribute('data-m3-nav-panel') !== value;
      }
    }

    if (emit) {
      if (typeof onChange === 'function') {
        onChange({ index, item: activeItem, value });
      }
      el.dispatchEvent(
        new CustomEvent('m3:navigation-bar-change', {
          bubbles: true,
          detail: { index, item: activeItem, value },
        }),
      );
    }

    return activeItem;
  }

  scope.on(el, 'click', (event) => {
    const item = event.target?.closest?.('.m3-navigation-bar__item');
    if (!item || !el.contains(item)) return;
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
  });

  scope.on(el, 'keydown', (event) => {
    const item = event.target?.closest?.('.m3-navigation-bar__item');
    if (!item || !el.contains(item)) return;

    const enabled = getItems().filter((entry) => !isDisabledElement(entry));
    if (enabled.length === 0) return;

    const idx = enabled.indexOf(item);
    if (idx === -1) return;

    const rtl = isRtl(el);
    let nextIdx = -1;

    switch (event.key) {
      case 'ArrowRight':
        nextIdx = rtl ? (idx - 1 + enabled.length) % enabled.length : (idx + 1) % enabled.length;
        break;
      case 'ArrowLeft':
        nextIdx = rtl ? (idx + 1) % enabled.length : (idx - 1 + enabled.length) % enabled.length;
        break;
      case 'Home':
        nextIdx = 0;
        break;
      case 'End':
        nextIdx = enabled.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    enabled[nextIdx]?.focus();
  });

  // Sync initial active state cleanly without firing spurious change events.
  const initialItems = getItems();
  if (initialItems.length > 0) {
    const preActive = initialItems.find(
      (item) => item.classList.contains('is-active') || item.getAttribute('aria-current') === 'page',
    );
    if (preActive) {
      setActive(preActive, { emit: false });
    }
  }

  const instance = {
    el,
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
 * Initializes all `.m3-navigation-bar` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initNavigationBar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-navigation-bar')).map((el) => createNavigationBar(el));
}

registerComponent(COMPONENT_NAME, initNavigationBar, '.m3-navigation-bar');
