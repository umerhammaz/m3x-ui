import {
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'app-bar';

function findScrollableAncestor(el, win) {
  let curr = el.parentElement;
  while (curr && curr !== el.ownerDocument?.body && curr !== el.ownerDocument?.documentElement) {
    if (win && typeof win.getComputedStyle === 'function') {
      const ov = win.getComputedStyle(curr).overflowY;
      if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') {
        return curr;
      }
    } else if (curr.classList?.contains('m3-app-bar-viewport')) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return win;
}

/**
 * Resolves the scroll container or window watched by an app bar.
 * Supports explicit Element/Window, CSS selector, `"parent"` / `"closest"`, or auto-detecting
 * an enclosing `.m3-app-bar-viewport`.
 *
 * @param {HTMLElement} el
 * @param {Window | Element | string | null | undefined} explicitTarget
 */
function resolveScrollTarget(el, explicitTarget) {
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);

  if (explicitTarget && typeof explicitTarget !== 'string') {
    return explicitTarget;
  }

  const selector =
    typeof explicitTarget === 'string'
      ? explicitTarget
      : el.getAttribute('data-m3-app-bar-scroll');

  if (selector === 'parent' || selector === 'closest') {
    return findScrollableAncestor(el, win);
  }

  if (selector && doc) {
    try {
      const matched = doc.querySelector(selector);
      if (matched) return matched;
    } catch {
      // Ignore invalid selector attributes cleanly
    }
  }

  const viewportHost = el.closest?.('.m3-app-bar-viewport');
  if (viewportHost) return viewportHost;

  return win;
}

/**
 * Enhances a Material 3 Expressive Top App Bar with scroll-triggered
 * `--md-sys-color-surface-container` background elevation and smooth
 * `--m3-app-bar-progress` collapse tracking for Medium & Large app bars.
 *
 * @param {HTMLElement} el
 * @param {{
 *   scrollTarget?: Window | HTMLElement | string | null,
 *   sentinel?: HTMLElement | string | null,
 *   threshold?: number,
 *   onScrollChange?: (scrolled: boolean) => void,
 * }} [opts]
 */
export function createAppBar(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/app-bar] createAppBar requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    scrollTarget: explicitTarget = null,
    sentinel: explicitSentinel = null,
    threshold = 4,
    onScrollChange = null,
  } = opts;

  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const scope = createScope();
  const scrollTarget = resolveScrollTarget(el, explicitTarget);
  const isStatic = el.getAttribute('data-m3-app-bar-static') === 'true';
  const isCollapsible = el.classList.contains('m3-app-bar--collapsible');
  const rowEl = el.querySelector(':scope > .m3-app-bar__row');

  const rawThreshold = el.getAttribute('data-m3-scroll-threshold');
  const parsedThreshold =
    rawThreshold !== null && rawThreshold.trim() !== '' && Number.isFinite(Number(rawThreshold))
      ? Number(rawThreshold)
      : threshold;

  let scrolled = el.classList.contains('m3-app-bar--scrolled') || el.getAttribute('data-scrolled') === 'true';
  let collapseRange = el.classList.contains('m3-app-bar--medium') ? 48 : 88;
  let lastProgress = null;
  let rafId = 0;

  function measureCollapseRange() {
    if (!isCollapsible || !rowEl) return;
    const totalHeight = el.offsetHeight;
    const rowHeight = rowEl.offsetHeight;
    if (totalHeight > rowHeight && rowHeight > 0) {
      collapseRange = Math.max(1, totalHeight - rowHeight);
      el.style.setProperty('--m3-app-bar-collapse-range', `${collapseRange}px`);
    }
  }

  function setScrolled(next) {
    const value = Boolean(next);
    if (value === scrolled && el.classList.contains('m3-app-bar--scrolled') === value) {
      return;
    }
    scrolled = value;
    el.classList.toggle('m3-app-bar--scrolled', value);
    if (value) {
      el.setAttribute('data-scrolled', 'true');
    } else {
      el.removeAttribute('data-scrolled');
    }

    if (typeof onScrollChange === 'function') {
      onScrollChange(value);
    }

    el.dispatchEvent(
      new CustomEvent('m3:app-bar-scroll', {
        bubbles: true,
        detail: { scrolled: value },
      }),
    );
  }

  function readScrollOffset() {
    if (!scrollTarget) return 0;
    if (scrollTarget === win) {
      return win.scrollY ?? doc?.documentElement?.scrollTop ?? 0;
    }
    return scrollTarget.scrollTop ?? 0;
  }

  function syncFromScroll() {
    rafId = 0;
    if (isStatic) return;
    const offset = readScrollOffset();
    if (isCollapsible) {
      const progress = Math.max(0, Math.min(1, offset / Math.max(1, collapseRange)));
      const formatted = progress.toFixed(4);
      if (formatted !== lastProgress) {
        lastProgress = formatted;
        el.style.setProperty('--m3-app-bar-progress', formatted);
        el.classList.toggle('m3-app-bar--collapsed', progress >= 0.98);
      }
    }
    setScrolled(offset > parsedThreshold);
  }

  function handleScroll() {
    if (rafId || typeof requestAnimationFrame !== 'function') {
      if (typeof requestAnimationFrame !== 'function') {
        syncFromScroll();
      }
      return;
    }
    rafId = requestAnimationFrame(syncFromScroll);
  }

  if (isCollapsible) {
    measureCollapseRange();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        measureCollapseRange();
        syncFromScroll();
      });
      ro.observe(el);
      scope.add(() => ro.disconnect());
    }
  }

  let sentinelEl = null;
  if (explicitSentinel && typeof explicitSentinel !== 'string') {
    sentinelEl = explicitSentinel;
  } else if (doc) {
    const sentinelSelector =
      typeof explicitSentinel === 'string' ? explicitSentinel : el.dataset.m3AppBarSentinel;
    if (sentinelSelector) {
      try {
        sentinelEl = doc.querySelector(sentinelSelector);
      } catch {
        sentinelEl = null;
      }
    }
  }

  if (!isStatic) {
    if (sentinelEl && !isCollapsible && typeof IntersectionObserver === 'function') {
      const observerRoot = scrollTarget && scrollTarget !== win ? scrollTarget : null;
      const observer = new IntersectionObserver(
        (entries) => {
          const latest = entries.at(-1);
          if (!latest) return;
          setScrolled(!latest.isIntersecting);
        },
        { root: observerRoot, threshold: [0] },
      );
      observer.observe(sentinelEl);
      scope.add(() => observer.disconnect());
    } else if (scrollTarget) {
      scope.on(scrollTarget, 'scroll', handleScroll, { passive: true });
      syncFromScroll();
    }
  }

  scope.add(() => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });

  const instance = {
    el,
    isScrolled: () => scrolled,
    setScrolled,
    refresh: () => {
      measureCollapseRange();
      syncFromScroll();
    },
    destroy() {
      scope.cleanup();
      el.style.removeProperty('--m3-app-bar-progress');
      el.style.removeProperty('--m3-app-bar-collapse-range');
      el.classList.remove('m3-app-bar--collapsed');
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-app-bar` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initAppBar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const elements = Array.from(root.querySelectorAll('.m3-app-bar'));
  return elements.map((el) => createAppBar(el));
}

registerComponent(COMPONENT_NAME, initAppBar, '.m3-app-bar');
