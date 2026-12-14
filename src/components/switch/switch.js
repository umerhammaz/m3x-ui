import {
  createScope,
  deleteInstance,
  emit,
  getInstance,
  queryElements,
  registerComponent,
  setInstance,
  uid,
  isDisabledElement,
  isRtl,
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
  const doc = rootEl.ownerDocument || document;
  const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);

  if (input.getAttribute('role') !== 'switch') {
    input.setAttribute('role', 'switch');
  }

  if (rootEl.classList.contains('m3-switch--disabled') && !isDisabledElement(input)) {
    if ('disabled' in input) {
      input.disabled = true;
    } else {
      input.setAttribute('aria-disabled', 'true');
    }
  }

  if (label && !input.id) {
    input.id = uid('m3-sw');
  }
  if (label && input.id && !label.getAttribute('for') && !label.contains(input)) {
    label.setAttribute('for', input.id);
  }

  function isDisabled() {
    return isDisabledElement(input) || rootEl.getAttribute('aria-disabled') === 'true';
  }

  function getChecked() {
    if (isCheckbox) return Boolean(input.checked);
    return input.getAttribute('aria-checked') === 'true';
  }

  function syncState() {
    const checked = getChecked();
    input.setAttribute('aria-checked', checked ? 'true' : 'false');
    rootEl.dataset.checked = checked ? 'true' : 'false';
    rootEl.classList.toggle('m3-switch--disabled', isDisabled());
  }

  function emitChange(checked) {
    emit(rootEl, 'm3:change', { checked, target: rootEl, input });
  }

  function setChecked(next, emit = false) {
    const boolVal = Boolean(next);
    if (isCheckbox) {
      input.checked = boolVal;
    }
    input.setAttribute('aria-checked', boolVal ? 'true' : 'false');
    rootEl.dataset.checked = boolVal ? 'true' : 'false';
    rootEl.classList.toggle('m3-switch--disabled', isDisabled());
    if (emit) {
      if (isCheckbox) {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        input.dispatchEvent(new Event('change', { bubbles: true }));
        emitChange(boolVal);
      }
    }
  }

  if (typeof opts.checked === 'boolean') {
    setChecked(opts.checked, false);
  } else {
    syncState();
  }

  if (isCheckbox) {
    scope.on(input, 'change', () => {
      syncState();
      emitChange(getChecked());
    });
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

  // Horizontal swipe-to-toggle + leak-proof pressed state (commits ONCE on release, no wiggle spam).
  let startX = null;
  let activePointerId = null;
  let swiped = false;
  let swipeTarget = null;
  let dragIsRtl = false;
  let suppressClick = false;
  let suppressTimer = 0;
  let pressScope = null;

  function clearPressed(event) {
    if (event?.pointerId != null && activePointerId !== null && event.pointerId !== activePointerId) {
      return;
    }
    try {
      if (activePointerId !== null && input.hasPointerCapture?.(activePointerId)) {
        input.releasePointerCapture(activePointerId);
      }
    } catch {
      // Ignore release errors.
    }
    const commitTarget = swiped ? swipeTarget : null;
    const didSwipe = swiped;
    startX = null;
    activePointerId = null;
    swiped = false;
    swipeTarget = null;
    delete rootEl.dataset.pressed;
    pressScope?.cleanup();
    pressScope = null;

    if (didSwipe) {
      if (commitTarget !== null && getChecked() !== commitTarget) {
        setChecked(commitTarget, true);
      } else {
        syncState();
      }
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(() => { suppressClick = false; suppressTimer = 0; }, 50);
    }
  }

  scope.on(input, 'pointerdown', (event) => {
    if (isDisabled() || event.button > 0) return;
    startX = event.clientX;
    activePointerId = event.pointerId;
    swiped = false;
    swipeTarget = null;
    dragIsRtl = isRtl(rootEl);
    rootEl.dataset.pressed = 'true';

    try {
      input.setPointerCapture(event.pointerId);
    } catch {
      // Fallback to window listeners below.
    }

    pressScope?.cleanup();
    pressScope = createScope();
    const targetWin = win || doc;

    pressScope.on(
      targetWin,
      'pointermove',
      (moveEvent) => {
        if (startX === null || isDisabled()) return;
        if (activePointerId !== null && moveEvent.pointerId !== activePointerId) return;
        const dx = moveEvent.clientX - startX;
        if (Math.abs(dx) >= 10) {
          swiped = true;
          swipeTarget = dragIsRtl ? dx < 0 : dx > 0;
          rootEl.dataset.checked = swipeTarget ? 'true' : 'false';
        }
      },
      { passive: true },
    );

    pressScope.on(targetWin, 'pointerup', clearPressed);
    pressScope.on(targetWin, 'pointercancel', clearPressed);
  });

  if (label && label !== input) {
    scope.on(label, 'pointerdown', (event) => {
      if (isDisabled() || event.button > 0) return;
      rootEl.dataset.pressed = 'true';
      pressScope?.cleanup();
      pressScope = createScope();
      const targetWin = win || doc;
      const release = () => {
        if (activePointerId === null) {
          delete rootEl.dataset.pressed;
        }
        pressScope?.cleanup();
        pressScope = null;
      };
      pressScope.on(targetWin, 'pointerup', release);
      pressScope.on(targetWin, 'pointercancel', release);
    });
  }

  scope.on(input, 'keydown', (event) => {
    if (event.key !== ' ' || isDisabled()) return;
    rootEl.dataset.pressed = 'true';
  });

  scope.on(input, 'keyup', (event) => {
    if (event.key === ' ' && activePointerId === null) {
      delete rootEl.dataset.pressed;
    }
  });

  scope.on(input, 'blur', () => clearPressed());

  scope.on(
    input,
    'click',
    (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
        clearTimeout(suppressTimer);
        suppressTimer = 0;
        return;
      }
      if (isDisabled()) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  scope.add(() => {
    clearTimeout(suppressTimer);
    suppressTimer = 0;
    pressScope?.cleanup();
    pressScope = null;
  });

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
  return queryElements(root, SELECTOR).map((node) => createSwitch(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initSwitch, SELECTOR);
