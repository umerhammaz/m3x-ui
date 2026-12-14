import {
  createScope,
  deleteInstance,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  setInstance,
  supportsUserInvalid,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'checkbox';
const SELECTOR = '.m3-checkbox, [data-m3-checkbox]';
const childSyncSubscribers = new WeakMap();

const findInput = (root) =>
  root.matches?.('input[type="checkbox"]')
    ? root
    : root.querySelector?.('.m3-checkbox__input, input[type="checkbox"]');

function needsHydration(rootEl) {
  const input = findInput(rootEl);
  if (!input) return false;
  if (
    rootEl.dataset?.indeterminate === 'true' ||
    input.dataset?.indeterminate === 'true' ||
    rootEl.dataset?.m3Controls ||
    input.dataset?.m3Controls ||
    rootEl.hasAttribute?.('data-m3-select-all') ||
    input.hasAttribute?.('data-m3-select-all') ||
    rootEl.hasAttribute?.('aria-disabled') ||
    rootEl.hasAttribute?.('data-invalid') ||
    rootEl.classList?.contains('m3-checkbox--error') ||
    rootEl.classList?.contains('m3-checkbox--disabled') ||
    input.required ||
    rootEl.closest?.('[data-m3-checkbox-group], .m3-checkbox-group')
  ) {
    return true;
  }
  const label = rootEl.querySelector?.('.m3-checkbox__label, label');
  return Boolean(label && !label.contains?.(input) && (!input.id || !label.getAttribute?.('for')));
}

function notifyParents(input) {
  const subs = childSyncSubscribers.get(input);
  if (!subs) return;
  for (const fn of subs) fn();
}

/**
 * Creates an M3 Expressive Checkbox controller with indeterminate toggling,
 * optional parent/child group synchronization, and `:user-invalid` ARIA sync.
 *
 * @param {HTMLElement} rootEl
 * @param {{ indeterminate?: boolean, checked?: boolean, error?: boolean }} [opts]
 */
export function createCheckbox(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;
  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const input = findInput(rootEl);
  if (!input) return null;

  const label = rootEl.querySelector('.m3-checkbox__label, label');
  const scope = createScope();
  let hasInteracted = false;
  let isSyncing = false;
  let manualError = typeof opts.error === 'boolean' ? opts.error : rootEl.classList.contains('m3-checkbox--error');

  if (rootEl.classList.contains('m3-checkbox--disabled') && !isDisabledElement(input)) input.disabled = true;
  if (label && !input.id) input.id = uid('m3-cb');
  if (label && input.id && !label.getAttribute('for') && !label.contains(input)) label.setAttribute('for', input.id);

  const initialIndet = typeof opts.indeterminate === 'boolean'
    ? opts.indeterminate
    : rootEl.dataset.indeterminate === 'true' || input.dataset.indeterminate === 'true';
  if (typeof opts.checked === 'boolean') input.checked = opts.checked;
  if (initialIndet) input.indeterminate = true;

  function resolveControlled() {
    const sel = rootEl.dataset.m3Controls || input.dataset.m3Controls;
    if (sel) {
      const doc = rootEl.ownerDocument || document;
      try {
        return Array.from(doc.querySelectorAll(sel)).filter((n) => n.matches?.('input[type="checkbox"]') && n !== input);
      } catch {
        return [];
      }
    }
    const group = rootEl.closest('[data-m3-checkbox-group], .m3-checkbox-group');
    return group && (rootEl.hasAttribute('data-m3-select-all') || input.hasAttribute('data-m3-select-all'))
      ? Array.from(group.querySelectorAll('input[type="checkbox"]')).filter((n) => n !== input)
      : [];
  }

  function syncValidation() {
    const nativeInvalid = supportsUserInvalid() ? input.matches(':user-invalid') : hasInteracted && !input.validity.valid;
    const isInvalid = manualError || nativeInvalid;
    rootEl.dataset.invalid = isInvalid ? 'true' : 'false';
    rootEl.classList.toggle('m3-checkbox--error', isInvalid);
    input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
  }

  function syncState({ notify = true } = {}) {
    rootEl.classList.toggle('m3-checkbox--disabled', isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true');
    rootEl.dataset.indeterminate = input.indeterminate ? 'true' : 'false';
    if (input.indeterminate) input.setAttribute('aria-checked', 'mixed');
    else input.removeAttribute('aria-checked');
    syncValidation();
    if (notify) notifyParents(input);
  }

  function syncFromChildren(children) {
    if (!children.length) return;
    const enabled = children.filter((c) => !isDisabledElement(c));
    const pool = enabled.length ? enabled : children;
    const checkedCount = pool.filter((c) => c.checked).length;
    const hasIndet = pool.some((c) => c.indeterminate);
    input.checked = !hasIndet && checkedCount === pool.length;
    input.indeterminate = hasIndet || (checkedCount > 0 && checkedCount < pool.length);
    syncState({ notify: false });
  }

  function applyToChildren(children, checked, emitChange = false) {
    if (!children.length) return;
    isSyncing = true;
    try {
      for (const child of children) {
        if (isDisabledElement(child) || (child.checked === checked && !child.indeterminate)) continue;
        child.checked = checked;
        child.indeterminate = false;
        (getInstance(child.closest(SELECTOR), COMPONENT_NAME) || getInstance(child, COMPONENT_NAME))?.refresh?.();
        if (emitChange) child.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } finally {
      isSyncing = false;
    }
    syncFromChildren(children);
  }

  const controlled = resolveControlled();
  if (controlled.length) {
    const onChildChanged = () => { if (!isSyncing) syncFromChildren(controlled); };
    if (!initialIndet) syncFromChildren(controlled);
    for (const child of controlled) {
      scope.on(child, 'change', onChildChanged);
      let subs = childSyncSubscribers.get(child);
      if (!subs) childSyncSubscribers.set(child, (subs = new Set()));
      subs.add(onChildChanged);
      scope.add(() => {
        subs.delete(onChildChanged);
        if (!subs.size) childSyncSubscribers.delete(child);
      });
    }
  }

  if (!input.hasAttribute('aria-invalid')) input.setAttribute('aria-invalid', manualError ? 'true' : 'false');
  syncState({ notify: false });

  scope.on(input, 'click', (event) => {
    if (isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
  scope.on(input, 'change', () => {
    hasInteracted = true;
    input.indeterminate = false;
    if (controlled.length) applyToChildren(controlled, input.checked, true);
    else syncState();
  });
  scope.on(input, 'invalid', () => { hasInteracted = true; syncValidation(); });
  if (input.form) {
    scope.on(input.form, 'reset', () => {
      hasInteracted = false;
      manualError = false;
      queueMicrotask(() => {
        if (controlled.length && !initialIndet) syncFromChildren(controlled);
        else { input.indeterminate = initialIndet; syncState(); }
      });
    });
  }

  function setCheckedValue(val) {
    input.indeterminate = false;
    input.checked = Boolean(val);
    if (controlled.length) applyToChildren(controlled, input.checked, false);
    else syncState();
  }

  return setInstance(rootEl, COMPONENT_NAME, {
    element: rootEl,
    input,
    get checked() { return input.checked; },
    set checked(v) { setCheckedValue(v); },
    get indeterminate() { return input.indeterminate; },
    set indeterminate(v) { input.indeterminate = Boolean(v); syncState(); },
    setChecked: setCheckedValue,
    setIndeterminate(v) { input.indeterminate = Boolean(v); syncState(); },
    toggle() {
      if (isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true') return;
      input.indeterminate = false;
      input.checked = !input.checked;
      if (controlled.length) applyToChildren(controlled, input.checked, true);
      else syncState();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    setError(flag) { manualError = Boolean(flag); syncValidation(); },
    setDisabled(flag) {
      input.disabled = Boolean(flag);
      syncState({ notify: false });
      if (controlled.length) syncFromChildren(controlled);
      else notifyParents(input);
    },
    refresh: () => syncState({ notify: false }),
    destroy() { scope.cleanup(); deleteInstance(rootEl, COMPONENT_NAME); },
  });
}

/**
 * Initializes M3 Checkbox instances needing enhancement within `root` (skipping plain standalone native checkboxes).
 * @param {ParentNode | null} [root=document]
 */
export function initCheckbox(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).filter(needsHydration).map((node) => createCheckbox(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initCheckbox, SELECTOR);
