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

const COMPONENT_NAME = 'radio';
const SELECTOR = '.m3-radio-group, [data-m3-radio-group], .m3-radio, [data-m3-radio]';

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

  function getInputs() {
    if (rootEl.matches('input[type="radio"]')) return [rootEl];
    return Array.from(rootEl.querySelectorAll('input[type="radio"]'));
  }

  const initialInputs = getInputs();
  if (initialInputs.length === 0) return null;

  let explicitError = typeof opts.error === 'boolean' ? opts.error : false;
  let initialMarkupError =
    typeof opts.error !== 'boolean' &&
    (rootEl.classList.contains('m3-radio--error') || rootEl.classList.contains('m3-radio-group--error'));
  let hasInteracted = false;
  const boundForms = new WeakSet();

  function bindFormReset(form) {
    if (!form || boundForms.has(form)) return;
    boundForms.add(form);
    scope.on(form, 'reset', () => {
      hasInteracted = false;
      explicitError = false;
      initialMarkupError = false;
      queueMicrotask(() => syncState());
    });
  }

  function syncInputsSetup(inputs) {
    for (const input of inputs) {
      const item = input.closest('.m3-radio') || rootEl;
      if (item.classList.contains('m3-radio--disabled') && !isDisabledElement(input)) {
        input.disabled = true;
      }
      const label = item.querySelector('.m3-radio__label, label');
      if (label && !input.id) {
        input.id = uid('m3-rd');
      }
      if (label && input.id && !label.getAttribute('for') && !label.contains(input)) {
        label.setAttribute('for', input.id);
      }
      bindFormReset(input.form);
    }
    if ('form' in rootEl && rootEl.form) {
      bindFormReset(rootEl.form);
    }
  }

  function syncState(setup = false) {
    const inputs = getInputs();
    if (setup) syncInputsSetup(inputs);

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
        const disabled = isDisabledElement(input) || item.getAttribute('aria-disabled') === 'true';
        item.classList.toggle('m3-radio--disabled', disabled);
        item.dataset.invalid = isInvalid ? 'true' : 'false';
      }
      input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    }
  }

  syncState(true);

  scope.on(rootEl, 'click', (event) => {
    const input = event.target?.closest?.('input[type="radio"]');
    if (!input || !rootEl.contains(input)) return;
    if (isDisabledElement(input)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  scope.on(rootEl, 'change', (event) => {
    if (!event.target?.matches?.('input[type="radio"]')) return;
    hasInteracted = true;
    syncState(true);
  });

  scope.on(
    rootEl,
    'invalid',
    (event) => {
      if (!event.target?.matches?.('input[type="radio"]')) return;
      hasInteracted = true;
      syncState(true);
    },
    true,
  );

  const instance = {
    element: rootEl,
    get inputs() {
      return getInputs();
    },
    get value() {
      const checked = getInputs().find((input) => input.checked);
      return checked ? checked.value : null;
    },
    set value(next) {
      if (next == null) return;
      const targetVal = String(next);
      const inputs = getInputs();
      const match = inputs.find((input) => input.value === targetVal && !isDisabledElement(input));
      if (!match) return;
      for (const input of inputs) {
        input.checked = input === match;
      }
      syncState(true);
    },
    setError(flag) {
      explicitError = Boolean(flag);
      initialMarkupError = false;
      syncState(true);
    },
    refresh: () => syncState(true),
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

registerComponent(COMPONENT_NAME, initRadio, SELECTOR);
