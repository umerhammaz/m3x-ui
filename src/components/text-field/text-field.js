import {
  createScope,
  deleteInstance,
  el,
  getInstance,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'text-field';
const SELECTOR = '.m3-text-field, [data-m3-text-field]';

const supportsUserInvalid = () =>
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('selector(:user-invalid)');

function buildOutlineDom(labelText) {
  const spacer = el('span', { class: 'm3-text-field__outline-spacer', 'aria-hidden': 'true' }, labelText);
  const leading = el('span', { class: 'm3-text-field__outline-leading' });
  const notch = el('span', { class: 'm3-text-field__outline-notch' }, spacer);
  const trailing = el('span', { class: 'm3-text-field__outline-trailing' });
  const outline = el('div', { class: 'm3-text-field__outline', 'aria-hidden': 'true' }, [
    leading,
    notch,
    trailing,
  ]);
  return { outline, spacer };
}

function linkDescribedBy(input, id, include) {
  if (!input || !id) return;
  const ids = (input.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((token) => token && token !== id);
  if (include) {
    ids.push(id);
  }
  if (ids.length > 0) {
    input.setAttribute('aria-describedby', ids.join(' '));
  } else {
    input.removeAttribute('aria-describedby');
  }
}

/**
 * Creates and enhances an M3 Expressive Text Field instance.
 * Supports filled/outlined variants, textarea, live character counter,
 * clear button, and :user-invalid <-> aria-invalid synchronization.
 *
 * @param {HTMLElement} rootEl
 * @param {{ error?: boolean, maxLength?: number }} [opts]
 */
export function createTextField(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const container = rootEl.querySelector('.m3-text-field__container');
  const input = rootEl.querySelector('.m3-text-field__input, input, textarea');
  const label = rootEl.querySelector('.m3-text-field__label');
  const clearBtn = rootEl.querySelector('.m3-text-field__clear, [data-m3-clear]');
  const counterEl = rootEl.querySelector('.m3-text-field__counter');
  const errorEl = rootEl.querySelector('.m3-text-field__error-text');
  const errorIcons = Array.from(
    rootEl.querySelectorAll('.m3-text-field__trailing--error, .m3-text-field__icon--error'),
  );

  if (!input) return null;

  let outlineDom = null;
  let hasInteracted = false;
  let hasBlurred = false;
  let explicitError = typeof opts.error === 'boolean' ? opts.error : false;
  let initialMarkupError = typeof opts.error !== 'boolean' && rootEl.classList.contains('m3-text-field--error');

  // Ensure accessible association if consumer omitted id/for.
  if (label && !input.id) {
    input.id = uid('m3-tf');
  }
  if (label && input.id && !label.getAttribute('for')) {
    label.setAttribute('for', input.id);
  }

  if (errorEl && !errorEl.id) {
    errorEl.id = uid('m3-tf-error');
  }

  // Ensure native placeholder-shown fallback works when label is present.
  if (label && !input.hasAttribute('placeholder')) {
    input.setAttribute('placeholder', ' ');
  }

  if (typeof opts.maxLength === 'number' && Number.isFinite(opts.maxLength) && opts.maxLength > 0) {
    input.setAttribute('maxlength', String(opts.maxLength));
  }

  // Mount transparent 3-segment notched border on outlined variant.
  function ensureNotchOutline() {
    if (!container || !rootEl.classList.contains('m3-text-field--outlined')) return;
    if (container.querySelector('.m3-text-field__outline')) {
      outlineDom = {
        outline: container.querySelector('.m3-text-field__outline'),
        spacer: container.querySelector('.m3-text-field__outline-spacer'),
      };
      container.setAttribute('data-m3-notched', 'true');
      return;
    }
    const labelText = label ? label.textContent.trim() : '';
    outlineDom = buildOutlineDom(labelText);
    container.prepend(outlineDom.outline);
    container.setAttribute('data-m3-notched', 'true');
  }

  function syncCounter() {
    if (!counterEl) return;
    const len = input.value.length;
    const maxAttr = input.getAttribute('maxlength') ?? rootEl.dataset.maxlength;
    const max = maxAttr != null && maxAttr !== '' ? Number.parseInt(maxAttr, 10) : null;
    if (Number.isFinite(max) && max > 0) {
      counterEl.textContent = `${len} / ${max}`;
    } else if (counterEl.hasAttribute('data-m3-count') || len > 0) {
      counterEl.textContent = String(len);
    } else {
      counterEl.textContent = '';
    }
  }

  function syncPopulatedAndClear() {
    const populated = input.value.length > 0;
    rootEl.dataset.populated = populated ? 'true' : 'false';

    if (clearBtn) {
      const canClear = populated && !input.disabled && !input.readOnly;
      clearBtn.hidden = !canClear;
    }
  }

  function computeNativeInvalid() {
    const userInvalid = supportsUserInvalid() && input.matches(':user-invalid');
    return userInvalid || (hasInteracted && hasBlurred && !input.validity.valid);
  }

  function syncValidation() {
    const nativeInvalid = computeNativeInvalid();
    if (initialMarkupError && hasInteracted && input.validity.valid) {
      initialMarkupError = false;
    }
    const isInvalid = explicitError || initialMarkupError || nativeInvalid;
    rootEl.dataset.invalid = isInvalid ? 'true' : 'false';
    rootEl.classList.toggle('m3-text-field--error', isInvalid);
    input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    for (const icon of errorIcons) {
      icon.hidden = !isInvalid;
    }
    if (errorEl?.id) {
      linkDescribedBy(input, errorEl.id, isInvalid);
    }
  }

  function syncAll() {
    rootEl.classList.toggle('m3-text-field--disabled', Boolean(input.disabled));
    syncPopulatedAndClear();
    syncCounter();
    syncValidation();
  }

  ensureNotchOutline();

  if (!input.hasAttribute('aria-invalid')) {
    input.setAttribute('aria-invalid', explicitError || initialMarkupError ? 'true' : 'false');
  }
  syncAll();

  scope.on(input, 'input', () => {
    hasInteracted = true;
    syncPopulatedAndClear();
    syncCounter();
    // Clear existing validation feedback once input recovers; don't yell prematurely while typing.
    if (rootEl.dataset.invalid === 'true' || hasBlurred) {
      syncValidation();
    }
  });

  scope.on(input, 'change', () => {
    hasInteracted = true;
    hasBlurred = true;
    syncAll();
  });

  scope.on(input, 'blur', () => {
    hasBlurred = true;
    if (hasInteracted) {
      syncValidation();
    }
  });

  scope.on(input, 'invalid', () => {
    hasInteracted = true;
    hasBlurred = true;
    syncValidation();
  });

  if (clearBtn) {
    scope.on(clearBtn, 'click', () => {
      if (input.disabled || input.readOnly) return;
      input.value = '';
      hasInteracted = true;
      syncAll();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.focus();
    });
  }

  if (input.form) {
    scope.on(input.form, 'reset', () => {
      hasInteracted = false;
      hasBlurred = false;
      explicitError = false;
      initialMarkupError = false;
      queueMicrotask(() => syncAll());
    });
  }

  const instance = {
    element: rootEl,
    input,
    get value() {
      return input.value;
    },
    set value(next) {
      input.value = next == null ? '' : String(next);
      syncAll();
    },
    clear() {
      if (input.disabled || input.readOnly) return;
      input.value = '';
      syncAll();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    setError(flag, message) {
      explicitError = Boolean(flag);
      initialMarkupError = false;
      if (errorEl && typeof message === 'string') {
        errorEl.textContent = message;
      }
      syncValidation();
    },
    setDisabled(flag) {
      input.disabled = Boolean(flag);
      syncAll();
    },
    setLabel(text) {
      const next = text == null ? '' : String(text);
      if (label) label.textContent = next;
      if (outlineDom?.spacer) outlineDom.spacer.textContent = next;
    },
    refresh: syncAll,
    destroy() {
      scope.cleanup();
      if (outlineDom?.outline && outlineDom.outline.parentNode === container) {
        outlineDom.outline.remove();
        container?.removeAttribute('data-m3-notched');
      }
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Text Field instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initTextField(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createTextField(root);
    if (inst) instances.push(inst);
  }
  for (const node of root.querySelectorAll(SELECTOR)) {
    const inst = createTextField(node);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initTextField);
