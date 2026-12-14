/**
 * Fieldnotes — Botanical & Architecture Field Archive
 * Strictly consumes copied local source modules under ./m3x/ (zero external imports).
 */

import { el, getInstance, initAll } from './m3x/core/m3x.js';
import { initTheme } from './m3x/core/theme.js';

import './m3x/components/ripple/ripple.js';
import './m3x/components/button/button.js';
import './m3x/components/icon-button/icon-button.js';
import './m3x/components/button-group/button-group.js';
import './m3x/components/split-button/split-button.js';
import './m3x/components/text-field/text-field.js';
import './m3x/components/switch/switch.js';
import './m3x/components/slider/slider.js';
import './m3x/components/select/select.js';
import './m3x/components/progress-indicator/progress-indicator.js';
import { showSnackbar } from './m3x/components/snackbar/snackbar.js';
import './m3x/components/dialog/dialog.js';
import './m3x/components/sheet/sheet.js';
import './m3x/components/list/list.js';
import './m3x/components/chip/chip.js';
import { M3_SHAPES, M3_SHAPE_NAMES } from './m3x/components/expressive-shapes/expressive-shapes.js';
import './m3x/components/theme-controller/theme-controller.js';
import './m3x/components/app-bar/app-bar.js';
import './m3x/components/navigation-rail/navigation-rail.js';
import './m3x/components/navigation-bar/navigation-bar.js';

const INITIAL_ENTRIES = [
  {
    id: 'fn-01',
    title: 'Pressed Acer palmatum specimen — Kyoto Ridge',
    discipline: 'Botany',
    location: '35.028° N, 135.789° E · 420m',
    hours: 4,
    cataloged: true,
    priority: true,
  },
  {
    id: 'fn-02',
    title: 'Timber mortise & scarf joinery survey — Pavilion West',
    discipline: 'Lithics',
    location: '47.376° N, 8.541° E · Timber Hall',
    hours: 5,
    cataloged: true,
    priority: false,
  },
  {
    id: 'fn-03',
    title: 'Planoconvex brass doublet calibration plate',
    discipline: 'Optics',
    location: 'Darkroom Bench 02 · f/2.8',
    hours: 3,
    cataloged: true,
    priority: false,
  },
  {
    id: 'fn-04',
    title: 'Columnar basalt fracture profile — North Head',
    discipline: 'Lithics',
    location: '33.806° S, 151.298° E · Cliff Shelf',
    hours: 4,
    cataloged: false,
    priority: true,
  },
  {
    id: 'fn-05',
    title: 'Ginkgo biloba dichotomous venation plate #14',
    discipline: 'Botany',
    location: 'Herbarium Drawer B4 · 280m',
    hours: 2,
    cataloged: false,
    priority: false,
  },
  {
    id: 'fn-06',
    title: 'Achromatic field loupe chromatic shift log',
    discipline: 'Optics',
    location: 'Optics Vault · 10× Triplet',
    hours: 3,
    cataloged: false,
    priority: false,
  },
];

const DISPATCHES = [
  {
    id: 'd1',
    title: 'Herbarium Plate #14 awaits venation scan',
    meta: 'Botany · Drawer B4 verification queued',
    tag: 'Pending',
  },
  {
    id: 'd2',
    title: 'North Head basalt coordinates flagged',
    meta: 'Lithics · Confirm elevation datum (+38m)',
    tag: 'Review',
  },
  {
    id: 'd3',
    title: 'Achromatic field loupe sign-off ready',
    meta: 'Optics · Bench calibration sheet archived',
    tag: 'New',
  },
];

const DISCIPLINES = ['Botany', 'Lithics', 'Optics'];
const VIEW_TITLES = {
  catalog: 'Fieldnotes — Field Entries',
  insights: 'Fieldnotes — Archive Index',
  shapes: 'Fieldnotes — 35 Shape Specimens',
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const CHECK_CIRCLE_PATH =
  'M10.6 16.2 17.65 9.15l-1.4-1.4-5.65 5.65-2.85-2.85-1.4 1.4 4.25 4.25ZM12 22q-2.075 0-3.9-.788t-3.175-2.137T2.788 15.9T2 12t.788-3.9t2.137-3.175T8.1 2.788T12 2t3.9.788t3.175 2.137T21.213 8.1T22 12t-.788 3.9t-2.137 3.175t-3.175 2.138T12 22Z';
const OPEN_CHECK_PATH =
  'M10.2 15.6 16.2 9.6l-1.1-1.1-4.9 4.9-2.3-2.3-1.1 1.1 3.4 3.4Z';

function buildStatusIcon(cataloged) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', `m3-icon field-status-icon ${cataloged ? 'field-status-icon--cataloged' : 'field-status-icon--open'}`);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (cataloged) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', CHECK_CIRCLE_PATH);
    svg.appendChild(path);
  } else {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '9');
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', 'currentColor');
    circle.setAttribute('stroke-width', '1.75');
    svg.appendChild(circle);

    const check = document.createElementNS(SVG_NS, 'path');
    check.setAttribute('class', 'field-status-check');
    check.setAttribute('d', OPEN_CHECK_PATH);
    check.setAttribute('fill', 'currentColor');
    svg.appendChild(check);
  }
  return svg;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for non-HTTPS local preview contexts.
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.insetBlockStart = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

function downloadJsonFile(filename, payload) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function main() {
  initTheme({ storageKey: 'fieldnotes-theme' });
  initAll(document);

  let entries = INITIAL_ENTRIES.map((item) => ({ ...item }));
  let scopeFilter = 'all'; // 'all' | 'open' | 'cataloged'
  let searchQuery = '';
  let activeView = 'catalog';
  let unreadAlerts = DISPATCHES.length;
  let selectedShape = 'clover-4';
  let stageRole = 'primary';
  const activeDisciplines = new Set(DISCIPLINES);

  const entryListEl = document.getElementById('entry-list');
  const searchInputEl = document.getElementById('entry-search-input');
  const linearProgEl = document.getElementById('catalog-progress');
  const circularProgEl = document.getElementById('insights-circular-progress');
  const catalogPctLabel = document.getElementById('catalog-pct-label');
  const insightsPctText = document.getElementById('insights-pct-text');
  const insightsSummaryText = document.getElementById('insights-summary-text');
  const railOpenBadge = document.getElementById('rail-open-badge');
  const mobileOpenBadge = document.getElementById('mobile-open-badge');
  const statOpenEl = document.getElementById('stat-open-count');
  const statCatalogedEl = document.getElementById('stat-cataloged-count');
  const statHoursEl = document.getElementById('stat-total-hours');
  const wavySwitchEl = document.getElementById('wavy-mode-switch');

  const railEl = document.getElementById('field-rail');
  const bottomNavEl = document.getElementById('field-bottom-nav');
  const scopeGroupEl = document.getElementById('scope-filter-group');
  const disciplineChipsEl = document.getElementById('discipline-chips');
  const splitBtnEl = document.getElementById('archive-split-btn');
  const alertsBtn = document.getElementById('alerts-btn');
  const alertsBadge = document.getElementById('alerts-badge');
  const alertsDialog = document.getElementById('alerts-dialog');
  const alertsListEl = document.getElementById('alerts-list');
  const newEntryDialog = document.getElementById('new-entry-dialog');
  const newEntryForm = document.getElementById('new-entry-form');

  const breakdownListEl = document.getElementById('discipline-breakdown');
  const ledgerListEl = document.getElementById('insights-ledger-list');

  const shapeGalleryEl = document.getElementById('field-shape-gallery');
  const stageSpecimenEl = document.getElementById('shape-stage-specimen');
  const stageIndexEl = document.getElementById('shape-stage-index');
  const stageLabelEl = document.getElementById('shape-stage-label');
  const stagePairEl = document.getElementById('shape-stage-pair');
  const stageSnippetEl = document.getElementById('shape-stage-snippet');
  const shapeRoleGroupEl = document.getElementById('shape-role-group');
  const copyStageShapeBtn = document.getElementById('copy-stage-shape-btn');

  const views = {
    catalog: document.getElementById('view-catalog'),
    insights: document.getElementById('view-insights'),
    shapes: document.getElementById('view-shapes'),
  };

  function getStats() {
    const total = entries.length;
    const cataloged = entries.filter((item) => item.cataloged).length;
    const open = total - cataloged;
    const totalHours = entries.reduce((sum, item) => sum + (Number(item.hours) || 0), 0);
    const pct = total > 0 ? Math.round((cataloged / total) * 100) : 0;
    return { total, cataloged, open, totalHours, pct };
  }

  function syncBadges(openCount) {
    const label = openCount === 1 ? '1 open entry' : `${openCount} open entries`;
    for (const badge of [railOpenBadge, mobileOpenBadge]) {
      if (!badge) continue;
      badge.hidden = openCount === 0;
      badge.textContent = openCount > 0 ? String(openCount) : '';
      badge.setAttribute('aria-label', openCount > 0 ? label : 'All entries cataloged');
    }
  }

  function updateTelemetry() {
    const { total, cataloged, open, totalHours, pct } = getStats();

    if (catalogPctLabel) catalogPctLabel.textContent = `${pct}%`;
    if (insightsPctText) insightsPctText.textContent = `${pct}%`;
    if (insightsSummaryText) {
      insightsSummaryText.textContent = `${cataloged} of ${total} field entries cataloged · ${totalHours} field hrs`;
    }
    if (statOpenEl) statOpenEl.textContent = String(open);
    if (statCatalogedEl) statCatalogedEl.textContent = String(cataloged);
    if (statHoursEl) statHoursEl.textContent = `${totalHours} hrs`;
    syncBadges(open);

    getInstance(linearProgEl, 'progress-indicator')?.setValue(pct);
    getInstance(circularProgEl, 'progress-indicator')?.setValue(pct);
  }

  function renderEntries() {
    if (!entryListEl) return;

    const q = searchQuery.trim().toLowerCase();
    const visible = entries.filter((item) => {
      if (scopeFilter === 'open' && item.cataloged) return false;
      if (scopeFilter === 'cataloged' && !item.cataloged) return false;
      if (!activeDisciplines.has(item.discipline)) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.discipline.toLowerCase().includes(q) &&
        !item.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    entryListEl.replaceChildren();

    if (visible.length === 0) {
      entryListEl.appendChild(
        el('li', { class: 'field-entry-empty' }, [
          'No archive entries match the active filters. Try clearing your search or enabling another discipline.',
        ]),
      );
      updateTelemetry();
      return;
    }

    for (const item of visible) {
      const supporting = [item.discipline, item.location, `${item.hours} hrs`];
      if (item.priority) supporting.push('Key Folio');

      const li = el(
        'li',
        {
          class: `m3-list-item m3-list-item--two-line${item.cataloged ? ' is-selected' : ''}`,
          'data-value': item.id,
        },
        [
          el(
            'button',
            {
              type: 'button',
              class: 'm3-list-item__action',
              'data-m3-ripple': '',
              'aria-pressed': item.cataloged ? 'true' : 'false',
            },
            [
              el('span', { class: 'm3-list-item__leading', 'aria-hidden': 'true' }, [
                el('span', { class: 'm3-list-item__avatar' }, [item.discipline.slice(0, 2).toUpperCase()]),
              ]),
              el('span', { class: 'm3-list-item__content' }, [
                el('span', { class: 'm3-list-item__headline' }, [item.title]),
                el('span', { class: 'm3-list-item__supporting' }, [supporting.join(' · ')]),
              ]),
              el(
                'span',
                {
                  class: `m3-list-item__trailing field-entry-status${item.cataloged ? ' field-entry-status--cataloged' : ''}`,
                },
                [
                  el('span', {}, [item.cataloged ? 'Cataloged' : 'Open']),
                  buildStatusIcon(item.cataloged),
                ],
              ),
            ],
          ),
        ],
      );

      li.querySelector('button').addEventListener('click', () => {
        item.cataloged = !item.cataloged;
        renderEntries();
        if (activeView === 'insights') renderInsights();
        showSnackbar({
          message: item.cataloged ? `Cataloged "${item.title}"` : `Reopened "${item.title}"`,
          actionLabel: 'Undo',
          onAction: () => {
            item.cataloged = !item.cataloged;
            renderEntries();
            if (activeView === 'insights') renderInsights();
          },
        });
      });

      entryListEl.appendChild(li);
    }

    initAll(entryListEl);
    updateTelemetry();
  }

  function renderInsights() {
    if (breakdownListEl) {
      breakdownListEl.replaceChildren();
      for (const disc of DISCIPLINES) {
        const subset = entries.filter((item) => item.discipline === disc);
        const doneCount = subset.filter((item) => item.cataloged).length;
        const hrs = subset.reduce((sum, item) => sum + (Number(item.hours) || 0), 0);
        const pct = subset.length > 0 ? Math.round((doneCount / subset.length) * 100) : 0;

        const fill = el('span', { class: 'field-breakdown-fill' });
        fill.style.inlineSize = `${pct}%`;

        breakdownListEl.appendChild(
          el('li', { class: 'field-breakdown-item' }, [
            el('div', { class: 'field-breakdown-head' }, [
              el('span', { class: 'm3-label-large' }, [disc]),
              el('span', { class: 'm3-body-small field-muted field-tabular' }, [
                `${doneCount}/${subset.length} verified · ${hrs} hrs`,
              ]),
            ]),
            el('div', { class: 'field-breakdown-track', 'aria-hidden': 'true' }, [fill]),
          ]),
        );
      }
    }

    if (ledgerListEl) {
      ledgerListEl.replaceChildren();
      for (const item of entries) {
        ledgerListEl.appendChild(
          el('li', { class: 'm3-list-item m3-list-item--two-line' }, [
            el('span', { class: 'm3-list-item__leading', 'aria-hidden': 'true' }, [
              el('span', { class: 'm3-list-item__avatar' }, [item.discipline.slice(0, 2).toUpperCase()]),
            ]),
            el('span', { class: 'm3-list-item__content' }, [
              el('span', { class: 'm3-list-item__headline' }, [item.title]),
              el('span', { class: 'm3-list-item__supporting' }, [`${item.location} · ${item.hours} hrs`]),
            ]),
            el('span', { class: 'm3-list-item__trailing' }, [
              el(
                'span',
                {
                  class: `m3-badge m3-badge--text ${item.cataloged ? 'm3-badge--primary' : 'm3-badge--secondary'}`,
                },
                [item.cataloged ? 'Cataloged' : 'Open'],
              ),
            ]),
          ]),
        );
      }
    }

    updateTelemetry();
  }

  function updateStageSnippet() {
    if (!stageSnippetEl) return;
    const roleClass = stageRole === 'primary' ? 'm3-shape--primary' : `m3-shape--${stageRole}`;
    stageSnippetEl.textContent = `<div class="m3-shape ${roleClass}" data-m3-shape="${selectedShape}"></div>`;
  }

  function selectShapeSpecimen(shapeName) {
    if (!M3_SHAPES[shapeName]) return;
    selectedShape = shapeName;
    const def = M3_SHAPES[shapeName];
    const idx = M3_SHAPE_NAMES.indexOf(shapeName);

    if (stageSpecimenEl) {
      const targetHover = shapeName === 'sunny' ? 'very-sunny' : 'sunny';
      const existingInst = getInstance(stageSpecimenEl, 'expressive-shapes');
      if (stageSpecimenEl.dataset.m3ShapeHover !== targetHover && existingInst) {
        existingInst.destroy();
        stageSpecimenEl.dataset.m3Shape = shapeName;
        stageSpecimenEl.dataset.m3ShapeHover = targetHover;
        initAll(stageSpecimenEl.parentElement);
      } else {
        existingInst?.setShape(shapeName);
      }
      stageSpecimenEl.setAttribute('aria-label', `Selected shape specimen: ${def.label}`);
      if (stagePairEl) stagePairEl.textContent = targetHover;
    }

    if (stageIndexEl && idx !== -1) {
      stageIndexEl.textContent = `Specimen ${idx + 1} / ${M3_SHAPE_NAMES.length}`;
    }
    if (stageLabelEl) {
      stageLabelEl.textContent = def.label;
    }

    if (shapeGalleryEl) {
      for (const btn of shapeGalleryEl.querySelectorAll('.field-shape-btn')) {
        const active = btn.dataset.shapeId === shapeName;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }

    updateStageSnippet();
  }

  function renderShapeGallery() {
    if (!shapeGalleryEl) return;
    shapeGalleryEl.replaceChildren();

    M3_SHAPE_NAMES.forEach((shapeName, idx) => {
      const nextShape = M3_SHAPE_NAMES[(idx + 1) % M3_SHAPE_NAMES.length];
      const def = M3_SHAPES[shapeName];
      const isSelected = shapeName === selectedShape;

      const btn = el(
        'button',
        {
          type: 'button',
          class: 'field-shape-btn m3-state-layer',
          'data-shape-id': shapeName,
          'aria-pressed': isSelected ? 'true' : 'false',
          'aria-label': `Inspect ${def.label} shape (${shapeName})`,
        },
        [
          el('span', {
            class: 'm3-shape m3-shape--interactive',
            'data-m3-shape': shapeName,
            'data-m3-shape-hover': nextShape,
            'aria-hidden': 'true',
          }),
          el('span', { class: 'field-shape-btn__label' }, [shapeName]),
        ],
      );

      btn.addEventListener('click', () => {
        selectShapeSpecimen(shapeName);
      });

      shapeGalleryEl.appendChild(btn);
    });

    initAll(shapeGalleryEl);
    selectShapeSpecimen(selectedShape);
  }

  function renderDispatches() {
    if (!alertsListEl) return;
    alertsListEl.replaceChildren();
    for (const item of DISPATCHES) {
      alertsListEl.appendChild(
        el('li', { class: 'm3-list-item m3-list-item--two-line' }, [
          el('span', { class: 'm3-list-item__content' }, [
            el('span', { class: 'm3-list-item__headline' }, [item.title]),
            el('span', { class: 'm3-list-item__supporting' }, [item.meta]),
          ]),
          el('span', { class: 'm3-list-item__trailing' }, [
            el('span', { class: 'm3-badge m3-badge--text m3-badge--secondary' }, [item.tag]),
          ]),
        ]),
      );
    }
  }

  function clearUnreadAlerts() {
    if (unreadAlerts === 0) return;
    unreadAlerts = 0;
    if (alertsBadge) {
      alertsBadge.textContent = '';
      alertsBadge.hidden = true;
    }
    if (alertsBtn) {
      alertsBtn.setAttribute('aria-label', 'Archive dispatches, all read');
    }
  }

  function selectView(viewId, { syncHash = true } = {}) {
    const nextView = views[viewId] ? viewId : 'catalog';
    activeView = nextView;

    for (const [key, section] of Object.entries(views)) {
      if (section) section.hidden = key !== nextView;
    }

    getInstance(railEl, 'navigation-rail')?.setActive(nextView, { emit: false });
    getInstance(bottomNavEl, 'navigation-bar')?.setActive(nextView, { emit: false });
    document.title = VIEW_TITLES[nextView] || 'Fieldnotes';

    if (nextView === 'insights') {
      renderInsights();
    }

    if (syncHash && window.location.hash !== `#${nextView}`) {
      history.replaceState(null, '', `#${nextView}`);
    }
  }

  // Navigation Rail & Mobile Bottom Navigation Synchronization
  railEl?.addEventListener('m3:navigation-rail-change', (event) => {
    if (event.detail?.value) selectView(event.detail.value);
  });

  bottomNavEl?.addEventListener('m3:navigation-bar-change', (event) => {
    if (event.detail?.value) selectView(event.detail.value);
  });

  window.addEventListener('hashchange', () => {
    const hashView = window.location.hash.replace(/^#/, '');
    if (views[hashView]) selectView(hashView, { syncHash: false });
  });

  // Scope Filter, Discipline Chips, Search & Wavy Progress Switch
  scopeGroupEl?.addEventListener('m3:change', (event) => {
    const val = event.detail?.value;
    if (val) {
      scopeFilter = val;
      renderEntries();
    }
  });

  disciplineChipsEl?.addEventListener('m3-chip:change', (event) => {
    const chip = event.target?.closest?.('[data-discipline]');
    if (!chip) return;
    const disc = chip.getAttribute('data-discipline');
    if (event.detail?.selected) activeDisciplines.add(disc);
    else activeDisciplines.delete(disc);
    renderEntries();
  });

  searchInputEl?.addEventListener('input', () => {
    searchQuery = searchInputEl.value;
    renderEntries();
  });

  wavySwitchEl?.addEventListener('change', () => {
    const isWavy = Boolean(wavySwitchEl.checked);
    getInstance(linearProgEl, 'progress-indicator')?.setWavy(isWavy);
    getInstance(circularProgEl, 'progress-indicator')?.setWavy(isWavy);
    showSnackbar({
      message: isWavy ? 'Wavy expressive progress track active' : 'Linear straight progress track active',
      duration: 2200,
    });
  });

  // Alerts / Dispatches Dialog
  alertsDialog?.addEventListener('m3x:dialog-open', () => {
    renderDispatches();
    clearUnreadAlerts();
  });

  // Split Button: Real JSON Download, Clipboard Summary, & Sample Reset
  function handleExportJson() {
    const stats = getStats();
    downloadJsonFile('fieldnotes-archive.json', {
      archive: 'Fieldnotes — Folio IV',
      exportedAt: new Date().toISOString(),
      summary: stats,
      entries,
    });
    showSnackbar({ message: `Downloaded fieldnotes-archive.json (${entries.length} entries)` });
  }

  async function handleCopySummary() {
    const { total, cataloged, open, totalHours, pct } = getStats();
    const lines = [
      `Fieldnotes — Folio IV (${cataloged}/${total} cataloged · ${pct}% · ${open} open · ${totalHours} hrs)`,
      ...entries.map(
        (item) => `- [${item.cataloged ? 'x' : ' '}] ${item.title} (${item.discipline} · ${item.location})`,
      ),
    ];
    const copied = await copyText(lines.join('\n'));
    showSnackbar({
      message: copied ? 'Archive summary copied to clipboard' : 'Clipboard unavailable in this context',
    });
  }

  splitBtnEl?.addEventListener('m3:action', handleExportJson);

  splitBtnEl?.addEventListener('m3:select', (event) => {
    const val = event.detail?.value;
    if (val === 'export-json') {
      handleExportJson();
    } else if (val === 'copy-summary') {
      handleCopySummary();
    } else if (val === 'restore-samples') {
      entries = INITIAL_ENTRIES.map((item) => ({ ...item }));
      searchQuery = '';
      if (searchInputEl) searchInputEl.value = '';
      getInstance(searchInputEl?.closest?.('[data-m3-text-field]'), 'text-field')?.refresh();
      renderEntries();
      if (activeView === 'insights') renderInsights();
      showSnackbar({ message: 'Restored 6 sample archive entries' });
    }
  });

  // Create Field Entry Form Submission
  newEntryForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(newEntryForm);
    const title = String(formData.get('title') || '').trim();
    if (!title) return;

    const rawLoc = String(formData.get('location') || '').trim();
    const discipline = String(formData.get('discipline') || 'Botany');
    const hours = Number(formData.get('hours')) || 3;
    const priority = formData.get('priority') === 'on';

    entries.unshift({
      id: `fn-${Date.now()}`,
      title,
      discipline,
      location: rawLoc || 'Field Annex · Locality Pending',
      hours,
      cataloged: false,
      priority,
    });

    newEntryForm.reset();
    getInstance(newEntryDialog, 'dialog')?.close('created');
    selectView('catalog');
    renderEntries();
    showSnackbar({ message: `Logged "${title}" (${discipline})` });
  });

  // Shape Inspector Role Toggle & Copy Button
  shapeRoleGroupEl?.addEventListener('m3:change', (event) => {
    const role = event.detail?.value;
    if (!role || !stageSpecimenEl) return;
    stageRole = role;
    stageSpecimenEl.classList.remove(
      'm3-shape--primary',
      'm3-shape--secondary',
      'm3-shape--tertiary',
      'm3-shape--outlined',
    );
    stageSpecimenEl.classList.add(`m3-shape--${role}`);
    updateStageSnippet();
  });

  copyStageShapeBtn?.addEventListener('click', async () => {
    const snippet = stageSnippetEl?.textContent || `<div class="m3-shape" data-m3-shape="${selectedShape}"></div>`;
    const copied = await copyText(snippet);
    showSnackbar({
      message: copied ? `Copied ${selectedShape} specimen markup` : 'Clipboard unavailable in this context',
    });
  });

  // Initialize Views & Content
  renderDispatches();
  renderShapeGallery();
  renderEntries();
  renderInsights();

  const initialHash = window.location.hash.replace(/^#/, '');
  selectView(views[initialHash] ? initialHash : 'catalog', { syncHash: false });
}

main();
