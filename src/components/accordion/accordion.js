import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'accordion';

/**
 * Enhances a Material 3 Expressive segmented `<details>` Accordion with optional
 * exclusive single-open mode (`data-m3-accordion="single"`) and programmatic controls.
 *
 * @param {HTMLElement} el
 * @param {{
 *   single?: boolean,
 *   onChange?: (detail: { item: HTMLDetailsElement, index: number, open: boolean }) => void,
 * }} [opts]
 */
export function createAccordion(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/accordion] createAccordion requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    single: explicitSingle = null,
    onChange = null,
  } = opts;

  const scope = createScope();
  const groupName = uid('m3-accordion');
  let singleMode =
    explicitSingle !== null
      ? Boolean(explicitSingle)
      : el.getAttribute('data-m3-accordion') === 'single';

  function getItems() {
    return Array.from(el.querySelectorAll(':scope > details.m3-accordion__item'));
  }

  function syncGroupAttributes() {
    const items = getItems();
    for (const item of items) {
      if (singleMode) {
        if (!item.getAttribute('name')) {
          item.setAttribute('name', groupName);
        }
      } else if (item.getAttribute('name') === groupName) {
        item.removeAttribute('name');
      }
    }
  }

  function enforceSingleOpen(openedItem) {
    if (!singleMode || !openedItem?.open) return;
    for (const item of getItems()) {
      if (item !== openedItem && item.open) {
        item.open = false;
      }
    }
  }

  // `toggle` does not bubble on <details>, so capture at container level.
  scope.on(
    el,
    'toggle',
    (event) => {
      const target = event.target;
      const items = getItems();
      if (!target || !items.includes(target)) return;

      if (target.open) {
        enforceSingleOpen(target);
      }

      const index = items.indexOf(target);
      if (typeof onChange === 'function') {
        onChange({ item: target, index, open: target.open });
      }
      el.dispatchEvent(
        new CustomEvent('m3:accordion-change', {
          bubbles: true,
          detail: { item: target, index, open: target.open },
        }),
      );
    },
    { capture: true },
  );

  syncGroupAttributes();
  if (singleMode) {
    const firstOpen = getItems().find((item) => item.open);
    if (firstOpen) enforceSingleOpen(firstOpen);
  }

  const instance = {
    el,
    isSingleMode: () => singleMode,
    setSingleMode(next) {
      singleMode = Boolean(next);
      if (singleMode) {
        el.setAttribute('data-m3-accordion', 'single');
      } else {
        el.removeAttribute('data-m3-accordion');
      }
      syncGroupAttributes();
      if (singleMode) {
        const firstOpen = getItems().find((item) => item.open);
        if (firstOpen) enforceSingleOpen(firstOpen);
      }
    },
    open(index) {
      const item = getItems()[index];
      if (!item) return false;
      item.open = true;
      enforceSingleOpen(item);
      return true;
    },
    close(index) {
      const item = getItems()[index];
      if (!item) return false;
      item.open = false;
      return true;
    },
    toggle(index) {
      const item = getItems()[index];
      if (!item) return false;
      item.open = !item.open;
      if (item.open) enforceSingleOpen(item);
      return item.open;
    },
    openAll() {
      if (singleMode) return;
      for (const item of getItems()) {
        item.open = true;
      }
    },
    closeAll() {
      for (const item of getItems()) {
        item.open = false;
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
 * Initializes all `.m3-accordion` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initAccordion(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-accordion')).map((el) => createAccordion(el));
}

registerComponent(COMPONENT_NAME, initAccordion);
