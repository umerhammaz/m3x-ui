/**
 * M3X Banner Component
 * Full-width inline alert surface with CSS Grid 1fr->0fr collapse,
 * accessible region labeling, focus restoration, and declarative show/open triggers.
 */

import {
  announce,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  linkCleanup,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  setInstance,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'banner';
const BANNER_SELECTOR = '.m3-banner';
const SHOW_SELECTOR = '[data-m3-banner-open], [data-m3-banner-show]';
const ANIM_FALLBACK_MS = 400;
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const isVisible = (node) => Boolean(node && !node.closest('[hidden], [inert]'));

function restoreFocus(el, lastInvoker, doc) {
  const focus = (node) => {
    try { node.focus({ preventScroll: true }); } catch { node.focus(); }
  };
  if (lastInvoker?.isConnected && isVisible(lastInvoker)) return focus(lastInvoker);
  if (doc) {
    const cands = Array.from(doc.querySelectorAll(FOCUSABLE)).filter((n) => !el.contains(n) && isVisible(n));
    if (cands.length) {
      const target = cands.find((n) => Boolean(el.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)) || cands[cands.length - 1];
      return focus(target);
    }
  }
  const parent = el.parentElement;
  if (typeof parent?.focus === 'function') {
    if (!parent.hasAttribute('tabindex')) {
      parent.setAttribute('tabindex', '-1');
      parent.addEventListener('blur', () => parent.removeAttribute('tabindex'), { once: true });
    }
    focus(parent);
  }
}

/**
 * Enhances a `.m3-banner` element with smooth dismiss, show, and action events.
 * @param {HTMLElement} el
 */
export function createBanner(el) {
  if (!el || el.nodeType !== 1) throw new TypeError('[m3x/banner] createBanner requires a DOM Element.');
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const messageNode = el.querySelector('.m3-banner__message');
  const titleNode = el.querySelector('.m3-banner__title');

  const ensureLabelledBy = () => {
    if (!titleNode.id) titleNode.id = uid('m3-banner-title');
    el.setAttribute('aria-labelledby', titleNode.id);
  };
  if (!el.hasAttribute('role')) {
    if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) el.setAttribute('role', 'region');
    else if (titleNode) { ensureLabelledBy(); el.setAttribute('role', 'region'); }
    else el.setAttribute('role', 'status');
  } else if (el.getAttribute('role') === 'region' && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) {
    if (titleNode) ensureLabelledBy();
    else el.setAttribute('aria-label', 'Banner notification');
  }

  let innerEl = Array.from(el.children).find((c) => c.classList?.contains('m3-banner__inner'));
  const createdInner = !innerEl;
  if (!innerEl && doc) {
    innerEl = doc.createElement('div');
    innerEl.className = 'm3-banner__inner';
    while (el.firstChild) innerEl.appendChild(el.firstChild);
    el.appendChild(innerEl);
  }

  let animSeq = 0;
  let visible = !el.hidden;
  let lastInvoker = null;

  async function dismiss() {
    if (!visible && el.hidden) return;
    visible = false;
    const seq = ++animSeq;
    const hadFocus = Boolean(doc && el.contains(doc.activeElement));
    emit(el, 'm3x:banner-dismiss');
    announce('Banner dismissed', 'polite');
    el.classList.remove('m3-banner--opening');
    el.classList.add('m3-banner--closing');
    if (hadFocus) restoreFocus(el, lastInvoker, doc);
    await waitForAnimations(el, ANIM_FALLBACK_MS);
    if (seq !== animSeq || visible) return;
    el.hidden = true;
    el.classList.remove('m3-banner--closing');
  }

  async function show(nextMessage, invoker = null) {
    if (invoker) lastInvoker = invoker;
    if (typeof nextMessage === 'string' && messageNode) messageNode.textContent = nextMessage;
    if (visible && !el.hidden && !el.classList.contains('m3-banner--closing')) return;
    visible = true;
    const seq = ++animSeq;
    el.classList.remove('m3-banner--closing');
    el.classList.add('m3-banner--opening');
    el.hidden = false;
    emit(el, 'm3x:banner-show');
    const spoken = messageNode?.textContent?.trim();
    if (spoken) announce(spoken, 'polite');
    await waitForAnimations(el, ANIM_FALLBACK_MS);
    if (seq !== animSeq || !visible) return;
    el.classList.remove('m3-banner--opening');
  }

  scope.on(el, 'click', (event) => {
    const dismissTrigger = event.target?.closest?.('[data-m3-banner-dismiss]');
    if (dismissTrigger && el.contains(dismissTrigger)) {
      if (!isDisabledElement(dismissTrigger)) dismiss();
      return;
    }
    const actionBtn = event.target?.closest?.('.m3-banner__action');
    if (!actionBtn || !el.contains(actionBtn) || isDisabledElement(actionBtn)) return;
    emit(el, 'm3x:banner-action', { label: actionBtn.textContent?.trim() || '', button: actionBtn });
    const feedback = actionBtn.getAttribute('data-m3-banner-feedback');
    if (feedback) {
      if (messageNode) messageNode.textContent = feedback;
      announce(feedback, 'polite');
    }
  });

  scope.add(() => {
    animSeq += 1;
    el.classList.remove('m3-banner--closing', 'm3-banner--opening');
    if (createdInner && innerEl?.parentNode === el) {
      while (innerEl.firstChild) el.insertBefore(innerEl.firstChild, innerEl);
      innerEl.remove();
    }
  });

  return setInstance(el, COMPONENT_NAME, {
    el,
    dismiss,
    show: (msg, invoker = null) => show(msg, invoker),
    isVisible: () => visible && !el.hidden,
    destroy: () => {
      runLinkedCleanups(el);
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  });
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
    const sel = trigger.getAttribute('data-m3-banner-open') || trigger.getAttribute('data-m3-banner-show');
    if (!sel) return [];
    try {
      const scoped = root?.querySelectorAll?.(sel);
      return Array.from(scoped?.length ? scoped : doc?.querySelectorAll?.(sel) || []);
    } catch {
      return [];
    }
  };
  for (const t of resolveTargets()) linkCleanup(t, teardown);
  scope.on(trigger, 'click', () => {
    for (const t of resolveTargets()) {
      const inst = getInstance(t, COMPONENT_NAME) || createBanner(t);
      linkCleanup(t, teardown);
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
  const instances = queryElements(root, BANNER_SELECTOR).map((el) => createBanner(el));
  for (const trigger of queryElements(root, SHOW_SELECTOR)) bindShowTrigger(trigger, root);
  return instances;
}

registerComponent(COMPONENT_NAME, initBanner, `${BANNER_SELECTOR}, ${SHOW_SELECTOR}`);
