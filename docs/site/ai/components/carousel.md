# Carousel (`carousel`)

> Material 3 Expressive Carousel supporting Multi-browse, Hero, Full-bleed, and Uncontained layouts built on native CSS Scroll Snap, 28px expressive corner radii, accessible Prev/Next controls, Arrow key navigation, and polite slide announcements.

- **Category:** Surfaces and Containers
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/carousel.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/carousel.min.js`
- **CLI Install:** `npx m3x add carousel --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`, `spring.js`

## When to Use

- **Use when:** Browsing image/media cards (`--multi-browse`, `--hero`, `--uncontained`, `--full`) with prev/next buttons, keyboard arrows, and dot markers.
- **Avoid when:** Critical textual information users must read without scrolling (`layout-grid` + `card`) or navigation.
- **Alternatives:** `card`, `layout-grid`, `tabs`
- **Pairs well with:** `card`, `icon-button`, `badge`

## Placement & Sizing

- **Allowed Regions:** `main-content`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `account-menu`, `overlay`
- **Sizing:** Full container width horizontal media strip inside .m3-shell__content / .m3-layout-grid.
- **Anti-Patterns:** Never hide primary navigation or critical text inside a horizontally scrolling carousel.

## CSS Classes

- **Root / Containers:** `.m3-carousel`
- **Modifiers:** `.m3-carousel--full`, `.m3-carousel--hero`, `.m3-carousel--multi-browse`, `.m3-carousel--uncontained`
- **Elements:** `.m3-carousel__btn`, `.m3-carousel__caption`, `.m3-carousel__controls`, `.m3-carousel__marker`, `.m3-carousel__markers`, `.m3-carousel__media`, `.m3-carousel__slide`, `.m3-carousel__slide-subtitle`, `.m3-carousel__slide-title`, `.m3-carousel__status`, `.m3-carousel__track`, `.m3-carousel__viewport`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-carousel-loop`, `data-m3-carousel-next`, `data-m3-carousel-prev`
- **Other `data-*`:** `data-marker-name`

## JavaScript API & Events

- **Exports:** `createCarousel(el, opts = {})`, `initCarousel(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'carousel')`
- **Controller Methods / Props:** `el`, `getCurrentIndex()`, `refresh()`, `goTo()`, `next()`, `prev()`, `destroy()`
- **Custom Events:** `m3:carousel-change` (`detail: { index: nextIdx, total: slides.length, slide }`)

## Minimal Working HTML

```html
<section
  class="m3-carousel m3-carousel--multi-browse"
  role="region"
  aria-roledescription="carousel"
  aria-label="Featured collections"
>
  <div class="m3-carousel__viewport">
    <div class="m3-carousel__controls">
      <button
        type="button"
        class="m3-carousel__btn m3-state-layer"
        data-m3-carousel-prev
        aria-label="Previous slide"
      >
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
        </svg>
      </button>
      <button
        type="button"
        class="m3-carousel__btn m3-state-layer"
        data-m3-carousel-next
        aria-label="Next slide"
      >
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
        </svg>
      </button>
    </div>

    <div class="m3-carousel__track" tabindex="0" role="group" aria-label="Carousel slides">
      <article class="m3-carousel__slide" role="group" aria-roledescription="slide" aria-label="1 of 5">
        <svg class="m3-carousel__media" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="400" height="240" fill="var(--md-sys-color-primary-container)" />
          <circle cx="300" cy="80" r="64" fill="var(--md-sys-color-primary)" opacity="0.28" />
          <path d="M0 180 Q130 120 260 175 T400 155 L400 240 L0 240 Z" fill="var(--md-sys-color-primary)" opacity="0.35" />
        </svg>
        <div class="m3-carousel__caption">
          <h3 class="m3-carousel__slide-title">Spring Motion</h3>
          <p class="m3-carousel__slide-subtitle">Expressive spatial physics</p>
        </div>
      </article>

      <article class="m3-carousel__slide" role="group" aria-roledescription="slide" aria-label="2 of 5">
        <svg class="m3-carousel__media" viewBox="0 0 300 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="300" height="240" fill="var(--md-sys-color-secondary-container)" />
          <circle cx="110" cy="95" r="54" fill="var(--md-sys-color-secondary)" opacity="0.28" />
        </svg>
        <div class="m3-carousel__caption">
          <h3 class="m3-carousel__slide-title">Tonal Layers</h3>
          <p class="m3-carousel__slide-subtitle">Surface hierarchy</p>
        </div>
      </article>

      <article class="m3-carousel__slide" role="group" aria-roledescription="slide" aria-label="3 of 5">
        <svg class="m3-carousel__media" viewBox="0 0 240 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="240" height="240" fill="var(--md-sys-color-tertiary-container)" />
          <circle cx="130" cy="110" r="48" fill="var(--md-sys-color-tertiary)" opacity="0.32" />
        </svg>
        <div class="m3-carousel__caption">
          <h3 class="m3-carousel__slide-title">Shapes</h3>
        </div>
      </article>

      <article class="m3-carousel__slide" role="group" aria-roledescription="slide" aria-label="4 of 5">
        <svg class="m3-carousel__media" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="400" height="240" fill="var(--md-sys-color-primary-container)" />
          <path d="M0 170 Q150 95 300 165 T400 140 L400 240 L0 240 Z" fill="var(--md-sys-color-tertiary)" opacity="0.34" />
        </svg>
        <div class="m3-carousel__caption">
          <h3 class="m3-carousel__slide-title">Color Roles</h3>
          <p class="m3-carousel__slide-subtitle">WCAG AA verified</p>
        </div>
      </article>

      <article class="m3-carousel__slide" role="group" aria-roledescription="slide" aria-label="5 of 5">
        <svg class="m3-carousel__media" viewBox="0 0 300 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="300" height="240" fill="var(--md-sys-color-secondary-container)" />
          <rect x="40" y="45" width="120" height="120" rx="32" fill="var(--md-sys-color-primary)" opacity="0.24" />
        </svg>
        <div class="m3-carousel__caption">
          <h3 class="m3-carousel__slide-title">Typography</h3>
          <p class="m3-carousel__slide-subtitle">30 expressive scales</p>
        </div>
      </article>
    </div>
  </div>

  <p class="m3-carousel__status" role="status" aria-live="polite"></p>
  <nav class="m3-carousel__markers" aria-label="Choose a slide"></nav>
</section>
```

## Accessibility

- **Roles:** region (aria-roledescription="carousel") with group slides (aria-roledescription="slide")
- **Keyboard:** Tab moves focus to Previous/Next buttons, scrollable track, and pagination markers; ArrowLeft / ArrowRight / Home / End navigate slides when the carousel track has focus (RTL-aware); Focus shifts automatically to the opposite control if a boundary button becomes disabled while focused
- **ARIA:** Each slide declares role="group", aria-roledescription="slide", and aria-label="N of M"; Live role="status" aria-live="polite" updates (or announce() fallback when omitted) report settled slide changes; Active marker conveys state with both width expansion (pill) and primary color

## Design Tokens Used

`--md-sys-color-surface-container-high`, `--md-sys-color-on-surface`, `--md-sys-color-primary`, `--md-sys-color-outline`, `--md-sys-color-outline-variant`, `--md-sys-color-scrim`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-shape-corner-extra-large`, `--md-sys-shape-corner-full`, `--md-sys-touch-target`, `--md-sys-typescale-title-medium-emphasized-weight`, `--md-sys-typescale-body-small-font`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`, `--md-sys-motion-default-effects`
