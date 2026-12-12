import {
  createRovingTabindex,
  createScope,
  deleteInstance,
  el,
  escapeStack,
  getInstance,
  positionFloating,
  registerComponent,
  setInstance,
  uid,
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

/**
 * Creates an M3 Expressive Select combobox/listbox component with floating
 * positioning, roving tabindex keyboard navigation, Escape stack integration,
 * typeahead search, and a synchronized hidden `<input>` for native form submission.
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
  let isOpen = false;
  let floatingCtrl = null;
  let removeEscape = null;
  let outlineDom = null;
  let typeBuffer = '';
  let typeTimer = null;

  const isRequired = typeof opts.required === 'boolean'
    ? opts.required
    : rootEl.hasAttribute('data-required') || trigger.getAttribute('aria-required') === 'true';
  let manualError = typeof opts.error === 'boolean'
    ? opts.error
    : rootEl.classList.contains('m3-select--error');

  if (!trigger.id) trigger.id = uid('m3-sel');
  if (!listbox.id) listbox.id = uid('m3-sel-list');
  if (valueDisplay && !valueDisplay.id) valueDisplay.id = uid('m3-sel-val');
  if (labelEl) {
    if (!labelEl.id) labelEl.id = uid('m3-sel-label');
    if (labelEl.tagName === 'LABEL' && !labelEl.getAttribute('for')) {
      labelEl.setAttribute('for', trigger.id);
    }
  }
  if (errorEl && !errorEl.id) errorEl.id = uid('m3-sel-err');

  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listbox.id);
  if (isRequired) {
    trigger.setAttribute('aria-required', 'true');
  }
  if (labelEl && valueDisplay && !trigger.hasAttribute('aria-labelledby')) {
    trigger.setAttribute('aria-labelledby', `${labelEl.id} ${valueDisplay.id}`);
  }
  listbox.setAttribute('role', 'listbox');
  if (labelEl && !listbox.hasAttribute('aria-labelledby')) {
    listbox.setAttribute('aria-labelledby', labelEl.id);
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
    return getOptions().filter(
      (opt) => opt.getAttribute('aria-disabled') !== 'true' && !opt.hasAttribute('disabled'),
    );
  }

  function getOptionValue(opt) {
    return opt?.dataset?.value ?? opt?.getAttribute('data-value') ?? opt?.textContent?.trim() ?? '';
  }

  function getOptionLabel(opt) {
    const textNode = opt.querySelector('.m3-select__option-text');
    return (textNode ? textNode.textContent : opt.textContent).trim();
  }

  // Ensure every option has role="option" and a check icon slot.
  for (const opt of getOptions()) {
    opt.setAttribute('role', 'option');
    if (!opt.hasAttribute('aria-selected')) {
      opt.setAttribute('aria-selected', 'false');
    }
    if (!opt.querySelector('.m3-select__check')) {
      opt.appendChild(createCheckIcon());
    }
  }

  // Mount outlined transparent notch border.
  if (rootEl.classList.contains('m3-select--outlined') && !trigger.querySelector('.m3-select__outline')) {
    const labelText = labelEl ? labelEl.textContent.trim() : '';
    outlineDom = buildOutlineDom(labelText);
    trigger.prepend(outlineDom.outline);
    trigger.setAttribute('data-m3-notched', 'true');
  }

  const roving = createRovingTabindex(listbox, '[role="option"]', {
    orientation: 'vertical',
    wrap: true,
  });

  function isDisabled() {
    return rootEl.classList.contains('m3-select--disabled') ||
      trigger.disabled ||
      trigger.getAttribute('aria-disabled') === 'true';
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
  let currentValue = initialOption ? getOptionValue(initialOption) : (hiddenInput?.value || '');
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

    if (valueDisplay) {
      valueDisplay.textContent = nextLabel;
    }
    if (hiddenInput) {
      hiddenInput.value = nextVal;
    }
    rootEl.dataset.populated = nextVal !== '' || nextLabel !== '' ? 'true' : 'false';
    if (option) {
      roving.setActive(option, { focus: false });
    }

    if (nextVal !== '' && !manualError) {
      syncErrorState(false);
    }

    if (emit && changed) {
      const detail = { value: nextVal, label: nextLabel, option };
      rootEl.dispatchEvent(new CustomEvent('m3:change', { bubbles: true, detail }));
      rootEl.dispatchEvent(new Event('change', { bubbles: true }));
      hiddenInput?.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function close({ restoreFocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;
    rootEl.dataset.open = 'false';
    trigger.setAttribute('aria-expanded', 'false');
    listbox.dataset.open = 'false';
    listbox.hidden = true;

    floatingCtrl?.destroy();
    floatingCtrl = null;
    removeEscape?.();
    removeEscape = null;

    if (restoreFocus && trigger.isConnected) {
      trigger.focus();
    }
  }

  function open() {
    if (isOpen || isDisabled()) return;
    isOpen = true;
    rootEl.dataset.open = 'true';
    trigger.setAttribute('aria-expanded', 'true');

    const triggerRect = trigger.getBoundingClientRect();
    if (triggerRect.width > 0) {
      listbox.style.minWidth = `${Math.round(triggerRect.width)}px`;
    }

    listbox.hidden = false;
    listbox.dataset.open = 'true';

    floatingCtrl = positionFloating(trigger, listbox, {
      placement: 'bottom-start',
      offset: 4,
      padding: 8,
      autoUpdate: true,
    });

    removeEscape = escapeStack.push(() => {
      close({ restoreFocus: true });
    });

    const selected = getEnabledOptions().find((opt) => opt.getAttribute('aria-selected') === 'true') ||
      getEnabledOptions()[0];
    if (selected) {
      roving.setActive(selected, { focus: true });
      selected.scrollIntoView?.({ block: 'nearest' });
    }
  }

  function handleTypeahead(key, selectDirectly = false) {
    if (key.length !== 1 || /\s/.test(key)) return false;
    const enabled = getEnabledOptions();
    if (enabled.length === 0) return false;

    clearTimeout(typeTimer);
    const char = key.toLowerCase();
    const isRepeatChar = typeBuffer.length > 0 && typeBuffer === char;
    typeBuffer = isRepeatChar ? char : typeBuffer + char;
    typeTimer = setTimeout(() => {
      typeBuffer = '';
    }, 500);

    const activeIndex = enabled.findIndex(
      (opt) => opt === doc.activeElement || opt.getAttribute('aria-selected') === 'true',
    );
    const ordered = activeIndex >= 0
      ? [...enabled.slice(activeIndex + 1), ...enabled.slice(0, activeIndex + 1)]
      : enabled;

    let match = ordered.find((opt) => getOptionLabel(opt).toLowerCase().startsWith(typeBuffer));
    if (!match && typeBuffer.length > 1) {
      typeBuffer = char;
      match = ordered.find((opt) => getOptionLabel(opt).toLowerCase().startsWith(char));
    }

    if (!match) return false;

    if (selectDirectly) {
      applySelection(match, true);
    } else {
      roving.setActive(match, { focus: true });
      match.scrollIntoView?.({ block: 'nearest' });
    }
    return true;
  }

  applySelection(initialOption, false);
  rootEl.dataset.open = 'false';
  rootEl.classList.toggle('m3-select--disabled', isDisabled());
  if (!trigger.hasAttribute('aria-invalid')) {
    trigger.setAttribute('aria-invalid', manualError ? 'true' : 'false');
  }
  if (manualError) syncErrorState(true);

  scope.on(trigger, 'click', () => {
    if (isDisabled()) return;
    if (isOpen) close({ restoreFocus: false });
    else open();
  });

  scope.on(trigger, 'keydown', (event) => {
    if (isDisabled()) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (handleTypeahead(event.key, true)) {
        event.preventDefault();
      }
    }
  });

  scope.on(trigger, 'blur', () => {
    // Validate required select if user touched/opened and left empty.
    if (!isOpen && isRequired && currentValue === '' && rootEl.dataset.interacted === 'true') {
      syncErrorState(true);
    }
  });

  scope.on(trigger, 'focus', () => {
    rootEl.dataset.interacted = 'true';
  });

  scope.on(listbox, 'click', (event) => {
    const option = event.target?.closest?.('[role="option"]');
    if (!option || !listbox.contains(option)) return;
    if (option.getAttribute('aria-disabled') === 'true') return;
    applySelection(option, true);
    close({ restoreFocus: true });
  });

  scope.on(listbox, 'keydown', (event) => {
    const option = event.target?.closest?.('[role="option"]');
    if (event.key === 'Enter' || event.key === ' ') {
      if (option && option.getAttribute('aria-disabled') !== 'true') {
        event.preventDefault();
        applySelection(option, true);
        close({ restoreFocus: true });
      }
      return;
    }
    if (event.key === 'Tab') {
      close({ restoreFocus: false });
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
      if (handleTypeahead(event.key, false)) {
        event.preventDefault();
      }
    }
  });

  scope.on(doc, 'pointerdown', (event) => {
    if (isOpen && !rootEl.contains(event.target)) {
      close({ restoreFocus: false });
    }
  });

  const form = hiddenInput?.form || rootEl.closest('form');
  if (form) {
    scope.on(form, 'reset', () => {
      manualError = false;
      delete rootEl.dataset.interacted;
      syncErrorState(false);
      const resetOpt = getOptions().find((opt) => getOptionValue(opt) === defaultValue) || null;
      applySelection(resetOpt, false);
    });
  }

  scope.add(() => {
    clearTimeout(typeTimer);
    floatingCtrl?.destroy();
    removeEscape?.();
    roving.destroy();
    if (outlineDom?.outline && outlineDom.outline.parentNode === trigger) {
      outlineDom.outline.remove();
      trigger.removeAttribute('data-m3-notched');
    }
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
      manualError = Boolean(flag);
      if (errorEl && typeof message === 'string') {
        errorEl.textContent = message;
      }
      syncErrorState(manualError);
    },
    setDisabled(flag) {
      const disabled = Boolean(flag);
      trigger.disabled = disabled;
      rootEl.classList.toggle('m3-select--disabled', disabled);
      if (disabled) close({ restoreFocus: false });
    },
    destroy() {
      close({ restoreFocus: false });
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

registerComponent(COMPONENT_NAME, initSelect);
