/**
 * M3X UI — Button Controller
 * Progressive enhancement for toggle buttons (`aria-pressed`),
 * accessible `aria-disabled` click guarding, and optional loading/press feedback.
 */

import {
  announce,
  bindPressableKeys,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'button';
const SELECTOR = '.m3-button';
const isDisabled = (el) => isDisabledElement(el) || el.dataset.loading === 'true';
const needsHydration = (el) =>
  el.tagName !== 'BUTTON' ||
  el.hasAttribute('aria-pressed') ||
  el.hasAttribute('data-m3-toggle') ||
  el.hasAttribute('aria-disabled') ||
  el.dataset.loading === 'true' ||
  el.hasAttribute('data-m3-press-feedback');

/**
 * Enhances a `.m3-button` element with toggle (`aria-pressed`), loading, and keyboard press feedback.
 * @param {HTMLElement} el
 * @param {{ toggle?: boolean, pressed?: boolean, loading?: boolean, pressFeedback?: boolean, announceToggle?: boolean, onChange?: (pressed: boolean, el: HTMLElement) => void }} [opts]
 */
export function createButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  let scope = null;
  let pressTimer = 0;
  let createdSpinner = null;

  const isToggle = () => opts.toggle === true || el.hasAttribute('aria-pressed') || el.hasAttribute('data-m3-toggle');
  const isPressed = () => el.getAttribute('aria-pressed') === 'true';
  const isLoading = () => el.dataset.loading === 'true';

  if (isToggle()) {
    el.setAttribute('aria-pressed', String(typeof opts.pressed === 'boolean' ? opts.pressed : isPressed()));
  }

  function clearPress() {
    clearTimeout(pressTimer);
    pressTimer = 0;
    delete el.dataset.pressedFeedback;
  }

  function ensureWired() {
    if (scope) return;
    scope = createScope();
    scope.on(el, 'click', (event) => {
      if (isDisabled(el)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (isToggle()) setPressed(!isPressed());
    });
    bindPressableKeys(scope, el, null, { attr: 'pressedFeedback', isDisabled });
  }

  function setPressed(next, { notify = true } = {}) {
    if (!isToggle()) return false;
    ensureWired();
    const pressed = Boolean(next);
    el.setAttribute('aria-pressed', String(pressed));
    if (opts.announceToggle) {
      announce(`${el.getAttribute('aria-label') || el.textContent?.trim() || 'Button'} ${pressed ? 'selected' : 'not selected'}`);
    }
    if (notify) {
      opts.onChange?.(pressed, el);
      emit(el, 'm3:change', { pressed, target: el });
    }
    return pressed;
  }

  function setLoading(next) {
    const loading = Boolean(next);
    if (loading) {
      ensureWired();
      if (!el.querySelector('.m3-button__spinner')) {
        const sp = (el.ownerDocument || document).createElement('span');
        sp.className = 'm3-button__spinner';
        sp.setAttribute('aria-hidden', 'true');
        el.prepend(sp);
        createdSpinner = sp;
      }
      el.dataset.loading = 'true';
      el.setAttribute('aria-busy', 'true');
    } else {
      delete el.dataset.loading;
      el.removeAttribute('aria-busy');
      createdSpinner?.remove();
      createdSpinner = null;
    }
    return loading;
  }

  function triggerPressFeedback() {
    ensureWired();
    clearTimeout(pressTimer);
    el.dataset.pressedFeedback = 'true';
    pressTimer = setTimeout(() => { pressTimer = 0; delete el.dataset.pressedFeedback; }, 180);
  }

  if (needsHydration(el) || opts.toggle === true || opts.loading === true || opts.pressFeedback === true || typeof opts.onChange === 'function' || typeof opts.announceToggle === 'boolean') {
    ensureWired();
  }
  if (typeof opts.loading === 'boolean') setLoading(opts.loading);
  else if (el.dataset.loading === 'true') setLoading(true);

  return setInstance(el, COMPONENT_NAME, {
    el,
    get isToggle() { return isToggle(); },
    isPressed,
    setPressed,
    isLoading,
    setLoading,
    triggerPressFeedback,
    destroy() {
      clearPress();
      createdSpinner?.remove();
      createdSpinner = null;
      scope?.cleanup();
      scope = null;
      deleteInstance(el, COMPONENT_NAME);
    },
  });
}

/**
 * Initializes all interactive `.m3-button` elements within `root` (skipping inert plain native buttons).
 * @param {ParentNode | null} [root=document]
 */
export function initButton(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).filter(needsHydration).map((el) => createButton(el)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initButton, SELECTOR);
