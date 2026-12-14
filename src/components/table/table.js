import {
  announce,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'table';
const SVG_NS = 'http://www.w3.org/2000/svg';
const SORT_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});
const STRICT_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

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

function getLogicalColumnIndex(cell) {
  const row = cell.parentElement;
  if (!row || !row.cells) return cell.cellIndex ?? 0;
  let col = 0;
  for (const sibling of row.cells) {
    if (sibling === cell) return col;
    col += Number(sibling.getAttribute('colspan')) || sibling.colSpan || 1;
  }
  return col;
}

function getCellAtLogicalColumn(row, targetCol) {
  let col = 0;
  for (const cell of row.cells) {
    const span = Number(cell.getAttribute('colspan')) || cell.colSpan || 1;
    if (targetCol >= col && targetCol < col + span) {
      return cell;
    }
    col += span;
  }
  return row.cells[targetCol] || null;
}

function getRawCellValue(row, targetCol) {
  const cell = getCellAtLogicalColumn(row, targetCol);
  if (!cell) return '';
  if (cell.dataset.value != null) return cell.dataset.value;
  const timeEl = cell.querySelector('time[datetime]');
  if (timeEl) return timeEl.getAttribute('datetime') || '';
  return cell.textContent.trim();
}

function parseSortableValue(raw, type) {
  if (type === 'number') {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return Number.NaN;
    // Strip currency markers, grouping commas between digits, and trailing % ONLY
    const normalized = trimmed
      .replace(/^([$€£¥]\s*)/, '')
      .replace(/([$€£¥%]\s*)$/, '')
      .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
      .trim();
    if (!STRICT_NUMBER_RE.test(normalized)) return Number.NaN;
    const num = Number.parseFloat(normalized);
    return Number.isFinite(num) ? num : Number.NaN;
  }
  if (type === 'date') {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return Number.NaN;
    const ts = Date.parse(trimmed);
    return Number.isFinite(ts) ? ts : Number.NaN;
  }
  return String(raw ?? '');
}

function tbodyHasRowSpan(rows) {
  for (const row of rows) {
    for (const cell of row.cells) {
      const rSpan = Number(cell.getAttribute('rowspan')) || cell.rowSpan || 1;
      if (rSpan > 1) return true;
    }
  }
  return false;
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
 * Enhances a semantic M3 Expressive data table with strict DOM column sorting
 * (`data-m3-sort`, NaN-bottom & colspan/rowspan/multi-tbody safe), select-all / indeterminate
 * row checkbox sync, and debounced live search filtering (`data-m3-table-search`).
 *
 * @param {HTMLElement} element - `<table class="m3-table">`, `.m3-table-container`, or `.m3-table-card`
 * @param {{
 *   onSort?: (detail: { column: string, direction: 'ascending' | 'descending', index: number }) => void,
 *   onSelectionChange?: (detail: { selectedRows: HTMLTableRowElement[], count: number }) => void,
 *   onFilter?: (detail: { query: string, visibleCount: number, totalCount: number }) => void,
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
  const owner = table.closest('.m3-table-card') || container || null;

  ensureSortButtons(table);

  let createdStatusEl = null;
  let statusEl =
    owner?.querySelector('.m3-table__status[role="status"]') ||
    container?.querySelector('.m3-table__status[role="status"]') ||
    null;

  if (!statusEl && owner) {
    createdStatusEl = doc.createElement('div');
    createdStatusEl.className = 'm3-table__status';
    createdStatusEl.setAttribute('role', 'status');
    createdStatusEl.setAttribute('aria-live', 'polite');
    (container || owner).appendChild(createdStatusEl);
    statusEl = createdStatusEl;
  }

  const searchInput = owner?.querySelector('[data-m3-table-search]') || null;
  const selectionBadge = owner?.querySelector('[data-m3-table-selection-count]') || null;
  const emptyRow = table.querySelector('tr[data-m3-table-empty]') || null;
  const visibleCaption = table.querySelector('caption:not(.m3-table__caption--sr-only)') || null;
  let searchStatusTimer = 0;

  function syncCaptionHeight() {
    if (!visibleCaption) return;
    const h = visibleCaption.offsetHeight;
    if (h > 0) {
      table.style.setProperty('--m3-table-caption-height', `${h}px`);
    }
  }

  if (visibleCaption) {
    syncCaptionHeight();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(syncCaptionHeight);
      ro.observe(visibleCaption);
      scope.add(() => ro.disconnect());
    }
  }

  function announceStatus(message) {
    if (statusEl) {
      statusEl.textContent = message;
    } else {
      announce(message);
    }
  }

  function getDataRows(tbody) {
    if (!tbody) return [];
    return Array.from(tbody.rows).filter((row) => !row.hasAttribute('data-m3-table-empty'));
  }

  function getAllDataRows() {
    const rows = [];
    for (const tbody of table.tBodies) {
      rows.push(...getDataRows(tbody));
    }
    return rows;
  }

  function getHeaderCheckboxes() {
    return Array.from(
      table.tHead?.querySelectorAll(
        '[data-m3-table-select-all], .m3-table__select-all, .m3-table__cell--checkbox input[type="checkbox"]',
      ) || [],
    );
  }

  function getRowCheckboxes({ visibleOnly = false } = {}) {
    const checkboxes = [];
    for (const tbody of table.tBodies) {
      const nodes = tbody.querySelectorAll(
        '[data-m3-table-select-row], .m3-table__select-row, .m3-table__cell--checkbox input[type="checkbox"]',
      );
      for (const cb of nodes) {
        const row = cb.closest('tr');
        if (row?.hasAttribute('data-m3-table-empty')) continue;
        if (visibleOnly && row?.hidden) continue;
        checkboxes.push(cb);
      }
    }
    return checkboxes;
  }

  function syncSelectionUI({ emit: shouldEmit = false } = {}) {
    const allBoxes = getRowCheckboxes({ visibleOnly: false });
    const visibleBoxes = getRowCheckboxes({ visibleOnly: true });
    const enabledVisible = visibleBoxes.filter((cb) => !cb.disabled);
    const selectedRows = [];

    for (const cb of allBoxes) {
      const row = cb.closest('tr');
      if (row) {
        row.classList.toggle('is-selected', cb.checked);
      }
      if (cb.checked && row) {
        selectedRows.push(row);
      }
    }

    const checkedVisibleCount = enabledVisible.filter((cb) => cb.checked).length;
    const allChecked = enabledVisible.length > 0 && checkedVisibleCount === enabledVisible.length;
    const someChecked = checkedVisibleCount > 0 && checkedVisibleCount < enabledVisible.length;

    for (const headerCb of getHeaderCheckboxes()) {
      headerCb.checked = allChecked;
      headerCb.indeterminate = someChecked;
    }

    if (selectionBadge) {
      selectionBadge.textContent = selectedRows.length > 0 ? `${selectedRows.length} selected` : '';
    }

    if (shouldEmit) {
      const detail = { selectedRows, count: selectedRows.length };
      options.onSelectionChange?.(detail);
      emit(table, 'm3-table:selection-change', detail);
    }

    return selectedRows;
  }

  function sortByHeader(th, forcedDirection = null) {
    if (!th || !table.tHead || table.tBodies.length === 0) return;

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

    const colIndex = getLogicalColumnIndex(th);
    const typeAttr = th.dataset.type || th.dataset.m3Sort || 'text';
    const type = typeAttr === 'number' || typeAttr === 'date' ? typeAttr : 'text';
    const factor = direction === 'ascending' ? 1 : -1;

    let visibleCount = 0;

    for (const tbody of table.tBodies) {
      const rows = getDataRows(tbody);
      visibleCount += rows.filter((r) => !r.hidden).length;
      if (rows.length <= 1 || tbodyHasRowSpan(rows)) continue;

      const decorated = rows.map((row, idx) => ({
        row,
        idx,
        val: parseSortableValue(getRawCellValue(row, colIndex), type),
      }));

      decorated.sort((a, b) => {
        if (type === 'number' || type === 'date') {
          const aInvalid = !Number.isFinite(a.val);
          const bInvalid = !Number.isFinite(b.val);
          if (aInvalid && bInvalid) return a.idx - b.idx;
          if (aInvalid) return 1;
          if (bInvalid) return -1;
          const diff = a.val - b.val;
          return diff !== 0 ? factor * diff : a.idx - b.idx;
        }
        const cmp = SORT_COLLATOR.compare(a.val, b.val);
        return cmp !== 0 ? factor * cmp : a.idx - b.idx;
      });

      const ordered = decorated.map((item) => item.row);
      if (emptyRow && emptyRow.parentElement === tbody) {
        ordered.push(emptyRow);
      }
      reorderRows(tbody, ordered);
    }

    const columnName =
      (th.querySelector('.m3-table__sort-btn')?.textContent || th.textContent).trim();
    announceStatus(`Sorted by ${columnName}, ${direction}, ${visibleCount} rows`);

    const detail = { column: columnName, direction, index: colIndex };
    options.onSort?.(detail);
    emit(table, 'm3-table:sort', detail);
  }

  const rowSearchCache = new WeakMap();
  function getRowSearchText(row) {
    const raw = row.dataset.search ?? row.textContent ?? '';
    const cached = rowSearchCache.get(row);
    if (cached && cached.raw === raw) return cached.lower;
    const lower = raw.toLowerCase();
    rowSearchCache.set(row, { raw, lower });
    return lower;
  }

  function applyFilter(rawQuery, { emit: shouldEmit = true, announceFilter = true } = {}) {
    const query = String(rawQuery ?? '').trim().toLowerCase();
    const rows = getAllDataRows();
    if (rows.length === 0 && table.tBodies.length === 0) return 0;

    let visibleCount = 0;

    for (const row of rows) {
      const matched = query === '' || getRowSearchText(row).includes(query);
      row.hidden = !matched;
      if (matched) visibleCount += 1;
    }

    if (emptyRow) {
      emptyRow.hidden = visibleCount > 0;
    }

    syncSelectionUI({ emit: false });

    const statusMsg = query
      ? `Showing ${visibleCount} of ${rows.length} rows matching "${query}"`
      : `Showing all ${rows.length} rows`;

    if (shouldEmit) {
      if (announceFilter) announceStatus(statusMsg);
      const detail = { query, visibleCount, totalCount: rows.length };
      options.onFilter?.(detail);
      emit(table, 'm3-table:filter', detail);
    }

    return visibleCount;
  }

  const supportsInvokerCommands =
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype;

  scope.on(table, 'command', (event) => {
    if (event.command !== '--sort') return;
    if (
      event.source &&
      'commandForElement' in event.source &&
      event.source.commandForElement &&
      event.source.commandForElement !== table
    ) {
      return;
    }
    const th = event.source?.closest?.('th[data-m3-sort]');
    if (th && table.contains(th)) {
      sortByHeader(th);
    }
  });

  scope.on(table, 'click', (event) => {
    const btn = event.target?.closest?.('th[data-m3-sort] > button');
    if (!btn || !table.contains(btn)) return;
    if (supportsInvokerCommands && btn.getAttribute('command') === '--sort' && btn.commandForElement === table) {
      return;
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
      for (const rowCb of getRowCheckboxes({ visibleOnly: true })) {
        if (!rowCb.disabled) {
          rowCb.checked = checked;
        }
      }
      syncSelectionUI({ emit: true });
      return;
    }

    if (getRowCheckboxes({ visibleOnly: false }).includes(target)) {
      syncSelectionUI({ emit: true });
    }
  });

  if (searchInput) {
    scope.on(searchInput, 'input', () => {
      const rawVal = searchInput.value;
      const visibleCount = applyFilter(rawVal, { emit: true, announceFilter: false });
      const totalCount = getAllDataRows().length;
      const query = String(rawVal ?? '').trim().toLowerCase();
      clearTimeout(searchStatusTimer);
      searchStatusTimer = setTimeout(() => {
        announceStatus(
          query
            ? `Showing ${visibleCount} of ${totalCount} rows matching "${query}"`
            : `Showing all ${totalCount} rows`,
        );
      }, 250);
    });
  }

  scope.add(() => {
    clearTimeout(searchStatusTimer);
    table.style.removeProperty('--m3-table-caption-height');
    if (createdStatusEl) {
      createdStatusEl.remove();
      createdStatusEl = null;
    }
  });

  syncSelectionUI({ emit: false });

  const instance = {
    element: table,
    container,
    sort: (colIndexOrHeader, direction) => {
      const th =
        typeof colIndexOrHeader === 'number'
          ? (table.tHead?.rows[0] ? getCellAtLogicalColumn(table.tHead.rows[0], colIndexOrHeader) : null)
          : colIndexOrHeader;
      if (th) sortByHeader(th, direction);
    },
    filter: (query) => {
      clearTimeout(searchStatusTimer);
      if (searchInput && searchInput.value !== String(query ?? '')) {
        searchInput.value = String(query ?? '');
      }
      return applyFilter(query, { emit: true, announceFilter: true });
    },
    getSelectedRows: () => syncSelectionUI({ emit: false }),
    selectAll: (checked = true) => {
      for (const rowCb of getRowCheckboxes({ visibleOnly: true })) {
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
 * Initializes all `.m3-table` or `[data-m3-table]` tables within `root`.
 * @param {ParentNode} [root=document]
 */
export function initTable(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, 'table.m3-table, table[data-m3-table], .m3-table, [data-m3-table]')
    .map((node) => createTable(node))
    .filter(Boolean);
}

registerComponent(COMPONENT_NAME, initTable, '.m3-table, [data-m3-table]');
