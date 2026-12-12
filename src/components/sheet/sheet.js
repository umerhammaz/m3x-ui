/**
 * M3X Sheet Component (Modal Bottom Sheet & Leading/Trailing Side Sheets)
 * Features velocity-preserving spring drag-to-dismiss via animateSpring(),
 * focus trapping via trapFocus(), LIFO escapeStack, and declarative triggers.
 */

import {
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  registerComponent,
  setInstance,
  trapFocus,
} from '../../core/m3x.js';
import { animateSpring } from '../../core/spring.js';

const COMPONENT_NAME = 'sheet';
const OPEN_TRIGGER_KEY = 'sheet-open-trigger';
const CLOSE_TRIGGER_KEY = 'sheet-close-trigger';

const INTERACTIVE_EXCLUDE = 'button, a, input, select, textarea, [contenteditable]';

/**
 * Enhances a `.m3-sheet` element with modal focus trapping, escape handling,
 * scrim dismissal, and spring-physics drag-to-dismiss.
 * @param {HTMLElement} el
 */
export function createSheet(el) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/sheet] createSheet requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const panel = el.querySelector('.m3-sheet__panel') || el;
  const scrim = el.querySelector('.m3-sheet__scrim');
  const dragArea = el.querySelector('.m3-sheet__drag-area');
  const header = el.querySelector('.m3-sheet__header');
  const body = el.querySelector('.m3-sheet__body');

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'dialog');
  }
  el.setAttribute('aria-modal', 'true');

  if (Object.hasOwn(HTMLElement.prototype, 'popover') && !el.hasAttribute('popover')) {
    el.setAttribute('popover', 'manual');
  }

  let isOpen = false;
  let activeSpring = null;
  let currentProgress = 1; // 0 = open, 1 = off-screen dismissed
  let focusTrap = null;
  let removeEscape = null;
  let invokerEl = null;

  function getPlacement() {
    if (el.classList.contains('m3-sheet--leading')) return 'leading';
    if (el.classList.contains('m3-sheet--side') || el.classList.contains('m3-sheet--trailing')) {
      return 'trailing';
    }
    return 'bottom';
  }

  function isRtl() {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      return window.getComputedStyle(el).direction === 'rtl';
    }
    return el.closest('[dir]')?.getAttribute('dir') === 'rtl';
  }

  function getAxisSign() {
    const placement = getPlacement();
    if (placement === 'bottom') return 1;
    const rtl = isRtl();
    if (placement === 'trailing') return rtl ? -1 : 1;
    return rtl ? 1 : -1;
  }

  function getExtentPx() {
    const placement = getPlacement();
    if (placement === 'bottom') {
      return Math.max(160, panel.offsetHeight || panel.getBoundingClientRect().height || 360);
    }
    return Math.max(160, panel.offsetWidth || panel.getBoundingClientRect().width || 360);
  }

  function applyProgress(progress) {
    currentProgress = progress;
    const placement = getPlacement();
    const extent = getExtentPx();
    const sign = getAxisSign();
    const px = progress * extent * sign;

    if (placement === 'bottom') {
      panel.style.transform = `translate3d(0, ${px.toFixed(2)}px, 0)`;
    } else {
      panel.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`;
    }

    if (scrim) {
      const opacity = Math.max(0, Math.min(1, 1 - progress));
      scrim.style.opacity = String(opacity);
    }
  }

  function cancelSpring() {
    if (activeSpring) {
      activeSpring.cancel();
      activeSpring = null;
    }
  }

  function finishClose() {
    isOpen = false;
    currentProgress = 1;
    el.classList.remove('m3-sheet--open');
    panel.style.transform = '';
    if (scrim) scrim.style.opacity = '';

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (typeof el.hidePopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore if already closed
      }
    }
    el.hidden = true;

    focusTrap?.release();
    focusTrap = null;
    invokerEl = null;

    el.dispatchEvent(new CustomEvent('m3x:sheet-close', { bubbles: true }));
  }

  function open(invoker = null) {
    if (isOpen) return;
    cancelSpring();
    isOpen = true;
    invokerEl =
      invoker ||
      (typeof document !== 'undefined' && document.activeElement !== document.body
        ? document.activeElement
        : null);

    el.hidden = false;
    el.classList.add('m3-sheet--open');

    if (typeof el.showPopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } catch {
        // Fallback to fixed overlay CSS
      }
    }

    applyProgress(1);

    focusTrap = trapFocus(panel, { returnFocusTo: invokerEl });
    focusTrap.activate();
    removeEscape = escapeStack.push(() => {
      close();
    });

    activeSpring = animateSpring({
      from: 1,
      to: 0,
      velocity: 0,
      preset: 'expressiveDefaultSpatial',
      onUpdate: applyProgress,
      onComplete: () => {
        activeSpring = null;
        panel.style.transform = '';
        if (scrim) scrim.style.opacity = '';
      },
    });

    el.dispatchEvent(new CustomEvent('m3x:sheet-open', { bubbles: true }));
  }

  function close(velocityNorm = 0) {
    if (!isOpen) return;
    cancelSpring();

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    activeSpring = animateSpring({
      from: currentProgress,
      to: 1,
      velocity: velocityNorm,
      preset: velocityNorm !== 0 ? 'expressiveDefaultSpatial' : 'fastEffects',
      onUpdate: applyProgress,
      onComplete: () => {
        activeSpring = null;
        finishClose();
      },
    });
  }

  // Scrim click dismisses
  if (scrim) {
    scope.on(scrim, 'click', () => close(0));
  }

  // Internal declarative close buttons
  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.('[data-m3-sheet-close]');
    if (closeBtn && el.contains(closeBtn)) {
      event.preventDefault();
      close(0);
    }
  });

  // Velocity-preserving pointer drag-to-dismiss
  let dragging = false;
  let activePointerId = null;
  let startCoord = 0;
  let extentPx = 360;
  let samples = [];

  function getCoord(event) {
    return getPlacement() === 'bottom' ? event.clientY : event.clientX;
  }

  function canInitiateDrag(event) {
    if (!isOpen || event.button > 0) return false;
    if (dragArea && dragArea.contains(event.target)) return true;
    if (header && header.contains(event.target) && !event.target.closest(INTERACTIVE_EXCLUDE)) {
      return true;
    }
    if (
      panel.contains(event.target) &&
      !event.target.closest(INTERACTIVE_EXCLUDE) &&
      getPlacement() === 'bottom' &&
      (!body || body.scrollTop <= 0)
    ) {
      return true;
    }
    return false;
  }

  scope.on(panel, 'pointerdown', (event) => {
    if (!canInitiateDrag(event)) return;
    cancelSpring();
    dragging = true;
    activePointerId = event.pointerId;
    startCoord = getCoord(event);
    extentPx = getExtentPx();
    samples = [{ coord: startCoord, t: performance.now() }];
    dragArea?.setAttribute('data-state', 'dragged');
    try {
      panel.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
  });

  scope.on(panel, 'pointermove', (event) => {
    if (!dragging || event.pointerId !== activePointerId) return;
    const coord = getCoord(event);
    const now = performance.now();
    const delta = (coord - startCoord) * getAxisSign();
    const rawProgress = delta / extentPx;

    const dampedProgress =
      rawProgress < 0
        ? getPlacement() === 'bottom'
          ? Math.max(-0.06, rawProgress * 0.25)
          : 0
        : Math.min(1.1, rawProgress);

    applyProgress(dampedProgress);

    samples.push({ coord, t: now });
    const cutoff = now - 100;
    while (samples.length > 2 && samples[0].t < cutoff) {
      samples.shift();
    }
  });

  function endDrag(event) {
    if (!dragging || event.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    dragArea?.removeAttribute('data-state');

    let velocityPxPerSec = 0;
    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dtSec = (last.t - first.t) / 1000;
      if (dtSec > 0.005) {
        velocityPxPerSec = ((last.coord - first.coord) * getAxisSign()) / dtSec;
      }
    }
    samples = [];

    const velocityNorm = velocityPxPerSec / extentPx;
    const projected = currentProgress + velocityNorm * 0.16;
    const shouldDismiss =
      velocityNorm > 1.1 || (velocityNorm >= -0.25 && (currentProgress > 0.35 || projected > 0.45));

    if (shouldDismiss) {
      close(Math.max(0, velocityNorm));
    } else {
      activeSpring = animateSpring({
        from: currentProgress,
        to: 0,
        velocity: velocityNorm,
        preset: 'expressiveDefaultSpatial',
        onUpdate: applyProgress,
        onComplete: () => {
          activeSpring = null;
          panel.style.transform = '';
          if (scrim) scrim.style.opacity = '';
        },
      });
    }
  }

  scope.on(panel, 'pointerup', endDrag);
  scope.on(panel, 'pointercancel', endDrag);

  scope.add(() => {
    cancelSpring();
    focusTrap?.release();
    removeEscape?.();
  });

  const api = {
    el,
    open,
    close: () => close(0),
    isOpen: () => isOpen,
    destroy: () => {
      if (isOpen) finishClose();
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function resolveSheet(selector, root) {
  if (!selector) return null;
  try {
    return root.querySelector(selector) || document.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Initializes all `.m3-sheet` elements and declarative open/close triggers.
 * @param {ParentNode} [root=document]
 */
export function initSheet(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const sheetEl of root.querySelectorAll('.m3-sheet')) {
    instances.push(createSheet(sheetEl));
  }

  for (const trigger of root.querySelectorAll('[data-m3-sheet-open]')) {
    if (getInstance(trigger, OPEN_TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(trigger, 'click', () => {
      const selector = trigger.getAttribute('data-m3-sheet-open');
      const sheetEl = resolveSheet(selector, root);
      if (!sheetEl) return;
      const inst = getInstance(sheetEl, COMPONENT_NAME) || createSheet(sheetEl);
      inst.open(trigger);
    });
    setInstance(trigger, OPEN_TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  for (const closeTrigger of root.querySelectorAll('[data-m3-sheet-close]')) {
    if (closeTrigger.closest('.m3-sheet')) continue;
    if (getInstance(closeTrigger, CLOSE_TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(closeTrigger, 'click', () => {
      const selector = closeTrigger.getAttribute('data-m3-sheet-close');
      const sheetEl = resolveSheet(selector, root);
      if (!sheetEl) return;
      const inst = getInstance(sheetEl, COMPONENT_NAME) || createSheet(sheetEl);
      inst.close();
    });
    setInstance(closeTrigger, CLOSE_TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initSheet);
