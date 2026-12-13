import {
  createScope,
  deleteInstance,
  el,
  getInstance,
  isDisabledElement,
  registerComponent,
  setInstance,
  supportsUserInvalid,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'text-field';
const SELECTOR = '.m3-text-field, [data-m3-text-field]';
const ALWAYS_POPULATED_TYPES = new Set(['date', 'time', 'datetime-local', 'month', 'week']);

function buildOutlineDom(labelText) {
  const spacer = el('span', { class: 'm3-text-field__outline-spacer', 'aria-hidden': 'true' }, [
    labelText || '',
  ]);
  const notch = el('span', { class: 'm3-text-field__outline-notch' }, [spacer]);
  const leading = el('span', { class: 'm3-text-field__outline-leading' });
  const trailing = el('span', { class: 'm3-text-field__outline-trailing' });
  const outline = el('span', { class: 'm3-text-field__outline', 'aria-hidden': 'true' }, [
    leading,
    notch,
    trailing,
  ]);
  return { outline, spacer };
}

function setDescribedByState(input, errorId, supportId, isInvalid) {
  if (!input) return;
  const raw = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  const next = raw.filter((token) => token !== errorId && token !== supportId);
  if (isInvalid && errorId) {
    next.push(errorId);
  } else if (!isInvalid && supportId) {
    next.push(supportId);
  }
  if (next.length > 0) {
    input.setAttribute('aria-describedby', next.join(' '));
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
  const supportEl = rootEl.querySelector('.m3-text-field__supporting-text');
  const errorEl = rootEl.querySelector('.m3-text-field__error-text');
  const errorIcons = Array.from(
    rootEl.querySelectorAll('.m3-text-field__trailing--error, .m3-text-field__icon--error'),
  );
  const leadingEl = rootEl.querySelector('.m3-text-field__leading');
  const trailingButtons = Array.from(rootEl.querySelectorAll('.m3-text-field__trailing')).filter(
    (node) => !node.classList.contains('m3-text-field__trailing--error'),
  );

  if (!input) return null;

  const doc = rootEl.ownerDocument || document;
  let outlineDom = null;
  let hasInteracted = false;
  let hasBlurred = false;
  let explicitError = typeof opts.error === 'boolean' ? opts.error : false;
  let initialMarkupError =
    typeof opts.error !== 'boolean' && rootEl.classList.contains('m3-text-field--error');

  if (label && !input.id) input.id = uid('m3-tf');
  if (label && input.id && !label.getAttribute('for')) label.setAttribute('for', input.id);
  if (supportEl && !supportEl.id) supportEl.id = uid('m3-tf-support');
  if (errorEl) {
    if (!errorEl.id) errorEl.id = uid('m3-tf-error');
    if (!errorEl.hasAttribute('role')) errorEl.setAttribute('role', 'alert');
  }
  if (label && !input.hasAttribute('placeholder')) input.setAttribute('placeholder', ' ');

  if (typeof opts.maxLength === 'number' && Number.isFinite(opts.maxLength) && opts.maxLength > 0) {
    input.setAttribute('maxlength', String(opts.maxLength));
  }

  rootEl.dataset.hasLeading = leadingEl ? 'true' : 'false';
  rootEl.dataset.hasLabel = label ? 'true' : 'false';
  rootEl.dataset.hasErrorText = errorEl ? 'true' : 'false';

  function ensureNotchOutline() {
    if (!container || !rootEl.classList.contains('m3-text-field--outlined')) return;
    const existingOutline = container.querySelector('.m3-text-field__outline');
    if (existingOutline) {
      outlineDom = {
        outline: existingOutline,
        spacer: container.querySelector('.m3-text-field__outline-spacer'),
      };
      container.setAttribute('data-m3-notched', 'true');
      return;
    }
    outlineDom = buildOutlineDom(label ? label.textContent.trim() : '');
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
    const inputType = String(input.getAttribute('type') || input.type || '').toLowerCase();
    const hasValue = input.value.length > 0;
    const populated = hasValue || ALWAYS_POPULATED_TYPES.has(inputType);
    const disabled = Boolean(input.disabled) || isDisabledElement(rootEl);
    const readOnly = Boolean(input.readOnly);

    rootEl.dataset.populated = populated ? 'true' : 'false';
    rootEl.dataset.disabled = disabled ? 'true' : 'false';
    rootEl.dataset.readonly = !disabled && readOnly ? 'true' : 'false';
    rootEl.classList.toggle('m3-text-field--disabled', disabled);

    if (clearBtn) {
      clearBtn.hidden = !(hasValue && !disabled && !readOnly);
    }

    const hasVisibleTrailing = trailingButtons.some((node) => !node.hidden);
    rootEl.dataset.hasTrailing = hasVisibleTrailing ? 'true' : 'false';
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
    setDescribedByState(input, errorEl?.id || '', supportEl?.id || '', isInvalid);
  }

  function syncAll() {
    syncPopulatedAndClear();
    syncCounter();
    syncValidation();
  }

  ensureNotchOutline();
  syncAll();

  scope.on(input, 'input', () => {
    hasInteracted = true;
    syncAll();
  });

  scope.on(input, 'change', () => {
    hasInteracted = true;
    if (doc.activeElement !== input) {
      hasBlurred = true;
    }
    syncAll();
  });

  scope.on(input, 'blur', (event) => {
    if (clearBtn && event.relatedTarget === clearBtn) return;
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
    scope.on(clearBtn, 'pointerdown', (event) => {
      event.preventDefault();
    });

    scope.on(clearBtn, 'click', () => {
      if (input.disabled || input.readOnly) return;
      input.value = '';
      hasInteracted = true;
      hasBlurred = false;
      syncAll();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.focus({ preventScroll: true });
    });
  }

  if (input.form) {
    scope.on(input.form, 'reset', () => {
      queueMicrotask(() => {
        hasInteracted = false;
        hasBlurred = false;
        explicitError = false;
        initialMarkupError = false;
        syncAll();
      });
    });
  }

  const mo = new MutationObserver(() => {
    syncPopulatedAndClear();
    syncCounter();
    if (outlineDom?.spacer && label) {
      outlineDom.spacer.textContent = label.textContent.trim();
    }
  });
  mo.observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly', 'maxlength', 'type'] });
  scope.add(() => mo.disconnect());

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
      hasBlurred = false;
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
      delete rootEl.dataset.populated;
      delete rootEl.dataset.disabled;
      delete rootEl.dataset.readonly;
      delete rootEl.dataset.invalid;
      delete rootEl.dataset.hasLeading;
      delete rootEl.dataset.hasTrailing;
      delete rootEl.dataset.hasLabel;
      delete rootEl.dataset.hasErrorText;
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

registerComponent(COMPONENT_NAME, initTextField, SELECTOR);
