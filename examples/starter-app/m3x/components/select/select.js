import {
  createRovingTabindex,
  createScope,
  createTypeahead,
  deleteInstance,
  el,
  escapeStack,
  getInstance,
  isDisabledElement,
  positionFloating,
  registerComponent,
  setInstance,
  supportsTopLayerExit,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'select';
const SELECTOR = '.m3-select, [data-m3-select]';
const CHECK_PATH = 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';

function createCheckIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', CHECK_PATH);
  svg.appendChild(path);
  return el('span', { class: 'm3-select__check', 'aria-hidden': 'true' }, svg);
}

function buildOutlineDom(labelText) {
  const spacer = el('span', { class: 'm3-select__outline-spacer', 'aria-hidden': 'true' }, labelText);
  const leading = el('span', { class: 'm3-select__outline-leading' });
  const notch = el('span', { class: 'm3-select__outline-notch' }, spacer);
  const trailing = el('span', { class: 'm3-select__outline-trailing' });
  const outline = el('div', { class: 'm3-select__outline', 'aria-hidden': 'true' }, [
    leading,
    notch,
    trailing,
  ]);
  return { outline, spacer };
}

function preassignPlacement(anchor, floating, placement = 'bottom-start', offset = 4, padding = 8, estH = 220) {
  if (!anchor || !floating || typeof anchor.getBoundingClientRect !== 'function') return;
  const doc = floating.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = doc?.documentElement?.clientWidth || win?.innerWidth || 0;
  const vh = doc?.documentElement?.clientHeight || win?.innerHeight || 0;
  const rect = anchor.getBoundingClientRect();
  const [rawSide = 'bottom', rawAlign = 'start'] = String(placement || 'bottom-start').split('-');
  let side = rawSide === 'top' || rawSide === 'bottom' ? rawSide : 'bottom';
  if (vw > 0 && vh > 0 && (rect.width > 0 || rect.height > 0)) {
    const fh = floating.offsetHeight > 0 ? floating.offsetHeight : estH;
    if (side === 'bottom' && rect.bottom + fh + offset > vh - padding && rect.top - padding > vh - padding - rect.bottom) {
      side = 'top';
    } else if (side === 'top' && rect.top - fh - offset < padding && vh - padding - rect.bottom > rect.top - padding) {
      side = 'bottom';
    }
  }
  const next = rawAlign === 'center' ? side : `${side}-${rawAlign}`;
  if (floating.dataset && floating.dataset.placement !== next) {
    floating.dataset.placement = next;
  }
}

/**
 * Creates an M3 Expressive Select combobox/listbox component with top-layer
 * popover promotion, viewport-aware floating positioning, roving tabindex
 * keyboard navigation, Escape stack integration, shared typeahead search,
 * and a synchronized hidden `<input>` for native form submission.
 *
 * @param {HTMLElement} rootEl
 * @param {{ value?: string, error?: boolean, required?: boolean }} [opts]
 */
export function createSelect(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const trigger = rootEl.querySelector('.m3-select__trigger');
  const listbox = rootEl.querySelector('.m3-select__listbox');
  const valueDisplay = rootEl.querySelector('.m3-select__value');
  const labelEl = rootEl.querySelector('.m3-select__label');
  const errorEl = rootEl.querySelector('.m3-select__error-text');
  let hiddenInput = rootEl.querySelector('input[type="hidden"]');

  if (!trigger || !listbox) return null;

  const scope = createScope();
  const doc = rootEl.ownerDocument || document;
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  const addedPopover = supportsPopover && !listbox.hasAttribute('popover');

  let isOpen = false;
  let floatingCtrl = null;
  let openScope = null;
  let removeEscape = null;
  let outlineDom = null;
  let closeToken = 0;
  let lastTriggerWidth = 0;
  const injectedChecks = [];

  const isRequired =
    typeof opts.required === 'boolean'
      ? opts.required
      : rootEl.hasAttribute('data-required') || trigger.getAttribute('aria-required') === 'true';

  let explicitError = typeof opts.error === 'boolean' ? opts.error : false;
  let initialMarkupError =
    typeof opts.error !== 'boolean' && rootEl.classList.contains('m3-select--error');

  if (!trigger.id) trigger.id = uid('m3-sel');
  if (!listbox.id) listbox.id = uid('m3-sel-list');
  if (valueDisplay && !valueDisplay.id) valueDisplay.id = uid('m3-sel-val');
  if (labelEl) {
    if (!labelEl.id) labelEl.id = uid('m3-sel-label');
    if (labelEl.tagName === 'LABEL' && !labelEl.getAttribute('for') && !trigger.contains(labelEl)) {
      labelEl.setAttribute('for', trigger.id);
    }
  }
  if (errorEl) {
    if (!errorEl.id) errorEl.id = uid('m3-sel-err');
    if (!errorEl.hasAttribute('role')) errorEl.setAttribute('role', 'alert');
  }

  rootEl.dataset.hasLeading = trigger.querySelector('.m3-select__leading') ? 'true' : 'false';
  rootEl.dataset.hasErrorText = errorEl ? 'true' : 'false';

  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listbox.id);
  if (isRequired) trigger.setAttribute('aria-required', 'true');
  if (labelEl && valueDisplay && !trigger.hasAttribute('aria-labelledby')) {
    trigger.setAttribute('aria-labelledby', `${labelEl.id} ${valueDisplay.id}`);
  }
  listbox.setAttribute('role', 'listbox');
  if (labelEl && !listbox.hasAttribute('aria-labelledby')) {
    listbox.setAttribute('aria-labelledby', labelEl.id);
  }
  if (addedPopover) {
    listbox.setAttribute('popover', 'manual');
  }

  if (!hiddenInput) {
    const inputName = rootEl.dataset.name;
    if (inputName) {
      hiddenInput = el('input', { type: 'hidden', name: inputName, value: '' });
      rootEl.prepend(hiddenInput);
    }
  }

  function getOptions() {
    return Array.from(listbox.querySelectorAll('[role="option"], .m3-select__option'));
  }

  function getEnabledOptions() {
    return getOptions().filter((opt) => !isDisabledElement(opt));
  }

  function getOptionValue(opt) {
    return opt?.dataset?.value ?? opt?.getAttribute('data-value') ?? opt?.textContent?.trim() ?? '';
  }

  function getOptionLabel(opt) {
    const textNode = opt.querySelector('.m3-select__option-text');
    return (textNode ? textNode.textContent : opt.textContent).trim();
  }

  for (const opt of getOptions()) {
    opt.setAttribute('role', 'option');
    if (!opt.hasAttribute('aria-selected')) {
      opt.setAttribute('aria-selected', 'false');
    }
    if (!opt.querySelector('.m3-select__check')) {
      const check = createCheckIcon();
      opt.appendChild(check);
      injectedChecks.push(check);
    }
  }

  if (rootEl.classList.contains('m3-select--outlined') && !trigger.querySelector('.m3-select__outline')) {
    outlineDom = buildOutlineDom(labelEl ? labelEl.textContent.trim() : '');
    trigger.prepend(outlineDom.outline);
    trigger.setAttribute('data-m3-notched', 'true');
  }

  const roving = createRovingTabindex(listbox, '[role="option"]', {
    orientation: 'vertical',
    wrap: true,
  });

  function isDisabled() {
    return (
      rootEl.classList.contains('m3-select--disabled') ||
      Boolean(trigger.disabled) ||
      isDisabledElement(trigger)
    );
  }

  function syncListboxWidth() {
    const width = Math.round(trigger.getBoundingClientRect().width);
    if (width > 0 && width !== lastTriggerWidth) {
      lastTriggerWidth = width;
      listbox.style.minWidth = `${width}px`;
    }
  }

  function findInitialOption() {
    const options = getOptions();
    if (typeof opts.value === 'string') {
      return options.find((opt) => getOptionValue(opt) === opts.value) || null;
    }
    const preselected = options.find((opt) => opt.getAttribute('aria-selected') === 'true');
    if (preselected) return preselected;
    if (hiddenInput?.value) {
      return options.find((opt) => getOptionValue(opt) === hiddenInput.value) || null;
    }
    return null;
  }

  const initialOption = findInitialOption();
  let currentValue = initialOption ? getOptionValue(initialOption) : hiddenInput?.value || '';
  const defaultValue = currentValue;

  function syncErrorState(isInvalid) {
    rootEl.dataset.invalid = isInvalid ? 'true' : 'false';
    rootEl.classList.toggle('m3-select--error', isInvalid);
    trigger.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    if (errorEl?.id) {
      const ids = (trigger.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorEl.id);
      if (isInvalid) ids.push(errorEl.id);
      if (ids.length) trigger.setAttribute('aria-describedby', ids.join(' '));
      else trigger.removeAttribute('aria-describedby');
    }
  }

  function applySelection(option, emit = false) {
    const options = getOptions();
    const nextVal = option ? getOptionValue(option) : '';
    const nextLabel = option ? getOptionLabel(option) : '';
    const changed = currentValue !== nextVal;

    currentValue = nextVal;
    for (const opt of options) {
      opt.setAttribute('aria-selected', opt === option ? 'true' : 'false');
    }

    if (valueDisplay) valueDisplay.textContent = nextLabel;
    if (hiddenInput) hiddenInput.value = nextVal;
    rootEl.dataset.populated = nextVal !== '' || nextLabel !== '' ? 'true' : 'false';
    if (option) roving.setActive(option, { focus: false });

    if (nextVal !== '' && !explicitError) {
      initialMarkupError = false;
      syncErrorState(false);
    }

    if (emit && changed) {
      rootEl.dataset.interacted = 'true';
      const detail = { value: nextVal, label: nextLabel, option };
      rootEl.dispatchEvent(new CustomEvent('m3:change', { bubbles: true, detail }));
      if (hiddenInput) {
        hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        rootEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  const triggerTypeahead = createTypeahead({
    getItems: getEnabledOptions,
    getLabel: getOptionLabel,
    getActiveIndex: () =>
      getEnabledOptions().findIndex((opt) => opt.getAttribute('aria-selected') === 'true'),
    onMatch: (opt) => applySelection(opt, true),
  });

  const listboxTypeahead = createTypeahead({
    getItems: getEnabledOptions,
    getLabel: getOptionLabel,
    getActiveIndex: () =>
      getEnabledOptions().findIndex(
        (opt) => opt === doc.activeElement || opt.getAttribute('aria-selected') === 'true',
      ),
    onMatch: (opt) => {
      roving.setActive(opt, { focus: true });
      opt.scrollIntoView?.({ block: 'nearest' });
    },
  });

  function hideTopLayer() {
    if (supportsPopover && typeof listbox.hidePopover === 'function' && listbox.hasAttribute('popover')) {
      try {
        if (listbox.matches(':popover-open')) {
          listbox.hidePopover();
        }
      } catch {
        // Ignore fallback close error.
      }
    }
  }

  function finishClose() {
    hideTopLayer();
    listbox.hidden = true;
    delete listbox.dataset.closing;
    floatingCtrl?.destroy();
    floatingCtrl = null;
  }

  async function close({ restoreFocus = false, immediate = false } = {}) {
    if (!isOpen && !immediate) return;
    const token = ++closeToken;
    isOpen = false;
    rootEl.dataset.open = 'false';
    trigger.setAttribute('aria-expanded', 'false');
    delete listbox.dataset.open;
    triggerTypeahead.reset();
    listboxTypeahead.reset();

    openScope?.cleanup();
    openScope = null;
    removeEscape?.();
    removeEscape = null;

    if (restoreFocus && trigger.isConnected) {
      try {
        trigger.focus({ preventScroll: true });
      } catch {
        trigger.focus();
      }
    }

    if (immediate) {
      finishClose();
      return;
    }

    listbox.dataset.closing = 'true';
    const topLayerTransitions =
      supportsPopover && listbox.hasAttribute('popover') && supportsTopLayerExit();
    if (topLayerTransitions) {
      hideTopLayer();
    }

    await waitForAnimations(listbox, 250);
    if (token !== closeToken || isOpen) return;
    finishClose();
  }

  function open({ focusMode = 'selected' } = {}) {
    if (isDisabled()) return;
    if (isOpen) {
      syncListboxWidth();
      floatingCtrl?.update();
      return;
    }

    closeToken++;
    delete listbox.dataset.closing;
    isOpen = true;
    rootEl.dataset.interacted = 'true';
    rootEl.dataset.open = 'true';
    trigger.setAttribute('aria-expanded', 'true');

    syncListboxWidth();
    listbox.hidden = false;
    delete listbox.dataset.open;

    const estH = Math.min(280, Math.max(56, getOptions().length * 48 + 16));
    preassignPlacement(trigger, listbox, 'bottom-start', 4, 8, estH);

    if (supportsPopover && typeof listbox.showPopover === 'function' && listbox.hasAttribute('popover')) {
      try {
        if (!listbox.matches(':popover-open')) {
          listbox.showPopover();
        }
      } catch {
        // Fallback to fixed overlay CSS.
      }
    }

    floatingCtrl?.destroy();
    floatingCtrl = positionFloating(trigger, listbox, {
      placement: 'bottom-start',
      offset: 4,
      padding: 8,
      autoUpdate: true,
    });
    listbox.dataset.open = 'true';

    openScope?.cleanup();
    openScope = createScope();

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        if (!isOpen) return;
        syncListboxWidth();
        floatingCtrl?.update();
      });
      ro.observe(trigger);
      openScope.add(() => ro.disconnect());
    }

    openScope.on(
      doc,
      'pointerdown',
      (event) => {
        if (isOpen && !rootEl.contains(event.target) && !listbox.contains(event.target)) {
          close({ restoreFocus: false });
        }
      },
      true,
    );

    openScope.on(doc, 'focusin', (event) => {
      if (isOpen && event.target && !rootEl.contains(event.target) && !listbox.contains(event.target)) {
        close({ restoreFocus: false });
      }
    });

    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    });

    const enabled = getEnabledOptions();
    let targetOption = null;
    if (focusMode === 'first') {
      targetOption = enabled[0] || null;
    } else if (focusMode === 'last') {
      targetOption = enabled[enabled.length - 1] || null;
    } else {
      targetOption =
        enabled.find((opt) => opt.getAttribute('aria-selected') === 'true') || enabled[0] || null;
    }
    if (targetOption) {
      roving.setActive(targetOption, { focus: true });
      targetOption.scrollIntoView?.({ block: 'nearest' });
    }
  }

  applySelection(initialOption, false);
  rootEl.dataset.open = 'false';
  rootEl.classList.toggle('m3-select--disabled', isDisabled());
  const startInvalid = explicitError || initialMarkupError;
  if (!trigger.hasAttribute('aria-invalid')) {
    trigger.setAttribute('aria-invalid', startInvalid ? 'true' : 'false');
  }
  if (startInvalid) syncErrorState(true);

  scope.on(trigger, 'click', () => {
    if (isDisabled()) return;
    if (isOpen) close({ restoreFocus: false });
    else open({ focusMode: 'selected' });
  });

  scope.on(trigger, 'keydown', (event) => {
    if (isDisabled()) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open({ focusMode: 'selected' });
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      open({ focusMode: currentValue ? 'selected' : 'last' });
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      open({ focusMode: 'first' });
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      open({ focusMode: 'last' });
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (triggerTypeahead.handleKey(event.key)) {
        event.preventDefault();
      }
    }
  });

  scope.on(trigger, 'blur', () => {
    if (!isOpen && isRequired && currentValue === '' && rootEl.dataset.interacted === 'true') {
      syncErrorState(true);
    }
  });

  scope.on(listbox, 'click', (event) => {
    const option = event.target?.closest?.('[role="option"]');
    if (!option || !listbox.contains(option) || isDisabledElement(option)) return;
    applySelection(option, true);
    close({ restoreFocus: true });
  });

  scope.on(listbox, 'keydown', (event) => {
    const option = event.target?.closest?.('[role="option"]');
    if (event.key === 'Enter' || event.key === ' ') {
      if (option && !isDisabledElement(option)) {
        event.preventDefault();
        applySelection(option, true);
        close({ restoreFocus: true });
      }
      return;
    }
    if (event.key === 'Tab') {
      if (trigger.isConnected) {
        try {
          trigger.focus({ preventScroll: true });
        } catch {
          trigger.focus();
        }
      }
      close({ restoreFocus: false, immediate: true });
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (listboxTypeahead.handleKey(event.key)) {
        event.preventDefault();
      }
    }
  });

  const form = hiddenInput?.form || rootEl.closest('form');
  if (form) {
    scope.on(form, 'reset', () => {
      queueMicrotask(() => {
        explicitError = false;
        initialMarkupError = false;
        delete rootEl.dataset.interacted;
        syncErrorState(false);
        const resetOpt = getOptions().find((opt) => getOptionValue(opt) === defaultValue) || null;
        applySelection(resetOpt, false);
      });
    });
  }

  scope.add(() => {
    triggerTypeahead.reset();
    listboxTypeahead.reset();
    roving.destroy();
    for (const check of injectedChecks) {
      check.remove();
    }
    if (addedPopover) {
      listbox.removeAttribute('popover');
    }
    listbox.style.minWidth = '';
    if (outlineDom?.outline && outlineDom.outline.parentNode === trigger) {
      outlineDom.outline.remove();
      trigger.removeAttribute('data-m3-notched');
    }
    delete rootEl.dataset.hasLeading;
    delete rootEl.dataset.hasErrorText;
  });

  const instance = {
    element: rootEl,
    trigger,
    listbox,
    get value() {
      return currentValue;
    },
    set value(next) {
      const targetVal = next == null ? '' : String(next);
      const match = getOptions().find((opt) => getOptionValue(opt) === targetVal) || null;
      applySelection(match, false);
    },
    open,
    close,
    setError(flag, message) {
      explicitError = Boolean(flag);
      initialMarkupError = false;
      if (errorEl && typeof message === 'string') {
        errorEl.textContent = message;
      }
      syncErrorState(explicitError);
    },
    setDisabled(flag) {
      const disabled = Boolean(flag);
      trigger.disabled = disabled;
      rootEl.classList.toggle('m3-select--disabled', disabled);
      if (disabled) close({ restoreFocus: false, immediate: true });
    },
    destroy() {
      close({ restoreFocus: false, immediate: true });
      scope.cleanup();
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Select instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSelect(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createSelect(root);
    if (inst) instances.push(inst);
  }
  for (const node of root.querySelectorAll(SELECTOR)) {
    const inst = createSelect(node);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initSelect, SELECTOR);
