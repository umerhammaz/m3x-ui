import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'navigation-bar';

/**
 * Enhances a Material 3 Expressive Navigation Bar with active destination state,
 * `aria-current="page"` synchronization, and spring pill indicator entrance.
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
    const idx = items.findIndex(
      (item) => item.classList.contains('is-active') || item.getAttribute('aria-current') === 'page',
    );
    return idx >= 0 ? idx : 0;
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

    if (!activeItem) return null;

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

    // Sync optional linked destination panels inside an enclosing `[data-m3-nav-shell]`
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
    if (item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      return;
    }

    if (item.tagName === 'A') {
      const href = item.getAttribute('href');
      if (preventAnchorDefault || !href || href.startsWith('#')) {
        event.preventDefault();
      }
    }

    setActive(item, { emit: true });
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
    getActiveItem: () => getItems()[getActiveIndex()] ?? null,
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

registerComponent(COMPONENT_NAME, initNavigationBar);
