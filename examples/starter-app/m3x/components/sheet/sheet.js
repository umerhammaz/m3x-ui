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
const SHEET_SPRING_OPEN = Object.freeze({ stiffness: 560, damping: 0.92 });
const SHEET_SPRING_CLOSE_DRAG = Object.freeze({ stiffness: 640, damping: 0.94 });
const SHEET_OPEN_SETTLE_MAX_MS = 420;
const SHEET_CLOSE_SETTLE_MAX_MS = 300;

let scrollLockCount = 0;
let savedDocOverflow = '';
let savedDocPaddingInlineEnd = '';

function acquireDocumentScrollLock(doc) {
  const docEl = doc?.documentElement;
  if (!docEl) return;
  if (scrollLockCount === 0) {
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const sbWidth = win ? Math.max(0, win.innerWidth - docEl.clientWidth) : 0;
    savedDocOverflow = docEl.style.overflow;
    savedDocPaddingInlineEnd = docEl.style.paddingInlineEnd;

    if (sbWidth > 0 && win && typeof win.getComputedStyle === 'function') {
      const computed = win.getComputedStyle(docEl);
      const gutter = computed.scrollbarGutter || '';
      if (!gutter.includes('stable')) {
        const basePad = Number.parseFloat(computed.paddingInlineEnd) || 0;
        docEl.style.paddingInlineEnd = `${basePad + sbWidth}px`;
      }
    }
    docEl.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
}

function releaseDocumentScrollLock(doc) {
  if (scrollLockCount <= 0) return;
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    const docEl = doc?.documentElement;
    if (!docEl) return;
    docEl.style.overflow = savedDocOverflow;
    docEl.style.paddingInlineEnd = savedDocPaddingInlineEnd;
  }
}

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

  if (
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover') &&
    !el.hasAttribute('popover')
  ) {
    el.setAttribute('popover', 'manual');
  }

  let state = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'
  let activeSpring = null;
  let settleTimer = 0;
  let hasScrollLock = false;
  let currentProgress = 1; // 0 = open, 1 = off-screen dismissed
  let focusTrap = null;
  let removeEscape = null;
  let invokerEl = null;

  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);

  function lockScroll() {
    if (hasScrollLock || !doc) return;
    hasScrollLock = true;
    acquireDocumentScrollLock(doc);
  }

  function unlockScroll() {
    if (!hasScrollLock || !doc) return;
    hasScrollLock = false;
    releaseDocumentScrollLock(doc);
  }

  function clearSettleTimer() {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  }

  function getSpringPrecision() {
    return Math.max(0.002, 0.75 / getExtentPx());
  }

  function settleOpenState() {
    clearSettleTimer();
    activeSpring = null;
    state = 'open';
    currentProgress = 0;
    setAnimating(false);
    panel.style.transform = '';
    if (scrim) scrim.style.opacity = '';
  }

  function setAnimating(flag) {
    if (flag) {
      el.setAttribute('data-animating', 'true');
    } else {
      el.removeAttribute('data-animating');
    }
  }

  function setDragging(flag) {
    if (flag) {
      el.setAttribute('data-dragging', 'true');
      dragArea?.setAttribute('data-state', 'dragged');
    } else {
      el.removeAttribute('data-dragging');
      dragArea?.removeAttribute('data-state');
    }
  }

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
    clearSettleTimer();
    if (activeSpring) {
      activeSpring.cancel();
      activeSpring = null;
    }
    setAnimating(false);
  }

  function finishClose() {
    clearSettleTimer();
    state = 'closed';
    currentProgress = 1;
    setAnimating(false);
    setDragging(false);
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
    unlockScroll();

    focusTrap?.release();
    focusTrap = null;
    invokerEl = null;

    el.dispatchEvent(new CustomEvent('m3x:sheet-close', { bubbles: true }));
  }

  function open(invoker = null) {
    if (state === 'open' || state === 'opening') return;
    const resumingFromClose = state === 'closing';
    cancelSpring();
    state = 'opening';

    if (!resumingFromClose) {
      invokerEl =
        invoker ||
        (typeof document !== 'undefined' && document.activeElement !== document.body
          ? document.activeElement
          : null);

      lockScroll();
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
      focusTrap = trapFocus(panel, { returnFocusTo: invokerEl, preventScroll: true });
      focusTrap.activate();
    }

    if (!removeEscape) {
      removeEscape = escapeStack.push((event) => {
        event?.preventDefault?.();
        close(0);
      });
    }

    setAnimating(true);
    activeSpring = animateSpring({
      from: currentProgress,
      to: 0,
      velocity: 0,
      stiffness: SHEET_SPRING_OPEN.stiffness,
      damping: SHEET_SPRING_OPEN.damping,
      precision: getSpringPrecision(),
      onUpdate: applyProgress,
      onComplete: settleOpenState,
    });
    if (state === 'opening') {
      settleTimer = setTimeout(() => {
        if (state !== 'opening') return;
        cancelSpring();
        settleOpenState();
      }, SHEET_OPEN_SETTLE_MAX_MS);
    }

    if (!resumingFromClose) {
      el.dispatchEvent(new CustomEvent('m3x:sheet-open', { bubbles: true }));
    }
  }

  function close(velocityNorm = 0) {
    if (state === 'closed' || state === 'closing') return;
    cancelSpring();
    state = 'closing';
    setDragging(false);

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    setAnimating(true);
    const closeSpringCfg =
      velocityNorm !== 0
        ? {
            stiffness: SHEET_SPRING_CLOSE_DRAG.stiffness,
            damping: SHEET_SPRING_CLOSE_DRAG.damping,
          }
        : { preset: 'fastEffects' };
    activeSpring = animateSpring({
      from: currentProgress,
      to: 1,
      velocity: velocityNorm,
      ...closeSpringCfg,
      precision: getSpringPrecision(),
      onUpdate: applyProgress,
      onComplete: () => {
        clearSettleTimer();
        activeSpring = null;
        finishClose();
      },
    });
    if (state === 'closing') {
      settleTimer = setTimeout(() => {
        if (state !== 'closing') return;
        cancelSpring();
        finishClose();
      }, SHEET_CLOSE_SETTLE_MAX_MS);
    }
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

  // Velocity-preserving pointer drag-to-dismiss with directional deadzone lock
  const DRAG_THRESHOLD_PX = 6;
  let dragging = false;
  let pendingDrag = false;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let startCoord = 0;
  let extentPx = 360;
  let samples = [];

  function getCoord(event) {
    return getPlacement() === 'bottom' ? event.clientY : event.clientX;
  }

  function isSheetActive() {
    return state === 'open' || state === 'opening';
  }

  function startActiveDrag(event) {
    cancelSpring();
    pendingDrag = false;
    dragging = true;
    startCoord = getCoord(event);
    extentPx = getExtentPx();
    samples = [{ coord: startCoord, t: performance.now() }];
    setDragging(true);
    try {
      panel.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
  }

  scope.on(panel, 'pointerdown', (event) => {
    if (!isSheetActive() || event.button > 0) return;
    if (event.target.closest(INTERACTIVE_EXCLUDE)) return;

    const onHandle = Boolean(dragArea && dragArea.contains(event.target));
    const onHeader = Boolean(header && header.contains(event.target));
    const onBody = Boolean(panel.contains(event.target));
    if (!onHandle && !onHeader && !onBody) return;

    activePointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;

    if (onHandle) {
      startActiveDrag(event);
    } else {
      pendingDrag = true;
    }
  });

  scope.on(panel, 'pointermove', (event) => {
    if (event.pointerId !== activePointerId) return;

    if (pendingDrag && !dragging) {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const placement = getPlacement();

      if (placement === 'bottom') {
        if (Math.abs(dy) < DRAG_THRESHOLD_PX && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
        const canPullDown = dy > 0 && Math.abs(dy) > Math.abs(dx) && (!body || body.scrollTop <= 0);
        if (canPullDown) {
          startActiveDrag(event);
        } else {
          pendingDrag = false;
          activePointerId = null;
          return;
        }
      } else {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
        const dismissDelta = dx * getAxisSign();
        if (dismissDelta > 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          startActiveDrag(event);
        } else {
          pendingDrag = false;
          activePointerId = null;
          return;
        }
      }
    }

    if (!dragging) return;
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
    if (event.pointerId !== activePointerId) return;
    pendingDrag = false;
    activePointerId = null;
    if (!dragging) return;
    dragging = false;
    setDragging(false);

    try {
      if (panel.hasPointerCapture?.(event.pointerId)) {
        panel.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }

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
      setAnimating(true);
      state = 'opening';
      activeSpring = animateSpring({
        from: currentProgress,
        to: 0,
        velocity: velocityNorm,
        stiffness: SHEET_SPRING_OPEN.stiffness,
        damping: SHEET_SPRING_OPEN.damping,
        precision: getSpringPrecision(),
        onUpdate: applyProgress,
        onComplete: settleOpenState,
      });
      if (state === 'opening') {
        settleTimer = setTimeout(() => {
          if (state !== 'opening') return;
          cancelSpring();
          settleOpenState();
        }, SHEET_OPEN_SETTLE_MAX_MS);
      }
    }
  }

  scope.on(panel, 'pointerup', endDrag);
  scope.on(panel, 'pointercancel', endDrag);

  scope.add(() => {
    cancelSpring();
    setDragging(false);
    unlockScroll();
    focusTrap?.release();
    removeEscape?.();
  });

  const api = {
    el,
    open,
    close: () => close(0),
    isOpen: () => state === 'open' || state === 'opening',
    destroy: () => {
      if (state !== 'closed') finishClose();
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
