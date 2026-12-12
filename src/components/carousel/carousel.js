import {
  announce,
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'carousel';

/**
 * Enhances a Material 3 Expressive Carousel with accessible Prev/Next scroll-snap controls,
 * keyboard Arrow/Home/End navigation, marker synchronization, and polite slide announcements.
 *
 * @param {HTMLElement} el
 * @param {{
 *   loop?: boolean,
 *   onChange?: (detail: { index: number, total: number, slide: HTMLElement }) => void,
 * }} [opts]
 */
export function createCarousel(el, opts = {}) {
  if (!el || el.nodeType !== 1) {
    throw new TypeError('[m3x/carousel] createCarousel requires an HTMLElement.');
  }

  const existing = getInstance(el, COMPONENT_NAME);
  if (existing) return existing;

  const {
    loop = el.getAttribute('data-m3-carousel-loop') === 'true',
    onChange = null,
  } = opts;

  const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const scope = createScope();

  const track = el.querySelector('.m3-carousel__track');
  const prevBtn = el.querySelector('[data-m3-carousel-prev]');
  const nextBtn = el.querySelector('[data-m3-carousel-next]');
  const markersNav = el.querySelector('.m3-carousel__markers');
  const statusEl = el.querySelector('.m3-carousel__status');

  if (!track) {
    const noop = {
      el,
      getCurrentIndex: () => -1,
      goTo() {},
      next() {},
      prev() {},
      destroy() {
        scope.cleanup();
        deleteInstance(el, COMPONENT_NAME);
      },
    };
    setInstance(el, COMPONENT_NAME, noop);
    return noop;
  }

  let currentIndex = 0;
  let settledIndex = 0;
  let pendingTargetIndex = null;
  let rafId = 0;
  let scrollDebounceTimer = 0;

  function getSlides() {
    return Array.from(track.querySelectorAll('.m3-carousel__slide'));
  }

  function isRtl() {
    if (win && typeof win.getComputedStyle === 'function') {
      return win.getComputedStyle(track).direction === 'rtl';
    }
    return Boolean(track.closest('[dir="rtl"]'));
  }

  function syncSlideLabels() {
    const slides = getSlides();
    const total = slides.length;
    slides.forEach((slide, idx) => {
      if (!slide.hasAttribute('role')) slide.setAttribute('role', 'group');
      if (!slide.hasAttribute('aria-roledescription')) {
        slide.setAttribute('aria-roledescription', 'slide');
      }
      if (!slide.hasAttribute('aria-label')) {
        slide.setAttribute('aria-label', `${idx + 1} of ${total}`);
      }
    });
  }

  function getMarkers() {
    return markersNav ? Array.from(markersNav.querySelectorAll('button')) : [];
  }

  function buildMarkersIfEmpty() {
    if (!markersNav || !doc) return;
    if (markersNav.children.length > 0) return;

    const slides = getSlides();
    slides.forEach((slide, idx) => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'm3-carousel__marker';
      btn.setAttribute(
        'aria-label',
        slide.dataset.markerName || `Go to slide ${idx + 1} of ${slides.length}`,
      );
      if (idx === 0) btn.setAttribute('aria-current', 'true');
      markersNav.appendChild(btn);
    });
  }

  function syncMarkers(activeIdx) {
    const markers = getMarkers();
    markers.forEach((marker, idx) => {
      if (idx === activeIdx) {
        marker.setAttribute('aria-current', 'true');
      } else {
        marker.removeAttribute('aria-current');
      }
    });
  }

  function syncSlidesActiveClass(activeIdx) {
    const slides = getSlides();
    slides.forEach((slide, idx) => {
      slide.classList.toggle('is-active', idx === activeIdx);
    });
  }

  function syncControlButtons(activeIdx) {
    const slides = getSlides();
    const total = slides.length;
    if (loop || total <= 1) {
      if (prevBtn) prevBtn.disabled = total <= 1;
      if (nextBtn) nextBtn.disabled = total <= 1;
      return;
    }

    const disablePrev = activeIdx <= 0;
    const disableNext = activeIdx >= total - 1;
    const focusedEl = doc?.activeElement;

    if (prevBtn) {
      if (disablePrev && focusedEl === prevBtn && nextBtn && !disableNext) {
        nextBtn.focus();
      }
      prevBtn.disabled = disablePrev;
    }

    if (nextBtn) {
      if (disableNext && focusedEl === nextBtn && prevBtn && !disablePrev) {
        prevBtn.focus();
      }
      nextBtn.disabled = disableNext;
    }
  }

  function computeNearestSlideIndex() {
    const slides = getSlides();
    if (slides.length === 0) return 0;

    const trackRect = track.getBoundingClientRect();
    if (trackRect.width === 0) return currentIndex;

    const rtl = isRtl();
    const anchorEdge = rtl ? trackRect.right : trackRect.left;

    let bestIdx = 0;
    let bestDist = Infinity;

    slides.forEach((slide, idx) => {
      const rect = slide.getBoundingClientRect();
      const slideEdge = rtl ? rect.right : rect.left;
      const dist = Math.abs(slideEdge - anchorEdge);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });

    return bestIdx;
  }

  function scrollToSlide(index) {
    const slides = getSlides();
    if (slides.length === 0) return null;

    const total = slides.length;
    const clamped = loop
      ? ((index % total) + total) % total
      : Math.max(0, Math.min(total - 1, index));

    const slide = slides[clamped];
    pendingTargetIndex = clamped;
    currentIndex = clamped;

    syncMarkers(clamped);
    syncSlidesActiveClass(clamped);
    syncControlButtons(clamped);

    if (typeof track.scrollTo === 'function') {
      const trackRect = track.getBoundingClientRect();
      const slideRect = slide.getBoundingClientRect();
      const rtl = isRtl();
      const delta = rtl
        ? slideRect.right - trackRect.right
        : slideRect.left - trackRect.left;
      const nextLeft = track.scrollLeft + delta;

      track.scrollTo({
        left: nextLeft,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }

    // Immediate settle for environments without layout scroll animations (e.g. reduced motion / headless DOM)
    if (prefersReducedMotion() || track.scrollWidth <= track.clientWidth) {
      handleScrollSettled(clamped);
    }

    return slide;
  }

  function handleScrollSettled(explicitIndex = null) {
    const slides = getSlides();
    if (slides.length === 0) return;

    const nextIdx =
      explicitIndex !== null
        ? explicitIndex
        : pendingTargetIndex !== null
          ? pendingTargetIndex
          : computeNearestSlideIndex();

    pendingTargetIndex = null;
    currentIndex = nextIdx;

    syncMarkers(nextIdx);
    syncSlidesActiveClass(nextIdx);
    syncControlButtons(nextIdx);

    if (nextIdx !== settledIndex) {
      settledIndex = nextIdx;
      const slide = slides[nextIdx];
      const msg = `Slide ${nextIdx + 1} of ${slides.length}`;
      if (statusEl) {
        statusEl.textContent = msg;
      }
      announce(msg, 'polite');

      if (typeof onChange === 'function') {
        onChange({ index: nextIdx, total: slides.length, slide });
      }
      el.dispatchEvent(
        new CustomEvent('m3:carousel-change', {
          bubbles: true,
          detail: { index: nextIdx, total: slides.length, slide },
        }),
      );
    }
  }

  if (prevBtn) {
    scope.on(prevBtn, 'click', () => {
      const base = pendingTargetIndex !== null ? pendingTargetIndex : currentIndex;
      scrollToSlide(base - 1);
    });
  }

  if (nextBtn) {
    scope.on(nextBtn, 'click', () => {
      const base = pendingTargetIndex !== null ? pendingTargetIndex : currentIndex;
      scrollToSlide(base + 1);
    });
  }

  if (markersNav) {
    scope.on(markersNav, 'click', (event) => {
      const btn = event.target?.closest?.('button');
      if (!btn || !markersNav.contains(btn)) return;
      const markers = getMarkers();
      const idx = markers.indexOf(btn);
      if (idx !== -1) {
        scrollToSlide(idx);
      }
    });
  }

  scope.on(track, 'keydown', (event) => {
    // Only navigate when focus is directly on the track, preserving nested interactive controls.
    if (event.target !== track) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const rtl = isRtl();
    const base = pendingTargetIndex !== null ? pendingTargetIndex : currentIndex;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        scrollToSlide(base + (rtl ? -1 : 1));
        break;
      case 'ArrowLeft':
        event.preventDefault();
        scrollToSlide(base + (rtl ? 1 : -1));
        break;
      case 'Home':
        event.preventDefault();
        scrollToSlide(0);
        break;
      case 'End':
        event.preventDefault();
        scrollToSlide(getSlides().length - 1);
        break;
      default:
        break;
    }
  });

  scope.on(
    track,
    'scroll',
    () => {
      if (pendingTargetIndex === null && !rafId && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const nearest = computeNearestSlideIndex();
          if (nearest !== currentIndex) {
            currentIndex = nearest;
            syncMarkers(nearest);
            syncSlidesActiveClass(nearest);
          }
        });
      }

      if (!('onscrollend' in track)) {
        clearTimeout(scrollDebounceTimer);
        scrollDebounceTimer = setTimeout(() => handleScrollSettled(), 120);
      }
    },
    { passive: true },
  );

  if ('onscrollend' in track) {
    scope.on(track, 'scrollend', () => handleScrollSettled());
  }

  scope.add(() => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearTimeout(scrollDebounceTimer);
  });

  syncSlideLabels();
  buildMarkersIfEmpty();
  syncMarkers(0);
  syncSlidesActiveClass(0);
  syncControlButtons(0);

  const instance = {
    el,
    getCurrentIndex: () => currentIndex,
    goTo: (index) => scrollToSlide(index),
    next: () => scrollToSlide((pendingTargetIndex ?? currentIndex) + 1),
    prev: () => scrollToSlide((pendingTargetIndex ?? currentIndex) - 1),
    destroy() {
      scope.cleanup();
      deleteInstance(el, COMPONENT_NAME);
    },
  };

  setInstance(el, COMPONENT_NAME, instance);
  return instance;
}

/**
 * Initializes all `.m3-carousel` elements within `root`.
 * @param {ParentNode | null} [root=document]
 */
export function initCarousel(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll('.m3-carousel')).map((el) => createCarousel(el));
}

registerComponent(COMPONENT_NAME, initCarousel);
