/**
 * M3X Tooltip Component (Plain & Rich Variants)
 * WCAG 1.4.13 compliant (hoverable, Escape dismissible, persistent),
 * per-trigger state tracking (no multi-trigger race), lazy singleton delegated
 * shorthand tooltip for `[data-m3-tooltip]`, and leak-free trigger scopes.
 */

import {
  closeTopLayer,
  createScope,
  deleteInstance,
  el as createEl,
  emit,
  escapeStack,
  getInstance,
  openTopLayer,
  positionFloating,
  preassignPlacement,
  queryElements,
  registerComponent,
  safeFocus,
  setInstance,
  supportsPopover,
  supportsTopLayerExit,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'tooltip';
const TOOLTIP_SELECTOR = '.m3-tooltip';
const TARGET_SELECTOR = '[data-m3-tooltip-target]';
const SHORTHAND_SELECTOR = '[data-m3-tooltip]';
const SELECTOR = `${TOOLTIP_SELECTOR}, ${TARGET_SELECTOR}, ${SHORTHAND_SELECTOR}`;

const DEFAULT_SHOW_DELAY = 300;
const DEFAULT_FOCUS_DELAY = 150;
const DEFAULT_HIDE_DELAY = 140;
const TOUCH_HOLD_MS = 450;

let activeTooltipApi = null;
const shorthandRegistry = new WeakMap();

const normText = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
const getTriggerLabel = (t) => normText(t.getAttribute('aria-label') || t.textContent);

/**
 * Enhances a `.m3-tooltip` element tethered to one or more triggers.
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
  const canPopover = supportsPopover(tooltipEl);
  const isRich = tooltipEl.classList.contains('m3-tooltip--rich');
  if (!isRich && !tooltipEl.classList.contains('m3-tooltip--plain')) {
    tooltipEl.classList.add('m3-tooltip--plain');
  }
  if (!tooltipEl.id) tooltipEl.id = uid('m3-tooltip');

  const hasInteractiveContent = isRich && Boolean(
    tooltipEl.querySelector('.m3-tooltip__action, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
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

  const addedPopover = canPopover && !tooltipEl.hasAttribute('popover');
  if (addedPopover) tooltipEl.setAttribute('popover', 'manual');

  let currentTrigger = options.trigger || null;
  let floatingHandle = null;
  let activeScope = null;
  let removeEscape = null;
  let showTimer = 0;
  let hideTimer = 0;
  let hideSeq = 0;
  let isOpen = false;
  let pointerInsideTooltip = false;
  let activePointerTrigger = null;
  let activeFocusTrigger = null;
  let openedByTouch = false;

  const baseShowDelay = Number(options.showDelay ?? tooltipEl.getAttribute('data-m3-tooltip-delay') ?? DEFAULT_SHOW_DELAY);
  const hideDelay = Number(options.hideDelay ?? DEFAULT_HIDE_DELAY);

  const clearTimers = () => {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
  };

  const isTriggerInViewport = (trigger) => {
    if (!trigger?.isConnected) return false;
    const r = trigger.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    const vw = win ? win.innerWidth : 9999;
    const vh = win ? win.innerHeight : 9999;
    return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  };

  const finishHide = () => {
    tooltipEl.removeAttribute('data-closing');
    closeTopLayer(tooltipEl, { openClass: 'm3-tooltip--open' });
    tooltipEl.hidden = true;
    floatingHandle?.destroy();
    floatingHandle = null;
  };

  function show(trigger = currentTrigger, { touch = false } = {}) {
    if (!trigger?.isConnected) return;
    currentTrigger = trigger;
    openedByTouch = touch;
    clearTimers();

    if (activeTooltipApi && activeTooltipApi !== api) {
      activeTooltipApi.hide({ immediate: true });
    }
    const placement =
      trigger.getAttribute('data-m3-tooltip-placement') ||
      tooltipEl.getAttribute('data-m3-tooltip-placement') ||
      options.placement ||
      (isRich ? 'bottom-start' : 'top');

    const offset = isRich ? 8 : 4;
    if (isOpen) {
      floatingHandle?.destroy();
      floatingHandle = positionFloating(trigger, tooltipEl, { placement, offset, padding: 8, autoUpdate: true });
      return;
    }

    hideSeq += 1;
    tooltipEl.removeAttribute('data-closing');
    isOpen = true;
    activeTooltipApi = api;
    tooltipEl.hidden = false;

    preassignPlacement(trigger, tooltipEl, { placement, offset, padding: 8 });
    openTopLayer(tooltipEl);

    floatingHandle?.destroy();
    floatingHandle = positionFloating(trigger, tooltipEl, { placement, offset, padding: 8, autoUpdate: true });
    tooltipEl.classList.add('m3-tooltip--open');

    removeEscape?.();
    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
      hide();
    });

    activeScope?.cleanup();
    activeScope = createScope();
    if (win) activeScope.on(win, 'blur', () => hide({ immediate: true }));
    if (doc) {
      activeScope.on(doc, 'scroll', (event) => {
        const s = event.target;
        if (s !== doc && s !== doc.documentElement && s !== doc.body && !s?.contains?.(currentTrigger)) return;
        if (!isRich || !isTriggerInViewport(currentTrigger)) hide({ immediate: true });
      }, { capture: true, passive: true });
      activeScope.on(doc, 'visibilitychange', () => { if (doc.hidden) hide({ immediate: true }); });
      if (isRich || openedByTouch) {
        activeScope.on(doc, 'pointerdown', (event) => {
          if (!tooltipEl.contains(event.target) && (!currentTrigger || !currentTrigger.contains(event.target))) hide();
        }, true);
      }
    }
    emit(tooltipEl, 'm3x:tooltip-open');
  }

  async function hide({ immediate = false } = {}) {
    clearTimers();
    if (!isOpen) return;
    isOpen = false;
    pointerInsideTooltip = false;
    activePointerTrigger = null;
    activeFocusTrigger = null;
    openedByTouch = false;
    if (activeTooltipApi === api) activeTooltipApi = null;

    const seq = ++hideSeq;
    activeScope?.cleanup();
    activeScope = null;
    removeEscape?.();
    removeEscape = null;

    if (immediate) {
      finishHide();
    } else {
      tooltipEl.setAttribute('data-closing', '');
      if (canPopover && tooltipEl.hasAttribute('popover') && supportsTopLayerExit()) {
        closeTopLayer(tooltipEl, { openClass: 'm3-tooltip--open' });
      } else {
        tooltipEl.classList.remove('m3-tooltip--open');
      }
      await waitForAnimations(tooltipEl, 180);
      if (seq !== hideSeq || isOpen) return;
      finishHide();
    }
    emit(tooltipEl, 'm3x:tooltip-close');
  }

  function scheduleShow(trigger, delayMs) {
    clearTimers();
    currentTrigger = trigger;
    if (delayMs <= 0) { show(trigger); return; }
    showTimer = setTimeout(() => {
      showTimer = 0;
      if (activePointerTrigger === trigger || activeFocusTrigger === trigger) show(trigger);
    }, delayMs);
  }

  function scheduleHide() {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (!isOpen) return;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hideTimer = 0;
      const activeEl = doc?.activeElement;
      const stillFocused = activeEl && (tooltipEl.contains(activeEl) || currentTrigger?.contains?.(activeEl));
      if (!activePointerTrigger && !pointerInsideTooltip && !activeFocusTrigger && !stillFocused) hide();
    }, hideDelay);
  }

  scope.on(tooltipEl, 'pointerenter', () => { pointerInsideTooltip = true; clearTimers(); });
  scope.on(tooltipEl, 'pointerleave', () => { pointerInsideTooltip = false; scheduleHide(); });
  scope.on(tooltipEl, 'pointercancel', () => { pointerInsideTooltip = false; scheduleHide(); });

  if (isRich) {
    scope.on(tooltipEl, 'focusin', () => { activeFocusTrigger = tooltipEl; clearTimers(); });
    scope.on(tooltipEl, 'focusout', (event) => {
      const next = event.relatedTarget;
      if (!next || (!tooltipEl.contains(next) && !currentTrigger?.contains?.(next))) {
        activeFocusTrigger = null;
        scheduleHide();
      }
    });
    scope.on(tooltipEl, 'keydown', (event) => {
      if (event.key === 'Tab' && event.shiftKey && hasInteractiveContent) {
        const focusables = tooltipEl.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (focusables.length && event.target === focusables[0] && currentTrigger?.isConnected) {
          event.preventDefault();
          safeFocus(currentTrigger);
        }
      }
    });
    scope.on(tooltipEl, 'click', (event) => {
      const actionEl = event.target?.closest?.('.m3-tooltip__action, [data-m3-tooltip-close]');
      if (!actionEl || !tooltipEl.contains(actionEl)) return;
      emit(tooltipEl, 'm3x:tooltip-action', { label: actionEl.textContent?.trim() || '', action: actionEl });
      if (!actionEl.hasAttribute('data-m3-keep-open')) hide();
    });
  }

  function attachTrigger(trigger) {
    if (!trigger || getInstance(trigger, COMPONENT_NAME)) return;
    const tipText = normText(tooltipEl.textContent);
    const triggerText = getTriggerLabel(trigger);
    let addedDescribedBy = false;
    if (!hasInteractiveContent && tipText && tipText !== triggerText && !trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', tooltipEl.id);
      addedDescribedBy = true;
    }

    const tScope = createScope();
    let touchTimer = 0;
    let sx = 0;
    let sy = 0;
    const clearTouch = () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = 0; } };

    tScope.on(trigger, 'pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      activePointerTrigger = trigger;
      const delay = Number(trigger.getAttribute('data-m3-tooltip-delay') ?? baseShowDelay);
      scheduleShow(trigger, activeTooltipApi && activeTooltipApi !== api ? 60 : (Number.isFinite(delay) ? delay : DEFAULT_SHOW_DELAY));
    });
    tScope.on(trigger, 'pointerleave', (e) => {
      if (e.pointerType === 'touch') return;
      if (activePointerTrigger === trigger) activePointerTrigger = null;
      scheduleHide();
    });
    tScope.on(trigger, 'pointercancel', () => {
      clearTouch();
      if (activePointerTrigger === trigger) activePointerTrigger = null;
      scheduleHide();
    });
    tScope.on(trigger, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        sx = e.clientX; sy = e.clientY;
        clearTouch();
        touchTimer = setTimeout(() => { touchTimer = 0; show(trigger, { touch: true }); }, TOUCH_HOLD_MS);
      } else if (!isRich) {
        hide({ immediate: true });
      }
    });
    tScope.on(trigger, 'pointermove', (e) => {
      if (e.pointerType === 'touch' && touchTimer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) {
        clearTouch();
      }
    }, { passive: true });
    tScope.on(trigger, 'pointerup', (e) => {
      if (e.pointerType === 'touch') {
        clearTouch();
        if (isRich && !isOpen) show(trigger, { touch: true });
      }
    });
    tScope.on(trigger, 'focusin', () => {
      activeFocusTrigger = trigger;
      scheduleShow(trigger, DEFAULT_FOCUS_DELAY);
    });
    tScope.on(trigger, 'focusout', (e) => {
      const next = e.relatedTarget;
      if (isRich && next && tooltipEl.contains(next)) return;
      if (activeFocusTrigger === trigger) activeFocusTrigger = null;
      scheduleHide();
    });
    if (isRich) {
      tScope.on(trigger, 'keydown', (e) => {
        if (e.key === 'Tab' && !e.shiftKey && isOpen && hasInteractiveContent) {
          const firstAction = tooltipEl.querySelector('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])');
          if (firstAction) {
            e.preventDefault();
            activeFocusTrigger = tooltipEl;
            clearTimers();
            safeFocus(firstAction);
          }
        }
      });
    }

    const teardown = () => {
      clearTouch();
      tScope.cleanup();
      if (activePointerTrigger === trigger) activePointerTrigger = null;
      if (activeFocusTrigger === trigger) activeFocusTrigger = null;
      if (addedDescribedBy && trigger.getAttribute('aria-describedby') === tooltipEl.id) {
        trigger.removeAttribute('aria-describedby');
      }
      deleteInstance(trigger, COMPONENT_NAME);
    };
    scope.add(teardown);
    setInstance(trigger, COMPONENT_NAME, { destroy: teardown });
  }

  if (currentTrigger) attachTrigger(currentTrigger);

  scope.add(() => {
    hideSeq += 1;
    clearTimers();
    activeScope?.cleanup();
    removeEscape?.();
    finishHide();
    if (activeTooltipApi === api) activeTooltipApi = null;
    if (addedPopover) tooltipEl.removeAttribute('popover');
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

// Single lazy singleton tooltip + delegated listeners for all `[data-m3-tooltip]` shorthands per document.
function ensureShorthandSingleton(doc) {
  let rec = shorthandRegistry.get(doc);
  if (rec) return rec;
  const scope = createScope();
  const refs = new Set();
  let tipNode = null;
  let tipApi = null;
  let showTimer = 0;
  let hideTimer = 0;
  let activeTrigger = null;
  let activeTextTrigger = null;
  let pointerTrigger = null;
  let focusTrigger = null;
  let pointerOnTip = false;
  let touchTimer = 0;
  let sx = 0;
  let sy = 0;

  const clearT = () => {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    if (touchTimer) { clearTimeout(touchTimer); touchTimer = 0; }
  };

  const getApi = () => {
    if (!tipNode || !tipNode.isConnected) {
      tipNode = createEl('div', { id: uid('m3-tooltip'), class: 'm3-tooltip m3-tooltip--plain', role: 'tooltip', hidden: true });
      (doc.body || doc.documentElement)?.appendChild(tipNode);
      pointerOnTip = false;
      scope.on(tipNode, 'pointerenter', () => {
        pointerOnTip = true;
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
      });
      scope.on(tipNode, 'pointerleave', () => {
        pointerOnTip = false;
        scheduleDismiss();
      });
      scope.on(tipNode, 'pointercancel', () => {
        pointerOnTip = false;
        scheduleDismiss();
      });
      tipApi = createTooltip(tipNode);
    }
    return tipApi;
  };

  const reveal = (trigger, touch = false) => {
    const text = trigger?.getAttribute('data-m3-tooltip');
    if (!text) return;
    clearT();
    const api = getApi();
    if (activeTextTrigger && activeTextTrigger !== trigger) {
      activeTextTrigger.removeAttribute('aria-describedby');
    }
    tipNode.textContent = text;
    if (normText(text) !== getTriggerLabel(trigger) && !trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', tipNode.id);
      activeTextTrigger = trigger;
    }
    activeTrigger = trigger;
    api.show(trigger, { touch });
  };

  const scheduleReveal = (trigger, delayMs) => {
    if (showTimer) clearTimeout(showTimer);
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
    if (delayMs <= 0) { reveal(trigger); return; }
    showTimer = setTimeout(() => {
      showTimer = 0;
      if (pointerTrigger === trigger || focusTrigger === trigger) reveal(trigger);
    }, delayMs);
  };

  const scheduleDismiss = () => {
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      hideTimer = 0;
      if (!pointerTrigger && !focusTrigger && !pointerOnTip && tipApi?.isOpen()) {
        tipApi.hide();
        activeTextTrigger?.removeAttribute('aria-describedby');
        activeTextTrigger = null;
        activeTrigger = null;
      }
    }, DEFAULT_HIDE_DELAY);
  };

  const match = (e) => {
    const t = e.target?.closest?.(SHORTHAND_SELECTOR);
    return t && refs.has(t) ? t : null;
  };

  scope.on(doc, 'pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const t = match(e);
    if (!t || t === pointerTrigger) return;
    pointerTrigger = t;
    const delay = Number(t.getAttribute('data-m3-tooltip-delay') ?? DEFAULT_SHOW_DELAY);
    scheduleReveal(t, tipApi?.isOpen() ? 60 : (Number.isFinite(delay) ? delay : DEFAULT_SHOW_DELAY));
  });
  scope.on(doc, 'pointerout', (e) => {
    if (e.pointerType === 'touch' || !pointerTrigger) return;
    if (e.relatedTarget && pointerTrigger.contains(e.relatedTarget)) return;
    if (match(e) === pointerTrigger) { pointerTrigger = null; scheduleDismiss(); }
  });
  scope.on(doc, 'pointerdown', (e) => {
    const t = match(e);
    if (!t) return;
    if (e.pointerType === 'touch') {
      sx = e.clientX; sy = e.clientY;
      if (touchTimer) clearTimeout(touchTimer);
      touchTimer = setTimeout(() => { touchTimer = 0; reveal(t, true); }, TOUCH_HOLD_MS);
    } else if (tipApi?.isOpen()) {
      clearT();
      tipApi.hide({ immediate: true });
    }
  });
  scope.on(doc, 'pointermove', (e) => {
    if (e.pointerType === 'touch' && touchTimer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) {
      clearTimeout(touchTimer); touchTimer = 0;
    }
  }, { passive: true });
  scope.on(doc, 'pointerup', () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = 0; } });
  scope.on(doc, 'focusin', (e) => {
    const t = match(e);
    if (!t) return;
    focusTrigger = t;
    scheduleReveal(t, DEFAULT_FOCUS_DELAY);
  });
  scope.on(doc, 'focusout', (e) => {
    if (!focusTrigger) return;
    if (match(e) === focusTrigger) { focusTrigger = null; scheduleDismiss(); }
  });

  scope.add(() => {
    clearT();
    pointerOnTip = false;
    activeTextTrigger?.removeAttribute('aria-describedby');
    tipApi?.destroy();
    tipNode?.remove();
    tipApi = null;
    tipNode = null;
  });

  rec = {
    refs,
    destroy() {
      scope.cleanup();
      shorthandRegistry.delete(doc);
    },
    release(trigger) {
      refs.delete(trigger);
      if (activeTrigger === trigger) { clearT(); pointerOnTip = false; tipApi?.hide({ immediate: true }); activeTrigger = null; }
      if (pointerTrigger === trigger) pointerTrigger = null;
      if (focusTrigger === trigger) focusTrigger = null;
      if (!refs.size) rec.destroy();
    },
  };
  shorthandRegistry.set(doc, rec);
  return rec;
}

function bindTargetTrigger(trigger, root) {
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const selector = trigger.getAttribute('data-m3-tooltip-target');
  if (!selector) return null;
  let tooltipEl = null;
  try { tooltipEl = root?.querySelector?.(selector) || doc?.querySelector?.(selector) || null; } catch { return null; }
  return tooltipEl ? createTooltip(tooltipEl, { trigger }) : null;
}

function bindShorthandTrigger(trigger) {
  if (getInstance(trigger, COMPONENT_NAME)) return null;
  const doc = trigger.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || !trigger.getAttribute('data-m3-tooltip')) return null;
  const rec = ensureShorthandSingleton(doc);
  rec.refs.add(trigger);
  const handle = { destroy() { rec.release(trigger); deleteInstance(trigger, COMPONENT_NAME); } };
  return setInstance(trigger, COMPONENT_NAME, handle);
}

/**
 * Initializes all explicit `.m3-tooltip` targets and `[data-m3-tooltip]` shorthands.
 * @param {ParentNode} [root=document]
 */
export function initTooltip(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const docRoot = root.nodeType === 1 ? root.ownerDocument || document : root;
  const instances = queryElements(root, TOOLTIP_SELECTOR).map((t) => createTooltip(t));
  for (const trigger of queryElements(root, TARGET_SELECTOR)) {
    const inst = bindTargetTrigger(trigger, root === trigger ? docRoot : root);
    if (inst) instances.push(inst);
  }
  for (const trigger of queryElements(root, SHORTHAND_SELECTOR)) {
    const inst = bindShorthandTrigger(trigger);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initTooltip, SELECTOR);
