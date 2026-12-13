import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
  isDisabledElement,
  supportsUserInvalid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'checkbox';
const SELECTOR = '.m3-checkbox, [data-m3-checkbox]';

// Maps child <input> -> Set of parent sync callbacks so programmatic child.setChecked() keeps parent synced.
const childSyncSubscribers = new WeakMap();

function notifyParentSubscribers(input) {
  const subs = childSyncSubscribers.get(input);
  if (!subs) return;
  for (const fn of subs) fn();
}

/**
 * Creates an M3 Expressive Checkbox controller with indeterminate toggling,
 * optional parent/child group synchronization, and :user-invalid ARIA sync.
 *
 * @param {HTMLElement} rootEl
 * @param {{ indeterminate?: boolean, checked?: boolean, error?: boolean }} [opts]
 */
export function createCheckbox(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const input = rootEl.matches('input[type="checkbox"]')
    ? rootEl
    : rootEl.querySelector('.m3-checkbox__input, input[type="checkbox"]');
  if (!input) return null;

  const label = rootEl.querySelector('.m3-checkbox__label, label');
  const scope = createScope();

  let hasInteracted = false;
  let isSyncingChildren = false;
  let manualError = typeof opts.error === 'boolean'
    ? opts.error
    : rootEl.classList.contains('m3-checkbox--error');

  if (rootEl.classList.contains('m3-checkbox--disabled') && !isDisabledElement(input)) {
    input.disabled = true;
  }

  if (label && !input.id) {
    input.id = uid('m3-cb');
  }
  if (label && input.id && !label.getAttribute('for') && !label.contains(input)) {
    label.setAttribute('for', input.id);
  }

  const initialIndeterminate = typeof opts.indeterminate === 'boolean'
    ? opts.indeterminate
    : rootEl.dataset.indeterminate === 'true' || input.dataset.indeterminate === 'true';

  if (typeof opts.checked === 'boolean') {
    input.checked = opts.checked;
  }
  if (initialIndeterminate) {
    input.indeterminate = true;
  }

  function resolveControlledInputs() {
    const selector = rootEl.dataset.m3Controls || input.dataset.m3Controls;
    if (selector) {
      const doc = rootEl.ownerDocument || document;
      try {
        return Array.from(doc.querySelectorAll(selector)).filter(
          (node) => node.matches?.('input[type="checkbox"]') && node !== input,
        );
      } catch {
        return [];
      }
    }
    const group = rootEl.closest('[data-m3-checkbox-group], .m3-checkbox-group');
    if (group && (rootEl.hasAttribute('data-m3-select-all') || input.hasAttribute('data-m3-select-all'))) {
      return Array.from(group.querySelectorAll('input[type="checkbox"]')).filter((node) => node !== input);
    }
    return [];
  }

  function syncValidation() {
    const nativeInvalid = supportsUserInvalid()
      ? input.matches(':user-invalid')
      : hasInteracted && !input.validity.valid;
    const isInvalid = manualError || nativeInvalid;
    rootEl.dataset.invalid = isInvalid ? 'true' : 'false';
    rootEl.classList.toggle('m3-checkbox--error', isInvalid);
    input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
  }

  function syncStateAttributes({ notifyParents = true } = {}) {
    const disabled = isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true';
    rootEl.classList.toggle('m3-checkbox--disabled', disabled);
    rootEl.dataset.indeterminate = input.indeterminate ? 'true' : 'false';
    if (input.indeterminate) {
      input.setAttribute('aria-checked', 'mixed');
    } else {
      input.removeAttribute('aria-checked');
    }
    syncValidation();
    if (notifyParents) {
      notifyParentSubscribers(input);
    }
  }

  function syncParentFromChildren(children) {
    if (children.length === 0) return;
    const enabled = children.filter((child) => !isDisabledElement(child));
    const pool = enabled.length > 0 ? enabled : children;
    const checkedCount = pool.filter((child) => child.checked).length;
    const hasIndeterminate = pool.some((child) => child.indeterminate);

    if (hasIndeterminate) {
      input.checked = false;
      input.indeterminate = true;
    } else if (checkedCount === 0) {
      input.checked = false;
      input.indeterminate = false;
    } else if (checkedCount === pool.length) {
      input.checked = true;
      input.indeterminate = false;
    } else {
      input.checked = false;
      input.indeterminate = true;
    }
    syncStateAttributes({ notifyParents: false });
  }

  function applyCheckedToChildren(children, targetChecked, { emit = false } = {}) {
    if (children.length === 0) return;
    isSyncingChildren = true;
    try {
      for (const child of children) {
        if (isDisabledElement(child)) continue;
        if (child.checked !== targetChecked || child.indeterminate) {
          child.checked = targetChecked;
          child.indeterminate = false;
          const childWrapper = child.closest(SELECTOR);
          const childInst = getInstance(childWrapper, COMPONENT_NAME) || getInstance(child, COMPONENT_NAME);
          childInst?.refresh?.();
          if (emit) {
            child.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      }
    } finally {
      isSyncingChildren = false;
    }
    syncParentFromChildren(children);
  }

  const controlled = resolveControlledInputs();
  if (controlled.length > 0) {
    const onChildChanged = () => {
      if (!isSyncingChildren) {
        syncParentFromChildren(controlled);
      }
    };

    if (!initialIndeterminate) {
      syncParentFromChildren(controlled);
    }

    for (const child of controlled) {
      scope.on(child, 'change', onChildChanged);
      let subs = childSyncSubscribers.get(child);
      if (!subs) {
        subs = new Set();
        childSyncSubscribers.set(child, subs);
      }
      subs.add(onChildChanged);
      scope.add(() => {
        subs.delete(onChildChanged);
        if (subs.size === 0) childSyncSubscribers.delete(child);
      });
    }
  }

  if (!input.hasAttribute('aria-invalid')) {
    input.setAttribute('aria-invalid', manualError ? 'true' : 'false');
  }
  syncStateAttributes({ notifyParents: false });

  scope.on(input, 'click', (event) => {
    if (isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  scope.on(input, 'change', () => {
    hasInteracted = true;
    input.indeterminate = false;
    if (controlled.length > 0) {
      applyCheckedToChildren(controlled, input.checked, { emit: true });
    } else {
      syncStateAttributes();
    }
  });

  scope.on(input, 'invalid', () => {
    hasInteracted = true;
    syncValidation();
  });

  if (input.form) {
    scope.on(input.form, 'reset', () => {
      hasInteracted = false;
      manualError = false;
      queueMicrotask(() => {
        if (controlled.length > 0 && !initialIndeterminate) {
          syncParentFromChildren(controlled);
        } else {
          input.indeterminate = initialIndeterminate;
          syncStateAttributes();
        }
      });
    });
  }

  function setCheckedValue(value) {
    input.indeterminate = false;
    input.checked = Boolean(value);
    if (controlled.length > 0) {
      applyCheckedToChildren(controlled, input.checked, { emit: false });
    } else {
      syncStateAttributes();
    }
  }

  const instance = {
    element: rootEl,
    input,
    get checked() {
      return input.checked;
    },
    set checked(value) {
      setCheckedValue(value);
    },
    get indeterminate() {
      return input.indeterminate;
    },
    set indeterminate(value) {
      input.indeterminate = Boolean(value);
      syncStateAttributes();
    },
    setChecked: setCheckedValue,
    setIndeterminate(value) {
      input.indeterminate = Boolean(value);
      syncStateAttributes();
    },
    toggle() {
      if (isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true') return;
      input.indeterminate = false;
      input.checked = !input.checked;
      if (controlled.length > 0) {
        applyCheckedToChildren(controlled, input.checked, { emit: true });
      } else {
        syncStateAttributes();
      }
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    setError(flag) {
      manualError = Boolean(flag);
      syncValidation();
    },
    setDisabled(flag) {
      input.disabled = Boolean(flag);
      syncStateAttributes({ notifyParents: false });
      if (controlled.length > 0) {
        syncParentFromChildren(controlled);
      } else {
        notifyParentSubscribers(input);
      }
    },
    refresh: () => syncStateAttributes({ notifyParents: false }),
    destroy() {
      scope.cleanup();
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Checkbox instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initCheckbox(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createCheckbox(root);
    if (inst) instances.push(inst);
  }
  for (const node of root.querySelectorAll(SELECTOR)) {
    const inst = createCheckbox(node);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initCheckbox, SELECTOR);
