import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'switch';
const SELECTOR = '.m3-switch, [data-m3-switch]';

/**
 * Enhances an M3 Expressive Switch backed by `<input type="checkbox" role="switch">`
 * (or `<button role="switch">`), synchronizing `aria-checked`, pressed state,
 * optional horizontal swipe toggle, and form reset behavior.
 *
 * @param {HTMLElement} rootEl
 * @param {{ checked?: boolean }} [opts]
 */
export function createSwitch(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const input = rootEl.matches('input[type="checkbox"], button[role="switch"]')
    ? rootEl
    : rootEl.querySelector('.m3-switch__input, input[type="checkbox"], button[role="switch"]');
  if (!input) return null;

  const isCheckbox = input.matches('input[type="checkbox"]');
  const label = rootEl.querySelector('.m3-switch__label, label');
  const scope = createScope();

  if (input.getAttribute('role') !== 'switch') {
    input.setAttribute('role', 'switch');
  }

  if (label && !input.id) {
    input.id = uid('m3-sw');
  }
  if (label && input.id && !label.getAttribute('for') && !label.contains(input)) {
    label.setAttribute('for', input.id);
  }

  function isDisabled() {
    return Boolean(input.disabled || input.getAttribute('aria-disabled') === 'true');
  }

  function getChecked() {
    if (isCheckbox) return Boolean(input.checked);
    return input.getAttribute('aria-checked') === 'true';
  }

  function setChecked(next, emit = false) {
    const boolVal = Boolean(next);
    if (isCheckbox) {
      input.checked = boolVal;
    }
    input.setAttribute('aria-checked', boolVal ? 'true' : 'false');
    rootEl.dataset.checked = boolVal ? 'true' : 'false';
    if (emit) {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function syncState() {
    const checked = getChecked();
    input.setAttribute('aria-checked', checked ? 'true' : 'false');
    rootEl.dataset.checked = checked ? 'true' : 'false';
    rootEl.classList.toggle('m3-switch--disabled', isDisabled());
  }

  if (typeof opts.checked === 'boolean') {
    setChecked(opts.checked, false);
  } else {
    syncState();
  }

  if (isCheckbox) {
    scope.on(input, 'change', syncState);
    if (input.form) {
      scope.on(input.form, 'reset', () => {
        queueMicrotask(() => syncState());
      });
    }
  } else {
    scope.on(input, 'click', () => {
      if (isDisabled()) return;
      setChecked(!getChecked(), true);
    });
  }

  // Optional horizontal swipe-to-toggle + pressed state feedback.
  let startX = null;
  let swiped = false;
  let suppressNextClick = false;

  scope.on(input, 'pointerdown', (event) => {
    if (isDisabled() || event.button > 0) return;
    startX = event.clientX;
    swiped = false;
    rootEl.dataset.pressed = 'true';
  });

  scope.on(input, 'pointermove', (event) => {
    if (startX === null || isDisabled()) return;
    const dx = event.clientX - startX;
    if (Math.abs(dx) >= 10) {
      swiped = true;
      const isRtl = typeof window !== 'undefined' &&
        window.getComputedStyle?.(rootEl).direction === 'rtl';
      const targetChecked = isRtl ? dx < 0 : dx > 0;
      if (getChecked() !== targetChecked) {
        setChecked(targetChecked, true);
      }
    }
  });

  function clearPressed() {
    if (swiped) {
      suppressNextClick = true;
      queueMicrotask(() => {
        suppressNextClick = false;
      });
    }
    startX = null;
    swiped = false;
    delete rootEl.dataset.pressed;
  }

  scope.on(input, 'pointerup', clearPressed);
  scope.on(input, 'pointercancel', clearPressed);
  scope.on(input, 'click', (event) => {
    if (suppressNextClick) {
      event.preventDefault();
      event.stopPropagation();
      suppressNextClick = false;
    }
  }, true);

  const instance = {
    element: rootEl,
    input,
    get checked() {
      return getChecked();
    },
    set checked(value) {
      setChecked(value, false);
    },
    toggle() {
      if (isDisabled()) return;
      setChecked(!getChecked(), true);
    },
    setChecked(value) {
      setChecked(value, false);
    },
    setDisabled(flag) {
      const disabled = Boolean(flag);
      if ('disabled' in input) {
        input.disabled = disabled;
      } else {
        input.setAttribute('aria-disabled', disabled ? 'true' : 'false');
      }
      syncState();
    },
    refresh: syncState,
    destroy() {
      scope.cleanup();
      delete rootEl.dataset.pressed;
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Switch instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSwitch(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createSwitch(root);
    if (inst) instances.push(inst);
  }
  for (const node of root.querySelectorAll(SELECTOR)) {
    const inst = createSwitch(node);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initSwitch);
