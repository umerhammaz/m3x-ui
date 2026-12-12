/**
 * M3X UI — Icon Button Controller
 * Supports toggle `aria-pressed` state + Round <-> Square shape morphing,
 * `aria-disabled` click guarding, and keyboard press feedback.
 */

import {
  registerComponent,
  getInstance,
  setInstance,
  deleteInstance,
  createScope,
  announce,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'icon-button';

function isDisabled(el) {
  return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
}

/**
 * Enhances a `.m3-icon-button` element with toggle (`aria-pressed`) and keyboard feedback.
 * @param {HTMLElement} el
 * @param {{
 *   toggle?: boolean,
 *   pressed?: boolean,
 *   announceToggle?: boolean,
 *   onChange?: (pressed: boolean, el: HTMLElement) => void,
 * }} [opts]
 */
export function createIconButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const isToggle =
    opts.toggle === true ||
    el.hasAttribute('aria-pressed') ||
    el.hasAttribute('data-m3-toggle');

  if (isToggle) {
    const initialPressed =
      typeof opts.pressed === 'boolean'
        ? opts.pressed
        : el.getAttribute('aria-pressed') === 'true';
    el.setAttribute('aria-pressed', String(initialPressed));
  }

  function isPressed() {
    return el.getAttribute('aria-pressed') === 'true';
  }

  function setPressed(nextPressed, { notify = true } = {}) {
    if (!isToggle) return false;
    const pressed = Boolean(nextPressed);
    el.setAttribute('aria-pressed', String(pressed));

    if (opts.announceToggle) {
      const label = el.getAttribute('aria-label') || 'Icon button';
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

  scope.on(el, 'click', (event) => {
    if (isDisabled(el)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    if (isToggle) {
      setPressed(!isPressed());
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    if (isDisabled(el)) {
      event.preventDefault();
      return;
    }
    el.dataset.pressedFeedback = 'true';

    if (event.key === ' ' && el.tagName === 'A') {
      event.preventDefault();
    }
  });

  scope.on(el, 'keyup', (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      delete el.dataset.pressedFeedback;
      if (event.key === ' ' && el.tagName === 'A' && !isDisabled(el)) {
        el.click();
      }
    }
  });

  scope.on(el, 'blur', () => {
    delete el.dataset.pressedFeedback;
  });

  scope.add(() => {
    delete el.dataset.pressedFeedback;
    deleteInstance(el, COMPONENT_NAME);
  });

  const instance = {
    el,
    isToggle,
    isPressed,
    setPressed,
    destroy: () => scope.cleanup(),
  };

  return setInstance(el, COMPONENT_NAME, instance);
}

/**
 * Initializes all `.m3-icon-button` elements within `root`.
 * @param {ParentNode} [root=document]
 */
export function initIconButton(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches?.('.m3-icon-button')) {
    const inst = createIconButton(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll('.m3-icon-button')) {
    const inst = createIconButton(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initIconButton);
