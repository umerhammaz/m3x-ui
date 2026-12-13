/**
 * M3X UI — Button Controller
 * Progressive enhancement for toggle buttons (`aria-pressed`),
 * accessible `aria-disabled` click guarding, and optional loading/press feedback.
 */

import {
  registerComponent,
  getInstance,
  setInstance,
  deleteInstance,
  createScope,
  announce,
  isDisabledElement,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'button';
const SELECTOR = '.m3-button';

function isDisabled(el) {
  return isDisabledElement(el) || el.dataset.loading === 'true';
}

/**
 * Enhances a `.m3-button` element with toggle (`aria-pressed`), loading, and keyboard press feedback.
 * @param {HTMLElement} el
 * @param {{
 *   toggle?: boolean,
 *   pressed?: boolean,
 *   loading?: boolean,
 *   pressFeedback?: boolean,
 *   announceToggle?: boolean,
 *   onChange?: (pressed: boolean, el: HTMLElement) => void,
 * }} [opts]
 */
export function createButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  let scope = null;
  let pressTimer = 0;
  let createdSpinner = null;

  function isToggleButton() {
    return (
      opts.toggle === true ||
      el.hasAttribute('aria-pressed') ||
      el.hasAttribute('data-m3-toggle')
    );
  }

  if (isToggleButton()) {
    const initialPressed =
      typeof opts.pressed === 'boolean'
        ? opts.pressed
        : el.getAttribute('aria-pressed') === 'true';
    el.setAttribute('aria-pressed', String(initialPressed));
  }

  function ensureSpinner() {
    let spinner = el.querySelector('.m3-button__spinner');
    if (!spinner) {
      const doc = el.ownerDocument || document;
      spinner = doc.createElement('span');
      spinner.className = 'm3-button__spinner';
      spinner.setAttribute('aria-hidden', 'true');
      el.prepend(spinner);
      createdSpinner = spinner;
    }
    return spinner;
  }

  function isPressed() {
    return el.getAttribute('aria-pressed') === 'true';
  }

  function clearPressFeedback() {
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
      if (isToggleButton()) {
        setPressed(!isPressed());
      }
    });

    scope.on(el, 'keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const isRoleBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button';
      if (event.key === ' ' && !isRoleBtn) return;

      if (isDisabled(el)) {
        event.preventDefault();
        return;
      }

      clearTimeout(pressTimer);
      pressTimer = 0;
      el.dataset.pressedFeedback = 'true';

      if (el.tagName !== 'BUTTON') {
        if (event.key === ' ') {
          event.preventDefault();
        } else if (!(el.tagName === 'A' && el.hasAttribute('href'))) {
          event.preventDefault();
          if (!event.repeat) el.click();
        }
      }
    });

    scope.on(el, 'keyup', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const isRoleBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button';
      if (event.key === ' ' && !isRoleBtn) return;

      clearPressFeedback();
      if (event.key === ' ' && el.tagName !== 'BUTTON' && !isDisabled(el)) {
        el.click();
      }
    });

    scope.on(el, 'blur', clearPressFeedback);
  }

  function setPressed(nextPressed, { notify = true } = {}) {
    if (!isToggleButton()) return false;
    ensureWired();
    const pressed = Boolean(nextPressed);
    el.setAttribute('aria-pressed', String(pressed));

    if (opts.announceToggle) {
      const label = el.getAttribute('aria-label') || el.textContent?.trim() || 'Button';
      announce(`${label} ${pressed ? 'selected' : 'not selected'}`);
    }

    if (notify) {
      if (typeof opts.onChange === 'function') {
        opts.onChange(pressed, el);
      }
      el.dispatchEvent(
        new CustomEvent('m3:change', {
          bubbles: true,
          detail: { pressed, target: el },
        }),
      );
    }
    return pressed;
  }

  function isLoading() {
    return el.dataset.loading === 'true';
  }

  function setLoading(nextLoading) {
    const loading = Boolean(nextLoading);
    if (loading) {
      ensureWired();
      ensureSpinner();
      el.dataset.loading = 'true';
      el.setAttribute('aria-busy', 'true');
    } else {
      delete el.dataset.loading;
      el.removeAttribute('aria-busy');
      if (createdSpinner) {
        createdSpinner.remove();
        createdSpinner = null;
      }
    }
    return loading;
  }

  function triggerPressFeedback() {
    ensureWired();
    clearTimeout(pressTimer);
    el.dataset.pressedFeedback = 'true';
    pressTimer = setTimeout(() => {
      pressTimer = 0;
      delete el.dataset.pressedFeedback;
    }, 180);
  }

  if (
    isToggleButton() ||
    el.tagName !== 'BUTTON' ||
    el.hasAttribute('aria-disabled') ||
    el.dataset.loading === 'true' ||
    opts.loading === true ||
    opts.pressFeedback === true ||
    el.hasAttribute('data-m3-press-feedback') ||
    typeof opts.onChange === 'function' ||
    typeof opts.announceToggle === 'boolean'
  ) {
    ensureWired();
  }

  if (typeof opts.loading === 'boolean') {
    setLoading(opts.loading);
  } else if (el.dataset.loading === 'true') {
    setLoading(true);
  }

  const instance = {
    el,
    get isToggle() {
      return isToggleButton();
    },
    isPressed,
    setPressed,
    isLoading,
    setLoading,
    triggerPressFeedback,
    destroy() {
      clearPressFeedback();
      if (createdSpinner) {
        createdSpinner.remove();
        createdSpinner = null;
      }
      scope?.cleanup();
      scope = null;
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-button` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initButton(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.(SELECTOR)) {
    const inst = createButton(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll(SELECTOR)) {
    const inst = createButton(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initButton, SELECTOR);
