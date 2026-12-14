/**
 * M3X Tooltip Component (Plain & Rich Variants)
 * WCAG 1.4.13 compliant (hoverable plain & rich content, Escape dismissible, persistent),
 * positionFloating viewport-aware placement, touch long-press/tap,
 * role="dialog" + Tab support for Rich tooltips, and leak-free trigger scopes.
 */

import {
  createScope,
  deleteInstance,
  el as createEl,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
  supportsTopLayerExit,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'tooltip';
const TOOLTIP_SELECTOR = '.m3-tooltip';
const TARGET_SELECTOR = '[data-m3-tooltip-target]';
const SHORTHAND_SELECTOR = '[data-m3-tooltip]';
const SELECTOR = `${TOOLTIP_SELECTOR}, ${TARGET_SELECTOR}, ${SHORTHAND_SELECTOR}`;

const DEFAULT_SHOW_DELAY = 350;
const DEFAULT_FOCUS_DELAY = 150;
const DEFAULT_HIDE_DELAY = 140;
const TOUCH_HOLD_MS = 450;

let activeTooltipApi = null;

function normalizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getTriggerAccessibleText(trigger) {
  return normalizeText(trigger.getAttribute('aria-label') || trigger.textContent);
}

function preassignPlacement(anchor, floating, placement = 'top', offset = 8, padding = 8, estW = 200, estH = 56) {
  if (!anchor || !floating || typeof anchor.getBoundingClientRect !== 'function') return;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  const rect = anchor.getBoundingClientRect();
  const [rawSide = 'top', rawAlign = 'center'] = String(placement || 'top').split('-');
  let side = rawSide === 'top' || rawSide === 'bottom' || rawSide === 'left' || rawSide === 'right' ? rawSide : 'top';
  const align = rawAlign === 'start' || rawAlign === 'end' || rawAlign === 'center' ? rawAlign : 'center';
  if (vw > 0 && vh > 0 && (rect.width > 0 || rect.height > 0)) {
    const fw = floating.offsetWidth > 0 ? floating.offsetWidth : estW;
    const fh = floating.offsetHeight > 0 ? floating.offsetHeight : estH;
    if (side === 'bottom' && rect.bottom + fh + offset > vh - padding && rect.top - padding > vh - padding - rect.bottom) {
      side = 'top';
    } else if (side === 'top' && rect.top - fh - offset < padding && vh - padding - rect.bottom > rect.top - padding) {
      side = 'bottom';
    } else if (side === 'right' && rect.right + fw + offset > vw - padding && rect.left - padding > vw - padding - rect.right) {
      side = 'left';
    } else if (side === 'left' && rect.left - fw - offset < padding && vw - padding - rect.right > rect.left - padding) {
      side = 'right';
    }
  }
  const next = align === 'center' ? side : `${side}-${align}`;
  if (floating.dataset && floating.dataset.placement !== next) {
    floating.dataset.placement = next;
  }
}

/**
 * Enhances a `.m3-tooltip` element tethered to a trigger element.
 * @param {HTMLElement} tooltipEl
 * @param {{ trigger?: HTMLElement | null, placement?: string, showDelay?: number, hideDelay?: number }} [options]
 */
export function createTooltip(tooltipEl, options = {}) {
  if (!tooltipEl || tooltipEl.nodeType !== 1) {
    throw new TypeError('[m3x/tooltip] createTooltip requires a DOM Element.');
  }

  const existing = getInstance(tooltipEl, COMPONENT_NAME);
  if (existing) {
    if (options.trigger) existing.attachTrigger(options.trigger);
    return existing;
  }

  const scope = createScope();
  const doc = tooltipEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  const isRich = tooltipEl.classList.contains('m3-tooltip--rich');
  if (!isRich && !tooltipEl.classList.contains('m3-tooltip--plain')) {
    tooltipEl.classList.add('m3-tooltip--plain');
  }

  if (!tooltipEl.id) {
    tooltipEl.id = uid('m3-tooltip');
  }

  const hasInteractiveContent =
    isRich &&
    Boolean(
      tooltipEl.querySelector(
        '.m3-tooltip__action, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );

  if (hasInteractiveContent) {
    if (!tooltipEl.hasAttribute('role') || tooltipEl.getAttribute('role') === 'tooltip') {
      tooltipEl.setAttribute('role', 'dialog');
    }
    const titleEl = tooltipEl.querySelector('.m3-tooltip__title');
    if (titleEl && !tooltipEl.hasAttribute('aria-labelledby') && !tooltipEl.hasAttribute('aria-label')) {
      if (!titleEl.id) titleEl.id = uid('m3-tooltip-title');
      tooltipEl.setAttribute('aria-labelledby', titleEl.id);
    }
  } else if (!tooltipEl.hasAttribute('role')) {
    tooltipEl.setAttribute('role', 'tooltip');
  }

  const addedPopover = supportsPopover && !tooltipEl.hasAttribute('popover');
  if (addedPopover) {
    tooltipEl.setAttribute('popover', 'manual');
  }

  let currentTrigger = options.trigger || null;
  let floatingHandle = null;
  let activeScope = null;
  let removeEscape = null;
  let showTimer = 0;
  let hideTimer = 0;
  let hideSeq = 0;
  let isOpen = false;
  let pointerInsideTooltip = false;
  let pointerInsideTrigger = false;
  let focusInside = false;
  let openedByTouch = false;

  const baseShowDelay = Number(
    options.showDelay ?? tooltipEl.getAttribute('data-m3-tooltip-delay') ?? DEFAULT_SHOW_DELAY,
  );
  const hideDelay = Number(options.hideDelay ?? DEFAULT_HIDE_DELAY);

  function clearTimers() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = 0;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }
  }

  function isTriggerInViewport(trigger) {
    if (!trigger || !trigger.isConnected) return false;
    const rect = trigger.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    const vw = win ? win.innerWidth : 9999;
    const vh = win ? win.innerHeight : 9999;
    return rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
  }

  function hideTopLayer() {
    if (supportsPopover && typeof tooltipEl.hidePopover === 'function' && tooltipEl.hasAttribute('popover')) {
      try {
        if (tooltipEl.matches(':popover-open')) {
          tooltipEl.hidePopover();
        }
      } catch {
        // Ignore
      }
    }
  }

  function finishHide() {
    tooltipEl.removeAttribute('data-closing');
    tooltipEl.classList.remove('m3-tooltip--open');
    hideTopLayer();
    tooltipEl.hidden = true;
    floatingHandle?.destroy();
    floatingHandle = null;
  }

  function show(trigger = currentTrigger, { touch = false } = {}) {
    if (!trigger || !trigger.isConnected) return;
    currentTrigger = trigger;
    openedByTouch = touch;
    clearTimers();

    if (activeTooltipApi && activeTooltipApi !== api) {
      activeTooltipApi.hide({ immediate: true });
    }

    if (isOpen) {
      floatingHandle?.update();
      return;
    }

    hideSeq += 1;
    tooltipEl.removeAttribute('data-closing');
    isOpen = true;
    activeTooltipApi = api;
    tooltipEl.hidden = false;

    const placement =
      trigger.getAttribute('data-m3-tooltip-placement') ||
      tooltipEl.getAttribute('data-m3-tooltip-placement') ||
      options.placement ||
      (isRich ? 'bottom-start' : 'top');

    preassignPlacement(trigger, tooltipEl, placement, 8, 8, isRich ? 280 : 180, isRich ? 120 : 40);

    if (supportsPopover && typeof tooltipEl.showPopover === 'function' && tooltipEl.hasAttribute('popover')) {
      try {
        if (!tooltipEl.matches(':popover-open')) {
          tooltipEl.showPopover();
        }
      } catch {
        // Fallback to fixed CSS layering
      }
    }

    floatingHandle?.destroy();
    floatingHandle = positionFloating(trigger, tooltipEl, {
      placement,
      offset: 8,
      padding: 8,
      autoUpdate: true,
    });

    tooltipEl.classList.add('m3-tooltip--open');

    removeEscape?.();
    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
      hide();
    });

    activeScope?.cleanup();
    activeScope = createScope();
    if (win) {
      activeScope.on(win, 'blur', () => hide({ immediate: true }));
    }
    if (doc) {
      activeScope.on(
        doc,
        'scroll',
        (event) => {
          const scroller = event.target;
          if (
            scroller !== doc &&
            scroller !== doc.documentElement &&
            scroller !== doc.body &&
            !scroller?.contains?.(currentTrigger)
          ) {
            return;
          }
          if (!isRich || !isTriggerInViewport(currentTrigger)) {
            hide({ immediate: true });
          }
        },
        { capture: true, passive: true },
      );

      activeScope.on(doc, 'visibilitychange', () => {
        if (doc.hidden) hide({ immediate: true });
      });

      if (isRich || openedByTouch) {
        activeScope.on(
          doc,
          'pointerdown',
          (event) => {
            if (
              !tooltipEl.contains(event.target) &&
              (!currentTrigger || !currentTrigger.contains(event.target))
            ) {
              hide();
            }
          },
          true,
        );
      }
    }

    tooltipEl.dispatchEvent(new CustomEvent('m3x:tooltip-open', { bubbles: true }));
  }

  async function hide({ immediate = false } = {}) {
    clearTimers();
    if (!isOpen) return;
    isOpen = false;
    pointerInsideTooltip = false;
    pointerInsideTrigger = false;
    focusInside = false;
    openedByTouch = false;
    if (activeTooltipApi === api) {
      activeTooltipApi = null;
    }

    const seq = ++hideSeq;

    activeScope?.cleanup();
    activeScope = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (immediate) {
      finishHide();
    } else {
      tooltipEl.setAttribute('data-closing', '');
      tooltipEl.classList.remove('m3-tooltip--open');
      if (supportsPopover && tooltipEl.hasAttribute('popover') && supportsTopLayerExit()) {
        hideTopLayer();
      }
      await waitForAnimations(tooltipEl, 180);
      if (seq !== hideSeq || isOpen) return;
      finishHide();
    }

    tooltipEl.dispatchEvent(new CustomEvent('m3x:tooltip-close', { bubbles: true }));
  }

  function scheduleShow(trigger, delayMs) {
    clearTimers();
    currentTrigger = trigger;
    if (delayMs <= 0) {
      show(trigger);
    } else {
      showTimer = setTimeout(() => {
        showTimer = 0;
        if (pointerInsideTrigger || focusInside) {
          show(trigger);
        }
      }, delayMs);
    }
  }

  function scheduleHide() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = 0;
    }
    if (!isOpen) return;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hideTimer = 0;
      const activeEl = doc?.activeElement;
      const stillFocused =
        activeEl && (tooltipEl.contains(activeEl) || currentTrigger?.contains?.(activeEl));
      if (!pointerInsideTrigger && !pointerInsideTooltip && !focusInside && !stillFocused) {
        hide();
      }
    }, hideDelay);
  }

  // WCAG 1.4.13 Hoverable: pointer may move over BOTH plain & rich tooltips without dismissal
  scope.on(tooltipEl, 'pointerenter', () => {
    pointerInsideTooltip = true;
    clearTimers();
  });
  scope.on(tooltipEl, 'pointerleave', () => {
    pointerInsideTooltip = false;
    scheduleHide();
  });
  scope.on(tooltipEl, 'pointercancel', () => {
    pointerInsideTooltip = false;
    scheduleHide();
  });

  if (isRich) {
    scope.on(tooltipEl, 'focusin', () => {
      focusInside = true;
      clearTimers();
    });
    scope.on(tooltipEl, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (!next || (!tooltipEl.contains(next) && !currentTrigger?.contains?.(next))) {
        focusInside = false;
        scheduleHide();
      }
    });
    scope.on(tooltipEl, 'keydown', (event) => {
      if (event.key === 'Tab' && event.shiftKey && hasInteractiveContent) {
        const focusables = tooltipEl.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length > 0 && event.target === focusables[0] && currentTrigger?.isConnected) {
          event.preventDefault();
          currentTrigger.focus({ preventScroll: true });
        }
      }
    });
    scope.on(tooltipEl, 'click', (event) => {
      const actionEl = event.target?.closest?.('.m3-tooltip__action, [data-m3-tooltip-close]');
      if (!actionEl || !tooltipEl.contains(actionEl)) return;
      tooltipEl.dispatchEvent(
        new CustomEvent('m3x:tooltip-action', {
          bubbles: true,
          detail: { label: actionEl.textContent?.trim() || '', action: actionEl },
        }),
      );
      if (!actionEl.hasAttribute('data-m3-keep-open')) {
        hide();
      }
    });
  }

  function attachTrigger(trigger) {
    if (!trigger || getInstance(trigger, COMPONENT_NAME)) return;

    const tipText = normalizeText(tooltipEl.textContent);
    const triggerText = getTriggerAccessibleText(trigger);
    let addedDescribedBy = false;
    if (!hasInteractiveContent && tipText && tipText !== triggerText && !trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', tooltipEl.id);
      addedDescribedBy = true;
    }

    const triggerScope = createScope();
    let touchTimer = 0;
    let touchStartX = 0;
    let touchStartY = 0;

    const clearTouchTimer = () => {
      if (touchTimer) {
        clearTimeout(touchTimer);
        touchTimer = 0;
      }
    };

    triggerScope.on(trigger, 'pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      pointerInsideTrigger = true;
      const delay = Number(trigger.getAttribute('data-m3-tooltip-delay') ?? baseShowDelay);
      const effectiveDelay =
        activeTooltipApi && activeTooltipApi !== api
          ? 60
          : Number.isFinite(delay)
            ? delay
            : DEFAULT_SHOW_DELAY;
      scheduleShow(trigger, effectiveDelay);
    });

    triggerScope.on(trigger, 'pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      pointerInsideTrigger = false;
      scheduleHide();
    });

    triggerScope.on(trigger, 'pointercancel', () => {
      clearTouchTimer();
      pointerInsideTrigger = false;
      scheduleHide();
    });

    triggerScope.on(trigger, 'pointerdown', (event) => {
      if (event.pointerType === 'touch') {
        touchStartX = event.clientX;
        touchStartY = event.clientY;
        clearTouchTimer();
        touchTimer = setTimeout(() => {
          touchTimer = 0;
          show(trigger, { touch: true });
        }, TOUCH_HOLD_MS);
        return;
      }
      if (!isRich) {
        hide({ immediate: true });
      }
    });

    triggerScope.on(
      trigger,
      'pointermove',
      (event) => {
        if (event.pointerType === 'touch' && touchTimer) {
          if (
            Math.abs(event.clientX - touchStartX) > 10 ||
            Math.abs(event.clientY - touchStartY) > 10
          ) {
            clearTouchTimer();
          }
        }
      },
      { passive: true },
    );

    triggerScope.on(trigger, 'pointerup', (event) => {
      if (event.pointerType === 'touch') {
        clearTouchTimer();
        if (isRich && !isOpen) {
          show(trigger, { touch: true });
        }
      }
    });

    triggerScope.on(trigger, 'focusin', () => {
      focusInside = true;
      scheduleShow(trigger, DEFAULT_FOCUS_DELAY);
    });

    triggerScope.on(trigger, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (isRich && (!next || tooltipEl.contains(next))) return;
      focusInside = false;
      scheduleHide();
    });

    if (isRich) {
      triggerScope.on(trigger, 'keydown', (event) => {
        if (event.key === 'Tab' && !event.shiftKey && isOpen && hasInteractiveContent) {
          const firstAction = tooltipEl.querySelector(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
          if (firstAction) {
            event.preventDefault();
            focusInside = true;
            clearTimers();
            firstAction.focus({ preventScroll: true });
          }
        }
      });
    }

    const teardownTrigger = () => {
      clearTouchTimer();
      triggerScope.cleanup();
      if (addedDescribedBy && trigger.getAttribute('aria-describedby') === tooltipEl.id) {
        trigger.removeAttribute('aria-describedby');
      }
      deleteInstance(trigger, COMPONENT_NAME);
    };

    scope.add(teardownTrigger);

    // If this trigger generated a dedicated shorthand tooltip, destroying the trigger destroys the tooltip too
    if (tooltipEl.dataset.m3Generated === 'true') {
      setInstance(trigger, COMPONENT_NAME, { destroy: () => api.destroy() });
    } else {
      setInstance(trigger, COMPONENT_NAME, { destroy: teardownTrigger });
    }
  }

  if (currentTrigger) {
    attachTrigger(currentTrigger);
  }

  scope.add(() => {
    hideSeq += 1;
    clearTimers();
    activeScope?.cleanup();
    removeEscape?.();
    finishHide();
    if (activeTooltipApi === api) {
      activeTooltipApi = null;
    }
    if (addedPopover) {
      tooltipEl.removeAttribute('popover');
    }
    if (tooltipEl.dataset.m3Generated === 'true') {
      tooltipEl.remove();
    }
  });

  const api = {
    el: tooltipEl,
    show,
    hide,
    isOpen: () => isOpen,
    attachTrigger,
    destroy: () => {
      scope.cleanup();
      deleteInstance(tooltipEl, COMPONENT_NAME);
    },
  };

  return setInstance(tooltipEl, COMPONENT_NAME, api);
}

function bindTargetTrigger(trigger, root) {
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const selector = trigger.getAttribute('data-m3-tooltip-target');
  if (!selector) return null;
  let tooltipEl = null;
  try {
    tooltipEl = root?.querySelector?.(selector) || doc?.querySelector?.(selector) || null;
  } catch {
    return null;
  }
  if (!tooltipEl) return null;
  const inst = createTooltip(tooltipEl, { trigger });
  inst.attachTrigger(trigger);
  return inst;
}

function bindShorthandTrigger(trigger) {
  if (getInstance(trigger, COMPONENT_NAME)) return null;
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const text = trigger.getAttribute('data-m3-tooltip');
  if (!text || !doc) return null;

  const tipNode = createEl('div', {
    id: uid('m3-tooltip'),
    class: 'm3-tooltip m3-tooltip--plain',
    role: 'tooltip',
    hidden: true,
    text,
  });
  tipNode.dataset.m3Generated = 'true';
  if (doc.body) {
    doc.body.appendChild(tipNode);
  } else {
    trigger.parentNode?.appendChild(tipNode);
  }

  return createTooltip(tipNode, {
    trigger,
    placement: trigger.getAttribute('data-m3-tooltip-placement') || 'top',
  });
}

/**
 * Initializes all explicit `.m3-tooltip` targets and `[data-m3-tooltip]` shorthands.
 * @param {ParentNode} [root=document]
 */
export function initTooltip(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];

  if (root.nodeType === 1) {
    if (root.matches(TOOLTIP_SELECTOR)) instances.push(createTooltip(root));
    if (root.matches(TARGET_SELECTOR)) {
      const inst = bindTargetTrigger(root, root.ownerDocument || document);
      if (inst) instances.push(inst);
    }
    if (root.matches(SHORTHAND_SELECTOR)) {
      const inst = bindShorthandTrigger(root);
      if (inst) instances.push(inst);
    }
  }

  for (const tooltipEl of root.querySelectorAll(TOOLTIP_SELECTOR)) {
    instances.push(createTooltip(tooltipEl));
  }

  for (const trigger of root.querySelectorAll(TARGET_SELECTOR)) {
    const inst = bindTargetTrigger(trigger, root);
    if (inst) instances.push(inst);
  }

  for (const trigger of root.querySelectorAll(SHORTHAND_SELECTOR)) {
    const inst = bindShorthandTrigger(trigger);
    if (inst) instances.push(inst);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initTooltip, SELECTOR);
