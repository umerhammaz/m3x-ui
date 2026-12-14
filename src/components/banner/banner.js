/**
 * M3X Banner Component
 * Full-width inline alert surface with CSS Grid 1fr->0fr collapse,
 * accessible region labeling, dynamic message preservation, focus restoration,
 * and declarative [data-m3-banner-show] / [data-m3-banner-open] triggers.
 */

import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'banner';
const BANNER_SELECTOR = '.m3-banner';
const SHOW_SELECTOR = '[data-m3-banner-open], [data-m3-banner-show]';
const SELECTOR = `${BANNER_SELECTOR}, ${SHOW_SELECTOR}`;
const ANIM_FALLBACK_MS = 400;
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const bannerTriggerCleanups = new WeakMap();

function linkBannerTrigger(bannerEl, fn) {
  if (!bannerEl) return;
  let set = bannerTriggerCleanups.get(bannerEl);
  if (!set) {
    set = new Set();
    bannerTriggerCleanups.set(bannerEl, set);
  }
  set.add(fn);
}

function isElementVisible(node) {
  return Boolean(node && !node.closest('[hidden]') && !node.closest('[inert]'));
}

function restoreFocusAfterDismiss(el, lastInvoker, doc) {
  if (lastInvoker && lastInvoker.isConnected && isElementVisible(lastInvoker)) {
    try {
      lastInvoker.focus({ preventScroll: true });
      return;
    } catch {
      lastInvoker.focus();
      return;
    }
  }

  if (doc) {
    const candidates = Array.from(doc.querySelectorAll(FOCUSABLE)).filter(
      (node) => !el.contains(node) && isElementVisible(node),
    );
    if (candidates.length > 0) {
      const after = candidates.find(
        (node) => Boolean(el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING),
      );
      const target = after || candidates[candidates.length - 1];
      try {
        target.focus({ preventScroll: true });
        return;
      } catch {
        target.focus();
        return;
      }
    }
  }

  const parent = el.parentElement;
  if (parent && typeof parent.focus === 'function') {
    if (!parent.hasAttribute('tabindex')) {
      parent.setAttribute('tabindex', '-1');
      parent.addEventListener('blur', () => parent.removeAttribute('tabindex'), { once: true });
    }
    parent.focus({ preventScroll: true });
  }
}

/**
 * Enhances a `.m3-banner` element with smooth dismiss, show, and action events.
 * @param {HTMLElement} el
 */
export function createBanner(el) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/banner] createBanner requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const messageNode = el.querySelector('.m3-banner__message');
  const titleNode = el.querySelector('.m3-banner__title');

  // Ensure accessible name whenever role="region" is present or assigned
  if (!el.hasAttribute('role')) {
    if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) {
      el.setAttribute('role', 'region');
    } else if (titleNode) {
      if (!titleNode.id) titleNode.id = uid('m3-banner-title');
      el.setAttribute('aria-labelledby', titleNode.id);
      el.setAttribute('role', 'region');
    } else {
      el.setAttribute('role', 'status');
    }
  } else if (
    el.getAttribute('role') === 'region' &&
    !el.hasAttribute('aria-label') &&
    !el.hasAttribute('aria-labelledby')
  ) {
    if (titleNode) {
      if (!titleNode.id) titleNode.id = uid('m3-banner-title');
      el.setAttribute('aria-labelledby', titleNode.id);
    } else {
      el.setAttribute('aria-label', 'Banner notification');
    }
  }

  // Wrap flat children in .m3-banner__inner for zero-reflow CSS Grid 1fr->0fr collapse
  let innerEl = Array.from(el.children).find((child) => child.classList?.contains('m3-banner__inner'));
  const createdInner = !innerEl;
  if (!innerEl && doc) {
    innerEl = doc.createElement('div');
    innerEl.className = 'm3-banner__inner';
    while (el.firstChild) {
      innerEl.appendChild(el.firstChild);
    }
    el.appendChild(innerEl);
  }

  let animSeq = 0;
  let isVisibleState = !el.hidden;
  let lastInvoker = null;

  async function dismiss() {
    if (!isVisibleState && el.hidden) return;
    isVisibleState = false;
    const seq = ++animSeq;

    const hadFocus = Boolean(doc && el.contains(doc.activeElement));

    el.dispatchEvent(new CustomEvent('m3x:banner-dismiss', { bubbles: true }));
    announce('Banner dismissed', 'polite');

    el.classList.remove('m3-banner--opening');
    el.classList.add('m3-banner--closing');
    if (hadFocus) {
      restoreFocusAfterDismiss(el, lastInvoker, doc);
    }

    await waitForAnimations(el, ANIM_FALLBACK_MS);
    if (seq !== animSeq || isVisibleState) return;
    el.hidden = true;
    el.classList.remove('m3-banner--closing');
  }

  async function show(nextMessage, invoker = null) {
    if (invoker) lastInvoker = invoker;

    if (typeof nextMessage === 'string' && messageNode) {
      messageNode.textContent = nextMessage;
    }

    if (isVisibleState && !el.hidden && !el.classList.contains('m3-banner--closing')) return;
    isVisibleState = true;
    const seq = ++animSeq;

    el.classList.remove('m3-banner--closing');
    el.classList.add('m3-banner--opening');
    el.hidden = false;
    el.dispatchEvent(new CustomEvent('m3x:banner-show', { bubbles: true }));

    const spoken = messageNode?.textContent?.trim();
    if (spoken) announce(spoken, 'polite');

    await waitForAnimations(el, ANIM_FALLBACK_MS);
    if (seq !== animSeq || !isVisibleState) return;
    el.classList.remove('m3-banner--opening');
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

  scope.add(() => {
    animSeq += 1;
    el.classList.remove('m3-banner--closing', 'm3-banner--opening');
    if (createdInner && innerEl && innerEl.parentNode === el) {
      while (innerEl.firstChild) {
        el.insertBefore(innerEl.firstChild, innerEl);
      }
      innerEl.remove();
    }
  });

  const api = {
    el,
    dismiss,
    show: (msg, invoker = null) => show(msg, invoker),
    isVisible: () => isVisibleState && !el.hidden,
    destroy: () => {
      const linked = bannerTriggerCleanups.get(el);
      if (linked) {
        for (const fn of [...linked]) fn();
        linked.clear();
      }
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function bindShowTrigger(trigger, root) {
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };

  const resolveTargets = () => {
    const selector =
      trigger.getAttribute('data-m3-banner-open') ||
      trigger.getAttribute('data-m3-banner-show');
    if (!selector) return [];
    try {
      const scoped = root?.querySelectorAll?.(selector);
      return scoped && scoped.length > 0
        ? Array.from(scoped)
        : Array.from(doc?.querySelectorAll?.(selector) || []);
    } catch {
      return [];
    }
  };

  for (const preTarget of resolveTargets()) {
    linkBannerTrigger(preTarget, teardown);
  }

  scope.on(trigger, 'click', () => {
    for (const target of resolveTargets()) {
      const inst = getInstance(target, COMPONENT_NAME) || createBanner(target);
      linkBannerTrigger(target, teardown);
      inst.show(undefined, trigger);
    }
  });

  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-banner` elements and `[data-m3-banner-open]` / `[data-m3-banner-show]` triggers.
 * @param {ParentNode} [root=document]
 */
export function initBanner(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1) {
    if (root.matches(BANNER_SELECTOR)) instances.push(createBanner(root));
    if (root.matches(SHOW_SELECTOR)) bindShowTrigger(root, root.ownerDocument || document);
  }

  for (const el of root.querySelectorAll(BANNER_SELECTOR)) {
    instances.push(createBanner(el));
  }
  for (const trigger of root.querySelectorAll(SHOW_SELECTOR)) {
    bindShowTrigger(trigger, root);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initBanner, SELECTOR);
