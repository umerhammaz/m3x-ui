/**
 * M3X Sheet Component (Modal & Standard Bottom Sheets + Leading/Trailing Side Sheets)
 * Zero-layout-thrash cached-metric rAF spring drag-to-dismiss, modal inert management,
 * focus trapping via trapFocus(), LIFO escapeStack, scroll locking, and declarative triggers.
 */

import {
  acquireScrollLock,
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  isRtl,
  registerComponent,
  setInstance,
  trapFocus,
} from '../../core/m3x.js';
import { animateSpring } from '../../core/spring.js';

const COMPONENT_NAME = 'sheet';
const SHEET_SELECTOR = '.m3-sheet';
const OPEN_SELECTOR = '[data-m3-sheet-open]';
const CLOSE_SELECTOR = '[data-m3-sheet-close]';
const SELECTOR = `${SHEET_SELECTOR}, ${OPEN_SELECTOR}, ${CLOSE_SELECTOR}`;

const INTERACTIVE_EXCLUDE = 'button, a, input, select, textarea, [contenteditable]';
const SHEET_SPRING_OPEN = Object.freeze({ stiffness: 560, damping: 0.92 });
const SHEET_SPRING_CLOSE_DRAG = Object.freeze({ stiffness: 640, damping: 0.94 });
const SHEET_OPEN_SETTLE_MAX_MS = 420;
const SHEET_CLOSE_SETTLE_MAX_MS = 300;
const DRAG_THRESHOLD_PX = 6;

const sheetTriggerCleanups = new WeakMap();

function linkTriggerCleanup(sheetEl, fn) {
  if (!sheetEl) return;
  let set = sheetTriggerCleanups.get(sheetEl);
  if (!set) {
    set = new Set();
    sheetTriggerCleanups.set(sheetEl, set);
  }
  set.add(fn);
}

/**
 * Enhances a `.m3-sheet` element with modal/standard behavior, focus trapping,
 * background inertness, escape handling, scrim dismissal, and spring drag-to-dismiss.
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
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);

  const isStandard =
    el.classList.contains('m3-sheet--standard') || el.getAttribute('data-modal') === 'false';
  const isModal = !isStandard;

  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'dialog');
  }
  if (isModal) {
    el.setAttribute('aria-modal', 'true');
  } else {
    el.removeAttribute('aria-modal');
  }

  const addedPopover =
    isModal &&
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover') &&
    !el.hasAttribute('popover');
  if (addedPopover) {
    el.setAttribute('popover', 'manual');
  }

  let state = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'
  let activeSpring = null;
  let settleTimer = 0;
  let releaseLock = null;
  let currentProgress = 1;
  let focusTrap = null;
  let removeEscape = null;
  let invokerEl = null;
  const markedInert = [];

  // Cached layout metrics (refreshed ONLY on open, ResizeObserver, pointerdown — zero per-frame reads)
  let cachedPlacement = 'bottom';
  let cachedAxisSign = 1;
  let cachedExtentPx = 360;

  function getPlacement() {
    if (el.classList.contains('m3-sheet--leading')) return 'leading';
    if (el.classList.contains('m3-sheet--side') || el.classList.contains('m3-sheet--trailing')) {
      return 'trailing';
    }
    return 'bottom';
  }

  function refreshCachedMetrics() {
    cachedPlacement = getPlacement();
    if (cachedPlacement === 'bottom') {
      cachedAxisSign = 1;
      cachedExtentPx = Math.max(160, panel.offsetHeight || panel.getBoundingClientRect().height || 360);
    } else {
      const rtl = isRtl(el);
      cachedAxisSign = cachedPlacement === 'trailing' ? (rtl ? -1 : 1) : rtl ? 1 : -1;
      cachedExtentPx = Math.max(160, panel.offsetWidth || panel.getBoundingClientRect().width || 360);
    }
  }

  function syncBodyScrollState() {
    if (!body) return;
    body.dataset.atTop = body.scrollTop <= 0 ? 'true' : 'false';
  }

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (state !== 'closed') {
        refreshCachedMetrics();
      }
    });
    ro.observe(panel);
    scope.add(() => ro.disconnect());
  }

  function lockScroll() {
    if (!isModal || releaseLock || !doc) return;
    releaseLock = acquireScrollLock(doc);
  }

  function unlockScroll() {
    releaseLock?.();
    releaseLock = null;
  }

  function applyBackgroundInert() {
    if (!isModal || !doc?.body || markedInert.length > 0) return;
    let cur = el;
    while (cur && cur.parentElement) {
      const parent = cur.parentElement;
      for (const sib of parent.children) {
        if (sib === cur || sib.nodeType !== 1) continue;
        if (sib.nodeName === 'SCRIPT' || sib.nodeName === 'STYLE') continue;
        if (!sib.hasAttribute('inert')) {
          sib.inert = true;
          markedInert.push(sib);
        }
      }
      if (parent === doc.body) break;
      cur = parent;
    }
  }

  function restoreBackgroundInert() {
    while (markedInert.length > 0) {
      const node = markedInert.pop();
      node.inert = false;
      node.removeAttribute('inert');
    }
  }

  function clearSettleTimer() {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  }

  function getSpringPrecision() {
    return Math.max(0.002, 0.75 / cachedExtentPx);
  }

  function isStandardMotion() {
    const scoped = el.closest?.('[data-m3-motion]');
    if (scoped) return scoped.getAttribute('data-m3-motion') === 'standard';
    return doc?.documentElement?.getAttribute?.('data-m3-motion') === 'standard';
  }

  function getOpenSpringCfg() {
    return isStandardMotion()
      ? { preset: 'standardDefaultSpatial' }
      : { stiffness: SHEET_SPRING_OPEN.stiffness, damping: SHEET_SPRING_OPEN.damping };
  }

  function setAnimating(flag) {
    if (flag) el.setAttribute('data-animating', 'true');
    else el.removeAttribute('data-animating');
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

  function settleOpenState() {
    clearSettleTimer();
    activeSpring = null;
    state = 'open';
    currentProgress = 0;
    setAnimating(false);
    panel.style.transform = '';
    if (scrim) scrim.style.opacity = '';
  }

  // Zero DOM/layout reads allowed here! Uses cachedPlacement, cachedExtentPx, cachedAxisSign only.
  function applyProgress(progress) {
    currentProgress = progress;
    const px = progress * cachedExtentPx * cachedAxisSign;
    panel.style.transform =
      cachedPlacement === 'bottom'
        ? `translate3d(0, ${px.toFixed(2)}px, 0)`
        : `translate3d(${px.toFixed(2)}px, 0, 0)`;

    if (scrim && isModal) {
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

  function hideTopLayer() {
    if (typeof el.hidePopover === 'function' && el.hasAttribute('popover')) {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore if already closed
      }
    }
  }

  function resetClosedVisuals() {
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
    hideTopLayer();
    el.hidden = true;
    restoreBackgroundInert();
    unlockScroll();
    focusTrap?.release();
    focusTrap = null;
  }

  function finishClose() {
    const returnTarget = invokerEl;
    invokerEl = null;
    resetClosedVisuals();

    if (returnTarget && returnTarget.isConnected && typeof returnTarget.focus === 'function') {
      try {
        returnTarget.focus({ preventScroll: true });
      } catch {
        returnTarget.focus();
      }
    }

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
        (doc && doc.activeElement !== doc.body ? doc.activeElement : null);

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

      refreshCachedMetrics();
      syncBodyScrollState();
      applyProgress(1);

      if (isModal) {
        applyBackgroundInert();
        focusTrap = trapFocus(panel, { restoreFocus: false, preventScroll: true });
        focusTrap.activate();
      }
    } else {
      refreshCachedMetrics();
    }

    if (!removeEscape) {
      removeEscape = escapeStack.push((event) => {
        if (isStandard && doc && !el.contains(doc.activeElement)) return;
        event?.preventDefault?.();
        close(0);
      });
    }

    setAnimating(true);
    activeSpring = animateSpring({
      from: currentProgress,
      to: 0,
      velocity: 0,
      ...getOpenSpringCfg(),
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
        ? isStandardMotion()
          ? { preset: 'standardFastSpatial' }
          : {
              stiffness: SHEET_SPRING_CLOSE_DRAG.stiffness,
              damping: SHEET_SPRING_CLOSE_DRAG.damping,
            }
        : { preset: 'defaultEffects' };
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

  if (scrim) {
    scope.on(scrim, 'click', () => {
      if (isModal) close(0);
    });
  }

  scope.on(el, 'click', (event) => {
    const closeBtn = event.target?.closest?.('[data-m3-sheet-close]');
    if (closeBtn && el.contains(closeBtn)) {
      event.preventDefault();
      close(0);
    }
  });

  if (body) {
    scope.on(body, 'scroll', syncBodyScrollState, { passive: true });
  }

  // rAF-coalesced pointer drag-to-dismiss (zero layout thrash inside move frames)
  let dragging = false;
  let pendingDrag = false;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let startCoord = 0;
  let pendingMoveCoord = null;
  let moveRafId = 0;
  let dragScope = null;
  let samples = [];

  function getCoord(event) {
    return cachedPlacement === 'bottom' ? event.clientY : event.clientX;
  }

  function cancelMoveRaf() {
    if (moveRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(moveRafId);
    }
    moveRafId = 0;
    pendingMoveCoord = null;
  }

  function applyDragCoord(coord) {
    const delta = (coord - startCoord) * cachedAxisSign;
    const rawProgress = delta / cachedExtentPx;
    const dampedProgress =
      rawProgress < 0
        ? cachedPlacement === 'bottom'
          ? Math.max(-0.06, rawProgress * 0.25)
          : 0
        : Math.min(1.1, rawProgress);
    applyProgress(dampedProgress);
  }

  function flushMoveRaf() {
    moveRafId = 0;
    if (!dragging || pendingMoveCoord === null) return;
    const coord = pendingMoveCoord;
    pendingMoveCoord = null;
    applyDragCoord(coord);
  }

  function isSheetActive() {
    return state === 'open' || state === 'opening';
  }

  function startActiveDrag(event) {
    cancelSpring();
    pendingDrag = false;
    dragging = true;
    startCoord = getCoord(event);
    samples = [{ coord: startCoord, t: performance.now() }];
    setDragging(true);
    try {
      panel.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
  }

  function handlePointerMove(event) {
    if (event.pointerId !== activePointerId) return;

    if (pendingDrag && !dragging) {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;

      if (cachedPlacement === 'bottom') {
        if (Math.abs(dy) < DRAG_THRESHOLD_PX && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
        const canPullDown = dy > 0 && Math.abs(dy) > Math.abs(dx) && (!body || body.scrollTop <= 0);
        if (canPullDown) {
          startActiveDrag(event);
        } else {
          pendingDrag = false;
          activePointerId = null;
          dragScope?.cleanup();
          dragScope = null;
          return;
        }
      } else {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
        const dismissDelta = dx * cachedAxisSign;
        if (dismissDelta > 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          startActiveDrag(event);
        } else {
          pendingDrag = false;
          activePointerId = null;
          dragScope?.cleanup();
          dragScope = null;
          return;
        }
      }
    }

    if (!dragging) return;
    const coord = getCoord(event);
    const now = performance.now();

    samples.push({ coord, t: now });
    const cutoff = now - 100;
    while (samples.length > 2 && samples[0].t < cutoff) {
      samples.shift();
    }

    pendingMoveCoord = coord;
    if (typeof requestAnimationFrame === 'function') {
      if (!moveRafId) moveRafId = requestAnimationFrame(flushMoveRaf);
    } else {
      flushMoveRaf();
    }
  }

  function endDrag(event) {
    if (event?.pointerId != null && activePointerId !== null && event.pointerId !== activePointerId) {
      return;
    }
    const releasedId = activePointerId;
    pendingDrag = false;
    activePointerId = null;
    dragScope?.cleanup();
    dragScope = null;

    if (!dragging) {
      cancelMoveRaf();
      return;
    }
    if (pendingMoveCoord !== null) {
      const finalCoord = pendingMoveCoord;
      cancelMoveRaf();
      applyDragCoord(finalCoord);
    } else {
      cancelMoveRaf();
    }

    dragging = false;
    setDragging(false);

    try {
      if (releasedId !== null && panel.hasPointerCapture?.(releasedId)) {
        panel.releasePointerCapture(releasedId);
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
        velocityPxPerSec = ((last.coord - first.coord) * cachedAxisSign) / dtSec;
      }
    }
    samples = [];

    const velocityNorm = velocityPxPerSec / cachedExtentPx;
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
        ...getOpenSpringCfg(),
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

  scope.on(panel, 'pointerdown', (event) => {
    if (!isSheetActive() || event.button > 0) return;
    if (event.target.closest(INTERACTIVE_EXCLUDE)) return;

    const onHandle = Boolean(dragArea && dragArea.contains(event.target));
    const onHeader = Boolean(header && header.contains(event.target));
    const onBody = Boolean(panel.contains(event.target));
    if (!onHandle && !onHeader && !onBody) return;

    refreshCachedMetrics();
    activePointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;

    if (onHandle) {
      startActiveDrag(event);
    } else {
      pendingDrag = true;
    }

    dragScope?.cleanup();
    dragScope = createScope();
    const targetWin = win || doc;
    dragScope.on(targetWin, 'pointermove', handlePointerMove, { passive: true });
    dragScope.on(targetWin, 'pointerup', endDrag);
    dragScope.on(targetWin, 'pointercancel', endDrag);
  });

  scope.add(() => {
    cancelMoveRaf();
    dragScope?.cleanup();
    dragScope = null;
    cancelSpring();
    resetClosedVisuals();
    invokerEl = null;
    if (addedPopover) {
      el.removeAttribute('popover');
    }
    if (body) {
      delete body.dataset.atTop;
    }
  });

  const api = {
    el,
    open,
    close: () => close(0),
    isOpen: () => state === 'open' || state === 'opening',
    destroy: () => {
      const linked = sheetTriggerCleanups.get(el);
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

function resolveSheet(selector, root) {
  if (!selector) return null;
  try {
    return root?.querySelector?.(selector) || document.querySelector(selector);
  } catch {
    return null;
  }
}

function bindOpenTrigger(trigger, root) {
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(trigger, COMPONENT_NAME);
  };
  const preTarget = resolveSheet(trigger.getAttribute('data-m3-sheet-open'), root);
  if (preTarget) linkTriggerCleanup(preTarget, teardown);

  scope.on(trigger, 'click', () => {
    const selector = trigger.getAttribute('data-m3-sheet-open');
    const sheetEl = resolveSheet(selector, root);
    if (!sheetEl) return;
    const inst = getInstance(sheetEl, COMPONENT_NAME) || createSheet(sheetEl);
    linkTriggerCleanup(sheetEl, teardown);
    inst.open(trigger);
  });

  setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
}

function bindCloseTrigger(closeTrigger, root) {
  if (closeTrigger.closest('.m3-sheet')) return;
  if (getInstance(closeTrigger, COMPONENT_NAME)) return;
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(closeTrigger, COMPONENT_NAME);
  };
  const preTarget = resolveSheet(closeTrigger.getAttribute('data-m3-sheet-close'), root);
  if (preTarget) linkTriggerCleanup(preTarget, teardown);

  scope.on(closeTrigger, 'click', () => {
    const selector = closeTrigger.getAttribute('data-m3-sheet-close');
    const sheetEl = resolveSheet(selector, root);
    if (!sheetEl) return;
    const inst = getInstance(sheetEl, COMPONENT_NAME) || createSheet(sheetEl);
    linkTriggerCleanup(sheetEl, teardown);
    inst.close();
  });

  setInstance(closeTrigger, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all `.m3-sheet` elements and declarative open/close triggers.
 * @param {ParentNode} [root=document]
 */
export function initSheet(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  if (root.nodeType === 1) {
    if (root.matches(SHEET_SELECTOR)) instances.push(createSheet(root));
    if (root.matches(OPEN_SELECTOR)) bindOpenTrigger(root, root.ownerDocument || document);
    if (root.matches(CLOSE_SELECTOR)) bindCloseTrigger(root, root.ownerDocument || document);
  }

  for (const sheetEl of root.querySelectorAll(SHEET_SELECTOR)) {
    instances.push(createSheet(sheetEl));
  }
  for (const trigger of root.querySelectorAll(OPEN_SELECTOR)) {
    bindOpenTrigger(trigger, root);
  }
  for (const closeTrigger of root.querySelectorAll(CLOSE_SELECTOR)) {
    bindCloseTrigger(closeTrigger, root);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initSheet, SELECTOR);
