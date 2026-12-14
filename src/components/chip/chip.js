import {
  announce,
  bindPressableKeys,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isDisabledElement,
  queryElements,
  registerComponent,
  setInstance,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'chip';
const SELECTOR = '[data-m3-chip], .m3-chip--filter, .m3-chip:has([data-m3-chip-remove])';
const SVG_NS = 'http://www.w3.org/2000/svg';

function ensureFilterCheckmark(element) {
  if (element.querySelector('.m3-chip__check, .m3-chip__checkmark')) return null;
  const doc = element.ownerDocument || document;
  const check = doc.createElement('span');
  check.className = 'm3-chip__check';
  check.setAttribute('aria-hidden', 'true');
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41Z');
  svg.appendChild(path);
  check.appendChild(svg);
  element.prepend(check);
  return check;
}

function getChipLabel(element) {
  const labelNode = element.querySelector('.m3-chip__label');
  return (labelNode ? labelNode.textContent : element.textContent).trim();
}

function findNextFocusTarget(chip) {
  const parent = chip.parentElement;
  if (!parent) return null;
  const all = Array.from(parent.querySelectorAll('.m3-chip'));
  const idx = all.indexOf(chip);
  const after = all.slice(idx + 1).find((n) => !isDisabledElement(n));
  if (after) return after;
  const before = all.slice(0, idx).reverse().find((n) => !isDisabledElement(n));
  return before || parent;
}

function focusElementSafe(target) {
  if (!target) return;
  if (target.matches('button, a[href], input, select, textarea, [tabindex]')) {
    target.focus({ preventScroll: true });
    return;
  }
  const child = target.querySelector('button, a[href], [tabindex]:not([tabindex="-1"])');
  if (child) {
    child.focus({ preventScroll: true });
    return;
  }
  if (typeof target.focus === 'function') {
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
    }
    target.focus({ preventScroll: true });
  }
}

/**
 * Enhances a Material 3 Expressive chip for filter toggle selection or input dismissal.
 *
 * @param {HTMLElement} element
 * @param {{ onChange?: (detail: { selected: boolean, value: string, chip: HTMLElement }) => void, onRemove?: (detail: { value: string, chip: HTMLElement }) => void }} [options]
 */
export function createChip(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const isFilter =
    element.classList.contains('m3-chip--filter') ||
    element.hasAttribute('aria-pressed') ||
    element.hasAttribute('aria-selected') ||
    element.dataset.m3Chip === 'filter';
  const removeBtn = element.querySelector('[data-m3-chip-remove]');
  let injectedCheck = null;
  let removing = false;

  function isSelected() {
    return (
      element.getAttribute('aria-pressed') === 'true' ||
      element.getAttribute('aria-selected') === 'true' ||
      element.classList.contains('is-selected') ||
      element.classList.contains('m3-chip--selected')
    );
  }

  function setSelected(nextSelected, { emit: shouldEmit = true } = {}) {
    if (isDisabledElement(element)) return isSelected();
    const selected = Boolean(nextSelected);
    if (isFilter) {
      if (element.hasAttribute('aria-selected') && !element.hasAttribute('aria-pressed')) {
        element.setAttribute('aria-selected', String(selected));
      } else {
        element.setAttribute('aria-pressed', String(selected));
      }
    }
    element.classList.toggle('is-selected', selected);
    if (!selected) {
      element.classList.remove('m3-chip--selected');
    }

    if (shouldEmit) {
      const detail = {
        selected,
        value: element.dataset.value || getChipLabel(element),
        chip: element,
      };
      options.onChange?.(detail);
      emit(element, 'm3:change', detail);
      emit(element, 'm3-chip:change', detail);
    }
    return selected;
  }

  async function remove() {
    if (isDisabledElement(element) || removing || element.classList.contains('is-removing')) {
      return false;
    }

    const label = getChipLabel(element);
    const detail = {
      value: element.dataset.value || label,
      chip: element,
    };

    const m3Ok = emit(element, 'm3:remove', detail, { cancelable: true });
    const legacyOk = emit(element, 'm3-chip:remove', detail, { cancelable: true });
    if (!m3Ok || !legacyOk) return false;

    removing = true;
    options.onRemove?.(detail);

    const nextFocus = findNextFocusTarget(element);
    element.classList.add('is-removing');

    await waitForAnimations(element, 150);
    if (scope.aborted) return true;

    element.remove();
    announce(`${label} removed`);
    if (nextFocus && nextFocus.isConnected) {
      focusElementSafe(nextFocus);
    }
    instance.destroy();
    return true;
  }

  if (isFilter) {
    injectedCheck = ensureFilterCheckmark(element);
    const initiallySelected = isSelected();
    if (!element.hasAttribute('aria-pressed') && !element.hasAttribute('aria-selected')) {
      element.setAttribute('aria-pressed', String(initiallySelected));
    }
    element.classList.toggle('is-selected', initiallySelected);

    scope.on(element, 'click', (event) => {
      if (isDisabledElement(element)) {
        event.preventDefault();
        return;
      }
      if (removeBtn && removeBtn.contains(event.target)) return;
      setSelected(!isSelected(), { emit: true });
    });

    if (element.tagName !== 'BUTTON') {
      bindPressableKeys(scope, element, null, {
        isDisabled: (n) => isDisabledElement(n) || Boolean(removeBtn?.contains(n)),
      });
    }
  }

  if (removeBtn) {
    scope.on(removeBtn, 'click', (event) => {
      event.stopPropagation();
      remove();
    });

    scope.on(element, 'keydown', (event) => {
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (event.target === removeBtn || event.target === element) {
          event.preventDefault();
          remove();
        }
      }
    });
  }

  scope.add(() => {
    removing = false;
    element.classList.remove('is-removing');
    if (injectedCheck && injectedCheck.parentNode === element) {
      injectedCheck.remove();
    }
  });

  const instance = {
    element,
    isSelected,
    setSelected: (selected) => setSelected(selected, { emit: true }),
    toggle: () => setSelected(!isSelected(), { emit: true }),
    remove,
    destroy() {
      scope.cleanup();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Initializes all interactive chips within `root`.
 * @param {ParentNode} [root=document]
 */
export function initChip(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).map((node) => createChip(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initChip, SELECTOR);
