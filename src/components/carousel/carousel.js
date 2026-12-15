import {
  announce,
  createScope,
  deleteInstance,
  emit,
  getInstance,
  isRtl,
  prefersReducedMotion,
  queryElements,
  registerComponent,
  setInstance,
} from '../../core/m3x.js';
import { animateSpring, rubberBand } from '../../core/spring.js';

const COMPONENT_NAME = 'carousel';

/**
 * Enhances a Material 3 Expressive Carousel with accessible Prev/Next scroll-snap controls,
 * keyboard Arrow/Home/End navigation, cached slide metrics (zero getBoundingClientRect inside
 * scroll loops), zero-reflow marker synchronization, and single-source slide announcements.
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

  const isCenterAligned = el.classList.contains('m3-carousel--full');

  let currentIndex = 0;
  let settledIndex = 0;
  let pendingTargetIndex = null;
  let rafId = 0;
  let roRafId = 0;
  let scrollDebounceTimer = 0;
  let pendingFallbackTimer = 0;
  let edgeSpring = null;

  function pulseEdge(dir) {
    if (prefersReducedMotion()) return;
    edgeSpring?.cancel();
    const dist = rubberBand(dir * 32, 14, 0.55);
    edgeSpring = animateSpring({
      from: dist,
      to: 0,
      preset: 'expressiveFastSpatial',
      onUpdate: (v) => {
        track.style.transform = v === 0 ? '' : `translate3d(${v.toFixed(2)}px, 0, 0)`;
      },
      onComplete: () => {
        edgeSpring = null;
        track.style.transform = '';
      },
    });
  }

  let cachedRtl = isRtl(track);
  let cachedMaxScroll = 0;
  let cachedTrackWidth = 0;
  let cachedSlides = Array.from(track.querySelectorAll('.m3-carousel__slide'));
  let cachedMarkers = markersNav ? Array.from(markersNav.querySelectorAll('button')) : [];
  let cachedSlideIdealScrolls = [];

  const getSlides = () => cachedSlides;
  const getMarkers = () => cachedMarkers;

  function refreshMetrics() {
    cachedSlides = Array.from(track.querySelectorAll('.m3-carousel__slide'));
    cachedMarkers = markersNav ? Array.from(markersNav.querySelectorAll('button')) : [];
    cachedRtl = isRtl(track);
    const tw = track.clientWidth || 0;
    const sw = track.scrollWidth || 0;
    cachedMaxScroll = Math.max(0, sw - tw);
    cachedTrackWidth = tw;

    if (tw <= 0 || sw <= 0) {
      cachedSlideIdealScrolls = cachedSlides.map((_, idx) => idx * (tw || 1) * (cachedRtl ? -1 : 1));
      return;
    }

    // Use untransformed offsetLeft/offsetWidth so view-timeline scale(0.94) never skews snap math
    cachedSlideIdealScrolls = cachedSlides.map((slide) => {
      const left = slide.offsetLeft || 0;
      const width = slide.offsetWidth || 0;
      if (isCenterAligned) {
        return cachedRtl ? left + width / 2 + tw / 2 - sw : left + width / 2 - tw / 2;
      }
      return cachedRtl ? left + width - sw : left;
    });
  }

  function clampScrollLeft(raw) {
    return cachedRtl
      ? Math.max(-cachedMaxScroll, Math.min(0, raw))
      : Math.max(0, Math.min(cachedMaxScroll, raw));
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

  function buildMarkersIfEmpty() {
    if (!markersNav || !doc || markersNav.children.length > 0) return;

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
    cachedMarkers = Array.from(markersNav.querySelectorAll('button'));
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
    if (cachedSlideIdealScrolls.length === 0 || cachedTrackWidth <= 0) {
      return currentIndex;
    }

    const currentScroll = track.scrollLeft || 0;
    if (Math.abs(currentScroll) <= 2) return 0;
    if (cachedMaxScroll > 2 && Math.abs(currentScroll) >= cachedMaxScroll - 2) {
      return cachedSlideIdealScrolls.length - 1;
    }

    let bestIdx = 0;
    let bestDist = Infinity;

    for (let idx = 0; idx < cachedSlideIdealScrolls.length; idx++) {
      const clampedIdeal = clampScrollLeft(cachedSlideIdealScrolls[idx]);
      const dist = Math.abs(clampedIdeal - currentScroll);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }

    return bestIdx;
  }

  function scrollToSlide(index) {
    const slides = getSlides();
    if (slides.length === 0) return null;

    if (cachedSlideIdealScrolls.length !== slides.length) {
      refreshMetrics();
    }

    const total = slides.length;
    if (!loop && (index < 0 || index >= total)) {
      pulseEdge((index < 0 ? 1 : -1) * (cachedRtl ? -1 : 1));
    }
    const clamped = loop
      ? ((index % total) + total) % total
      : Math.max(0, Math.min(total - 1, index));

    const slide = slides[clamped];
    pendingTargetIndex = clamped;
    currentIndex = clamped;

    syncMarkers(clamped);
    syncSlidesActiveClass(clamped);
    syncControlButtons(clamped);

    clearTimeout(pendingFallbackTimer);

    const canScroll = typeof track.scrollTo === 'function' && cachedMaxScroll > 1;
    let moved = false;

    if (canScroll) {
      const targetLeft = clampScrollLeft(cachedSlideIdealScrolls[clamped] ?? 0);
      if (Math.abs(targetLeft - (track.scrollLeft || 0)) >= 1) {
        moved = true;
        track.scrollTo({
          left: targetLeft,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
    }

    if (!moved || prefersReducedMotion()) {
      handleScrollSettled(clamped);
    } else {
      pendingFallbackTimer = setTimeout(() => {
        if (pendingTargetIndex !== null) {
          handleScrollSettled(pendingTargetIndex);
        }
      }, 650);
    }

    return slide;
  }

  function handleScrollSettled(explicitIndex = null) {
    clearTimeout(pendingFallbackTimer);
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
      } else {
        announce(msg, 'polite');
      }

      if (typeof onChange === 'function') {
        onChange({ index: nextIdx, total: slides.length, slide });
      }
      emit(el, 'm3:carousel-change', { index: nextIdx, total: slides.length, slide });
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

    scope.on(markersNav, 'keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const markers = getMarkers();
      if (markers.length === 0) return;

      const focusedIdx = markers.indexOf(doc?.activeElement);
      const base = focusedIdx !== -1 ? focusedIdx : pendingTargetIndex ?? currentIndex;
      let targetIdx = null;

      switch (event.key) {
        case 'ArrowRight':
          targetIdx = base + (cachedRtl ? -1 : 1);
          break;
        case 'ArrowLeft':
          targetIdx = base + (cachedRtl ? 1 : -1);
          break;
        case 'Home':
          targetIdx = 0;
          break;
        case 'End':
          targetIdx = markers.length - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      const total = markers.length;
      const resolved = loop
        ? ((targetIdx % total) + total) % total
        : Math.max(0, Math.min(total - 1, targetIdx));
      scrollToSlide(resolved);
      markers[resolved]?.focus();
    });
  }

  scope.on(track, 'keydown', (event) => {
    if (event.target !== track) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const base = pendingTargetIndex !== null ? pendingTargetIndex : currentIndex;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        scrollToSlide(base + (cachedRtl ? -1 : 1));
        break;
      case 'ArrowLeft':
        event.preventDefault();
        scrollToSlide(base + (cachedRtl ? 1 : -1));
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
            syncControlButtons(nearest);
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

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      const run = () => {
        roRafId = 0;
        refreshMetrics();
        if (pendingTargetIndex === null) syncControlButtons(currentIndex);
      };
      if (typeof requestAnimationFrame === 'function') {
        if (!roRafId) roRafId = requestAnimationFrame(run);
      } else {
        run();
      }
    });
    ro.observe(track);
    scope.add(() => ro.disconnect());
  }

  scope.add(() => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (roRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(roRafId);
      roRafId = 0;
    }
    clearTimeout(scrollDebounceTimer);
    clearTimeout(pendingFallbackTimer);
    edgeSpring?.cancel();
    edgeSpring = null;
    track.style.transform = '';
  });

  syncSlideLabels();
  buildMarkersIfEmpty();
  refreshMetrics();
  syncMarkers(0);
  syncSlidesActiveClass(0);
  syncControlButtons(0);

  const instance = {
    el,
    getCurrentIndex: () => currentIndex,
    refresh: refreshMetrics,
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
  return queryElements(root, '.m3-carousel').map((el) => createCarousel(el));
}

registerComponent(COMPONENT_NAME, initCarousel, '.m3-carousel');
