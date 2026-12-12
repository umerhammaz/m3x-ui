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

/**
 * Enhances a Material 3 Expressive Tabs widget with WAI-ARIA roving tabindex keyboard
 * navigation, spring-animated sliding active indicator bar, and automatic `[role="tabpanel"]` switching.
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

  function updateIndicator(activeTab = getActiveTab()) {
    if (!indicator || !activeTab) return;
    const listRect = tablist.getBoundingClientRect();
    if (listRect.width === 0) return;

    const targetEl = !isSecondary
      ? activeTab.querySelector('.m3-tabs__content') || activeTab
      : activeTab;
    const targetRect = targetEl.getBoundingClientRect();

    const width = isSecondary
      ? targetRect.width
      : Math.max(24, Math.min(activeTab.getBoundingClientRect().width, targetRect.width));

    const offsetX = targetRect.left - listRect.left + tablist.scrollLeft + (targetRect.width - width) / 2;

    indicator.style.width = `${Math.round(width)}px`;
    indicator.style.transform = `translateX(${Math.round(offsetX)}px)`;
  }

  function scrollTabIntoView(tab) {
    if (!tab || typeof tablist.scrollTo !== 'function') return;
    if (tablist.scrollWidth <= tablist.clientWidth) return;

    const listRect = tablist.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const targetLeft =
      tabRect.left - listRect.left + tablist.scrollLeft - (listRect.width - tabRect.width) / 2;

    tablist.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }

  let roving = null;

  function activateTab(tab, { emit = true, focus = false } = {}) {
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
    updateIndicator(tab);
    scrollTabIntoView(tab);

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
    onSelect: (nextTab) => activateTab(nextTab, { emit: true, focus: false }),
  });
  scope.add(() => roving.destroy());

  scope.on(tablist, 'click', (event) => {
    const tab = event.target?.closest?.('[role="tab"]');
    if (!tab || !tablist.contains(tab)) return;
    activateTab(tab, { emit: true, focus: false });
  });

  // Support find-in-page automatic reveal if panels use hidden="until-found"
  scope.on(el, 'beforematch', (event) => {
    const panel = event.target?.closest?.('[role="tabpanel"]');
    if (!panel || !panel.id) return;
    const ownerTab = getTabs().find((t) => t.getAttribute('aria-controls') === panel.id);
    if (ownerTab) {
      activateTab(ownerTab, { emit: true, focus: false });
    }
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => updateIndicator());
    ro.observe(tablist);
    scope.add(() => ro.disconnect());
  }

  const initialTab = getActiveTab();
  if (initialTab) {
    activateTab(initialTab, { emit: false, focus: false });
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
      return activateTab(tab, { emit: true, focus: false });
    },
    updateIndicator: () => updateIndicator(),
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
