/**
 * Pulse Studio — Standalone Consumer App Logic
 * Strictly consumes copied local source modules under ./m3x/ (zero external imports).
 */

import { el, getInstance, initAll } from './m3x/core/m3x.js';
import { initTheme } from './m3x/core/theme.js';

import './m3x/components/ripple/ripple.js';
import './m3x/components/button/button.js';
import './m3x/components/icon-button/icon-button.js';
import './m3x/components/button-group/button-group.js';
import './m3x/components/split-button/split-button.js';
import './m3x/components/fab-menu/fab-menu.js';
import './m3x/components/text-field/text-field.js';
import './m3x/components/switch/switch.js';
import './m3x/components/slider/slider.js';
import './m3x/components/select/select.js';
import './m3x/components/tabs/tabs.js';
import './m3x/components/progress-indicator/progress-indicator.js';
import './m3x/components/loading-indicator/loading-indicator.js';
import { showSnackbar } from './m3x/components/snackbar/snackbar.js';
import './m3x/components/dialog/dialog.js';
import './m3x/components/sheet/sheet.js';
import './m3x/components/list/list.js';
import './m3x/components/chip/chip.js';
import './m3x/components/expressive-shapes/expressive-shapes.js';
import './m3x/components/theme-controller/theme-controller.js';
import './m3x/components/app-bar/app-bar.js';
import './m3x/components/navigation-rail/navigation-rail.js';
import './m3x/components/navigation-bar/navigation-bar.js';

const INITIAL_TASKS = [
  { id: 't1', title: 'Calibrate expressive fast spatial spring stops', category: 'Motion', points: 3, done: true, priority: true },
  { id: 't2', title: 'Audit OKLCH Berry & Ocean contrast pairs', category: 'Tokens', points: 2, done: true, priority: false },
  { id: 't3', title: 'Wire segmented list corner morphing on selection', category: 'UI', points: 5, done: false, priority: true },
  { id: 't4', title: 'Verify keyboard roving tabindex across navigation rail', category: 'UI', points: 3, done: false, priority: false },
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildCheckIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41Z');
  svg.appendChild(path);
  return svg;
}

function main() {
  initTheme({ storageKey: 'pulse-studio-theme' });
  initAll(document);

  let tasks = INITIAL_TASKS.map((t) => ({ ...t }));
  let scopeFilter = 'all'; // 'all' | 'open' | 'done'
  let searchQuery = '';
  const activeCategories = new Set(['Motion', 'Tokens', 'UI']);

  const taskListEl = document.getElementById('task-list');
  const searchInputEl = document.getElementById('task-search-input');
  const linearProgEl = document.getElementById('sprint-progress');
  const circularProgEl = document.getElementById('metrics-circular-progress');
  const sprintPctLabel = document.getElementById('sprint-pct-label');
  const metricsVelText = document.getElementById('metrics-velocity-text');
  const railTaskBadge = document.getElementById('rail-task-badge');
  const statOpenEl = document.getElementById('stat-open-count');
  const statDoneEl = document.getElementById('stat-done-count');
  const statPointsEl = document.getElementById('stat-total-points');
  const telemetrySwitchEl = document.getElementById('telemetry-switch');

  const railEl = document.getElementById('pulse-rail');
  const bottomNavEl = document.getElementById('pulse-bottom-nav');
  const tabsEl = document.getElementById('workspace-tabs');
  const scopeGroupEl = document.getElementById('view-scope-group');
  const categoryChipsEl = document.getElementById('category-chips');
  const splitBtnEl = document.getElementById('publish-split-btn');
  const fabMenuEl = document.getElementById('pulse-fab-menu');
  const newTaskDialog = document.getElementById('new-task-dialog');
  const newTaskForm = document.getElementById('new-task-form');
  const themeSheetEl = document.getElementById('theme-sheet');

  function updateProgress() {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.done).length;
    const openCount = total - completed;
    const totalPoints = tasks.reduce((sum, t) => sum + (Number(t.points) || 0), 0);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    if (sprintPctLabel) sprintPctLabel.textContent = `${pct}%`;
    if (metricsVelText) metricsVelText.textContent = `${pct}%`;
    if (statOpenEl) statOpenEl.textContent = String(openCount);
    if (statDoneEl) statDoneEl.textContent = String(completed);
    if (statPointsEl) statPointsEl.textContent = `${totalPoints} pts`;
    if (railTaskBadge) {
      railTaskBadge.textContent = String(openCount);
      railTaskBadge.setAttribute('aria-label', `${openCount} active tasks`);
    }

    const linearInst = getInstance(linearProgEl, 'progress-indicator');
    linearInst?.setValue(pct);

    const circularInst = getInstance(circularProgEl, 'progress-indicator');
    circularInst?.setValue(pct);
  }

  function renderTasks() {
    if (!taskListEl) return;

    const q = searchQuery.trim().toLowerCase();
    const visible = tasks.filter((t) => {
      if (scopeFilter === 'open' && t.done) return false;
      if (scopeFilter === 'done' && !t.done) return false;
      if (!activeCategories.has(t.category)) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    taskListEl.replaceChildren();

    if (visible.length === 0) {
      taskListEl.appendChild(
        el('li', { class: 'pulse-task-empty' }, [
          'No tasks match the current filters. Try adding a new task or clearing filters.',
        ]),
      );
      updateProgress();
      return;
    }

    for (const task of visible) {
      const li = el(
        'li',
        {
          class: `m3-list-item m3-list-item--two-line${task.done ? ' is-selected' : ''}`,
          'data-value': task.id,
        },
        [
          el(
            'button',
            {
              type: 'button',
              class: 'm3-list-item__action',
              'data-m3-ripple': '',
              'aria-pressed': task.done ? 'true' : 'false',
            },
            [
              el('span', { class: 'm3-list-item__leading', 'aria-hidden': 'true' }, [
                el('span', { class: 'm3-list-item__avatar' }, [task.category.slice(0, 2).toUpperCase()]),
              ]),
              el('span', { class: 'm3-list-item__content' }, [
                el('span', { class: 'm3-list-item__headline' }, [task.title]),
                el('span', { class: 'm3-list-item__supporting' }, [
                  `${task.category} · ${task.points} pts${task.priority ? ' · Priority' : ''}`,
                ]),
              ]),
              el('span', { class: 'm3-list-item__trailing' }, [
                el('span', {}, [task.done ? 'Completed' : 'In Progress']),
                ...(task.done ? [buildCheckIcon()] : []),
              ]),
            ],
          ),
        ],
      );

      li.querySelector('button').addEventListener('click', () => {
        task.done = !task.done;
        renderTasks();
        showSnackbar({
          message: task.done ? `Completed "${task.title}"` : `Reopened "${task.title}"`,
          actionLabel: 'Undo',
          onAction: () => {
            task.done = !task.done;
            renderTasks();
          },
        });
      });

      taskListEl.appendChild(li);
    }

    initAll(taskListEl);
    updateProgress();
  }

  // Filter & Search Wiring
  telemetrySwitchEl?.addEventListener('change', () => {
    showSnackbar({
      message: telemetrySwitchEl.checked
        ? 'Auto-sync spring telemetry enabled'
        : 'Auto-sync spring telemetry paused',
      duration: 2200,
    });
  });

  searchInputEl?.addEventListener('input', () => {
    searchQuery = searchInputEl.value;
    renderTasks();
  });

  scopeGroupEl?.addEventListener('click', (event) => {
    const item = event.target?.closest?.('.m3-button-group__item');
    if (!item) return;
    scopeFilter = item.getAttribute('data-value') || 'all';
    renderTasks();
  });

  categoryChipsEl?.addEventListener('m3-chip:change', (event) => {
    const chip = event.target?.closest?.('[data-category]');
    if (!chip) return;
    const cat = chip.getAttribute('data-category');
    if (event.detail?.selected) activeCategories.add(cat);
    else activeCategories.delete(cat);
    renderTasks();
  });

  // Sync Rail, Bottom Nav, and Tabs cleanly
  function selectSection(section) {
    const tabMap = { tasks: 0, metrics: 1, assets: 2 };
    const tabIdx = tabMap[section] ?? 0;
    getInstance(tabsEl, 'tabs')?.select(tabIdx);
    getInstance(railEl, 'navigation-rail')?.setActive(section, { emit: false });
    getInstance(bottomNavEl, 'navigation-bar')?.setActive(section, { emit: false });
  }

  railEl?.addEventListener('m3:navigation-rail-change', (e) => {
    if (e.detail?.value) selectSection(e.detail.value);
  });

  bottomNavEl?.addEventListener('m3:navigation-bar-change', (e) => {
    if (e.detail?.value) selectSection(e.detail.value);
  });

  tabsEl?.addEventListener('m3:tabs-change', (e) => {
    const values = ['tasks', 'metrics', 'assets'];
    const section = values[e.detail?.index] || 'tasks';
    getInstance(railEl, 'navigation-rail')?.setActive(section, { emit: false });
    getInstance(bottomNavEl, 'navigation-bar')?.setActive(section, { emit: false });
  });

  // Split Button Actions
  splitBtnEl?.addEventListener('m3:action', () => {
    const completed = tasks.filter((t) => t.done).length;
    showSnackbar({ message: `Published Sprint 14 (${completed}/${tasks.length} tasks complete)` });
  });

  splitBtnEl?.addEventListener('m3:select', (e) => {
    const val = e.detail?.value;
    if (val === 'reset-tasks') {
      tasks = INITIAL_TASKS.map((t) => ({ ...t }));
      renderTasks();
      showSnackbar({ message: 'Restored sample sprint tasks' });
    } else if (val === 'export-json') {
      showSnackbar({ message: `Exported ${tasks.length} sprint tasks as JSON` });
    } else if (val === 'copy-summary') {
      showSnackbar({ message: 'Sprint summary copied to workspace clipboard' });
    }
  });

  // Create Task Form Submission
  newTaskForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(newTaskForm);
    const title = String(formData.get('title') || '').trim();
    if (!title) return;

    const category = String(formData.get('category') || 'Motion');
    const points = Number(formData.get('points')) || 3;
    const priority = formData.get('priority') === 'on';

    tasks.unshift({
      id: `t-${Date.now()}`,
      title,
      category,
      points,
      done: false,
      priority,
    });

    newTaskForm.reset();
    getInstance(newTaskDialog, 'dialog')?.close('created');
    selectSection('tasks');
    renderTasks();
    showSnackbar({ message: `Added task "${title}" (${category})` });
  });

  // FAB Menu Actions
  fabMenuEl?.addEventListener('m3:select', (e) => {
    const val = e.detail?.value;
    if (val === 'new-task') {
      getInstance(newTaskDialog, 'dialog')?.open();
    } else if (val === 'theme') {
      getInstance(themeSheetEl, 'sheet')?.open();
    } else if (val === 'complete-next') {
      const nextOpen = tasks.find((t) => !t.done);
      if (nextOpen) {
        nextOpen.done = true;
        renderTasks();
        showSnackbar({ message: `Completed "${nextOpen.title}"` });
      } else {
        showSnackbar({ message: 'All sprint tasks are already completed!' });
      }
    }
  });

  // Shape Kit copy feedback
  document.getElementById('pulse-shape-kit')?.addEventListener('click', async (event) => {
    const btn = event.target?.closest?.('[data-shape-copy]');
    if (!btn) return;
    const shape = btn.getAttribute('data-shape-copy');
    const snippet = `<div class="m3-shape" data-m3-shape="${shape}"></div>`;
    try {
      await navigator.clipboard?.writeText(snippet);
    } catch {
      // Ignore clipboard failures
    }
    showSnackbar({ message: `Copied ${shape} shape markup` });
  });

  renderTasks();
}

main();
