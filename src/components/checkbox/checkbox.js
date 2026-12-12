import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'checkbox';
const SELECTOR = '.m3-checkbox, [data-m3-checkbox]';

const supportsUserInvalid = () =>
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('selector(:user-invalid)');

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
  let manualError = typeof opts.error === 'boolean'
    ? opts.error
    : rootEl.classList.contains('m3-checkbox--error');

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

  function syncStateAttributes() {
    rootEl.classList.toggle('m3-checkbox--disabled', Boolean(input.disabled));
    rootEl.dataset.indeterminate = input.indeterminate ? 'true' : 'false';
    if (input.indeterminate) {
      input.setAttribute('aria-checked', 'mixed');
    } else {
      input.removeAttribute('aria-checked');
    }
    syncValidation();
  }

  function syncParentFromChildren(children) {
    if (children.length === 0) return;
    const checkedCount = children.filter((child) => child.checked).length;
    if (checkedCount === 0) {
      input.checked = false;
      input.indeterminate = false;
    } else if (checkedCount === children.length) {
      input.checked = true;
      input.indeterminate = false;
    } else {
      input.checked = false;
      input.indeterminate = true;
    }
    syncStateAttributes();
  }

  const controlled = resolveControlledInputs();
  if (controlled.length > 0) {
    // Only auto-compute parent from children if no explicit indeterminate override was set initially.
    if (!initialIndeterminate) {
      syncParentFromChildren(controlled);
    }

    for (const child of controlled) {
      scope.on(child, 'change', () => {
        syncParentFromChildren(controlled);
      });
    }
  }

  if (!input.hasAttribute('aria-invalid')) {
    input.setAttribute('aria-invalid', manualError ? 'true' : 'false');
  }
  syncStateAttributes();

  scope.on(input, 'change', () => {
    hasInteracted = true;
    input.indeterminate = false;
    if (controlled.length > 0) {
      const targetChecked = input.checked;
      for (const child of controlled) {
        if (child.disabled) continue;
        if (child.checked !== targetChecked || child.indeterminate) {
          child.checked = targetChecked;
          child.indeterminate = false;
          child.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
    syncStateAttributes();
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
        input.indeterminate = initialIndeterminate;
        syncStateAttributes();
      });
    });
  }

  const instance = {
    element: rootEl,
    input,
    get checked() {
      return input.checked;
    },
    set checked(value) {
      input.indeterminate = false;
      input.checked = Boolean(value);
      syncStateAttributes();
    },
    get indeterminate() {
      return input.indeterminate;
    },
    set indeterminate(value) {
      input.indeterminate = Boolean(value);
      syncStateAttributes();
    },
    setChecked(value) {
      input.indeterminate = false;
      input.checked = Boolean(value);
      syncStateAttributes();
    },
    setIndeterminate(value) {
      input.indeterminate = Boolean(value);
      syncStateAttributes();
    },
    toggle() {
      if (input.disabled) return;
      input.indeterminate = false;
      input.checked = !input.checked;
      syncStateAttributes();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    setError(flag) {
      manualError = Boolean(flag);
      syncValidation();
    },
    setDisabled(flag) {
      input.disabled = Boolean(flag);
      syncStateAttributes();
    },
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

registerComponent(COMPONENT_NAME, initCheckbox);
