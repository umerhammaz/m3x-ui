/**
 * M3X Tooltip Component (Plain & Rich Variants)
 * WCAG 1.4.13 compliant (hoverable, dismissible via Escape, persistent while active),
 * positionFloating viewport-aware placement, and declarative triggers.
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
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'tooltip';
const TRIGGER_KEY = 'tooltip-trigger';
const DEFAULT_SHOW_DELAY = 350;
const DEFAULT_FOCUS_DELAY = 150;
const DEFAULT_HIDE_DELAY = 140;

function normalizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getTriggerAccessibleText(trigger) {
  return normalizeText(trigger.getAttribute('aria-label') || trigger.textContent);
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
  const isRich = tooltipEl.classList.contains('m3-tooltip--rich');

  if (!tooltipEl.id) {
    tooltipEl.id = uid('m3-tooltip');
  }
  if (!tooltipEl.hasAttribute('role')) {
    tooltipEl.setAttribute('role', 'tooltip');
  }
  if (Object.hasOwn(HTMLElement.prototype, 'popover') && !tooltipEl.hasAttribute('popover')) {
    tooltipEl.setAttribute('popover', 'manual');
  }

  let currentTrigger = options.trigger || null;
  let floatingHandle = null;
  let removeEscape = null;
  let showTimer = 0;
  let hideTimer = 0;
  let isOpen = false;
  let pointerInsideTooltip = false;
  let pointerInsideTrigger = false;
  let focusInside = false;

  const baseShowDelay = Number(
    options.showDelay ?? tooltipEl.getAttribute('data-m3-tooltip-delay') ?? DEFAULT_SHOW_DELAY,
  );
  const hideDelay = Number(options.hideDelay ?? (isRich ? DEFAULT_HIDE_DELAY : 80));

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

  function show(trigger = currentTrigger) {
    if (!trigger) return;
    currentTrigger = trigger;
    clearTimers();

    if (isOpen) {
      floatingHandle?.update();
      return;
    }

    isOpen = true;
    tooltipEl.hidden = false;
    tooltipEl.classList.add('m3-tooltip--open');

    if (typeof tooltipEl.showPopover === 'function' && tooltipEl.hasAttribute('popover')) {
      try {
        if (!tooltipEl.matches(':popover-open')) {
          tooltipEl.showPopover();
        }
      } catch {
        // Fallback to fixed CSS layering
      }
    }

    const placement =
      trigger.getAttribute('data-m3-tooltip-placement') ||
      tooltipEl.getAttribute('data-m3-tooltip-placement') ||
      options.placement ||
      (isRich ? 'bottom-start' : 'top');

    floatingHandle?.destroy();
    floatingHandle = positionFloating(trigger, tooltipEl, {
      placement,
      offset: 8,
      padding: 8,
      autoUpdate: true,
    });

    removeEscape = escapeStack.push((event) => {
      event.stopPropagation();
      hide();
    });

    tooltipEl.dispatchEvent(new CustomEvent('m3x:tooltip-open', { bubbles: true }));
  }

  function hide() {
    clearTimers();
    if (!isOpen) return;
    isOpen = false;
    pointerInsideTooltip = false;

    tooltipEl.classList.remove('m3-tooltip--open');
    floatingHandle?.destroy();
    floatingHandle = null;

    if (removeEscape) {
      removeEscape();
      removeEscape = null;
    }

    if (typeof tooltipEl.hidePopover === 'function' && tooltipEl.hasAttribute('popover')) {
      try {
        if (tooltipEl.matches(':popover-open')) {
          tooltipEl.hidePopover();
        }
      } catch {
        // Ignore
      }
    }
    tooltipEl.hidden = true;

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
        show(trigger);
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
      if (!pointerInsideTrigger && !pointerInsideTooltip && !focusInside) {
        hide();
      }
    }, hideDelay);
  }

  // Hoverable rich tooltips stay open when pointer moves onto tooltip content (WCAG 1.4.13)
  if (isRich) {
    scope.on(tooltipEl, 'pointerenter', () => {
      pointerInsideTooltip = true;
      clearTimers();
    });
    scope.on(tooltipEl, 'pointerleave', () => {
      pointerInsideTooltip = false;
      scheduleHide();
    });
    scope.on(tooltipEl, 'focusin', () => {
      focusInside = true;
      clearTimers();
    });
    scope.on(tooltipEl, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (!next || (!tooltipEl.contains(next) && next !== currentTrigger)) {
        focusInside = false;
        scheduleHide();
      }
    });
  }

  function attachTrigger(trigger) {
    if (!trigger || getInstance(trigger, TRIGGER_KEY)) return;

    // Avoid redundant aria-describedby when tooltip merely duplicates trigger's accessible name
    const tipText = normalizeText(tooltipEl.textContent);
    const triggerText = getTriggerAccessibleText(trigger);
    if (tipText && tipText !== triggerText && !trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', tooltipEl.id);
    }

    const triggerScope = createScope();
    triggerScope.on(trigger, 'pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      pointerInsideTrigger = true;
      const delay = Number(trigger.getAttribute('data-m3-tooltip-delay') ?? baseShowDelay);
      scheduleShow(trigger, Number.isFinite(delay) ? delay : DEFAULT_SHOW_DELAY);
    });

    triggerScope.on(trigger, 'pointerleave', () => {
      pointerInsideTrigger = false;
      scheduleHide();
    });

    triggerScope.on(trigger, 'focusin', () => {
      focusInside = true;
      scheduleShow(trigger, DEFAULT_FOCUS_DELAY);
    });

    triggerScope.on(trigger, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (isRich && next && tooltipEl.contains(next)) return;
      focusInside = false;
      scheduleHide();
    });

    // Click/press on a non-toggletip action button dismisses transient plain tooltip
    if (!isRich) {
      triggerScope.on(trigger, 'pointerdown', () => hide());
    }

    setInstance(trigger, TRIGGER_KEY, { destroy: () => triggerScope.cleanup() });
  }

  if (currentTrigger) {
    attachTrigger(currentTrigger);
  }

  scope.add(() => {
    clearTimers();
    floatingHandle?.destroy();
    removeEscape?.();
  });

  const api = {
    el: tooltipEl,
    show,
    hide,
    isOpen: () => isOpen,
    attachTrigger,
    destroy: () => {
      if (isOpen) hide();
      scope.cleanup();
      deleteInstance(tooltipEl, COMPONENT_NAME);
    },
  };

  return setInstance(tooltipEl, COMPONENT_NAME, api);
}

/**
 * Initializes all explicit `.m3-tooltip` targets and `[data-m3-tooltip]` shorthands.
 * @param {ParentNode} [root=document]
 */
export function initTooltip(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];

  for (const tooltipEl of root.querySelectorAll('.m3-tooltip')) {
    instances.push(createTooltip(tooltipEl));
  }

  for (const trigger of root.querySelectorAll('[data-m3-tooltip-target]')) {
    const selector = trigger.getAttribute('data-m3-tooltip-target');
    if (!selector) continue;
    let tooltipEl = null;
    try {
      tooltipEl = root.querySelector(selector) || document.querySelector(selector);
    } catch {
      continue;
    }
    if (!tooltipEl) continue;
    const inst = createTooltip(tooltipEl, { trigger });
    inst.attachTrigger(trigger);
    instances.push(inst);
  }

  // Shorthand plain tooltips: <button data-m3-tooltip="Copy link">
  for (const trigger of root.querySelectorAll('[data-m3-tooltip]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const text = trigger.getAttribute('data-m3-tooltip');
    if (!text) continue;

    const tipNode = createEl('div', {
      id: uid('m3-tooltip'),
      class: 'm3-tooltip',
      role: 'tooltip',
      hidden: true,
      text,
    });
    const host = typeof document !== 'undefined' && document.body ? document.body : trigger.parentNode;
    host?.appendChild(tipNode);

    const inst = createTooltip(tipNode, {
      trigger,
      placement: trigger.getAttribute('data-m3-tooltip-placement') || 'top',
    });
    instances.push(inst);
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initTooltip);
