import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'accordion';
const FALLBACK_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

function parseDurationMs(raw, fallbackMs) {
  if (!raw) return fallbackMs;
  const trimmed = raw.trim();
  if (!trimmed) return fallbackMs;
  const val = Number.parseFloat(trimmed);
  if (!Number.isFinite(val)) return fallbackMs;
  return trimmed.endsWith('s') && !trimmed.endsWith('ms') ? val * 1000 : val;
}

function runAnimate(target, keyframes, options) {
  try {
    return target.animate(keyframes, options);
  } catch {
    return target.animate(keyframes, { ...options, easing: FALLBACK_EASING });
  }
}

/**
 * Enhances a Material 3 Expressive segmented `<details>` Accordion with critically-damped
 * WAAPI expand/collapse choreography reading live CSS motion tokens, batched O(1) DOM layout
 * reads across bulk openAll/closeAll, optional exclusive single-open mode, and programmatic controls.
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

  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const scope = createScope();
  const activeAnimations = new WeakMap();

  let singleMode =
    explicitSingle !== null
      ? Boolean(explicitSingle)
      : el.getAttribute('data-m3-accordion') === 'single';

  function getItems() {
    return Array.from(el.querySelectorAll(':scope > details.m3-accordion__item'));
  }

  function getMotionConfig() {
    let defaultDur = 230;
    let fastDur = 150;
    let easing = FALLBACK_EASING;

    if (win && typeof win.getComputedStyle === 'function') {
      const style = win.getComputedStyle(el);
      defaultDur = parseDurationMs(style.getPropertyValue('--md-sys-motion-duration-default-effects'), 230);
      fastDur = parseDurationMs(style.getPropertyValue('--md-sys-motion-duration-fast-effects'), 150);
      const tokenEasing = style.getPropertyValue('--md-sys-motion-easing-default-effects')?.trim();
      if (tokenEasing) easing = tokenEasing;
    }

    return {
      openDuration: Math.max(0, defaultDur),
      closeDuration: Math.max(0, defaultDur * 0.9),
      contentInDuration: Math.max(0, fastDur),
      contentOutDuration: Math.max(0, fastDur * 0.85),
      easing,
    };
  }

  function emitChange(target, isOpen) {
    const items = getItems();
    const index = items.indexOf(target);
    if (typeof onChange === 'function') {
      onChange({ item: target, index, open: isOpen });
    }
    el.dispatchEvent(
      new CustomEvent('m3:accordion-change', {
        bubbles: true,
        detail: { item: target, index, open: isOpen },
      }),
    );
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

  function batchOpen(items) {
    const candidates = items.filter((item) => item && (!item.open || item.hasAttribute('data-m3-closing')));
    if (candidates.length === 0) return;

    const motion = getMotionConfig();
    const reduced = prefersReducedMotion();

    // Pass 1: Read start heights before any open/attribute writes
    const plan = candidates.map((item) => ({
      item,
      wasClosing: item.hasAttribute('data-m3-closing'),
      startHeight: item.offsetHeight,
    }));

    // Pass 2: Cancel prior animations and flip [open] together
    for (const entry of plan) {
      clearItemAnimation(entry.item);
      entry.item.removeAttribute('data-m3-closing');
      if (!reduced && motion.openDuration > 0 && typeof entry.item.animate === 'function' && entry.startHeight > 0) {
        entry.item.setAttribute('data-m3-animating', 'open');
      }
      entry.item.open = true;
    }

    // Pass 3: Read end heights in a single layout pass
    for (const entry of plan) {
      entry.endHeight = entry.item.offsetHeight;
    }

    // Pass 4: Start WAAPI transitions + emit change when interrupted mid-close (native toggle won't fire)
    for (const entry of plan) {
      const { item, wasClosing, startHeight, endHeight } = entry;
      const canAnimate =
        !reduced &&
        motion.openDuration > 0 &&
        typeof item.animate === 'function' &&
        startHeight > 0 &&
        Math.abs(endHeight - startHeight) >= 1;

      if (!canAnimate) {
        item.removeAttribute('data-m3-animating');
      } else {
        item.style.overflow = 'clip';
        const heightAnim = runAnimate(
          item,
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: motion.openDuration, easing: motion.easing },
        );

        const content = item.querySelector(':scope > .m3-accordion__content');
        const contentAnim =
          content && typeof content.animate === 'function'
            ? runAnimate(
                content,
                [
                  { opacity: wasClosing ? 0.5 : 0, transform: 'translateY(-4px)' },
                  { opacity: 1, transform: 'translateY(0)' },
                ],
                { duration: motion.contentInDuration, easing: motion.easing },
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

      if (wasClosing) {
        emitChange(item, true);
      }
    }
  }

  function batchClose(items) {
    const candidates = items.filter((item) => item && item.open);
    if (candidates.length === 0) return;

    const motion = getMotionConfig();
    const reduced = prefersReducedMotion();

    // Pass 1: Read open start heights
    const plan = candidates.map((item) => ({
      item,
      startHeight: item.offsetHeight,
      summary: item.querySelector(':scope > summary'),
    }));

    // Pass 2: Mark closing state before reading collapsed summary target heights
    for (const entry of plan) {
      clearItemAnimation(entry.item);
      entry.item.setAttribute('data-m3-closing', 'true');
    }

    // Pass 3: Read summary target heights in one batch
    for (const entry of plan) {
      entry.endHeight = entry.summary ? entry.summary.offsetHeight : 0;
    }

    // Pass 4: Animate or close immediately
    for (const entry of plan) {
      const { item, startHeight, endHeight } = entry;
      const canAnimate =
        !reduced &&
        motion.closeDuration > 0 &&
        typeof item.animate === 'function' &&
        startHeight > 0 &&
        endHeight > 0 &&
        startHeight > endHeight;

      if (!canAnimate) {
        item.removeAttribute('data-m3-closing');
        item.open = false;
        continue;
      }

      item.setAttribute('data-m3-animating', 'close');
      item.style.overflow = 'clip';

      const heightAnim = runAnimate(
        item,
        [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
        { duration: motion.closeDuration, easing: motion.easing },
      );

      const content = item.querySelector(':scope > .m3-accordion__content');
      const contentAnim =
        content && typeof content.animate === 'function'
          ? runAnimate(
              content,
              [
                { opacity: 1, transform: 'translateY(0)' },
                { opacity: 0, transform: 'translateY(-3px)' },
              ],
              { duration: motion.contentOutDuration, easing: motion.easing, fill: 'forwards' },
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
  }

  function animateOpen(item) {
    if (item) batchOpen([item]);
  }

  function animateClose(item) {
    if (item) batchClose([item]);
  }

  function closeSiblings(openedItem, { animate = true } = {}) {
    if (!singleMode) return;
    const targets = getItems().filter(
      (item) => item !== openedItem && item.open && !item.hasAttribute('data-m3-closing'),
    );
    if (targets.length === 0) return;
    if (animate) {
      batchClose(targets);
    } else {
      for (const item of targets) {
        clearItemAnimation(item);
        item.removeAttribute('data-m3-closing');
        item.open = false;
      }
    }
  }

  // Intercept <summary> clicks (covers mouse, touch, Enter & Space) for smooth WAAPI expand/collapse.
  scope.on(el, 'click', (event) => {
    const summary = event.target?.closest?.('summary.m3-accordion__trigger');
    if (!summary || !el.contains(summary)) return;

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

      emitChange(target, target.open);
    },
    { capture: true },
  );

  function stripManagedNames() {
    for (const item of getItems()) {
      if (item.hasAttribute('name')) {
        item.dataset.m3OrigName = item.getAttribute('name') ?? '';
        item.removeAttribute('name');
      }
    }
  }

  function restoreManagedNames() {
    for (const item of getItems()) {
      if ('m3OrigName' in item.dataset) {
        item.setAttribute('name', item.dataset.m3OrigName);
        delete item.dataset.m3OrigName;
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
    }
    restoreManagedNames();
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
        restoreManagedNames();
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
      batchOpen(getItems());
    },
    closeAll() {
      batchClose(getItems());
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

registerComponent(COMPONENT_NAME, initAccordion, '.m3-accordion');
