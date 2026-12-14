import {
  createRovingTabindex,
  createScope,
  deleteInstance,
  getInstance,
  isDisabledElement,
  isRtl,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'tabs';
const INDICATOR_BASE_WIDTH = 48;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), details > summary, [contenteditable="true"]';

function hasFocusableDescendant(panel) {
  return Boolean(panel.querySelector?.(FOCUSABLE_SELECTOR));
}

/**
 * Enhances a Material 3 Expressive Tabs widget with WAI-ARIA roving tabindex keyboard
 * navigation, crisp rounded-cap sliding active indicator, RTL scroll/indicator geometry,
 * `hidden="until-found"` (`beforematch`) find-in-page support, and automatic panel `tabindex`.
 *
 * @param {HTMLElement} el
 * @param {{
 *   onChange?: (detail: { index: number, tab: HTMLElement, panel: HTMLElement | null }) => void,
 * }} [opts]
 */
export function createTabs(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/tabs] createTabs requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const { onChange = null } = opts;
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const scope = createScope();

  const tablist = el.querySelector('[role="tablist"]') || el.querySelector('.m3-tabs__tablist');
  if (!tablist) {
    const noop = {
      el,
      select() {},
      updateIndicator() {},
      getActiveIndex: () => -1,
      destroy() {
        scope.cleanup();
        deleteInstance(el, COMPONENT_NAME);
      },
    };
    setInstance(el, COMPONENT_NAME, noop);
    return noop;
  }

  let indicator = tablist.querySelector('.m3-tabs__indicator');
  if (!indicator && doc) {
    indicator = doc.createElement('span');
    indicator.className = 'm3-tabs__indicator';
    indicator.setAttribute('aria-hidden', 'true');
    tablist.appendChild(indicator);
  }

  const isSecondary = el.classList.contains('m3-tabs--secondary');
  const untilFoundPanels = new WeakSet();
  const managedTabindexPanels = new Set();

  let readyRaf1 = 0;
  let readyRaf2 = 0;
  let resizeRaf1 = 0;
  let resizeRaf2 = 0;
  let roRaf = 0;
  let destroyed = false;

  function getTabs() {
    return Array.from(tablist.querySelectorAll('[role="tab"]'));
  }

  function resolvePanel(tab) {
    const panelId = tab?.getAttribute('aria-controls');
    if (!panelId) return null;
    try {
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(panelId) : panelId;
      return el.querySelector(`#${escaped}`) || doc?.getElementById(panelId) || null;
    } catch {
      return doc?.getElementById(panelId) || null;
    }
  }

  for (const tab of getTabs()) {
    const panel = resolvePanel(tab);
    if (panel && (panel.getAttribute('hidden') === 'until-found' || panel.hasAttribute('data-m3-until-found'))) {
      untilFoundPanels.add(panel);
    }
  }

  function getActiveTab() {
    const tabs = getTabs();
    return (
      tabs.find((t) => t.getAttribute('aria-selected') === 'true' || t.classList.contains('is-active')) ??
      tabs.find((t) => !isDisabledElement(t)) ??
      null
    );
  }

  function computeIndicatorMetrics(activeTab) {
    const listRect = tablist.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    if (listRect.width <= 0 || tabRect.width <= 0) {
      // Fallback for synthetic DOMs without getBoundingClientRect dimensions
      const tabWidth = activeTab.offsetWidth;
      if (tabWidth <= 0) return null;
      const contentEl = !isSecondary ? activeTab.querySelector('.m3-tabs__content') : null;
      const rawContentWidth = contentEl ? contentEl.offsetWidth : tabWidth;
      const width = isSecondary ? tabWidth : Math.max(24, Math.min(tabWidth, rawContentWidth));
      const x = isRtl(tablist)
        ? -(tablist.scrollWidth - activeTab.offsetLeft - tabWidth + (tabWidth - width) / 2)
        : activeTab.offsetLeft + (tabWidth - width) / 2;
      return { x, width };
    }

    const contentEl = !isSecondary ? activeTab.querySelector('.m3-tabs__content') : null;
    const targetRect = contentEl ? contentEl.getBoundingClientRect() : tabRect;
    const rawContentWidth = targetRect.width > 0 ? targetRect.width : tabRect.width;
    const width = isSecondary ? tabRect.width : Math.max(24, Math.min(tabRect.width, rawContentWidth));

    if (isRtl(tablist)) {
      const targetStart = targetRect.right - (targetRect.width - width) / 2;
      const listContentStart = listRect.right - tablist.scrollLeft;
      return { x: targetStart - listContentStart, width };
    }

    const targetStart = targetRect.left + (targetRect.width - width) / 2;
    const listContentStart = listRect.left - tablist.scrollLeft;
    return { x: targetStart - listContentStart, width };
  }

  function applyIndicatorMetrics(metrics, { animate = true } = {}) {
    if (!indicator || !metrics || metrics.width <= 0 || destroyed) return;

    const wasReady = indicator.classList.contains('is-ready');
    if (!animate && wasReady) {
      indicator.classList.remove('is-ready');
    }

    const scale = metrics.width / INDICATOR_BASE_WIDTH;
    indicator.style.transform = `translateX(${metrics.x.toFixed(2)}px) scaleX(${scale.toFixed(4)})`;
    indicator.classList.add('is-positioned');

    if (!animate && wasReady) {
      if (typeof requestAnimationFrame === 'function') {
        cancelAnimationFrame(resizeRaf1);
        cancelAnimationFrame(resizeRaf2);
        resizeRaf1 = requestAnimationFrame(() => {
          resizeRaf2 = requestAnimationFrame(() => {
            if (!destroyed && indicator) indicator.classList.add('is-ready');
          });
        });
      } else {
        indicator.classList.add('is-ready');
      }
    }
  }

  function updateIndicator(activeTab = getActiveTab(), { animate = true } = {}) {
    if (!indicator || !activeTab || destroyed) return;
    applyIndicatorMetrics(computeIndicatorMetrics(activeTab), { animate });
  }

  function enableIndicatorTransitionsAfterPaint() {
    if (!indicator || typeof requestAnimationFrame !== 'function') {
      indicator?.classList.add('is-ready');
      return;
    }
    readyRaf1 = requestAnimationFrame(() => {
      updateIndicator(getActiveTab(), { animate: false });
      readyRaf2 = requestAnimationFrame(() => {
        if (!destroyed && indicator) {
          indicator.classList.add('is-ready');
        }
      });
    });
  }

  function computeScrollTarget(tab) {
    if (!tab || typeof tablist.scrollTo !== 'function') return null;
    if (tablist.scrollWidth <= tablist.clientWidth + 1) return null;

    const listRect = tablist.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const deltaX = tabRect.left + tabRect.width / 2 - (listRect.left + listRect.width / 2);
    const maxScroll = Math.max(0, tablist.scrollWidth - tablist.clientWidth);
    const rawTarget = tablist.scrollLeft + deltaX;
    return isRtl(tablist)
      ? Math.max(-maxScroll, Math.min(0, rawTarget))
      : Math.max(0, Math.min(maxScroll, rawTarget));
  }

  function scrollToTarget(targetLeft, { instant = false } = {}) {
    if (targetLeft === null) return;
    tablist.scrollTo({
      left: targetLeft,
      behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }

  function syncPanelState(panel, selected) {
    if (panel.getAttribute('hidden') === 'until-found' || panel.hasAttribute('data-m3-until-found')) {
      untilFoundPanels.add(panel);
    }
    if (selected) {
      panel.removeAttribute('hidden');
      if (!panel.hasAttribute('tabindex') && !hasFocusableDescendant(panel)) {
        panel.setAttribute('tabindex', '0');
        managedTabindexPanels.add(panel);
      }
    } else {
      if (untilFoundPanels.has(panel)) {
        panel.setAttribute('hidden', 'until-found');
      } else {
        panel.hidden = true;
      }
      if (managedTabindexPanels.has(panel)) {
        panel.removeAttribute('tabindex');
        managedTabindexPanels.delete(panel);
      }
    }
  }

  let roving = null;

  function activateTab(tab, { emit = true, focus = false, animate = true } = {}) {
    const tabs = getTabs();
    if (!tab || !tabs.includes(tab) || isDisabledElement(tab)) {
      return null;
    }

    let activePanel = null;
    for (const candidate of tabs) {
      const selected = candidate === tab;
      candidate.setAttribute('aria-selected', selected ? 'true' : 'false');
      candidate.classList.toggle('is-active', selected);

      const panel = resolvePanel(candidate);
      if (panel) {
        syncPanelState(panel, selected);
        if (selected) activePanel = panel;
      }
    }

    roving?.setActive(tab, { focus });
    // Read all layout metrics before writing indicator styles or scrolling (zero forced sync layout)
    const indicatorMetrics = indicator && !destroyed ? computeIndicatorMetrics(tab) : null;
    const scrollTarget = computeScrollTarget(tab);
    applyIndicatorMetrics(indicatorMetrics, { animate });
    scrollToTarget(scrollTarget, { instant: !animate });

    const index = tabs.indexOf(tab);
    if (emit) {
      if (typeof onChange === 'function') {
        onChange({ index, tab, panel: activePanel });
      }
      el.dispatchEvent(
        new CustomEvent('m3:tabs-change', {
          bubbles: true,
          detail: { index, tab, panel: activePanel },
        }),
      );
    }

    return tab;
  }

  roving = createRovingTabindex(tablist, '[role="tab"]', {
    orientation: 'horizontal',
    wrap: true,
    onSelect: (nextTab) => activateTab(nextTab, { emit: true, focus: false, animate: true }),
  });
  scope.add(() => roving.destroy());

  scope.on(tablist, 'click', (event) => {
    const tab = event.target?.closest?.('[role="tab"]');
    if (!tab || !tablist.contains(tab)) return;
    activateTab(tab, { emit: true, focus: false, animate: true });
  });

  // Support find-in-page automatic reveal if panels use hidden="until-found"
  scope.on(el, 'beforematch', (event) => {
    const panel = event.target?.closest?.('[role="tabpanel"]');
    if (!panel || !panel.id) return;
    untilFoundPanels.add(panel);
    const ownerTab = getTabs().find((t) => t.getAttribute('aria-controls') === panel.id);
    if (ownerTab) {
      activateTab(ownerTab, { emit: true, focus: false, animate: true });
    }
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (destroyed) return;
      if (typeof requestAnimationFrame === 'function') {
        if (roRaf) return;
        roRaf = requestAnimationFrame(() => {
          roRaf = 0;
          if (!destroyed) updateIndicator(getActiveTab(), { animate: false });
        });
      } else {
        updateIndicator(getActiveTab(), { animate: false });
      }
    });
    ro.observe(tablist);
    for (const tab of getTabs()) {
      ro.observe(tab);
    }
    scope.add(() => ro.disconnect());
  }

  if (doc?.fonts?.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(() => {
      if (!destroyed) updateIndicator(getActiveTab(), { animate: false });
    });
  }

  scope.add(() => {
    destroyed = true;
    for (const panel of managedTabindexPanels) {
      panel.removeAttribute('tabindex');
    }
    managedTabindexPanels.clear();
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(readyRaf1);
      cancelAnimationFrame(readyRaf2);
      cancelAnimationFrame(resizeRaf1);
      cancelAnimationFrame(resizeRaf2);
      cancelAnimationFrame(roRaf);
      roRaf = 0;
    }
  });

  const initialTab = getActiveTab();
  if (initialTab) {
    activateTab(initialTab, { emit: false, focus: false, animate: false });
    enableIndicatorTransitionsAfterPaint();
  }

  const instance = {
    el,
    getActiveIndex: () => getTabs().indexOf(getActiveTab()),
    select(target) {
      const tabs = getTabs();
      const tab =
        typeof target === 'number'
          ? tabs[target]
          : typeof target === 'string'
            ? tabs.find((t) => t.id === target || t.dataset.value === target)
            : target;
      return activateTab(tab, { emit: true, focus: false, animate: true });
    },
    updateIndicator: () => updateIndicator(getActiveTab(), { animate: false }),
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-tabs` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initTabs(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-tabs')).map((el) => createTabs(el));
}

registerComponent(COMPONENT_NAME, initTabs, '.m3-tabs');
