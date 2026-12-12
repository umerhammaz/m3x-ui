/**
 * M3X Banner Component
 * Full-width inline alert surface with optional dismiss and restore triggers.
 */

import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'banner';
const TRIGGER_KEY = 'banner-trigger';

/**
 * Enhances a `.m3-banner` element with dismiss and show methods.
 * @param {HTMLElement} el
 */
export function createBanner(el) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/banner] createBanner requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'region');
  }

  function dismiss() {
    if (el.hidden) return;
    el.hidden = true;
    el.dispatchEvent(new CustomEvent('m3x:banner-dismiss', { bubbles: true }));
    announce('Banner dismissed', 'polite');
  }

  function show() {
    if (!el.hidden) return;
    el.hidden = false;
    el.dispatchEvent(new CustomEvent('m3x:banner-show', { bubbles: true }));
    const message = el.querySelector('.m3-banner__message')?.textContent?.trim();
    if (message) announce(message, 'polite');
  }

  scope.on(el, 'click', (event) => {
    const dismissTrigger = event.target?.closest?.('[data-m3-banner-dismiss]');
    if (dismissTrigger && el.contains(dismissTrigger)) {
      dismiss();
    }
  });

  const api = {
    el,
    dismiss,
    show,
    isVisible: () => !el.hidden,
    destroy: () => {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

/**
 * Initializes all `.m3-banner` elements and `[data-m3-banner-show]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initBanner(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const el of root.querySelectorAll('.m3-banner')) {
    instances.push(createBanner(el));
  }

  for (const trigger of root.querySelectorAll('[data-m3-banner-show]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(trigger, 'click', () => {
      const selector = trigger.getAttribute('data-m3-banner-show');
      if (!selector) return;
      let target = null;
      try {
        target = root.querySelector(selector) || document.querySelector(selector);
      } catch {
        return;
      }
      if (!target) return;
      const inst = getInstance(target, COMPONENT_NAME) || createBanner(target);
      inst.show();
    });
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initBanner);
