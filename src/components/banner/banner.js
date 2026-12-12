/**
 * M3X Banner Component
 * Full-width inline alert surface with optional dismiss and restore triggers.
 */

import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'banner';
const TRIGGER_KEY = 'banner-trigger';
const ANIM_FALLBACK_MS = 380;

/**
 * Enhances a `.m3-banner` element with animated dismiss, show, and action events.
 * @param {HTMLElement} el
 */
export function createBanner(el) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/banner] createBanner requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const messageNode = el.querySelector('.m3-banner__message');
  const initialMessage = messageNode ? messageNode.textContent : '';
  let animSeq = 0;
  let animTimer = 0;
  let isVisibleState = !el.hidden;

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'region');
  }

  function clearAnimTimer() {
    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = 0;
    }
  }

  function resetAnimStyles() {
    el.removeAttribute('data-m3-banner-animating');
    el.style.blockSize = '';
  }

  function dismiss() {
    if (!isVisibleState && el.hidden) return;
    isVisibleState = false;
    clearAnimTimer();
    const seq = ++animSeq;

    el.dispatchEvent(new CustomEvent('m3x:banner-dismiss', { bubbles: true }));
    announce('Banner dismissed', 'polite');

    if (prefersReducedMotion() || typeof el.getBoundingClientRect !== 'function') {
      el.classList.remove('m3-banner--closing');
      resetAnimStyles();
      el.hidden = true;
      return;
    }

    const startHeight = el.getBoundingClientRect().height;
    el.setAttribute('data-m3-banner-animating', 'true');
    el.style.blockSize = `${startHeight}px`;
    void el.offsetHeight;
    el.classList.add('m3-banner--closing');
    el.style.blockSize = '0px';

    const finish = () => {
      if (seq !== animSeq) return;
      clearAnimTimer();
      el.hidden = true;
      el.classList.remove('m3-banner--closing');
      resetAnimStyles();
    };

    const anims = typeof el.getAnimations === 'function' ? el.getAnimations() : [];
    if (anims.length > 0) {
      Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => {
          animTimer = setTimeout(r, ANIM_FALLBACK_MS);
        }),
      ]).then(finish);
    } else {
      finish();
    }
  }

  function show() {
    if (isVisibleState && !el.hidden && !el.classList.contains('m3-banner--closing')) return;
    isVisibleState = true;
    clearAnimTimer();
    const seq = ++animSeq;

    if (messageNode && initialMessage && messageNode.textContent !== initialMessage) {
      messageNode.textContent = initialMessage;
    }

    el.hidden = false;
    el.dispatchEvent(new CustomEvent('m3x:banner-show', { bubbles: true }));
    const message = messageNode?.textContent?.trim();
    if (message) announce(message, 'polite');

    if (prefersReducedMotion() || typeof el.getBoundingClientRect !== 'function') {
      el.classList.remove('m3-banner--closing');
      resetAnimStyles();
      return;
    }

    el.classList.remove('m3-banner--closing');
    el.style.blockSize = '';
    el.setAttribute('data-m3-banner-animating', 'true');
    const targetHeight = el.scrollHeight;
    el.classList.add('m3-banner--closing');
    el.style.blockSize = '0px';
    void el.offsetHeight;

    el.classList.remove('m3-banner--closing');
    el.style.blockSize = `${targetHeight}px`;

    const finish = () => {
      if (seq !== animSeq) return;
      clearAnimTimer();
      resetAnimStyles();
    };

    const anims = typeof el.getAnimations === 'function' ? el.getAnimations() : [];
    if (anims.length > 0) {
      Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => {
          animTimer = setTimeout(r, ANIM_FALLBACK_MS);
        }),
      ]).then(finish);
    } else {
      finish();
    }
  }

  scope.on(el, 'click', (event) => {
    const dismissTrigger = event.target?.closest?.('[data-m3-banner-dismiss]');
    if (dismissTrigger && el.contains(dismissTrigger)) {
      dismiss();
      return;
    }

    const actionBtn = event.target?.closest?.('.m3-banner__action');
    if (actionBtn && el.contains(actionBtn)) {
      const label = actionBtn.textContent?.trim() || '';
      const feedback = actionBtn.getAttribute('data-m3-banner-feedback');
      el.dispatchEvent(
        new CustomEvent('m3x:banner-action', {
          bubbles: true,
          detail: { label, button: actionBtn },
        }),
      );
      if (feedback) {
        if (messageNode) messageNode.textContent = feedback;
        announce(feedback, 'polite');
      }
    }
  });

  scope.add(clearAnimTimer);

  const api = {
    el,
    dismiss,
    show,
    isVisible: () => isVisibleState && !el.hidden,
    destroy: () => {
      clearAnimTimer();
      resetAnimStyles();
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
      let targets = [];
      try {
        const scoped = root.querySelectorAll(selector);
        targets = scoped.length > 0 ? Array.from(scoped) : Array.from(document.querySelectorAll(selector));
      } catch {
        return;
      }
      for (const target of targets) {
        const inst = getInstance(target, COMPONENT_NAME) || createBanner(target);
        inst.show();
      }
    });
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initBanner);
