import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'accordion';
const OPEN_DURATION_MS = 280;
const CLOSE_DURATION_MS = 230;
const CRITICALLY_DAMPED_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * Enhances a Material 3 Expressive segmented `<details>` Accordion with buttery
 * cross-browser critically-damped WAAPI expand/collapse choreography (zero overshoot,
 * fully interruptible mid-flight), optional exclusive single-open mode
 * (`data-m3-accordion="single"`), and programmatic controls.
 *
 * @param {HTMLElement} el
 * @param {{
 *   single?: boolean,
 *   onChange?: (detail: { item: HTMLDetailsElement, index: number, open: boolean }) => void,
 * }} [opts]
 */
export function createAccordion(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/accordion] createAccordion requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    single: explicitSingle = null,
    onChange = null,
  } = opts;

  const scope = createScope();
  const activeAnimations = new WeakMap();
  let singleMode =
    explicitSingle !== null
      ? Boolean(explicitSingle)
      : el.getAttribute('data-m3-accordion') === 'single';

  function getItems() {
    return Array.from(el.querySelectorAll(':scope > details.m3-accordion__item'));
  }

  function clearItemAnimation(item) {
    const entry = activeAnimations.get(item);
    if (entry) {
      activeAnimations.delete(item);
      try {
        entry.heightAnim?.cancel();
        entry.contentAnim?.cancel();
      } catch {
        // Ignore already-finished animation cancellation errors
      }
    }
    item.removeAttribute('data-m3-animating');
    item.style.removeProperty('height');
    item.style.removeProperty('overflow');
  }

  function animateOpen(item) {
    if (!item) return;

    const wasClosing = item.hasAttribute('data-m3-closing');
    const startHeight = item.offsetHeight;

    clearItemAnimation(item);
    item.removeAttribute('data-m3-closing');

    if (item.open && !wasClosing) return;

    const canAnimate =
      !prefersReducedMotion() &&
      typeof item.animate === 'function' &&
      startHeight > 0;

    if (!canAnimate) {
      item.open = true;
      return;
    }

    item.setAttribute('data-m3-animating', 'open');
    item.open = true;

    const endHeight = item.offsetHeight;
    if (Math.abs(endHeight - startHeight) < 1) {
      item.removeAttribute('data-m3-animating');
      return;
    }

    item.style.overflow = 'clip';
    const heightAnim = item.animate(
      [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
      { duration: OPEN_DURATION_MS, easing: CRITICALLY_DAMPED_EASING },
    );

    const content = item.querySelector(':scope > .m3-accordion__content');
    const contentAnim =
      content && typeof content.animate === 'function'
        ? content.animate(
            [
              { opacity: wasClosing ? 0.5 : 0, transform: 'translateY(-4px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 220, easing: CRITICALLY_DAMPED_EASING },
          )
        : null;

    const record = { heightAnim, contentAnim };
    activeAnimations.set(item, record);

    const finalize = () => {
      if (activeAnimations.get(item) !== record) return;
      activeAnimations.delete(item);
      item.removeAttribute('data-m3-animating');
      item.style.removeProperty('overflow');
    };

    heightAnim.addEventListener('finish', finalize, { once: true });
    heightAnim.addEventListener('cancel', finalize, { once: true });
  }

  function animateClose(item) {
    if (!item || !item.open) return;

    const startHeight = item.offsetHeight;
    clearItemAnimation(item);

    const summary = item.querySelector(':scope > summary');
    const endHeight = summary ? summary.offsetHeight : 0;

    const canAnimate =
      !prefersReducedMotion() &&
      typeof item.animate === 'function' &&
      startHeight > 0 &&
      endHeight > 0 &&
      startHeight > endHeight;

    if (!canAnimate) {
      item.removeAttribute('data-m3-closing');
      item.open = false;
      return;
    }

    item.setAttribute('data-m3-animating', 'close');
    item.setAttribute('data-m3-closing', 'true');
    item.style.overflow = 'clip';

    const heightAnim = item.animate(
      [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
      { duration: CLOSE_DURATION_MS, easing: CRITICALLY_DAMPED_EASING },
    );

    const content = item.querySelector(':scope > .m3-accordion__content');
    const contentAnim =
      content && typeof content.animate === 'function'
        ? content.animate(
            [
              { opacity: 1, transform: 'translateY(0)' },
              { opacity: 0, transform: 'translateY(-3px)' },
            ],
            { duration: 150, easing: CRITICALLY_DAMPED_EASING, fill: 'forwards' },
          )
        : null;

    const record = { heightAnim, contentAnim };
    activeAnimations.set(item, record);

    heightAnim.addEventListener(
      'finish',
      () => {
        if (activeAnimations.get(item) !== record) return;
        activeAnimations.delete(item);
        item.open = false;
        item.removeAttribute('data-m3-animating');
        item.removeAttribute('data-m3-closing');
        item.style.removeProperty('overflow');
        contentAnim?.cancel();
      },
      { once: true },
    );

    heightAnim.addEventListener(
      'cancel',
      () => {
        if (activeAnimations.get(item) !== record) return;
        activeAnimations.delete(item);
        item.removeAttribute('data-m3-animating');
        item.style.removeProperty('overflow');
      },
      { once: true },
    );
  }

  function closeSiblings(openedItem, { animate = true } = {}) {
    if (!singleMode) return;
    for (const item of getItems()) {
      if (item !== openedItem && item.open && !item.hasAttribute('data-m3-closing')) {
        if (animate) {
          animateClose(item);
        } else {
          clearItemAnimation(item);
          item.removeAttribute('data-m3-closing');
          item.open = false;
        }
      }
    }
  }

  // Intercept <summary> clicks (covers mouse, touch, Enter & Space) for smooth WAAPI expand/collapse.
  scope.on(el, 'click', (event) => {
    const summary = event.target?.closest?.('summary.m3-accordion__trigger');
    if (!summary || !el.contains(summary)) return;

    // Allow nested interactive elements inside a custom summary to behave natively.
    const nestedInteractive = event.target?.closest?.('a, button, input, select, textarea');
    if (nestedInteractive && nestedInteractive !== summary && summary.contains(nestedInteractive)) {
      return;
    }

    const item = summary.parentElement;
    if (!item || !getItems().includes(item)) return;

    event.preventDefault();
    const shouldOpen = !item.open || item.hasAttribute('data-m3-closing');

    if (shouldOpen) {
      closeSiblings(item, { animate: true });
      animateOpen(item);
    } else {
      animateClose(item);
    }
  });

  // `toggle` does not bubble on <details>, so capture at container level.
  // Also handles browser Find-in-Page (`beforematch`) and external `item.open = ...` updates.
  scope.on(
    el,
    'toggle',
    (event) => {
      const target = event.target;
      const items = getItems();
      if (!target || !items.includes(target)) return;

      if (target.open) {
        closeSiblings(target, { animate: true });
      }

      const index = items.indexOf(target);
      if (typeof onChange === 'function') {
        onChange({ item: target, index, open: target.open });
      }
      el.dispatchEvent(
        new CustomEvent('m3:accordion-change', {
          bubbles: true,
          detail: { item: target, index, open: target.open },
        }),
      );
    },
    { capture: true },
  );

  // Strip native `name` exclusivity conflicts when JS orchestrates smooth simultaneous close/open
  function stripManagedNames() {
    for (const item of getItems()) {
      if (item.hasAttribute('name')) {
        item.dataset.m3OrigName = item.getAttribute('name') || '';
        item.removeAttribute('name');
      }
    }
  }

  if (singleMode) {
    stripManagedNames();
    const firstOpen = getItems().find((item) => item.open);
    if (firstOpen) closeSiblings(firstOpen, { animate: false });
  }

  scope.add(() => {
    for (const item of getItems()) {
      clearItemAnimation(item);
      item.removeAttribute('data-m3-closing');
      if (item.dataset.m3OrigName) {
        item.setAttribute('name', item.dataset.m3OrigName);
        delete item.dataset.m3OrigName;
      }
    }
  });

  const instance = {
    el,
    isSingleMode: () => singleMode,
    setSingleMode(next) {
      singleMode = Boolean(next);
      if (singleMode) {
        el.setAttribute('data-m3-accordion', 'single');
        stripManagedNames();
        const firstOpen = getItems().find((item) => item.open);
        if (firstOpen) closeSiblings(firstOpen, { animate: true });
      } else {
        el.removeAttribute('data-m3-accordion');
      }
    },
    open(index) {
      const item = getItems()[index];
      if (!item) return false;
      closeSiblings(item, { animate: true });
      animateOpen(item);
      return true;
    },
    close(index) {
      const item = getItems()[index];
      if (!item) return false;
      animateClose(item);
      return true;
    },
    toggle(index) {
      const item = getItems()[index];
      if (!item) return false;
      const shouldOpen = !item.open || item.hasAttribute('data-m3-closing');
      if (shouldOpen) {
        closeSiblings(item, { animate: true });
        animateOpen(item);
      } else {
        animateClose(item);
      }
      return shouldOpen;
    },
    openAll() {
      if (singleMode) return;
      for (const item of getItems()) {
        animateOpen(item);
      }
    },
    closeAll() {
      for (const item of getItems()) {
        animateClose(item);
      }
    },
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-accordion` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initAccordion(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-accordion')).map((el) => createAccordion(el));
}

registerComponent(COMPONENT_NAME, initAccordion);
