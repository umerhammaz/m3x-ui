import {
  createRovingTabindex,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'list';

function getListItems(listEl) {
  return Array.from(listEl.querySelectorAll(':scope > .m3-list-item'));
}

function getActionControl(itemEl) {
  return itemEl.querySelector(':scope > .m3-list-item__action');
}

function isDisabledItem(itemEl) {
  const action = getActionControl(itemEl);
  return isDisabledElement(itemEl) || (action ? isDisabledElement(action) : false);
}

/**
 * Enhances a Material 3 list or M3 Expressive Segmented List with optional single/multi
 * selection state, checkbox/radio synchronization, `aria-current="page"` navigation sync,
 * and optional roving keyboard focus.
 *
 * @param {HTMLElement} element
 * @param {{
 *   selection?: 'none' | 'single' | 'multiple',
 *   roving?: boolean,
 *   onChange?: (detail: { selectedItems: HTMLElement[], selectedValues: string[], lastItem: HTMLElement | null }) => void,
 * }} [options]
 */
export function createList(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const hasExplicitHint =
    element.getAttribute('aria-multiselectable') === 'true' ||
    element.getAttribute('role') === 'listbox' ||
    Boolean(element.querySelector('.m3-list-item__action:is([aria-pressed], [aria-selected])'));
  const selectionMode =
    options.selection ||
    element.dataset.m3Selection ||
    (element.getAttribute('aria-multiselectable') === 'true' ||
    (hasExplicitHint && element.querySelector('input[type="checkbox"]:not([role="switch"])'))
      ? 'multiple'
      : element.getAttribute('role') === 'listbox' || element.querySelector('input[type="radio"]')
        ? 'single'
        : 'none');
  const useRoving =
    Boolean(options.roving) ||
    element.dataset.m3Roving === 'true' ||
    element.getAttribute('role') === 'listbox';

  let rovingController = null;
  if (useRoving) {
    rovingController = createRovingTabindex(
      element,
      '.m3-list-item__action:not(label), label.m3-list-item__action :is(input, button)',
      { orientation: 'vertical', wrap: true },
    );
    scope.add(() => rovingController.destroy());
  }

  function syncItemVisualState(itemEl, selected) {
    itemEl.classList.toggle('is-selected', selected);
    const action = getActionControl(itemEl);
    if (action) {
      if (action.getAttribute('role') === 'option') {
        action.setAttribute('aria-selected', String(selected));
      } else if (action.tagName === 'BUTTON') {
        action.setAttribute('aria-pressed', String(selected));
      } else if (action.tagName === 'A') {
        if (selected) action.setAttribute('aria-current', 'page');
        else action.removeAttribute('aria-current');
      }
    }
    const input = itemEl.querySelector('input[type="checkbox"]:not([role="switch"]), input[type="radio"]');
    if (input && input.checked !== selected) {
      input.checked = selected;
    }
  }

  function getSelectedItems() {
    return getListItems(element).filter((item) => {
      const action = getActionControl(item);
      const input = item.querySelector('input[type="checkbox"]:not([role="switch"]), input[type="radio"]');
      const currentAttr = action?.getAttribute('aria-current');
      return (
        item.classList.contains('is-selected') ||
        action?.getAttribute('aria-pressed') === 'true' ||
        action?.getAttribute('aria-selected') === 'true' ||
        currentAttr === 'page' ||
        currentAttr === 'true' ||
        Boolean(input?.checked)
      );
    });
  }

  function emitChange(lastItem = null) {
    const selectedItems = getSelectedItems();
    const selectedValues = selectedItems.map(
      (item) =>
        item.dataset.value ||
        item.querySelector('.m3-list-item__headline')?.textContent.trim() ||
        item.textContent.trim(),
    );
    const detail = { selectedItems, selectedValues, lastItem };
    options.onChange?.(detail);
    emit(element, 'm3-list:change', detail);
  }

  // Initial sync from HTML attributes/classes (skipped for non-selectable lists; single-select enforces <= 1)
  if (selectionMode !== 'none') {
    let seenSingle = false;
    for (const item of getListItems(element)) {
      const action = getActionControl(item);
      const input = item.querySelector('input[type="checkbox"]:not([role="switch"]), input[type="radio"]');
      const currentAttr = action?.getAttribute('aria-current');
      let initialSelected =
        item.classList.contains('is-selected') ||
        action?.getAttribute('aria-pressed') === 'true' ||
        action?.getAttribute('aria-selected') === 'true' ||
        currentAttr === 'page' ||
        currentAttr === 'true' ||
        Boolean(input?.checked);

      if (selectionMode === 'single' && initialSelected) {
        if (seenSingle) {
          initialSelected = false;
        } else {
          seenSingle = true;
        }
      }

      if (action || input || item.classList.contains('is-selected')) {
        syncItemVisualState(item, initialSelected);
      }
    }
  }

  scope.on(element, 'click', (event) => {
    const action = event.target?.closest?.('.m3-list-item__action');
    if (!action || !element.contains(action)) return;
    if (action.tagName === 'LABEL') return; // Handled cleanly by native input change event

    // Avoid interfering when user clicks a nested trailing/inline interactive control directly
    const nested = event.target?.closest?.('input, select, textarea, button, a');
    if (nested && nested !== action && action.contains(nested)) return;

    const item = action.closest('.m3-list-item');
    if (!item || isDisabledItem(item)) {
      event.preventDefault();
      return;
    }

    if (action.tagName === 'A') {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (typeof event.button === 'number' && event.button !== 0)
      ) {
        return;
      }
      const href = action.getAttribute('href');
      if (!href || href.startsWith('#')) {
        event.preventDefault();
      }
    }

    if (selectionMode === 'none') return;

    const currentlySelected = item.classList.contains('is-selected');
    if (selectionMode === 'single') {
      for (const sibling of getListItems(element)) {
        syncItemVisualState(sibling, sibling === item);
      }
    } else {
      syncItemVisualState(item, !currentlySelected);
    }

    emitChange(item);
  });

  scope.on(element, 'change', (event) => {
    const input = event.target?.closest?.('input[type="checkbox"], input[type="radio"]');
    if (!input || !element.contains(input)) return;
    const item = input.closest('.m3-list-item');
    if (!item) return;

    if (input.getAttribute('role') === 'switch') {
      emitChange(item);
      return;
    }

    if (selectionMode === 'none') return;

    if (input.type === 'radio') {
      for (const sibling of getListItems(element)) {
        const sibInput = sibling.querySelector('input[type="radio"]');
        syncItemVisualState(sibling, Boolean(sibInput?.checked));
      }
    } else {
      syncItemVisualState(item, input.checked);
    }
    emitChange(item);
  });

  const instance = {
    element,
    getSelectedItems,
    selectItem(itemOrIndex) {
      if (selectionMode === 'none') return false;
      const items = getListItems(element);
      const target =
        typeof itemOrIndex === 'number' ? items[itemOrIndex] : itemOrIndex;
      if (!target || !items.includes(target) || isDisabledItem(target)) return false;
      if (selectionMode === 'single') {
        for (const sibling of items) {
          syncItemVisualState(sibling, sibling === target);
        }
      } else {
        syncItemVisualState(target, true);
      }
      emitChange(target);
      return true;
    },
    refresh() {
      rovingController?.refresh();
    },
    destroy() {
      scope.cleanup();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-list` and `[data-m3-list]` lists within `root`.
 * @param {ParentNode} [root=document]
 */
export function initList(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, '.m3-list, [data-m3-list]').map((node) => createList(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initList, '.m3-list, [data-m3-list]');
