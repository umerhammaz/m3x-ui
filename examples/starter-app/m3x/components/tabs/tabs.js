import {
  createRovingTabindex,
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'tabs';
const INDICATOR_BASE_WIDTH = 100;

/**
 * Enhances a Material 3 Expressive Tabs widget with WAI-ARIA roving tabindex keyboard
 * navigation, pure-GPU `translateX() scaleX()` spring-animated sliding active indicator
 * (zero width reflow, zero initial paint flicker), and automatic `[role="tabpanel"]` switching.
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
  let readyRaf1 = 0;
  let readyRaf2 = 0;
  let resizeRaf = 0;
  let destroyed = false;

  function getTabs() {
    return Array.from(tablist.querySelectorAll('[role="tab"]'));
  }

  function resolvePanel(tab) {
    const panelId = tab?.getAttribute('aria-controls');
    if (!panelId) return null;
    return (
      el.querySelector(`#${CSS.escape(panelId)}`) ||
      doc?.getElementById(panelId) ||
      null
    );
  }

  function getActiveTab() {
    const tabs = getTabs();
    return (
      tabs.find((t) => t.getAttribute('aria-selected') === 'true' || t.classList.contains('is-active')) ??
      tabs.find((t) => !t.hasAttribute('disabled') && t.getAttribute('aria-disabled') !== 'true') ??
      null
    );
  }

  function computeIndicatorMetrics(activeTab) {
    const tabWidth = activeTab.offsetWidth;
    if (tabWidth > 0) {
      if (isSecondary) {
        return { x: activeTab.offsetLeft, width: tabWidth };
      }
      const contentEl = activeTab.querySelector('.m3-tabs__content');
      const rawContentWidth = contentEl ? contentEl.offsetWidth : tabWidth;
      const width = Math.max(24, Math.min(tabWidth, rawContentWidth));
      const x = activeTab.offsetLeft + (tabWidth - width) / 2;
      return { x, width };
    }

    // Fallback when offsetWidth is unavailable (e.g., synthetic DOM)
    const listRect = tablist.getBoundingClientRect();
    if (listRect.width === 0) return null;

    const targetEl = !isSecondary
      ? activeTab.querySelector('.m3-tabs__content') || activeTab
      : activeTab;
    const targetRect = targetEl.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    const width = isSecondary
      ? targetRect.width
      : Math.max(24, Math.min(tabRect.width, targetRect.width));
    const x = targetRect.left - listRect.left + tablist.scrollLeft + (targetRect.width - width) / 2;
    return { x, width };
  }

  function updateIndicator(activeTab = getActiveTab(), { animate = true } = {}) {
    if (!indicator || !activeTab || destroyed) return;

    const metrics = computeIndicatorMetrics(activeTab);
    if (!metrics || metrics.width <= 0) return;

    const wasReady = indicator.classList.contains('is-ready');
    if (!animate && wasReady) {
      indicator.classList.remove('is-ready');
    }

    const scaleX = metrics.width / INDICATOR_BASE_WIDTH;
    indicator.style.transform = `translateX(${metrics.x.toFixed(2)}px) scaleX(${scaleX.toFixed(5)})`;
    indicator.classList.add('is-positioned');

    if (!animate && wasReady) {
      // Force style commit before re-enabling transitions on next frame
      void indicator.offsetWidth;
      if (typeof requestAnimationFrame === 'function') {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => {
          if (!destroyed && indicator) indicator.classList.add('is-ready');
        });
      } else {
        indicator.classList.add('is-ready');
      }
    }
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

  function scrollTabIntoView(tab, { instant = false } = {}) {
    if (!tab || typeof tablist.scrollTo !== 'function') return;
    if (tablist.scrollWidth <= tablist.clientWidth + 1) return;

    const listRect = tablist.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const targetLeft =
      tabRect.left - listRect.left + tablist.scrollLeft - (listRect.width - tabRect.width) / 2;

    tablist.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }

  let roving = null;

  function activateTab(tab, { emit = true, focus = false, animate = true } = {}) {
    const tabs = getTabs();
    if (!tab || !tabs.includes(tab)) return null;
    if (tab.hasAttribute('disabled') || tab.getAttribute('aria-disabled') === 'true') {
      return null;
    }

    let activePanel = null;
    for (const candidate of tabs) {
      const selected = candidate === tab;
      candidate.setAttribute('aria-selected', selected ? 'true' : 'false');
      candidate.classList.toggle('is-active', selected);

      const panel = resolvePanel(candidate);
      if (panel) {
        panel.hidden = !selected;
        if (selected) activePanel = panel;
      }
    }

    roving?.setActive(tab, { focus });
    updateIndicator(tab, { animate });
    scrollTabIntoView(tab, { instant: !animate });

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
    const ownerTab = getTabs().find((t) => t.getAttribute('aria-controls') === panel.id);
    if (ownerTab) {
      activateTab(ownerTab, { emit: true, focus: false, animate: true });
    }
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => updateIndicator(getActiveTab(), { animate: false }));
    ro.observe(tablist);
    scope.add(() => ro.disconnect());
  }

  if (doc?.fonts?.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(() => {
      if (!destroyed) updateIndicator(getActiveTab(), { animate: false });
    });
  }

  scope.add(() => {
    destroyed = true;
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(readyRaf1);
      cancelAnimationFrame(readyRaf2);
      cancelAnimationFrame(resizeRaf);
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

registerComponent(COMPONENT_NAME, initTabs);
