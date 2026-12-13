import {
  announce,
  createScope,
  deleteInstance,
  escapeStack,
  getInstance,
  registerComponent,
  setInstance,
  uid,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'search-bar';
const SELECTOR = '.m3-search-bar, [data-m3-search-bar]';

/**
 * Creates an M3 Expressive Search Bar controller with docked overlay Search View,
 * live case-insensitive filtering of `[data-m3-search-item]`, clear action,
 * keyboard arrow navigation, polite live announcements, and Escape dismissal.
 *
 * @param {HTMLElement} rootEl
 * @param {{ openOnFocus?: boolean }} [opts]
 */
export function createSearchBar(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const input = rootEl.querySelector('.m3-search-bar__input, input[type="search"], input[type="text"]');
  const leadingBtn = rootEl.querySelector('.m3-search-bar__leading');
  const clearBtn = rootEl.querySelector('.m3-search-bar__clear, [data-m3-clear]');
  const view = rootEl.querySelector('[data-m3-search-view], .m3-search-bar__view');
  const emptyState = rootEl.querySelector('[data-m3-search-empty], .m3-search-bar__empty');

  if (!input) return null;

  const scope = createScope();
  const doc = rootEl.ownerDocument || document;
  const openOnFocus = opts.openOnFocus ?? rootEl.dataset.openOnFocus !== 'false';
  let isOpen = false;
  let suppressFocusOpen = false;
  let suppressNextInput = false;
  let removeEscape = null;
  let announceTimer = null;
  let closeToken = 0;

  if (!input.id) input.id = uid('m3-sb-input');
  if (view && !view.id) view.id = uid('m3-sb-view');
  if (view) {
    if (!input.hasAttribute('role')) input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', view.id);
    input.setAttribute('aria-expanded', 'false');
  }

  function getItems() {
    if (!view) return [];
    return Array.from(view.querySelectorAll('[data-m3-search-item]'));
  }

  function getVisibleItems() {
    return getItems().filter((item) => !item.hidden);
  }

  function getItemText(item) {
    return (item.dataset.searchText || item.textContent || '').trim();
  }

  function getItemSelectValue(item) {
    const titleEl = item.querySelector('.m3-search-bar__item-title');
    return item.dataset.value || (titleEl ? titleEl.textContent.trim() : item.textContent.trim());
  }

  function syncClearButton() {
    if (!clearBtn) return;
    clearBtn.hidden = input.value.length === 0 || input.disabled;
  }

  function filterItems({ announceMatches = false, emit = true } = {}) {
    const query = input.value.trim().toLowerCase();
    const items = getItems();
    let visibleCount = 0;

    for (const item of items) {
      const text = getItemText(item).toLowerCase();
      const matches = query === '' || text.includes(query);
      const listItem = item.closest('[role="listitem"]');
      if (listItem && view?.contains(listItem)) {
        listItem.hidden = !matches;
      }
      item.hidden = !matches;
      if (matches) visibleCount += 1;
    }

    if (emptyState) {
      emptyState.hidden = visibleCount > 0 || items.length === 0;
    }

    if (announceMatches && isOpen) {
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => {
        const msg =
          visibleCount === 0
            ? 'No matching results'
            : `${visibleCount} ${visibleCount === 1 ? 'result' : 'results'} available`;
        announce(msg, 'polite');
      }, 250);
    }

    if (emit) {
      rootEl.dispatchEvent(
        new CustomEvent('m3:search', {
          bubbles: true,
          detail: { query: input.value, count: visibleCount },
        }),
      );
    }
  }

  function pushEscapeHandler() {
    removeEscape?.();
    removeEscape = escapeStack.push((event) => {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    });
  }

  function open() {
    if (!view || isOpen) return;
    closeToken++;
    isOpen = true;
    delete view.dataset.closing;
    rootEl.dataset.open = 'true';
    view.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (leadingBtn) {
      leadingBtn.setAttribute('aria-label', 'Close search');
    }
    filterItems({ announceMatches: false, emit: false });
    pushEscapeHandler();
  }

  async function close({ restoreFocus = false, immediate = false } = {}) {
    if (!isOpen && !immediate) return;
    const token = ++closeToken;
    isOpen = false;
    rootEl.dataset.open = 'false';
    input.setAttribute('aria-expanded', 'false');
    if (leadingBtn) {
      leadingBtn.setAttribute('aria-label', 'Search');
    }
    removeEscape?.();
    removeEscape = null;

    if (restoreFocus && input.isConnected && doc.activeElement !== input) {
      suppressFocusOpen = true;
      input.focus({ preventScroll: true });
    }

    if (!view) return;

    if (immediate) {
      view.hidden = true;
      delete view.dataset.closing;
      return;
    }

    view.dataset.closing = 'true';
    await waitForAnimations(view, 220);
    if (token !== closeToken || isOpen) return;
    view.hidden = true;
    delete view.dataset.closing;
  }

  function selectItem(item) {
    if (!item) return;
    const value = getItemSelectValue(item);
    input.value = value;
    syncClearButton();
    filterItems({ announceMatches: false, emit: true });
    rootEl.dispatchEvent(
      new CustomEvent('m3:select', {
        bubbles: true,
        detail: { value, item },
      }),
    );
    close({ restoreFocus: true });
  }

  function forwardInputUpdate({ dispatchInputEvent = true, announceMatches = true } = {}) {
    syncClearButton();
    filterItems({ announceMatches, emit: true });
    if (dispatchInputEvent) {
      suppressNextInput = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      suppressNextInput = false;
    }
  }

  function clearQuery() {
    input.value = '';
    suppressFocusOpen = false;
    forwardInputUpdate({ dispatchInputEvent: true, announceMatches: true });
    input.focus({ preventScroll: true });
  }

  syncClearButton();
  filterItems({ announceMatches: false, emit: false });
  isOpen = Boolean(view && !view.hidden);
  rootEl.dataset.open = isOpen ? 'true' : 'false';
  if (view) input.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  if (leadingBtn) {
    leadingBtn.setAttribute('aria-label', isOpen ? 'Close search' : 'Search');
  }
  if (isOpen) {
    pushEscapeHandler();
  }

  scope.on(input, 'focus', () => {
    if (suppressFocusOpen) {
      suppressFocusOpen = false;
      return;
    }
    if (openOnFocus && view) open();
  });

  scope.on(input, 'click', () => {
    suppressFocusOpen = false;
    if (openOnFocus && view && !isOpen) open();
  });

  scope.on(input, 'blur', () => {
    suppressFocusOpen = false;
  });

  scope.on(input, 'input', () => {
    if (suppressNextInput) return;
    syncClearButton();
    if (view && !isOpen) open();
    filterItems({ announceMatches: true, emit: true });
  });

  scope.on(input, 'keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' && view) {
      event.preventDefault();
      if (!isOpen) open();
      getVisibleItems()[0]?.focus();
    } else if (event.key === 'ArrowUp' && view) {
      event.preventDefault();
      if (!isOpen) open();
      const visible = getVisibleItems();
      visible[visible.length - 1]?.focus();
    } else if (event.key === 'Enter' && input.form == null) {
      event.preventDefault();
      rootEl.dispatchEvent(
        new CustomEvent('m3:search', {
          bubbles: true,
          detail: { query: input.value, count: getVisibleItems().length, submitted: true },
        }),
      );
      if (isOpen) close({ restoreFocus: true });
    }
  });

  if (leadingBtn) {
    scope.on(leadingBtn, 'click', () => {
      if (isOpen) {
        close({ restoreFocus: false });
      } else {
        open();
        input.focus();
      }
    });
  }

  if (clearBtn) {
    scope.on(clearBtn, 'click', clearQuery);
  }

  if (view) {
    scope.on(view, 'click', (event) => {
      const item = event.target?.closest?.('[data-m3-search-item]');
      if (!item || !view.contains(item)) return;
      selectItem(item);
    });

    scope.on(view, 'keydown', (event) => {
      if (event.isComposing) return;
      const item = event.target?.closest?.('[data-m3-search-item]');
      if (!item || !view.contains(item)) return;

      const visible = getVisibleItems();
      if (visible.length === 0) return;
      const idx = visible.indexOf(item);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        visible[(idx + 1) % visible.length]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (idx <= 0) input.focus();
        else visible[idx - 1]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        visible[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        visible[visible.length - 1]?.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (item.tagName !== 'BUTTON' && item.tagName !== 'A') {
          event.preventDefault();
          selectItem(item);
        }
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        input.value = input.value.slice(0, -1);
        input.focus({ preventScroll: true });
        forwardInputUpdate({ dispatchInputEvent: true, announceMatches: true });
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        input.value += event.key;
        input.focus({ preventScroll: true });
        forwardInputUpdate({ dispatchInputEvent: true, announceMatches: true });
      }
    });
  }

  scope.on(rootEl, 'focusout', (event) => {
    if (!isOpen) return;
    const next = event.relatedTarget;
    if (next && !rootEl.contains(next)) {
      close({ restoreFocus: false });
    }
  });

  scope.on(doc, 'pointerdown', (event) => {
    if (isOpen && !rootEl.contains(event.target)) {
      close({ restoreFocus: false });
    }
  });

  const form = input.form || rootEl.closest('form');
  if (form) {
    scope.on(form, 'reset', () => {
      queueMicrotask(() => {
        syncClearButton();
        filterItems({ announceMatches: false, emit: false });
      });
    });
  }

  scope.add(() => {
    clearTimeout(announceTimer);
    removeEscape?.();
    if (view) {
      delete view.dataset.closing;
      view.hidden = true;
    }
  });

  const instance = {
    element: rootEl,
    input,
    get query() {
      return input.value;
    },
    set query(next) {
      input.value = next == null ? '' : String(next);
      syncClearButton();
      filterItems({ announceMatches: false, emit: false });
    },
    open,
    close,
    clear: clearQuery,
    filter: () => filterItems({ announceMatches: false, emit: true }),
    destroy() {
      close({ restoreFocus: false, immediate: true });
      scope.cleanup();
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Search Bar instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSearchBar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const instances = [];
  if (root.nodeType === 1 && root.matches(SELECTOR)) {
    const inst = createSearchBar(root);
    if (inst) instances.push(inst);
  }
  for (const node of root.querySelectorAll(SELECTOR)) {
    const inst = createSearchBar(node);
    if (inst) instances.push(inst);
  }
  return instances;
}

registerComponent(COMPONENT_NAME, initSearchBar, SELECTOR);
