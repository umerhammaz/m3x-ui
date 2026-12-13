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
  isDisabledElement,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'icon-button';
const SELECTOR = '.m3-icon-button';

function resolveLabel(el) {
  const direct = el.getAttribute('aria-label')?.trim();
  if (direct) return direct;

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const doc = el.ownerDocument || document;
    const text = labelledBy
      .trim()
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ');
    if (text) return text;
  }

  return el.getAttribute('title')?.trim() || el.textContent?.trim() || 'Icon button';
}

/**
 * Enhances a `.m3-icon-button` element with toggle (`aria-pressed`) and keyboard feedback.
 * @param {HTMLElement} el
 * @param {{
 *   toggle?: boolean,
 *   pressed?: boolean,
 *   pressFeedback?: boolean,
 *   announceToggle?: boolean,
 *   onChange?: (pressed: boolean, el: HTMLElement) => void,
 * }} [opts]
 */
export function createIconButton(el, opts = {}) {
  if (!el || el.nodeType !== 1) return null;

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  let scope = null;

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

  function isPressed() {
    return el.getAttribute('aria-pressed') === 'true';
  }

  function clearPressed() {
    delete el.dataset.pressedFeedback;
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
      if (isToggleButton()) {
        setPressed(!isPressed());
      }
    });

    scope.on(el, 'keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const isRoleBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button';
      if (event.key === ' ' && !isRoleBtn) return;

      if (isDisabledElement(el)) {
        event.preventDefault();
        return;
      }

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

      clearPressed();
      if (event.key === ' ' && el.tagName !== 'BUTTON' && !isDisabledElement(el)) {
        el.click();
      }
    });

    scope.on(el, 'blur', clearPressed);
  }

  function setPressed(nextPressed, { notify = true } = {}) {
    if (!isToggleButton()) return false;
    ensureWired();
    const pressed = Boolean(nextPressed);
    el.setAttribute('aria-pressed', String(pressed));

    if (opts.announceToggle) {
      announce(`${resolveLabel(el)} ${pressed ? 'selected' : 'not selected'}`);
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

  if (
    isToggleButton() ||
    el.tagName !== 'BUTTON' ||
    el.hasAttribute('aria-disabled') ||
    opts.pressFeedback === true ||
    el.hasAttribute('data-m3-press-feedback') ||
    typeof opts.onChange === 'function' ||
    typeof opts.announceToggle === 'boolean'
  ) {
    ensureWired();
  }

  const instance = {
    el,
    get isToggle() {
      return isToggleButton();
    },
    isPressed,
    setPressed,
    destroy() {
      clearPressed();
      scope?.cleanup();
      scope = null;
      deleteInstance(el, COMPONENT_NAME);
    },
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
  if (root.nodeType === 1 && root.matches?.(SELECTOR)) {
    const inst = createIconButton(root);
    if (inst) instances.push(inst);
  }
  for (const el of root.querySelectorAll(SELECTOR)) {
    const inst = createIconButton(el);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initIconButton, SELECTOR);
