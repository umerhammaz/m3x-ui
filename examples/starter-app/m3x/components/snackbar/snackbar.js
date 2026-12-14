/**
 * M3X Snackbar Component
 * Queue-managed non-intrusive notifications with polite ARIA announcements,
 * pause-on-hover/focus timers, action callbacks, FIFO queue preservation,
 * and declarative [data-m3-snackbar-trigger] / [data-m3-snackbar-show] hooks.
 */

import {
  announce,
  createScope,
  deleteInstance,
  el as createEl,
  emit,
  getInstance,
  linkCleanup,
  queryElements,
  registerComponent,
  runLinkedCleanups,
  setInstance,
  supportsPopover,
  waitForAnimations,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'snackbar';
const SNACKBAR_SELECTOR = '.m3-snackbar';
const TRIGGER_SELECTOR = '[data-m3-snackbar-trigger], [data-m3-snackbar-message]:not(.m3-snackbar):not(p):not(span)';
const SHOW_SELECTOR = '[data-m3-snackbar-show]';
const SELECTOR = `${SNACKBAR_SELECTOR}, [data-m3-snackbar-trigger], [data-m3-snackbar-message]`;

const DEFAULT_DURATION = 4500;
const MAX_QUEUE_SIZE = 4;
const EXIT_TIMEOUT_MS = 260;
const SVG_NS = 'http://www.w3.org/2000/svg';

const snackbarQueue = [];
let singletonHost = null;
let activeEntry = null;
let isExiting = false;
let exitSeq = 0;

function bindPauseResume(scope, node, timer, doc) {
  scope.on(node, 'pointerenter', () => timer.pause());
  scope.on(node, 'pointerleave', () => { if (!doc || !node.contains(doc.activeElement)) timer.resume(); });
  scope.on(node, 'focusin', () => timer.pause());
  scope.on(node, 'focusout', (e) => {
    if ((!e.relatedTarget || !node.contains(e.relatedTarget)) && !node.matches(':hover')) timer.resume();
  });
}

function createCloseIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  );
  svg.appendChild(path);
  return svg;
}

/** Shared pause/resume countdown controller used by both singleton queue and standalone snackbars. */
function createCountdownTimer(onTimeout) {
  let timerId = 0;
  let startedAt = 0;
  let remaining = Infinity;
  let paused = false;

  function clear() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
  }

  function schedule() {
    clear();
    if (paused || !Number.isFinite(remaining) || remaining <= 0) return;
    startedAt = Date.now();
    timerId = setTimeout(() => {
      timerId = 0;
      onTimeout();
    }, remaining);
  }

  return {
    start(durationMs) {
      remaining = durationMs;
      paused = false;
      schedule();
    },
    pause() {
      if (paused) return;
      paused = true;
      if (timerId) {
        clear();
        if (Number.isFinite(remaining) && startedAt > 0) {
          remaining = Math.max(0, remaining - (Date.now() - startedAt));
        }
      }
    },
    resume() {
      if (!paused) return;
      paused = false;
      schedule();
    },
    clear,
  };
}

const singletonTimer = createCountdownTimer(() => dismissSnackbar('timeout'));

function ensureSingletonHost() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (singletonHost && singletonHost.region.isConnected) return singletonHost;

  const region = createEl('div', {
    class: 'm3-snackbar-region',
    role: 'region',
    'aria-label': 'Notifications',
  });
  if (supportsPopover(region)) {
    region.setAttribute('popover', 'manual');
  }

  const card = createEl('div', {
    class: 'm3-snackbar',
    'data-m3-snackbar-singleton': 'true',
    hidden: true,
  });

  const messageEl = createEl('p', { class: 'm3-snackbar__message' });
  const actionsEl = createEl('div', { class: 'm3-snackbar__actions' });
  const actionBtn = createEl('button', {
    type: 'button',
    class: 'm3-snackbar__action',
    hidden: true,
  });
  const dismissBtn = createEl(
    'button',
    {
      type: 'button',
      class: 'm3-snackbar__dismiss',
      'aria-label': 'Dismiss notification',
      hidden: true,
    },
    [createCloseIcon()],
  );

  actionsEl.appendChild(actionBtn);
  actionsEl.appendChild(dismissBtn);
  card.appendChild(messageEl);
  card.appendChild(actionsEl);
  region.appendChild(card);
  document.body.appendChild(region);

  const scope = createScope();
  bindPauseResume(scope, card, singletonTimer, document);
  scope.on(card, 'keydown', (event) => {
    if (event.key === 'Escape' && activeEntry) {
      event.stopPropagation();
      dismissSnackbar('escape');
    }
  });

  scope.on(actionBtn, 'click', () => {
    if (!activeEntry) return;
    const handler = activeEntry.onAction;
    const triggerEl = activeEntry.returnFocusTo;
    const hadFocus = card.contains(document.activeElement);
    dismissSnackbar('action');
    if (typeof handler === 'function') {
      handler();
    }
    if (hadFocus && triggerEl && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
      triggerEl.focus({ preventScroll: true });
    }
  });

  scope.on(dismissBtn, 'click', () => {
    const triggerEl = activeEntry?.returnFocusTo;
    const hadFocus = card.contains(document.activeElement);
    dismissSnackbar('dismiss');
    if (hadFocus && triggerEl && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
      triggerEl.focus({ preventScroll: true });
    }
  });

  singletonHost = {
    region,
    card,
    messageEl,
    actionBtn,
    dismissBtn,
    scope,
  };
  return singletonHost;
}

function presentNextFromQueue() {
  if (activeEntry || isExiting || snackbarQueue.length === 0) return;
  const host = ensureSingletonHost();
  if (!host) return;

  singletonTimer.clear();
  const entry = snackbarQueue.shift();
  activeEntry = entry;

  host.card.classList.toggle('m3-snackbar--multiline', Boolean(entry.multiline));
  host.messageEl.textContent = entry.message;

  if (entry.actionLabel) {
    host.actionBtn.textContent = entry.actionLabel;
    host.actionBtn.hidden = false;
  } else {
    host.actionBtn.textContent = '';
    host.actionBtn.hidden = true;
  }

  host.dismissBtn.hidden = !entry.dismissible;

  if (typeof host.region.showPopover === 'function' && host.region.hasAttribute('popover')) {
    try {
      if (!host.region.matches(':popover-open')) {
        host.region.showPopover();
      }
    } catch {
      // Fallback to fixed positioning already applied in CSS
    }
  }

  host.card.hidden = false;
  host.card.classList.add('m3-snackbar--open');

  const spoken = entry.actionLabel
    ? `${entry.message}. Action available: ${entry.actionLabel}`
    : entry.message;
  announce(spoken, entry.politeness === 'assertive' ? 'assertive' : 'polite');

  singletonTimer.start(entry.duration);
}

/**
 * Displays a Material 3 snackbar message through the FIFO queue.
 * @param {{
 *   message: string,
 *   actionLabel?: string,
 *   onAction?: () => void,
 *   dismissible?: boolean,
 *   duration?: number,
 *   multiline?: boolean,
 *   replace?: boolean,
 *   politeness?: 'polite' | 'assertive',
 *   returnFocusTo?: HTMLElement | null,
 *   onDismiss?: (reason: string) => void,
 * }} options
 * @returns {{ dismiss: () => void }}
 */
export function showSnackbar(options) {
  const opts = typeof options === 'string' ? { message: options } : options || {};
  const replace = Boolean(opts.replace);
  const entry = {
    message: String(opts.message ?? ''),
    actionLabel: opts.actionLabel ? String(opts.actionLabel) : '',
    onAction: typeof opts.onAction === 'function' ? opts.onAction : null,
    dismissible: Boolean(opts.dismissible),
    duration:
      opts.duration === 0 || opts.duration === Infinity
        ? Infinity
        : Number.isFinite(Number(opts.duration))
          ? Math.max(1000, Number(opts.duration))
          : DEFAULT_DURATION,
    multiline: Boolean(opts.multiline),
    politeness: opts.politeness === 'assertive' ? 'assertive' : 'polite',
    returnFocusTo: opts.returnFocusTo ?? null,
    onDismiss: typeof opts.onDismiss === 'function' ? opts.onDismiss : null,
  };

  if (replace) {
    snackbarQueue.length = 0;
  } else if (snackbarQueue.length >= MAX_QUEUE_SIZE) {
    snackbarQueue.shift();
  }

  snackbarQueue.push(entry);

  if (activeEntry) {
    if (replace) {
      dismissSnackbar('replace');
    }
  } else if (!isExiting) {
    presentNextFromQueue();
  }

  return {
    dismiss() {
      if (activeEntry === entry) {
        dismissSnackbar('programmatic');
      } else {
        const idx = snackbarQueue.indexOf(entry);
        if (idx !== -1) snackbarQueue.splice(idx, 1);
      }
    },
  };
}

/**
 * Dismisses the currently visible snackbar and advances the FIFO queue.
 * @param {string} [reason='programmatic']
 */
export async function dismissSnackbar(reason = 'programmatic') {
  if (!activeEntry || !singletonHost) return;
  singletonTimer.clear();
  const closing = activeEntry;
  activeEntry = null;
  isExiting = true;
  const seq = ++exitSeq;

  const { card, region } = singletonHost;
  card.classList.remove('m3-snackbar--open');
  closing.onDismiss?.(reason);

  await waitForAnimations(card, EXIT_TIMEOUT_MS);
  if (seq !== exitSeq) return;
  isExiting = false;
  if (activeEntry) return;
  card.hidden = true;

  if (snackbarQueue.length > 0) {
    presentNextFromQueue();
    return;
  }
  if (typeof region.hidePopover === 'function' && region.hasAttribute('popover')) {
    try {
      if (region.matches(':popover-open')) {
        region.hidePopover();
      }
    } catch {
      // Ignore if already closed
    }
  }
}

/**
 * Clears any pending queued snackbars and dismisses the current one.
 */
export function clearSnackbarQueue() {
  snackbarQueue.length = 0;
  dismissSnackbar('clear');
}

/**
 * Enhances a standalone `.m3-snackbar` element in the DOM with dismiss,
 * pause-on-hover/focus, action self-dismiss, and auto-hide support.
 * @param {HTMLElement} el
 * @param {{ duration?: number }} [options]
 */
export function createSnackbar(el, options = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/snackbar] createSnackbar requires a DOM Element.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const durationAttr = el.getAttribute('data-m3-snackbar-duration');
  const duration =
    options.duration ??
    (durationAttr !== null ? Number(durationAttr) || Infinity : Infinity);
  let hideSeq = 0;

  const timer = createCountdownTimer(() => hide());

  function show() {
    hideSeq += 1;
    el.hidden = false;
    el.classList.add('m3-snackbar--open');
    const msg = el.querySelector('.m3-snackbar__message')?.textContent?.trim();
    if (msg) announce(msg, 'polite');
    timer.start(duration);
  }

  async function hide({ immediate = false } = {}) {
    timer.clear();
    if (el.hidden && !el.classList.contains('m3-snackbar--open')) return;
    const seq = ++hideSeq;
    el.classList.remove('m3-snackbar--open');
    emit(el, 'm3x:snackbar-dismiss');

    if (!immediate) {
      await waitForAnimations(el, EXIT_TIMEOUT_MS);
      if (seq !== hideSeq) return;
    }
    el.hidden = true;
  }

  scope.on(el, 'click', (event) => {
    const dismissEl = event.target?.closest?.('[data-m3-snackbar-dismiss], .m3-snackbar__dismiss');
    if (dismissEl && el.contains(dismissEl)) {
      hide();
      return;
    }
    const actionEl = event.target?.closest?.('.m3-snackbar__action');
    if (actionEl && el.contains(actionEl)) {
      const label = actionEl.textContent?.trim() || '';
      emit(el, 'm3x:snackbar-action', { label, button: actionEl });
      if (!actionEl.hasAttribute('data-m3-keep-open')) {
        hide();
      }
      const feedback = actionEl.getAttribute('data-m3-snackbar-action-announce');
      if (feedback) {
        showSnackbar({ message: feedback, duration: 2500 });
      }
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      hide();
    }
  });

  bindPauseResume(scope, el, timer, doc);

  scope.add(() => {
    hideSeq += 1;
    timer.clear();
  });

  if (!el.hidden && el.classList.contains('m3-snackbar--open')) {
    timer.start(duration);
  }

  const api = {
    el,
    show,
    hide,
    dismiss: hide,
    destroy: () => {
      runLinkedCleanups(el);
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

function bindSnackbarTrigger(trigger) {
  if (trigger.hasAttribute('data-m3-snackbar-singleton')) return;
  if (getInstance(trigger, COMPONENT_NAME)) return;
  const scope = createScope();
  scope.on(trigger, 'click', () => {
    const message = trigger.getAttribute('data-m3-snackbar-message') || 'Action completed';
    const actionLabel = trigger.getAttribute('data-m3-snackbar-action') || '';
    const dismissible = trigger.getAttribute('data-m3-snackbar-dismissible') === 'true';
    const multiline = trigger.getAttribute('data-m3-snackbar-multiline') === 'true';
    const replace = trigger.getAttribute('data-m3-snackbar-replace') === 'true';
    const rawDuration = trigger.getAttribute('data-m3-snackbar-duration');
    const duration = rawDuration !== null ? Number(rawDuration) : DEFAULT_DURATION;
    const actionAnnounce = trigger.getAttribute('data-m3-snackbar-action-announce') || '';

    showSnackbar({
      message,
      actionLabel,
      dismissible,
      multiline,
      replace,
      duration,
      returnFocusTo: trigger,
      onAction: () => {
        emit(trigger, 'm3x:snackbar-action', { message, actionLabel });
        if (actionAnnounce) {
          showSnackbar({ message: actionAnnounce, duration: 2500 });
        }
      },
    });
  });
  setInstance(trigger, COMPONENT_NAME, {
    destroy: () => {
      scope.cleanup();
      deleteInstance(trigger, COMPONENT_NAME);
    },
  });
}

function bindShowButton(showBtn, root) {
  if (getInstance(showBtn, COMPONENT_NAME)) return;
  const doc = showBtn.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const scope = createScope();
  const teardown = () => {
    scope.cleanup();
    deleteInstance(showBtn, COMPONENT_NAME);
  };

  const resolve = () => {
    const selector = showBtn.getAttribute('data-m3-snackbar-show');
    if (!selector) return null;
    try {
      return root?.querySelector?.(selector) || doc?.querySelector?.(selector) || null;
    } catch {
      return null;
    }
  };

  const preTarget = resolve();
  if (preTarget) linkCleanup(preTarget, teardown);

  scope.on(showBtn, 'click', () => {
    const target = resolve();
    if (!target) return;
    const inst = getInstance(target, COMPONENT_NAME) || createSnackbar(target);
    linkCleanup(target, teardown);
    inst.show();
  });
  setInstance(showBtn, COMPONENT_NAME, { destroy: teardown });
}

/**
 * Initializes all standalone `.m3-snackbar` instances and declarative snackbar triggers.
 * @param {ParentNode} [root=document]
 */
export function initSnackbar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const docRoot = root.nodeType === 1 ? root.ownerDocument || document : root;
  const instances = queryElements(root, SNACKBAR_SELECTOR)
    .filter((node) => !node.hasAttribute('data-m3-snackbar-singleton'))
    .map((node) => createSnackbar(node));
  for (const trigger of queryElements(root, TRIGGER_SELECTOR)) bindSnackbarTrigger(trigger);
  for (const showBtn of queryElements(root, SHOW_SELECTOR)) bindShowButton(showBtn, root === showBtn ? docRoot : root);
  return instances;
}

registerComponent(COMPONENT_NAME, initSnackbar, `${SELECTOR}, ${SHOW_SELECTOR}`);
