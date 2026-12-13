/**
 * M3X UI — Button Group Controller
 * Supports Standard & Connected M3 Expressive button groups,
 * single-select (`radiogroup` / `aria-checked` or `aria-pressed`),
 * multi-select (`aria-pressed`), roving arrow-key navigation,
 * and keyboard/pointer spatial press feedback.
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

const COMPONENT_NAME = 'button-group';
const SELECTOR = '.m3-button-group';
const ITEM_SELECTOR = '.m3-button-group__item';

function getItemValue(item, index) {
  return item.dataset.value ?? item.getAttribute('value') ?? (item.textContent?.trim() || String(index));
}

function isItemSelected(item) {
  if (item.getAttribute('role') === 'radio' || item.hasAttribute('aria-checked')) {
    return item.getAttribute('aria-checked') === 'true';
  }
  return item.getAttribute('aria-pressed') === 'true';
}

function setItemSelected(item, selected) {
  const value = String(Boolean(selected));
  if (item.getAttribute('role') === 'radio' || item.hasAttribute('aria-checked')) {
    item.setAttribute('aria-checked', value);
  } else {
    item.setAttribute('aria-pressed', value);
  }
}

/**
 * Enhances a `.m3-button-group` container with selection management and roving keyboard focus.
 * @param {HTMLElement} el
 * @param {{
 *   selection?: 'single' | 'multi' | 'none',
 *   orientation?: 'horizontal' | 'vertical',
 *   allowDeselect?: boolean,
 *   onChange?: (detail: { value: string | null, values: string[], selectedItems: HTMLElement[] }) => void,
 * }} [opts]
 */
export function createButtonGroup(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();

  const role = el.getAttribute('role');
  const rawSelection = opts.selection ?? el.dataset.selection;
  const selectionMode =
    rawSelection === 'single' || rawSelection === 'multi' || rawSelection === 'none'
      ? rawSelection
      : role === 'radiogroup'
        ? 'single'
        : 'multi';

  const orientation =
    opts.orientation ?? (el.dataset.orientation === 'vertical' ? 'vertical' : 'horizontal');
  const allowDeselect = opts.allowDeselect ?? el.dataset.allowDeselect === 'true';

  function getItems() {
    return Array.from(el.querySelectorAll(ITEM_SELECTOR));
  }

  function getSelectedItems() {
    return getItems().filter(isItemSelected);
  }

  function getValues() {
    const items = getItems();
    return items.filter(isItemSelected).map((item) => getItemValue(item, items.indexOf(item)));
  }

  function emitChange() {
    const items = getItems();
    const selectedItems = items.filter(isItemSelected);
    const values = selectedItems.map((item) => getItemValue(item, items.indexOf(item)));
    const detail = {
      value: values[0] ?? null,
      values,
      selectedItems,
    };
    if (typeof opts.onChange === 'function') {
      opts.onChange(detail);
    }
    el.dispatchEvent(new CustomEvent('m3:change', { bubbles: true, detail }));
    return detail;
  }

  function selectItem(target, { notify = true } = {}) {
    if (!target || isDisabledElement(target) || selectionMode === 'none') return;
    const items = getItems();
    if (!items.includes(target)) return;

    if (selectionMode === 'single') {
      const currentlySelected = isItemSelected(target);
      if (currentlySelected) {
        if (!allowDeselect) {
          roving.setActive(target, { focus: false });
          return;
        }
        setItemSelected(target, false);
      } else {
        for (const item of items) {
          setItemSelected(item, item === target);
        }
      }
    } else {
      setItemSelected(target, !isItemSelected(target));
    }

    roving.setActive(target, { focus: false });

    if (notify) {
      const detail = emitChange();
      if (opts.announceSelection) {
        const label = target.getAttribute('aria-label') || target.textContent?.trim() || 'Option';
        announce(`${label} ${isItemSelected(target) ? 'selected' : 'unselected'}`);
      }
      return detail;
    }
  }

  // Initialize selection attributes cleanly
  const initialItems = getItems();
  if (selectionMode === 'single') {
    let foundSelected = false;
    for (const item of initialItems) {
      const selected = isItemSelected(item);
      if (selected && !foundSelected) {
        setItemSelected(item, true);
        foundSelected = true;
      } else {
        setItemSelected(item, false);
      }
    }
  } else if (selectionMode === 'multi') {
    for (const item of initialItems) {
      if (!item.hasAttribute('aria-pressed') && !item.hasAttribute('aria-checked')) {
        item.setAttribute('aria-pressed', 'false');
      }
    }
  }

  const roving = createRovingTabindex(el, ITEM_SELECTOR, {
    orientation,
    wrap: true,
    onSelect:
      selectionMode === 'single' && role === 'radiogroup'
        ? (item) => selectItem(item)
        : null,
  });

  // Ensure initial roving tabindex points to the first selected item in single-select groups.
  if (selectionMode === 'single') {
    const selected = getSelectedItems()[0];
    if (selected && !isDisabledElement(selected)) {
      roving.setActive(selected, { focus: false });
    }
  }

  function isPlainActionLink(item) {
    return item.tagName === 'A' && item.hasAttribute('href') && !item.hasAttribute('role') && selectionMode === 'none';
  }

  scope.on(el, 'click', (event) => {
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (!item || !el.contains(item)) return;
    if (isDisabledElement(item)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (selectionMode !== 'none') {
      selectItem(item);
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (!item || !el.contains(item)) return;
    if (event.key === ' ' && isPlainActionLink(item)) return;

    if (isDisabledElement(item)) {
      event.preventDefault();
      return;
    }

    item.dataset.pressing = 'true';
    if (item.tagName !== 'BUTTON') {
      if (event.key === ' ') {
        event.preventDefault();
      } else if (!(item.tagName === 'A' && item.hasAttribute('href'))) {
        event.preventDefault();
        if (!event.repeat) item.click();
      }
    }
  });

  scope.on(el, 'keyup', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (!item || !el.contains(item)) return;
    delete item.dataset.pressing;
    if (event.key === ' ' && isPlainActionLink(item)) return;
    if (event.key === ' ' && item.tagName !== 'BUTTON' && !isDisabledElement(item)) {
      item.click();
    }
  });

  scope.on(el, 'focusout', (event) => {
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (item) {
      delete item.dataset.pressing;
    }
  });

  scope.add(() => {
    for (const item of getItems()) {
      delete item.dataset.pressing;
    }
    roving.destroy();
    deleteInstance(el, COMPONENT_NAME);
  });

  const instance = {
    el,
    selectionMode,
    getItems,
    getSelectedItems,
    getValues,
    selectItem,
    refresh: () => roving.refresh(),
    destroy: () => scope.cleanup(),
  };

  return setInstance(el, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-button-group` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initButtonGroup(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.(SELECTOR)) {
    const inst = createButtonGroup(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll(SELECTOR)) {
    const inst = createButtonGroup(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initButtonGroup, SELECTOR);
