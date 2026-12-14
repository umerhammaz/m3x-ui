/**
 * M3X UI — Icon Button Controller
 * Supports toggle `aria-pressed` state + Round <-> Square shape morphing,
 * `aria-disabled` click guarding, and keyboard press feedback.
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

const COMPONENT_NAME = 'icon-button';
const SELECTOR = '.m3-icon-button';
const needsHydration = (el) =>
  el.tagName !== 'BUTTON' ||
  el.hasAttribute('aria-pressed') ||
  el.hasAttribute('data-m3-toggle') ||
  el.hasAttribute('aria-disabled') ||
  el.hasAttribute('data-m3-press-feedback');

function resolveLabel(el) {
  const direct = el.getAttribute('aria-label')?.trim();
  if (direct) return direct;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const doc = el.ownerDocument || document;
    const text = labelledBy.trim().split(/\s+/).map((id) => doc.getElementById(id)?.textContent?.trim() || '').filter(Boolean).join(' ');
    if (text) return text;
  }
  return el.getAttribute('title')?.trim() || el.textContent?.trim() || 'Icon button';
}

/**
 * Enhances a `.m3-icon-button` element with toggle (`aria-pressed`) and keyboard feedback.
 * @param {HTMLElement} el
 * @param {{ toggle?: boolean, pressed?: boolean, pressFeedback?: boolean, announceToggle?: boolean, onChange?: (pressed: boolean, el: HTMLElement) => void }} [opts]
 */
export function createIconButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  let scope = null;
  const isToggle = () => opts.toggle === true || el.hasAttribute('aria-pressed') || el.hasAttribute('data-m3-toggle');
  const isPressed = () => el.getAttribute('aria-pressed') === 'true';

  if (isToggle()) {
    el.setAttribute('aria-pressed', String(typeof opts.pressed === 'boolean' ? opts.pressed : isPressed()));
  }

  function ensureWired() {
    if (scope) return;
    scope = createScope();
    scope.on(el, 'click', (event) => {
      if (isDisabledElement(el)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (isToggle()) setPressed(!isPressed());
    });
    bindPressableKeys(scope, el, null, { attr: 'pressedFeedback' });
  }

  function setPressed(next, { notify = true } = {}) {
    if (!isToggle()) return false;
    ensureWired();
    const pressed = Boolean(next);
    el.setAttribute('aria-pressed', String(pressed));
    if (opts.announceToggle) announce(`${resolveLabel(el)} ${pressed ? 'selected' : 'not selected'}`);
    if (notify) {
      opts.onChange?.(pressed, el);
      emit(el, 'm3:change', { pressed, target: el });
    }
    return pressed;
  }

  if (needsHydration(el) || opts.toggle === true || opts.pressFeedback === true || typeof opts.onChange === 'function' || typeof opts.announceToggle === 'boolean') {
    ensureWired();
  }

  return setInstance(el, COMPONENT_NAME, {
    el,
    get isToggle() { return isToggle(); },
    isPressed,
    setPressed,
    destroy() {
      delete el.dataset.pressedFeedback;
      scope?.cleanup();
      scope = null;
      deleteInstance(el, COMPONENT_NAME);
    },
  });
}

/**
 * Initializes all interactive `.m3-icon-button` elements within `root` (skipping inert plain native buttons).
 * @param {ParentNode | null} [root=document]
 */
export function initIconButton(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).filter(needsHydration).map((el) => createIconButton(el)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initIconButton, SELECTOR);
