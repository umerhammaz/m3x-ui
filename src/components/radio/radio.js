import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'radio';
const SELECTOR = '.m3-radio-group, [data-m3-radio-group], .m3-radio, [data-m3-radio]';

const supportsUserInvalid = () =>
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('selector(:user-invalid)');

/**
 * Enhances an M3 Radio button or Radio Group (`<fieldset class="m3-radio-group">`)
 * while preserving 100% native `<input type="radio">` keyboard, grouping, and form behavior.
 *
 * @param {HTMLElement} rootEl
 * @param {{ error?: boolean }} [opts]
 */
export function createRadio(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const isGroup = rootEl.matches('.m3-radio-group, [data-m3-radio-group]');

  // Skip individual .m3-radio when already inside an initialized group unless explicitly created standalone.
  const inputs = Array.from(rootEl.querySelectorAll('input[type="radio"]'));
  if (inputs.length === 0) return null;

  let explicitError = typeof opts.error === 'boolean' ? opts.error : false;
  let initialMarkupError =
    typeof opts.error !== 'boolean' &&
    (rootEl.classList.contains('m3-radio--error') || rootEl.classList.contains('m3-radio-group--error'));
  let hasInteracted = false;

  for (const input of inputs) {
    const item = input.closest('.m3-radio') || rootEl;
    const label = item.querySelector('.m3-radio__label, label');
    if (label && !input.id) {
      input.id = uid('m3-rd');
    }
    if (label && input.id && !label.getAttribute('for') && !label.contains(input)) {
      label.setAttribute('for', input.id);
    }
  }

  function syncState() {
    const nativeInvalid = inputs.some((input) =>
      supportsUserInvalid()
        ? input.matches(':user-invalid')
        : hasInteracted && !input.validity.valid,
    );
    if (initialMarkupError && hasInteracted && inputs.some((input) => input.checked)) {
      initialMarkupError = false;
    }
    const isInvalid = explicitError || initialMarkupError || nativeInvalid;

    if (isGroup) {
      rootEl.classList.toggle('m3-radio-group--error', isInvalid);
    } else {
      rootEl.classList.toggle('m3-radio--error', isInvalid);
    }
    rootEl.dataset.invalid = isInvalid ? 'true' : 'false';

    for (const input of inputs) {
      const item = input.closest('.m3-radio');
      if (item) {
        item.classList.toggle('m3-radio--disabled', Boolean(input.disabled));
        item.dataset.invalid = isInvalid ? 'true' : 'false';
      }
      input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    }
  }

  syncState();

  for (const input of inputs) {
    scope.on(input, 'change', () => {
      hasInteracted = true;
      syncState();
    });
    scope.on(input, 'invalid', () => {
      hasInteracted = true;
      syncState();
    });
  }

  const form = inputs[0]?.form;
  if (form) {
    scope.on(form, 'reset', () => {
      hasInteracted = false;
      explicitError = false;
      initialMarkupError = false;
      queueMicrotask(() => syncState());
    });
  }

  const instance = {
    element: rootEl,
    inputs,
    get value() {
      const checked = inputs.find((input) => input.checked);
      return checked ? checked.value : null;
    },
    set value(next) {
      const targetVal = next == null ? '' : String(next);
      for (const input of inputs) {
        input.checked = input.value === targetVal;
      }
      syncState();
    },
    setError(flag) {
      explicitError = Boolean(flag);
      initialMarkupError = false;
      syncState();
    },
    refresh: syncState,
    destroy() {
      scope.cleanup();
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Radio groups and standalone radios within `root`.
 * @param {ParentNode} [root=document]
 */
export function initRadio(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];

  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createRadio(root);
    if (inst) instances.push(inst);
  }

  // Initialize groups first, then standalone radios not owned by a group.
  for (const group of root.querySelectorAll('.m3-radio-group, [data-m3-radio-group]')) {
    const inst = createRadio(group);
    if (inst) instances.push(inst);
  }
  for (const item of root.querySelectorAll('.m3-radio, [data-m3-radio]')) {
    if (item.closest('.m3-radio-group, [data-m3-radio-group]')) continue;
    const inst = createRadio(item);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initRadio);
