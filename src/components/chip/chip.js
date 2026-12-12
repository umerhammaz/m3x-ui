import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'chip';
const REMOVE_DELAY_MS = 200;
const SVG_NS = 'http://www.w3.org/2000/svg';

function ensureFilterCheckmark(element) {
  if (element.querySelector('.m3-chip__check, .m3-chip__checkmark')) return;
  const doc = element.ownerDocument || document;
  const check = doc.createElement('span');
  check.className = 'm3-chip__check';
  check.setAttribute('aria-hidden', 'true');
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M5 12.5 9.5 17 19 7');
  svg.appendChild(path);
  check.appendChild(svg);
  element.prepend(check);
}

function isDisabledChip(element) {
  return (
    element.hasAttribute('disabled') ||
    element.getAttribute('aria-disabled') === 'true'
  );
}

function getChipLabel(element) {
  const labelNode = element.querySelector('.m3-chip__label');
  return (labelNode ? labelNode.textContent : element.textContent).trim();
}

function findNextFocusTarget(chip) {
  const parent = chip.parentElement;
  if (!parent) return null;
  const siblings = Array.from(parent.querySelectorAll('.m3-chip')).filter(
    (node) => node !== chip && !isDisabledChip(node),
  );
  if (siblings.length === 0) return parent;
  const all = Array.from(parent.querySelectorAll('.m3-chip'));
  const idx = all.indexOf(chip);
  const after = all.slice(idx + 1).find((n) => !isDisabledChip(n));
  if (after) return after;
  const before = all.slice(0, idx).reverse().find((n) => !isDisabledChip(n));
  return before || siblings[0];
}

function focusElementSafe(target) {
  if (!target) return;
  const focusable = target.matches('button, a[href], [tabindex]')
    ? target
    : target.querySelector('button, a[href], [tabindex]');
  if (focusable && typeof focusable.focus === 'function') {
    focusable.focus();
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
  let removeTimer = null;

  function isSelected() {
    return (
      element.getAttribute('aria-pressed') === 'true' ||
      element.getAttribute('aria-selected') === 'true' ||
      element.classList.contains('is-selected') ||
      element.classList.contains('m3-chip--selected')
    );
  }

  function setSelected(nextSelected, { emit = true } = {}) {
    if (isDisabledChip(element)) return isSelected();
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

    if (emit) {
      const detail = {
        selected,
        value: element.dataset.value || getChipLabel(element),
        chip: element,
      };
      options.onChange?.(detail);
      element.dispatchEvent(
        new CustomEvent('m3-chip:change', { bubbles: true, detail }),
      );
    }
    return selected;
  }

  function remove() {
    if (isDisabledChip(element) || element.classList.contains('is-removing')) return false;

    const label = getChipLabel(element);
    const detail = {
      value: element.dataset.value || label,
      chip: element,
    };

    const evt = new CustomEvent('m3-chip:remove', {
      bubbles: true,
      cancelable: true,
      detail,
    });
    element.dispatchEvent(evt);
    if (evt.defaultPrevented) return false;

    options.onRemove?.(detail);

    const nextFocus = findNextFocusTarget(element);
    const finalize = () => {
      if (scope.aborted) return;
      element.remove();
      announce(`${label} removed`);
      if (nextFocus && nextFocus.isConnected) {
        focusElementSafe(nextFocus);
      }
      instance.destroy();
    };

    if (prefersReducedMotion()) {
      finalize();
      return true;
    }

    // Lock current width for 1 frame so max-inline-size transitions smoothly to 0px.
    const width = element.getBoundingClientRect().width;
    if (width > 0) {
      element.style.maxInlineSize = `${Math.ceil(width)}px`;
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!scope.aborted) {
          element.classList.add('is-removing');
        }
      });
    } else {
      element.classList.add('is-removing');
    }
    removeTimer = setTimeout(finalize, REMOVE_DELAY_MS + 20);
    return true;
  }

  if (isFilter) {
    ensureFilterCheckmark(element);
    const initiallySelected = isSelected();
    if (!element.hasAttribute('aria-pressed') && !element.hasAttribute('aria-selected')) {
      element.setAttribute('aria-pressed', String(initiallySelected));
    }
    element.classList.toggle('is-selected', initiallySelected);

    scope.on(element, 'click', (event) => {
      if (isDisabledChip(element)) {
        event.preventDefault();
        return;
      }
      if (removeBtn && removeBtn.contains(event.target)) return;
      setSelected(!isSelected(), { emit: true });
    });

    scope.on(element, 'keydown', (event) => {
      if (element.tagName === 'BUTTON' || element.tagName === 'A') return;
      if (event.key === ' ' || event.key === 'Enter') {
        if (isDisabledChip(element)) return;
        if (removeBtn && removeBtn.contains(event.target)) return;
        event.preventDefault();
        setSelected(!isSelected(), { emit: true });
      }
    });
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
    if (removeTimer) {
      clearTimeout(removeTimer);
      removeTimer = null;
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
 * Initializes all interactive chips (`[data-m3-chip]`, `.m3-chip--filter`, and dismissible chips) within `root`.
 * @param {ParentNode} [root=document]
 */
export function initChip(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const selector = '[data-m3-chip], .m3-chip--filter, .m3-chip:has([data-m3-chip-remove])';
  const targets = [];
  if (root.nodeType === 1 && root.matches?.(selector)) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll(selector));
  return targets.map((node) => createChip(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initChip);
