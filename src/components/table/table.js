import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'table';
const SVG_NS = 'http://www.w3.org/2000/svg';
const SORT_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

function createSortIcon(doc) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-table__sort-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 5l6 6h-4v8h-4v-8H6l6-6z');
  svg.appendChild(path);
  return svg;
}

function ensureSortButtons(table) {
  const doc = table.ownerDocument || document;
  const headers = table.tHead ? Array.from(table.tHead.querySelectorAll('th[data-m3-sort]')) : [];
  for (const th of headers) {
    let btn = th.querySelector(':scope > button');
    if (!btn) {
      btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'm3-table__sort-btn';
      btn.setAttribute('aria-description', 'Sortable');
      while (th.firstChild) {
        btn.appendChild(th.firstChild);
      }
      btn.appendChild(createSortIcon(doc));
      th.appendChild(btn);
    } else {
      btn.classList.add('m3-table__sort-btn');
      if (!btn.hasAttribute('aria-description')) {
        btn.setAttribute('aria-description', 'Sortable');
      }
      if (!btn.querySelector('.m3-table__sort-icon')) {
        btn.appendChild(createSortIcon(doc));
      }
    }
  }
}

function getRawCellValue(row, colIndex) {
  const cell = row.cells[colIndex];
  if (!cell) return '';
  if (cell.dataset.value != null) return cell.dataset.value;
  const timeEl = cell.querySelector('time[datetime]');
  if (timeEl) return timeEl.getAttribute('datetime') || '';
  return cell.textContent.trim();
}

function parseSortableValue(raw, type) {
  if (type === 'number') {
    const cleaned = String(raw).replace(/[^0-9.+-]/g, '');
    const num = Number.parseFloat(cleaned);
    return Number.isFinite(num) ? num : 0;
  }
  if (type === 'date') {
    const ts = Date.parse(raw);
    return Number.isFinite(ts) ? ts : 0;
  }
  return String(raw);
}

function reorderRows(tbody, orderedRows) {
  const useMoveBefore = typeof tbody.moveBefore === 'function';
  for (const row of orderedRows) {
    if (useMoveBefore) {
      tbody.moveBefore(row, null);
    } else {
      tbody.appendChild(row);
    }
  }
}

/**
 * Enhances a semantic M3 Expressive data table with real DOM column sorting
 * (`data-m3-sort`) and select-all / row checkbox state management.
 *
 * @param {HTMLElement} element - Either `<table class="m3-table">` or `.m3-table-container`
 * @param {{
 *   onSort?: (detail: { column: string, direction: 'ascending' | 'descending', index: number }) => void,
 *   onSelectionChange?: (detail: { selectedRows: HTMLTableRowElement[], count: number }) => void,
 * }} [options]
 */
export function createTable(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const table = element.tagName === 'TABLE'
    ? element
    : element.querySelector('table.m3-table, table');
  if (!table) return null;

  const existing = getInstance(table, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = table.ownerDocument || document;
  const container = table.closest('.m3-table-container');

  ensureSortButtons(table);

  let statusEl =
    container?.querySelector('.m3-table__status[role="status"]') ||
    table.parentElement?.querySelector('.m3-table__status[role="status"]');

  if (!statusEl && container) {
    statusEl = doc.createElement('div');
    statusEl.className = 'm3-table__status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    container.appendChild(statusEl);
  }

  function getHeaderCheckboxes() {
    return Array.from(
      table.tHead?.querySelectorAll(
        '[data-m3-table-select-all], .m3-table__select-all, .m3-table__cell--checkbox input[type="checkbox"]',
      ) || [],
    );
  }

  function getRowCheckboxes() {
    const checkboxes = [];
    for (const tbody of table.tBodies) {
      checkboxes.push(
        ...tbody.querySelectorAll(
          '[data-m3-table-select-row], .m3-table__select-row, .m3-table__cell--checkbox input[type="checkbox"]',
        ),
      );
    }
    return checkboxes;
  }

  function syncSelectionUI({ emit = false } = {}) {
    const rowBoxes = getRowCheckboxes();
    const enabledBoxes = rowBoxes.filter((cb) => !cb.disabled);
    const selectedRows = [];

    for (const cb of rowBoxes) {
      const row = cb.closest('tr');
      if (row) {
        row.classList.toggle('is-selected', cb.checked);
      }
      if (cb.checked && row) {
        selectedRows.push(row);
      }
    }

    const checkedEnabledCount = enabledBoxes.filter((cb) => cb.checked).length;
    const allChecked = enabledBoxes.length > 0 && checkedEnabledCount === enabledBoxes.length;
    const someChecked = checkedEnabledCount > 0 && checkedEnabledCount < enabledBoxes.length;

    for (const headerCb of getHeaderCheckboxes()) {
      headerCb.checked = allChecked;
      headerCb.indeterminate = someChecked;
    }

    if (emit) {
      const detail = { selectedRows, count: selectedRows.length };
      options.onSelectionChange?.(detail);
      table.dispatchEvent(
        new CustomEvent('m3-table:selection-change', { bubbles: true, detail }),
      );
    }

    return selectedRows;
  }

  function sortByHeader(th, forcedDirection = null) {
    if (!th || !table.tHead) return;
    const tbody = table.tBodies[0];
    if (!tbody) return;

    const currentSort = th.getAttribute('aria-sort');
    const direction = forcedDirection
      ? forcedDirection
      : currentSort === 'ascending'
        ? 'descending'
        : 'ascending';

    for (const headerRow of table.tHead.rows) {
      for (const cell of headerRow.cells) {
        if (cell !== th) {
          cell.removeAttribute('aria-sort');
        }
      }
    }
    th.setAttribute('aria-sort', direction);

    const colIndex = th.cellIndex;
    const typeAttr = th.dataset.type || th.dataset.m3Sort || 'text';
    const type = typeAttr === 'number' || typeAttr === 'date' ? typeAttr : 'text';
    const factor = direction === 'ascending' ? 1 : -1;

    const rows = Array.from(tbody.rows);
    const decorated = rows.map((row, idx) => ({
      row,
      idx,
      val: parseSortableValue(getRawCellValue(row, colIndex), type),
    }));

    decorated.sort((a, b) => {
      if (type === 'number' || type === 'date') {
        const diff = a.val - b.val;
        return diff !== 0 ? factor * diff : a.idx - b.idx;
      }
      const cmp = SORT_COLLATOR.compare(a.val, b.val);
      return cmp !== 0 ? factor * cmp : a.idx - b.idx;
    });

    reorderRows(
      tbody,
      decorated.map((item) => item.row),
    );

    const columnName =
      (th.querySelector('.m3-table__sort-btn')?.textContent || th.textContent).trim();
    const message = `Sorted by ${columnName}, ${direction}, ${rows.length} rows`;

    if (statusEl) {
      statusEl.textContent = message;
    } else {
      announce(message);
    }

    const detail = { column: columnName, direction, index: colIndex };
    options.onSort?.(detail);
    table.dispatchEvent(
      new CustomEvent('m3-table:sort', { bubbles: true, detail }),
    );
  }

  const supportsInvokerCommands =
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype;

  scope.on(table, 'command', (event) => {
    if (event.command !== '--sort') return;
    const th = event.source?.closest?.('th[data-m3-sort]');
    if (th && table.contains(th)) {
      sortByHeader(th);
    }
  });

  scope.on(table, 'click', (event) => {
    const btn = event.target?.closest?.('th[data-m3-sort] > button');
    if (!btn || !table.contains(btn)) return;
    if (supportsInvokerCommands && btn.getAttribute('command') === '--sort') {
      return; // Handled cleanly by `command` event without double-sorting
    }
    const th = btn.closest('th');
    if (th) sortByHeader(th);
  });

  scope.on(table, 'change', (event) => {
    const target = event.target;
    if (!target || target.tagName !== 'INPUT' || target.type !== 'checkbox') return;

    const isSelectAll = getHeaderCheckboxes().includes(target);
    if (isSelectAll) {
      const checked = target.checked;
      for (const rowCb of getRowCheckboxes()) {
        if (!rowCb.disabled) {
          rowCb.checked = checked;
        }
      }
      syncSelectionUI({ emit: true });
      return;
    }

    if (getRowCheckboxes().includes(target)) {
      syncSelectionUI({ emit: true });
    }
  });

  syncSelectionUI({ emit: false });

  const instance = {
    element: table,
    container,
    sort: (colIndexOrHeader, direction) => {
      const th =
        typeof colIndexOrHeader === 'number'
          ? table.tHead?.rows[0]?.cells[colIndexOrHeader]
          : colIndexOrHeader;
      if (th) sortByHeader(th, direction);
    },
    getSelectedRows: () => syncSelectionUI({ emit: false }),
    selectAll: (checked = true) => {
      for (const rowCb of getRowCheckboxes()) {
        if (!rowCb.disabled) rowCb.checked = Boolean(checked);
      }
      return syncSelectionUI({ emit: true });
    },
    destroy() {
      scope.cleanup();
      deleteInstance(table, COMPONENT_NAME);
    },
  };

  return setInstance(table, COMPONENT_NAME, instance);
}

/**
 * Initializes all `[data-m3-table]` or `.m3-table` tables within `root`.
 * @param {ParentNode} [root=document]
 */
export function initTable(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const selector = 'table[data-m3-table], table.m3-table';
  const targets = [];
  if (root.nodeType === 1 && root.matches?.(selector)) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll(selector));
  return targets.map((node) => createTable(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initTable);
