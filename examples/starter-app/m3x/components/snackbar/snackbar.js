/**
 * M3X Snackbar Component
 * Queue-managed non-intrusive notifications with polite ARIA announcements,
 * pause-on-hover/focus timers, action callbacks, and declarative demo triggers.
 */

import {
  announce,
  createScope,
  deleteInstance,
  el as createEl,
  getInstance,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'snackbar';
const TRIGGER_KEY = 'snackbar-trigger';
const DEFAULT_DURATION = 4500;
const SVG_NS = 'http://www.w3.org/2000/svg';

const snackbarQueue = [];
let singletonHost = null;
let activeEntry = null;
let activeTimerId = 0;
let timerStartedAt = 0;
let remainingDuration = 0;
let isPaused = false;
let exitTimeoutId = 0;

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

function clearTimers() {
  if (activeTimerId) {
    clearTimeout(activeTimerId);
    activeTimerId = 0;
  }
  if (exitTimeoutId) {
    clearTimeout(exitTimeoutId);
    exitTimeoutId = 0;
  }
}

function scheduleAutoDismiss() {
  if (activeTimerId) {
    clearTimeout(activeTimerId);
    activeTimerId = 0;
  }
  if (!activeEntry || isPaused) return;
  if (!Number.isFinite(remainingDuration) || remainingDuration <= 0) return;

  timerStartedAt = Date.now();
  activeTimerId = setTimeout(() => {
    activeTimerId = 0;
    dismissSnackbar('timeout');
  }, remainingDuration);
}

function pauseTimer() {
  if (!activeEntry || isPaused) return;
  isPaused = true;
  if (activeTimerId) {
    clearTimeout(activeTimerId);
    activeTimerId = 0;
    if (Number.isFinite(remainingDuration) && timerStartedAt > 0) {
      const elapsed = Date.now() - timerStartedAt;
      remainingDuration = Math.max(0, remainingDuration - elapsed);
    }
  }
}

function resumeTimer() {
  if (!activeEntry || !isPaused) return;
  isPaused = false;
  scheduleAutoDismiss();
}

function ensureSingletonHost() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (singletonHost && singletonHost.region.isConnected) return singletonHost;

  const region = createEl('div', {
    class: 'm3-snackbar-region',
    role: 'region',
    'aria-label': 'Notifications',
  });
  if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
    region.setAttribute('popover', 'manual');
  }

  const card = createEl('div', {
    class: 'm3-snackbar',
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
  scope.on(card, 'pointerenter', pauseTimer);
  scope.on(card, 'pointerleave', () => {
    if (!card.contains(document.activeElement)) {
      resumeTimer();
    }
  });
  scope.on(card, 'focusin', pauseTimer);
  scope.on(card, 'focusout', (event) => {
    const nextFocused = event.relatedTarget;
    if (!nextFocused || !card.contains(nextFocused)) {
      if (!card.matches(':hover')) {
        resumeTimer();
      }
    }
  });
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
    dismissSnackbar('action');
    if (typeof handler === 'function') {
      handler();
    }
    if (triggerEl && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
      if (card.contains(document.activeElement)) {
        triggerEl.focus({ preventScroll: true });
      }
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
  if (activeEntry || snackbarQueue.length === 0) return;
  const host = ensureSingletonHost();
  if (!host) return;

  const entry = snackbarQueue.shift();
  activeEntry = entry;
  isPaused = false;
  remainingDuration = entry.duration;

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
  // Ensure initial state is committed before adding open class for smooth entry
  void host.card.offsetWidth;
  host.card.classList.add('m3-snackbar--open');

  const spoken = entry.actionLabel
    ? `${entry.message}. Action available: ${entry.actionLabel}`
    : entry.message;
  announce(spoken, entry.politeness === 'assertive' ? 'assertive' : 'polite');

  scheduleAutoDismiss();
}

/**
 * Displays a Material 3 snackbar message through the managed queue.
 * @param {{
 *   message: string,
 *   actionLabel?: string,
 *   onAction?: () => void,
 *   dismissible?: boolean,
 *   duration?: number,
 *   multiline?: boolean,
 *   politeness?: 'polite' | 'assertive',
 *   returnFocusTo?: HTMLElement | null,
 * }} options
 * @returns {{ dismiss: () => void }}
 */
export function showSnackbar(options) {
  const opts = typeof options === 'string' ? { message: options } : options || {};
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

  snackbarQueue.push(entry);
  if (!activeEntry) {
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
 * Dismisses the currently visible snackbar and advances the queue.
 * @param {string} [reason='programmatic']
 */
export function dismissSnackbar(reason = 'programmatic') {
  if (!activeEntry || !singletonHost) return;
  clearTimers();
  const closing = activeEntry;
  activeEntry = null;
  isPaused = false;
  remainingDuration = 0;

  const { card, region } = singletonHost;
  card.classList.remove('m3-snackbar--open');
  closing.onDismiss?.(reason);

  const finishHide = () => {
    exitTimeoutId = 0;
    if (activeEntry) return;
    card.hidden = true;
    if (typeof region.hidePopover === 'function' && region.hasAttribute('popover')) {
      try {
        if (region.matches(':popover-open')) {
          region.hidePopover();
        }
      } catch {
        // Ignore if already closed
      }
    }
    presentNextFromQueue();
  };

  const anims = typeof card.getAnimations === 'function' ? card.getAnimations() : [];
  if (anims.length > 0) {
    Promise.race([
      Promise.allSettled(anims.map((a) => a.finished)),
      new Promise((r) => {
        exitTimeoutId = setTimeout(r, 250);
      }),
    ]).then(finishHide);
  } else {
    finishHide();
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
 * pause-on-hover/focus, and auto-hide support.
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
  const durationAttr = el.getAttribute('data-m3-snackbar-duration');
  const duration =
    options.duration ??
    (durationAttr !== null
      ? Number(durationAttr) || Infinity
      : Infinity);
  let timerId = 0;
  let paused = false;

  function clearTimer() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
  }

  function startTimer() {
    clearTimer();
    if (paused || !Number.isFinite(duration) || duration <= 0) return;
    timerId = setTimeout(() => hide(), duration);
  }

  function show() {
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('m3-snackbar--open');
    const msg = el.querySelector('.m3-snackbar__message')?.textContent?.trim();
    if (msg) announce(msg, 'polite');
    startTimer();
  }

  function hide() {
    clearTimer();
    el.classList.remove('m3-snackbar--open');
    el.hidden = true;
    el.dispatchEvent(new CustomEvent('m3x:snackbar-dismiss', { bubbles: true }));
  }

  scope.on(el, 'click', (event) => {
    const dismissEl = event.target?.closest?.('[data-m3-snackbar-dismiss], .m3-snackbar__dismiss');
    if (dismissEl && el.contains(dismissEl)) {
      hide();
    }
  });

  scope.on(el, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      hide();
    }
  });

  scope.on(el, 'pointerenter', () => {
    paused = true;
    clearTimer();
  });
  scope.on(el, 'pointerleave', () => {
    paused = false;
    if (!el.hidden) startTimer();
  });
  scope.on(el, 'focusin', () => {
    paused = true;
    clearTimer();
  });
  scope.on(el, 'focusout', (event) => {
    if (!event.relatedTarget || !el.contains(event.relatedTarget)) {
      paused = false;
      if (!el.hidden) startTimer();
    }
  });

  scope.add(clearTimer);

  if (!el.hidden && el.classList.contains('m3-snackbar--open')) {
    startTimer();
  }

  const api = {
    el,
    show,
    hide,
    dismiss: hide,
    destroy: () => {
      clearTimer();
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  return setInstance(el, COMPONENT_NAME, api);
}

/**
 * Initializes all `.m3-snackbar` instances and `[data-m3-snackbar-trigger]` buttons.
 * @param {ParentNode} [root=document]
 */
export function initSnackbar(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];

  const instances = [];
  for (const el of root.querySelectorAll('.m3-snackbar')) {
    instances.push(createSnackbar(el));
  }

  for (const trigger of root.querySelectorAll('[data-m3-snackbar-trigger]')) {
    if (getInstance(trigger, TRIGGER_KEY)) continue;
    const scope = createScope();
    scope.on(trigger, 'click', () => {
      const message = trigger.getAttribute('data-m3-snackbar-message') || 'Action completed';
      const actionLabel = trigger.getAttribute('data-m3-snackbar-action') || '';
      const dismissible = trigger.getAttribute('data-m3-snackbar-dismissible') === 'true';
      const multiline = trigger.getAttribute('data-m3-snackbar-multiline') === 'true';
      const rawDuration = trigger.getAttribute('data-m3-snackbar-duration');
      const duration = rawDuration !== null ? Number(rawDuration) : DEFAULT_DURATION;
      const actionAnnounce = trigger.getAttribute('data-m3-snackbar-action-announce') || '';

      showSnackbar({
        message,
        actionLabel,
        dismissible,
        multiline,
        duration,
        returnFocusTo: trigger,
        onAction: () => {
          trigger.dispatchEvent(
            new CustomEvent('m3x:snackbar-action', {
              bubbles: true,
              detail: { message, actionLabel },
            }),
          );
          if (actionAnnounce) {
            showSnackbar({ message: actionAnnounce, duration: 2500 });
          }
        },
      });
    });
    setInstance(trigger, TRIGGER_KEY, { destroy: () => scope.cleanup() });
  }

  return instances;
}

registerComponent(COMPONENT_NAME, initSnackbar);
