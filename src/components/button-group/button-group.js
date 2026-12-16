/**
 * M3X UI — Button Group Controller
 * Supports Standard & Connected M3 Expressive button groups, single/multi/action modes,
 * roving arrow-key navigation, and delegated keyboard/pointer spatial press feedback.
 */

import {
  announce,
  bindPressableKeys,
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

const COMPONENT_NAME = 'button-group';
const SELECTOR = '.m3-button-group';
const ITEM_SELECTOR = '.m3-button-group__item';

const getItemValue = (item, idx) =>
  item.dataset.value ?? item.getAttribute('value') ?? (item.textContent?.trim() || String(idx));
const isItemSelected = (item) =>
  item.getAttribute('role') === 'radio' || item.hasAttribute('aria-checked')
    ? item.getAttribute('aria-checked') === 'true'
    : item.getAttribute('aria-pressed') === 'true';
const setItemSelected = (item, selected) =>
  item.setAttribute(
    item.getAttribute('role') === 'radio' || item.hasAttribute('aria-checked') ? 'aria-checked' : 'aria-pressed',
    String(Boolean(selected)),
  );

/**
 * Enhances a `.m3-button-group` container with selection management and roving keyboard focus.
 * @param {HTMLElement} el
 * @param {{ selection?: 'single' | 'multi' | 'none', orientation?: 'horizontal' | 'vertical', allowDeselect?: boolean, announceSelection?: boolean, onChange?: (detail: { value: string | null, values: string[], selectedItems: HTMLElement[] }) => void }} [opts]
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
        : el.querySelector(`${ITEM_SELECTOR}[aria-pressed], ${ITEM_SELECTOR}[aria-checked]`)
          ? 'multi'
          : 'none';
  const orientation = opts.orientation ?? (el.dataset.orientation === 'vertical' ? 'vertical' : 'horizontal');
  const allowDeselect = opts.allowDeselect ?? el.dataset.allowDeselect === 'true';

  const getItems = () => Array.from(el.querySelectorAll(ITEM_SELECTOR));
  const getSelectedItems = () => getItems().filter(isItemSelected);

  function collectSelection(items = getItems()) {
    const selectedItems = [];
    const values = [];
    for (let i = 0; i < items.length; i += 1) {
      if (isItemSelected(items[i])) {
        selectedItems.push(items[i]);
        values.push(getItemValue(items[i], i));
      }
    }
    return { value: values[0] ?? null, values, selectedItems };
  }

  function selectItem(target, { notify = true } = {}) {
    if (!target || isDisabledElement(target) || selectionMode === 'none') return;
    const items = getItems();
    if (!items.includes(target)) return;
    if (selectionMode === 'single') {
      if (isItemSelected(target)) {
        if (!allowDeselect) { roving.setActive(target, { focus: false }); return; }
        setItemSelected(target, false);
      } else {
        for (const item of items) setItemSelected(item, item === target);
      }
    } else {
      setItemSelected(target, !isItemSelected(target));
    }
    roving.setActive(target, { focus: false });
    if (notify) {
      const detail = collectSelection(items);
      opts.onChange?.(detail);
      emit(el, 'm3:change', detail);
      if (opts.announceSelection) {
        announce(`${target.getAttribute('aria-label') || target.textContent?.trim() || 'Option'} ${isItemSelected(target) ? 'selected' : 'unselected'}`);
      }
      return detail;
    }
  }

  const initialItems = getItems();
  if (selectionMode === 'single') {
    let found = false;
    for (const item of initialItems) {
      const take = isItemSelected(item) && !found;
      if (take) found = true;
      setItemSelected(item, take);
    }
  } else if (selectionMode === 'multi') {
    for (const item of initialItems) {
      if (!item.hasAttribute('aria-pressed') && !item.hasAttribute('aria-checked')) item.setAttribute('aria-pressed', 'false');
    }
  }

  const roving = createRovingTabindex(el, ITEM_SELECTOR, {
    orientation,
    wrap: true,
    onSelect: selectionMode === 'single' && role === 'radiogroup' ? (item) => selectItem(item) : null,
  });

  if (selectionMode === 'single') {
    const selected = initialItems.find(isItemSelected);
    if (selected && !isDisabledElement(selected)) roving.setActive(selected, { focus: false });
  }

  scope.on(el, 'click', (event) => {
    const item = event.target?.closest?.(ITEM_SELECTOR);
    if (!item || !el.contains(item)) return;
    if (isDisabledElement(item)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (selectionMode !== 'none') selectItem(item);
  });

  bindPressableKeys(scope, el, ITEM_SELECTOR, { attr: 'pressing' });

  scope.add(() => {
    roving.destroy();
    deleteInstance(el, COMPONENT_NAME);
  });

  return setInstance(el, COMPONENT_NAME, {
    el,
    selectionMode,
    getItems,
    getSelectedItems,
    getValues: () => collectSelection().values,
    selectItem,
    refresh: () => roving.refresh(),
    destroy: () => scope.cleanup(),
  });
}

/**
 * Initializes all `.m3-button-group` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initButtonGroup(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).map((el) => createButtonGroup(el)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initButtonGroup, SELECTOR);
