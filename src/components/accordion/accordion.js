import {
  createScope,
  deleteInstance,
  emit,
  getInstance,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'accordion';
const FALLBACK_EASING = 'cubic-bezier(0.2, 0, 0, 1)';
const ITEM_SELECTOR = ':scope > details.m3-accordion__item';

function parseDurationMs(raw, fallbackMs) {
  const s = raw?.trim();
  if (!s) return fallbackMs;
  const val = Number.parseFloat(s);
  return Number.isFinite(val) ? (s.endsWith('s') && !s.endsWith('ms') ? val * 1000 : val) : fallbackMs;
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
 * WAAPI expand/collapse choreography, batched layout reads, and optional single-open mode.
 *
 * @param {HTMLElement} el
 * @param {{ single?: boolean, onChange?: (detail: { item: HTMLDetailsElement, index: number, open: boolean }) => void }} [opts]
 */
export function createAccordion(el, opts = {}) {
  if (!el || el.nodeType !== 1) throw new TypeError('[m3x/accordion] createAccordion requires an HTMLElement.');
  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const { single: explicitSingle = null, onChange = null } = opts;
  const win = (el.ownerDocument || (typeof document !== 'undefined' ? document : null))?.defaultView || (typeof window !== 'undefined' ? window : null);
  const scope = createScope();
  const activeAnimations = new WeakMap();
  let singleMode = explicitSingle !== null ? Boolean(explicitSingle) : el.getAttribute('data-m3-accordion') === 'single';

  const getItems = () => queryElements(el, ITEM_SELECTOR);

  function getMotion() {
    let defaultDur = 230;
    let fastDur = 150;
    let easing = FALLBACK_EASING;
    if (typeof win?.getComputedStyle === 'function') {
      const st = win.getComputedStyle(el);
      defaultDur = parseDurationMs(st.getPropertyValue('--md-sys-motion-duration-default-effects'), 230);
      fastDur = parseDurationMs(st.getPropertyValue('--md-sys-motion-duration-fast-effects'), 150);
      easing = st.getPropertyValue('--md-sys-motion-easing-default-effects')?.trim() || easing;
    }
    return {
      openDur: Math.max(0, defaultDur),
      closeDur: Math.max(0, defaultDur * 0.9),
      inDur: Math.max(0, fastDur),
      outDur: Math.max(0, fastDur * 0.85),
      easing,
    };
  }

  function emitChange(target, open, items = getItems()) {
    const detail = { item: target, index: items.indexOf(target), open };
    onChange?.(detail);
    emit(el, 'm3:accordion-change', detail);
  }

  function clearItemAnim(item) {
    const rec = activeAnimations.get(item);
    if (rec) {
      activeAnimations.delete(item);
      try {
        rec.heightAnim?.cancel();
        rec.contentAnim?.cancel();
      } catch {
        // Ignore already-finished animation cancellation errors
      }
    }
    item.style.removeProperty('height');
    item.style.removeProperty('overflow');
  }

  function startPair(item, startH, endH, duration, contentDur, easing, keyframes, onFinish, fill) {
    item.style.overflow = 'clip';
    const heightAnim = runAnimate(item, [{ height: `${startH}px` }, { height: `${endH}px` }], { duration, easing });
    const content = item.querySelector(':scope > .m3-accordion__content');
    const contentAnim = typeof content?.animate === 'function'
      ? runAnimate(content, keyframes, { duration: contentDur, easing, ...(fill ? { fill } : {}) })
      : null;
    const rec = { heightAnim, contentAnim };
    activeAnimations.set(item, rec);
    const done = (finished) => {
      if (activeAnimations.get(item) !== rec) return;
      activeAnimations.delete(item);
      if (finished) onFinish?.(contentAnim);
      item.style.removeProperty('overflow');
    };
    heightAnim.addEventListener('finish', () => done(true), { once: true });
    heightAnim.addEventListener('cancel', () => done(false), { once: true });
  }

  function batchOpen(targets, allItems = getItems()) {
    const list = targets.filter((item) => item && (!item.open || item.hasAttribute('data-m3-closing')));
    if (!list.length) return;
    const motion = getMotion();
    const canTry = !prefersReducedMotion() && motion.openDur > 0;
    const plan = list.map((item) => ({ item, wasClosing: item.hasAttribute('data-m3-closing'), startH: item.offsetHeight }));
    for (const p of plan) {
      clearItemAnim(p.item);
      p.item.removeAttribute('data-m3-closing');
      p.item.open = true;
    }
    for (const p of plan) p.endH = p.item.offsetHeight;
    for (const { item, wasClosing, startH, endH } of plan) {
      if (canTry && typeof item.animate === 'function' && startH > 0 && Math.abs(endH - startH) >= 1) {
        startPair(item, startH, endH, motion.openDur, motion.inDur, motion.easing, [
          { opacity: wasClosing ? 0.5 : 0, transform: 'translateY(-4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ]);
      }
      if (wasClosing) emitChange(item, true, allItems);
    }
  }

  function batchClose(targets) {
    const list = targets.filter((item) => item?.open);
    if (!list.length) return;
    const motion = getMotion();
    const canTry = !prefersReducedMotion() && motion.closeDur > 0;
    const plan = list.map((item) => ({ item, startH: item.offsetHeight, summary: item.querySelector(':scope > summary') }));
    for (const p of plan) {
      clearItemAnim(p.item);
      p.item.setAttribute('data-m3-closing', 'true');
    }
    for (const p of plan) p.endH = p.summary ? p.summary.offsetHeight : 0;
    for (const { item, startH, endH } of plan) {
      if (!canTry || typeof item.animate !== 'function' || startH <= 0 || endH <= 0 || startH <= endH) {
        item.removeAttribute('data-m3-closing');
        item.open = false;
        continue;
      }
      startPair(item, startH, endH, motion.closeDur, motion.outDur, motion.easing, [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-3px)' },
      ], (contentAnim) => {
        item.open = false;
        item.removeAttribute('data-m3-closing');
        contentAnim?.cancel();
      }, 'forwards');
    }
  }

  function closeSiblings(openedItem, { animate = true, items = getItems() } = {}) {
    if (!singleMode) return;
    const targets = items.filter((item) => item !== openedItem && item.open && !item.hasAttribute('data-m3-closing'));
    if (!targets.length) return;
    if (animate) batchClose(targets);
    else for (const item of targets) { clearItemAnim(item); item.removeAttribute('data-m3-closing'); item.open = false; }
  }

  function setItemOpen(item, shouldOpen, items) {
    if (shouldOpen) {
      closeSiblings(item, { animate: true, items });
      batchOpen([item], items);
    } else {
      batchClose([item]);
    }
  }

  function stripNames(items = getItems()) {
    for (const item of items) {
      if (item.hasAttribute('name')) {
        item.dataset.m3OrigName = item.getAttribute('name') ?? '';
        item.removeAttribute('name');
      }
    }
  }

  function restoreNames(items = getItems()) {
    for (const item of items) {
      if ('m3OrigName' in item.dataset) {
        item.setAttribute('name', item.dataset.m3OrigName);
        delete item.dataset.m3OrigName;
      }
    }
  }

  el.setAttribute('data-m3-accordion-js', 'true');

  scope.on(el, 'click', (event) => {
    const summary = event.target?.closest?.('summary.m3-accordion__trigger');
    if (!summary || !el.contains(summary)) return;
    const nested = event.target?.closest?.('a, button, input, select, textarea');
    if (nested && nested !== summary && summary.contains(nested)) return;
    const items = getItems();
    const item = summary.parentElement;
    if (!item || !items.includes(item)) return;
    event.preventDefault();
    setItemOpen(item, !item.open || item.hasAttribute('data-m3-closing'), items);
  });

  scope.on(el, 'toggle', (event) => {
    const items = getItems();
    const target = event.target;
    if (!target || !items.includes(target)) return;
    if (target.open) closeSiblings(target, { animate: true, items });
    emitChange(target, target.open, items);
  }, { capture: true });

  if (singleMode) {
    const items = getItems();
    stripNames(items);
    const firstOpen = items.find((item) => item.open);
    if (firstOpen) closeSiblings(firstOpen, { animate: false, items });
  }

  scope.add(() => {
    const items = getItems();
    for (const item of items) {
      clearItemAnim(item);
      item.removeAttribute('data-m3-closing');
    }
    restoreNames(items);
    el.removeAttribute('data-m3-accordion-js');
  });

  const instance = {
    el,
    isSingleMode: () => singleMode,
    setSingleMode(next) {
      singleMode = Boolean(next);
      const items = getItems();
      if (singleMode) {
        el.setAttribute('data-m3-accordion', 'single');
        stripNames(items);
        const firstOpen = items.find((item) => item.open);
        if (firstOpen) closeSiblings(firstOpen, { animate: true, items });
      } else {
        el.removeAttribute('data-m3-accordion');
        restoreNames(items);
      }
    },
    open(index) {
      const items = getItems();
      const item = items[index];
      if (!item) return false;
      setItemOpen(item, true, items);
      return true;
    },
    close(index) {
      const item = getItems()[index];
      if (!item) return false;
      batchClose([item]);
      return true;
    },
    toggle(index) {
      const items = getItems();
      const item = items[index];
      if (!item) return false;
      const shouldOpen = !item.open || item.hasAttribute('data-m3-closing');
      setItemOpen(item, shouldOpen, items);
      return shouldOpen;
    },
    openAll() {
      if (singleMode) return;
      const items = getItems();
      batchOpen(items, items);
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
  return queryElements(root, '.m3-accordion').map((el) => createAccordion(el));
}

registerComponent(COMPONENT_NAME, initAccordion, '.m3-accordion');
