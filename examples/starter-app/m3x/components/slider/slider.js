import {
  createScope,
  deleteInstance,
  el,
  emit,
  getInstance,
  isDisabledElement,
  isRtl,
  observeResize,
  queryElements,
  registerComponent,
  safeFocus,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'slider';
const SELECTOR = '.m3-slider, [data-m3-slider]';
const DRAG_THRESHOLD_PX = 2;

function toNumber(val, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function snapToStep(value, min, max, step) {
  if (!(step > 0)) return clamp(value, min, max);
  const steps = Math.round((value - min) / step);
  const precision = (String(step).split('.')[1] || '').length;
  const snapped = Number((min + steps * step).toFixed(precision));
  return clamp(snapped, min, max);
}

/**
 * Creates an M3 Expressive Slider controller supporting both single-thumb
 * (`<input type="range">` backed) and dual-thumb range sliders (`[role="slider"]`
 * with synced hidden inputs), zero-lag compositor pointer dragging, smooth
 * click-to-jump / keyboard stepping, discrete & continuous end stop dots,
 * unclipped inset track icons, and edge-clamped floating value tooltips.
 *
 * @param {HTMLElement} rootEl
 * @param {{ min?: number, max?: number, step?: number | 'any', formatValue?: (v: number) => string }} [opts]
 */
export function createSlider(rootEl, opts = {}) {
  if (!rootEl || rootEl.nodeType !== 1) return null;

  const existing = getInstance(rootEl, COMPONENT_NAME);
  if (existing) return existing;

  const scope = createScope();
  const doc = rootEl.ownerDocument || document;
  const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);

  const control = rootEl.querySelector('.m3-slider__control');
  const trackWrap = rootEl.querySelector('.m3-slider__track-wrap');
  const nativeInput = rootEl.querySelector('.m3-slider__native, input[type="range"]');
  const thumbNodes = Array.from(rootEl.querySelectorAll('.m3-slider__thumb[role="slider"]'));
  const outputEl = rootEl.querySelector('.m3-slider__output');

  const isRange = rootEl.classList.contains('m3-slider--range') || thumbNodes.length >= 2;
  if (!control || !trackWrap || (!nativeInput && thumbNodes.length === 0)) {
    return null;
  }

  const min = toNumber(
    opts.min ?? rootEl.dataset.min ?? nativeInput?.getAttribute('min') ?? thumbNodes[0]?.getAttribute('aria-valuemin'),
    0,
  );
  const max = toNumber(
    opts.max ?? rootEl.dataset.max ?? nativeInput?.getAttribute('max') ?? thumbNodes[0]?.getAttribute('aria-valuemax'),
    100,
  );
  const rawStep = opts.step ?? rootEl.dataset.step ?? (nativeInput?.getAttribute('step') || undefined);
  const isAnyStep = typeof rawStep === 'string' && rawStep.trim().toLowerCase() === 'any';
  const parsedStep = isAnyStep ? 0 : toNumber(rawStep, 1);
  const step = !isAnyStep && parsedStep > 0 ? parsedStep : 0;
  const safeMax = max > min ? max : min + 100;

  const formatValue =
    typeof opts.formatValue === 'function'
      ? opts.formatValue
      : (v) => {
          const prefix = rootEl.dataset.prefix || '';
          const unit = rootEl.dataset.unit || '';
          return `${prefix}${v}${unit}`;
        };

  const hiddenInputs = Array.from(rootEl.querySelectorAll('input[type="hidden"]'));
  const singleValueLabel = !isRange ? rootEl.querySelector('.m3-slider__value-label') : null;
  const rangeValueLabels = isRange
    ? thumbNodes.map((thumb) => thumb.querySelector('.m3-slider__value-label'))
    : [];

  // Prevent clip-path slicing on legacy markup where inset icon lives inside .m3-slider__active.
  const insetIcon = rootEl.querySelector('.m3-slider__inset-icon');
  const originalInsetParent = insetIcon?.parentElement || null;
  const originalInsetNext = insetIcon?.nextSibling || null;
  if (insetIcon && originalInsetParent !== trackWrap) {
    trackWrap.appendChild(insetIcon);
  }

  const rawInitial = isRange
    ? [
        snapToStep(
          toNumber(thumbNodes[0]?.getAttribute('aria-valuenow') ?? rootEl.dataset.valueStart, min + (safeMax - min) * 0.25),
          min,
          safeMax,
          step,
        ),
        snapToStep(
          toNumber(thumbNodes[1]?.getAttribute('aria-valuenow') ?? rootEl.dataset.valueEnd, min + (safeMax - min) * 0.75),
          min,
          safeMax,
          step,
        ),
      ]
    : [
        snapToStep(
          toNumber(nativeInput?.value ?? thumbNodes[0]?.getAttribute('aria-valuenow') ?? rootEl.dataset.value, (min + safeMax) / 2),
          min,
          safeMax,
          step,
        ),
      ];

  const initialValues = isRange
    ? [Math.min(rawInitial[0], rawInitial[1]), Math.max(rawInitial[0], rawInitial[1])]
    : [rawInitial[0]];

  let values = [...initialValues];

  let cachedTrackWidth = 0;
  function applyTrackWidth(w) {
    if (w > 0 && w !== cachedTrackWidth) {
      const firstReady = !rootEl.hasAttribute('data-m3-ready');
      cachedTrackWidth = w;
      rootEl.style.setProperty('--_sl-w', `${w}px`);
      rootEl.setAttribute('data-m3-ready', 'true');
      if (firstReady && typeof requestAnimationFrame === 'function') {
        const rafId = requestAnimationFrame(() => {
          if (rootEl.isConnected && rootEl.hasAttribute('data-m3-ready')) {
            rootEl.setAttribute('data-m3-animated', 'true');
          }
        });
        scope.add(() => {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
        });
      }
    }
    return cachedTrackWidth;
  }

  function measureTrackWidth() {
    return applyTrackWidth(trackWrap.getBoundingClientRect().width);
  }

  if (typeof ResizeObserver === 'function') {
    scope.add(observeResize(trackWrap, (entry) => {
      const w = entry?.contentRect?.width ?? trackWrap.getBoundingClientRect().width;
      if (w > 0 && w !== cachedTrackWidth) {
        applyTrackWidth(w);
        syncVisuals();
      }
    }));
  } else if (typeof requestAnimationFrame === 'function') {
    const initRaf = requestAnimationFrame(() => {
      if (!scope.aborted && measureTrackWidth() > 0) syncVisuals();
    });
    scope.add(() => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(initRaf);
    });
  }

  // Build discrete stop dots + continuous M3 Expressive 4dp end stop dot(s).
  const showStops = rootEl.hasAttribute('data-discrete') || rootEl.classList.contains('m3-slider--discrete');
  let stopsContainer = rootEl.querySelector('.m3-slider__stops');
  const createdStopsContainer = !stopsContainer;
  const stopDots = [];

  if (!stopsContainer) {
    stopsContainer = el('div', { class: 'm3-slider__stops', 'aria-hidden': 'true' });
    trackWrap.appendChild(stopsContainer);
  }

  stopsContainer.textContent = '';
  if (showStops && step > 0) {
    const count = Math.round((safeMax - min) / step);
    if (count > 0 && count <= 40) {
      for (let i = 0; i <= count; i++) {
        const val = snapToStep(min + i * step, min, safeMax, step);
        const frac = clamp((val - min) / (safeMax - min), 0, 1);
        const dot = el('span', {
          class: 'm3-slider__stop',
          style: { insetInlineStart: `calc(6px + ${frac} * (100% - 12px))` },
        });
        stopsContainer.appendChild(dot);
        stopDots.push({ dot, frac });
      }
    }
  } else {
    const endFracs = isRange ? [0, 1] : [1];
    for (const frac of endFracs) {
      const dot = el('span', {
        class: 'm3-slider__stop m3-slider__stop--end',
        style: { insetInlineStart: `calc(6px + ${frac} * (100% - 12px))` },
      });
      stopsContainer.appendChild(dot);
      stopDots.push({ dot, frac });
    }
  }

  function isDisabled() {
    return (
      rootEl.classList.contains('m3-slider--disabled') ||
      isDisabledElement(rootEl) ||
      Boolean(nativeInput?.disabled)
    );
  }

  if (isRange) {
    const disabled = isDisabled();
    thumbNodes.forEach((thumb, idx) => {
      if (!thumb.id) thumb.id = uid('m3-sl-thumb');
      thumb.setAttribute('role', 'slider');
      thumb.setAttribute('tabindex', disabled ? '-1' : '0');
      thumb.setAttribute('aria-disabled', disabled ? 'true' : 'false');
      thumb.setAttribute('aria-valuemin', String(min));
      thumb.setAttribute('aria-valuemax', String(safeMax));
      if (!thumb.getAttribute('aria-label') && !thumb.getAttribute('aria-labelledby')) {
        thumb.setAttribute('aria-label', idx === 0 ? 'Minimum value' : 'Maximum value');
      }
    });
  }

  function setDraggingState(active) {
    if (active) rootEl.setAttribute('data-m3-dragging', 'true');
    else rootEl.removeAttribute('data-m3-dragging');
  }

  function setPressedState(active) {
    if (active) {
      rootEl.setAttribute('data-m3-pressed', 'true');
    } else {
      rootEl.removeAttribute('data-m3-pressed');
    }
  }

  function syncVisuals() {
    const span = safeMax - min;
    const p1 = clamp((values[0] - min) / span, 0, 1);
    const p2 = isRange ? clamp((values[1] - min) / span, 0, 1) : p1;

    rootEl.style.setProperty('--_sl-p1', String(p1));
    rootEl.style.setProperty('--_sl-p2', String(p2));

    if (insetIcon) {
      const activePx = cachedTrackWidth > 0
        ? (isRange ? (p2 - p1) * cachedTrackWidth - 16 : p1 * cachedTrackWidth - 8)
        : (isRange ? (p2 - p1) * 200 : p1 * 200);
      const nextHidden = activePx < 38 ? 'true' : 'false';
      if (insetIcon.dataset.insetHidden !== nextHidden) insetIcon.dataset.insetHidden = nextHidden;
    }

    if (nativeInput && !isRange) {
      if (Number(nativeInput.value) !== values[0]) {
        nativeInput.value = String(values[0]);
      }
      nativeInput.setAttribute('aria-valuetext', formatValue(values[0]));
    }

    if (isRange) {
      thumbNodes.forEach((thumb, idx) => {
        const val = values[idx];
        const formatted = formatValue(val);
        thumb.setAttribute('aria-valuenow', String(val));
        thumb.setAttribute('aria-valuetext', formatted);
        if (idx === 0) thumb.setAttribute('aria-valuemax', String(values[1]));
        else thumb.setAttribute('aria-valuemin', String(values[0]));
        const label = rangeValueLabels[idx];
        if (label) label.textContent = formatted;
      });
      if (hiddenInputs[0]) hiddenInputs[0].value = String(values[0]);
      if (hiddenInputs[1]) hiddenInputs[1].value = String(values[1]);
    } else {
      const formatted = formatValue(values[0]);
      if (singleValueLabel) singleValueLabel.textContent = formatted;
      if (hiddenInputs[0]) hiddenInputs[0].value = String(values[0]);
    }

    if (outputEl) {
      outputEl.textContent = isRange
        ? `${formatValue(values[0])} – ${formatValue(values[1])}`
        : formatValue(values[0]);
    }

    const nearTol = cachedTrackWidth > 0 ? Math.max(0.02, 10 / cachedTrackWidth) : 0.03;
    for (const item of stopDots) {
      const active = (isRange ? item.frac >= p1 && item.frac <= p2 : item.frac <= p1) ? 'true' : 'false';
      const near = (isRange
        ? Math.abs(item.frac - p1) < nearTol || Math.abs(item.frac - p2) < nearTol
        : Math.abs(item.frac - p1) < nearTol) ? 'true' : 'false';
      if (item.dot.dataset.active !== active) item.dot.dataset.active = active;
      if (item.dot.dataset.nearHandle !== near) item.dot.dataset.nearHandle = near;
    }
  }

  function updateValueAt(index, nextRaw, shouldEmit = true) {
    let nextVal = snapToStep(nextRaw, min, safeMax, step);
    if (isRange) {
      if (index === 0) nextVal = Math.min(nextVal, values[1]);
      else nextVal = Math.max(nextVal, values[0]);
    }

    if (values[index] === nextVal) return false;
    values[index] = nextVal;
    syncVisuals();

    if (shouldEmit) {
      const detail = isRange ? { values: [...values] } : { value: values[0] };
      emit(rootEl, 'm3:input', detail);
      rootEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  }

  function commitChange() {
    const detail = isRange ? { values: [...values] } : { value: values[0] };
    emit(rootEl, 'm3:change', detail);
    rootEl.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function clientXToValue(clientX, rect = null, rtlOverride = null) {
    const bounds = rect || trackWrap.getBoundingClientRect();
    if (!bounds.width) return values[0];
    const rtl = rtlOverride !== null ? rtlOverride : isRtl(rootEl);
    const usable = bounds.width > 4 ? bounds.width - 4 : bounds.width;
    const leftEdge = bounds.width > 4 ? bounds.left + 2 : bounds.left;
    let frac = (clientX - leftEdge) / usable;
    if (rtl) frac = 1 - frac;
    frac = clamp(frac, 0, 1);
    return min + frac * (safeMax - min);
  }

  syncVisuals();

  if (nativeInput && !isRange) {
    let dragScope = null;
    let activePointerId = null;
    let pointerStartX = 0;

    const endNativePointer = (event) => {
      if (event?.pointerId != null && activePointerId !== null && event.pointerId !== activePointerId) {
        return;
      }
      activePointerId = null;
      dragScope?.cleanup();
      dragScope = null;
      setDraggingState(false);
      setPressedState(false);
    };

    scope.on(nativeInput, 'keydown', (event) => {
      if (isDisabled()) {
        event.preventDefault();
      }
    });

    scope.on(nativeInput, 'input', () => {
      if (isDisabled()) {
        nativeInput.value = String(values[0]);
        return;
      }
      values[0] = snapToStep(toNumber(nativeInput.value, values[0]), min, safeMax, step);
      syncVisuals();
      rootEl.dispatchEvent(new CustomEvent('m3:input', { bubbles: true, detail: { value: values[0] } }));
    });

    scope.on(nativeInput, 'change', () => {
      if (isDisabled()) {
        nativeInput.value = String(values[0]);
        return;
      }
      values[0] = snapToStep(toNumber(nativeInput.value, values[0]), min, safeMax, step);
      syncVisuals();
      rootEl.dispatchEvent(new CustomEvent('m3:change', { bubbles: true, detail: { value: values[0] } }));
    });

    scope.on(nativeInput, 'pointerdown', (event) => {
      if (isDisabled() || event.button > 0) return;
      const bounds = trackWrap.getBoundingClientRect();
      if (bounds.width > 0 && bounds.width !== cachedTrackWidth) {
        cachedTrackWidth = bounds.width;
        rootEl.style.setProperty('--_sl-w', `${bounds.width}px`);
        rootEl.setAttribute('data-m3-ready', 'true');
      }
      activePointerId = event.pointerId;
      pointerStartX = event.clientX;
      setPressedState(true);
      const clickVal = clientXToValue(event.clientX, bounds, isRtl(rootEl));
      const span = safeMax - min;
      const thumbFrac = (values[0] - min) / span;
      const clickFrac = (clickVal - min) / span;
      if (bounds.width > 0 && Math.abs(clickFrac - thumbFrac) * bounds.width <= 28) {
        setDraggingState(true);
      }

      dragScope?.cleanup();
      dragScope = createScope();
      const targetWin = win || doc;

      dragScope.on(
        targetWin,
        'pointermove',
        (moveEvent) => {
          if (activePointerId !== null && moveEvent.pointerId !== activePointerId) return;
          if (Math.abs(moveEvent.clientX - pointerStartX) >= DRAG_THRESHOLD_PX) {
            setDraggingState(true);
          }
        },
        { passive: true },
      );
      dragScope.on(targetWin, 'pointerup', endNativePointer);
      dragScope.on(targetWin, 'pointercancel', endNativePointer);
    });

    scope.on(nativeInput, 'blur', () => endNativePointer(null));

    scope.add(() => {
      dragScope?.cleanup();
      dragScope = null;
    });

    if (nativeInput.form) {
      scope.on(nativeInput.form, 'reset', () => {
        queueMicrotask(() => {
          values[0] = snapToStep(toNumber(nativeInput.value, initialValues[0]), min, safeMax, step);
          syncVisuals();
        });
      });
    }
  } else {
    let activeThumbIdx = -1;
    let activePointerId = null;
    let dragRect = null;
    let dragIsRtl = false;
    let pointerStartX = 0;
    let pendingClientX = null;
    let rafId = 0;
    let dragScope = null;

    function flushPendingMove() {
      rafId = 0;
      if (activeThumbIdx < 0 || pendingClientX === null) return;
      const clientX = pendingClientX;
      pendingClientX = null;
      updateValueAt(activeThumbIdx, clientXToValue(clientX, dragRect, dragIsRtl), true);
    }

    function cancelPendingRaf() {
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
      pendingClientX = null;
    }

    function handleMove(event) {
      if (activeThumbIdx < 0 || event.pointerId !== activePointerId) return;
      if (Math.abs(event.clientX - pointerStartX) >= DRAG_THRESHOLD_PX) {
        setDraggingState(true);
      }
      pendingClientX = event.clientX;
      if (typeof requestAnimationFrame === 'function') {
        if (!rafId) rafId = requestAnimationFrame(flushPendingMove);
      } else {
        flushPendingMove();
      }
    }

    function endDrag(event) {
      if (activeThumbIdx < 0) return;
      if (event?.pointerId != null && activePointerId !== null && event.pointerId !== activePointerId) {
        return;
      }
      if (pendingClientX !== null) {
        const finalX = pendingClientX;
        cancelPendingRaf();
        updateValueAt(activeThumbIdx, clientXToValue(finalX, dragRect, dragIsRtl), true);
      } else {
        cancelPendingRaf();
      }
      try {
        if (activePointerId !== null && control.hasPointerCapture?.(activePointerId)) {
          control.releasePointerCapture(activePointerId);
        }
      } catch {
        // Ignore release errors.
      }
      activeThumbIdx = -1;
      activePointerId = null;
      dragRect = null;
      dragScope?.cleanup();
      dragScope = null;
      setDraggingState(false);
      setPressedState(false);
      thumbNodes.forEach((t) => delete t.dataset.active);
      commitChange();
    }

    scope.on(control, 'pointerdown', (event) => {
      if (isDisabled() || event.button > 0) return;
      event.preventDefault();

      dragRect = trackWrap.getBoundingClientRect();
      if (dragRect.width > 0 && dragRect.width !== cachedTrackWidth) {
        cachedTrackWidth = dragRect.width;
        rootEl.style.setProperty('--_sl-w', `${dragRect.width}px`);
        rootEl.setAttribute('data-m3-ready', 'true');
      }
      dragIsRtl = isRtl(rootEl);
      pointerStartX = event.clientX;

      const targetThumb = event.target?.closest?.('.m3-slider__thumb[role="slider"]');
      const rawVal = clientXToValue(event.clientX, dragRect, dragIsRtl);

      if (targetThumb) {
        activeThumbIdx = thumbNodes.indexOf(targetThumb);
      } else if (isRange) {
        const d0 = Math.abs(rawVal - values[0]);
        const d1 = Math.abs(rawVal - values[1]);
        activeThumbIdx = d0 === d1 ? (rawVal >= values[1] ? 1 : 0) : d0 < d1 ? 0 : 1;
      } else {
        activeThumbIdx = 0;
      }

      if (activeThumbIdx < 0) activeThumbIdx = 0;
      activePointerId = event.pointerId;
      setPressedState(true);
      const span = safeMax - min;
      const thumbFrac = (values[activeThumbIdx] - min) / span;
      const clickFrac = (rawVal - min) / span;
      if (targetThumb || (dragRect.width > 0 && Math.abs(clickFrac - thumbFrac) * dragRect.width <= 28)) {
        setDraggingState(true);
      }
      thumbNodes.forEach((t, idx) => {
        t.dataset.active = idx === activeThumbIdx ? 'true' : 'false';
      });
      safeFocus(thumbNodes[activeThumbIdx]);

      try {
        control.setPointerCapture(event.pointerId);
      } catch {
        // Fallback relies on window pointermove below.
      }

      updateValueAt(activeThumbIdx, rawVal, true);

      dragScope?.cleanup();
      dragScope = createScope();
      const targetWin = win || doc;
      dragScope.on(targetWin, 'pointermove', handleMove, { passive: true });
      dragScope.on(targetWin, 'pointerup', endDrag);
      dragScope.on(targetWin, 'pointercancel', endDrag);
    });

    scope.add(() => {
      cancelPendingRaf();
      dragScope?.cleanup();
      dragScope = null;
    });

    thumbNodes.forEach((thumb, idx) => {
      scope.on(thumb, 'keydown', (event) => {
        if (isDisabled()) return;
        const rtl = isRtl(rootEl);
        const keyStep = step > 0 ? step : (safeMax - min) / 100;
        const pageStep = step > 0
          ? Math.max(step, snapToStep((safeMax - min) / 10, 0, safeMax - min, step) || step * 10)
          : (safeMax - min) / 10;
        let next = null;

        switch (event.key) {
          case 'ArrowRight':
            next = values[idx] + (rtl ? -keyStep : keyStep);
            break;
          case 'ArrowLeft':
            next = values[idx] + (rtl ? keyStep : -keyStep);
            break;
          case 'ArrowUp':
            next = values[idx] + keyStep;
            break;
          case 'ArrowDown':
            next = values[idx] - keyStep;
            break;
          case 'PageUp':
            next = values[idx] + pageStep;
            break;
          case 'PageDown':
            next = values[idx] - pageStep;
            break;
          case 'Home':
            next = idx === 1 ? values[0] : min;
            break;
          case 'End':
            next = idx === 0 && isRange ? values[1] : safeMax;
            break;
          default:
            return;
        }

        event.preventDefault();
        if (updateValueAt(idx, next, true)) {
          commitChange();
        }
      });
    });

    const form = rootEl.closest('form');
    if (form) {
      scope.on(form, 'reset', () => {
        queueMicrotask(() => {
          values = [...initialValues];
          syncVisuals();
        });
      });
    }
  }

  scope.add(() => {
    if (insetIcon && originalInsetParent && originalInsetParent !== trackWrap && originalInsetParent.isConnected) {
      originalInsetParent.insertBefore(insetIcon, originalInsetNext);
      delete insetIcon.dataset.insetHidden;
    }
    if (createdStopsContainer && stopsContainer?.parentNode === trackWrap) {
      stopsContainer.remove();
    }
  });

  const instance = {
    element: rootEl,
    get value() {
      return isRange ? [...values] : values[0];
    },
    set value(next) {
      if (isRange && Array.isArray(next)) {
        const a = snapToStep(toNumber(next[0], values[0]), min, safeMax, step);
        const b = snapToStep(toNumber(next[1], values[1]), min, safeMax, step);
        values = [Math.min(a, b), Math.max(a, b)];
      } else if (!isRange) {
        values[0] = snapToStep(toNumber(next, values[0]), min, safeMax, step);
      }
      syncVisuals();
    },
    setValue(next, index = 0) {
      updateValueAt(index, toNumber(next, values[index]), false);
    },
    setDisabled(flag) {
      const disabled = Boolean(flag);
      rootEl.classList.toggle('m3-slider--disabled', disabled);
      if (disabled) {
        setDraggingState(false);
        setPressedState(false);
        thumbNodes.forEach((t) => delete t.dataset.active);
      }
      if (nativeInput) nativeInput.disabled = disabled;
      for (const thumb of thumbNodes) {
        thumb.setAttribute('tabindex', disabled ? '-1' : '0');
        thumb.setAttribute('aria-disabled', disabled ? 'true' : 'false');
      }
    },
    refresh() {
      measureTrackWidth();
      syncVisuals();
    },
    destroy() {
      scope.cleanup();
      setDraggingState(false);
      setPressedState(false);
      rootEl.removeAttribute('data-m3-ready');
      rootEl.removeAttribute('data-m3-animated');
      deleteInstance(rootEl, COMPONENT_NAME);
    },
  };

  setInstance(rootEl, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all M3 Slider instances within `root`.
 * @param {ParentNode} [root=document]
 */
export function initSlider(root = typeof document !== 'undefined' ? document : null) {
  return queryElements(root, SELECTOR).map((node) => createSlider(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initSlider, SELECTOR);
