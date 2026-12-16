# Card (`card`)

> Material 3 Expressive Card container supporting elevated, filled, outlined, and interactive clickable variants with medium/large expressive corners and media, header, body, and actions slots.

- **Category:** Surfaces and Containers
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/card.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add card --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Self-contained heterogeneous units (dashboard KPIs, articles, auth forms, product tiles) in `--elevated`, `--filled`, or `--outlined` styles (add `--interactive` for clickable cards).
- **Avoid when:** Dense repetitive uniform rows (`list`) or sortable multi-column datasets (`table`).
- **Alternatives:** `list`, `table`, `accordion`, `sheet`
- **Pairs well with:** `layout-grid`, `button`, `badge`, `avatar`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `content-toolbar`, `account-menu`
- **Sizing:** Spans 4/6/8/12 grid columns inside .m3-layout-grid or stacks inside .m3-pane.
- **Anti-Patterns:** Never apply .m3-glass to content cards (solid tonal surface only). Never place cards inside app bars or nav rails.

## CSS Classes

- **Root / Containers:** `.m3-accordion`, `.m3-banner`, `.m3-card`, `.m3-divider`, `.m3-list`, `.m3-state-layer`, `.m3-table-card`, `.m3-table-container`, `.m3-table-wrap`, `.m3-tabs`
- **Modifiers:** `.m3-card--dragged`, `.m3-card--elevated`, `.m3-card--filled`, `.m3-card--interactive`, `.m3-card--large`, `.m3-card--outlined`
- **Elements:** `.m3-card__action`, `.m3-card__action--filled`, `.m3-card__actions`, `.m3-card__body`, `.m3-card__header`, `.m3-card__media`, `.m3-card__subtitle`, `.m3-card__title`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-theme`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<article class="m3-card m3-card--elevated m3-card--large">
  <div class="m3-card__media">
    <svg viewBox="0 0 400 225" role="img" aria-label="Abstract tonal landscape">
      <rect width="400" height="225" fill="var(--md-sys-color-primary-container)" />
      <circle cx="310" cy="70" r="46" fill="var(--md-sys-color-tertiary-container)" />
      <path d="M0 175 Q110 115 220 165 T400 140 L400 225 L0 225 Z" fill="var(--md-sys-color-primary)" opacity="0.24" />
      <path d="M0 195 Q150 150 280 185 T400 170 L400 225 L0 225 Z" fill="var(--md-sys-color-secondary)" opacity="0.32" />
    </svg>
  </div>

  <header class="m3-card__header">
    <h2 class="m3-card__title">Expressive Surfaces</h2>
    <p class="m3-card__subtitle">Tonal containers &amp; spatial motion</p>
  </header>

  <div class="m3-card__body">
    <p>Cards group related content and actions with clear surface hierarchy across elevated, filled, and outlined variants.</p>
  </div>

  <div class="m3-card__actions">
    <button type="button" class="m3-card__action m3-state-layer">Learn more</button>
    <button type="button" class="m3-card__action m3-card__action--filled m3-state-layer">Get started</button>
  </div>
</article>
```

## Accessibility

- **Roles:** article (static card), link (<a>), or button (<button>)
- **Keyboard:** Tab / Shift+Tab focuses interactive card links or nested action buttons; Enter / Space activates clickable cards or action buttons
- **ARIA:** Media images/SVGs provide descriptive alt/aria-label or aria-hidden="true" when decorative; Interactive cards use native <a> or <button> semantics rather than clickable <div> elements; High-contrast Forced Colors Mode fallback border

## Design Tokens Used

`--md-sys-color-surface`, `--md-sys-color-surface-container`, `--md-sys-color-surface-container-low`, `--md-sys-color-surface-container-highest`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-outline`, `--md-sys-color-outline-variant`, `--md-sys-elevation-level0`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-elevation-level4`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`, `--md-sys-typescale-title-large-emphasized-weight`, `--md-sys-typescale-body-medium-font`, `--md-sys-color-disabled-container`, `--md-sys-color-disabled-content`, `--md-sys-state-dragged-pct`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`
