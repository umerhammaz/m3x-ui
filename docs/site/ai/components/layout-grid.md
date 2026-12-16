# Layout Grid (`layout-grid`)

> Responsive Material 3 Expressive 4/8/12-column CSS Grid across all five Window Size Classes (compact, medium, expanded, large, extra-large) plus canonical List-Detail and Supporting-Pane 2-pane layouts.

- **Category:** Layout and Structure
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/layout-grid.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add layout-grid --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Structuring responsive pages using official M3 breakpoints (4 cols <600px, 8 cols 600–839px, 12 cols ≥840px), container-query grids (`--container`), or canonical `.m3-pane-layout--list-detail` / `--supporting` layouts.
- **Avoid when:** Simple single-row button clusters (use standard CSS flexbox with `--md-sys-spacing-*` tokens).
- **Alternatives:** `card`, `divider`
- **Pairs well with:** `card`, `navigation-rail`, `app-bar`, `table`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`, `page-header`, `content-toolbar`, `main-content`
- **Forbidden Regions:** `app-bar-search`, `account-menu`, `overlay`
- **Sizing:** 4 cols (<600px), 8 cols (600–839px), 12 cols (>=840px); .m3-shell + .m3-pane-layout--list-detail / --supporting.
- **Max Per Region:** `main-content`: max 1
- **Anti-Patterns:** Never omit .m3-shell__nav / .m3-shell__bottom-nav pairing on responsive apps. Never use .m3-layout-grid for a 2-button cluster (use .m3-row).

## CSS Classes

- **Root / Containers:** `.m3-col-span-1`, `.m3-col-span-10`, `.m3-col-span-11`, `.m3-col-span-12`, `.m3-col-span-2`, `.m3-col-span-3`, `.m3-col-span-4`, `.m3-col-span-5`, `.m3-col-span-6`, `.m3-col-span-7`, `.m3-col-span-8`, `.m3-col-span-9`, `.m3-col-span-full`, `.m3-col-span-lg-1`, `.m3-col-span-lg-10`, `.m3-col-span-lg-11`, `.m3-col-span-lg-12`, `.m3-col-span-lg-2`, `.m3-col-span-lg-3`, `.m3-col-span-lg-4`, `.m3-col-span-lg-5`, `.m3-col-span-lg-6`, `.m3-col-span-lg-7`, `.m3-col-span-lg-8`, `.m3-col-span-lg-9`, `.m3-col-span-md-1`, `.m3-col-span-md-2`, `.m3-col-span-md-3`, `.m3-col-span-md-4`, `.m3-col-span-md-5`, `.m3-col-span-md-6`, `.m3-col-span-md-7`, `.m3-col-span-md-8`, `.m3-col-span-xl-1`, `.m3-col-span-xl-10`, `.m3-col-span-xl-11`, `.m3-col-span-xl-12`, `.m3-col-span-xl-2`, `.m3-col-span-xl-3`, `.m3-col-span-xl-4`, `.m3-col-span-xl-5`, `.m3-col-span-xl-6`, `.m3-col-span-xl-7`, `.m3-col-span-xl-8`, `.m3-col-span-xl-9`, `.m3-layout-container`, `.m3-layout-grid`, `.m3-page-header`, `.m3-pane`, `.m3-pane-layout`, `.m3-shell`, `.m3-toolbar`
- **Modifiers:** `.m3-layout-grid--container`, `.m3-layout-grid--fluid`, `.m3-pane--elevated`, `.m3-pane--tonal`, `.m3-pane-layout--container`, `.m3-pane-layout--list-detail`, `.m3-pane-layout--supporting`
- **Elements:** `.m3-page-header__actions`, `.m3-page-header__copy`, `.m3-shell__bottom-nav`, `.m3-shell__content`, `.m3-shell__main`, `.m3-shell__nav`, `.m3-toolbar__end`, `.m3-toolbar__start`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<div class="m3-layout-container">
  <div class="m3-layout-grid m3-layout-grid--fluid m3-layout-grid--container">
    <div class="m3-col-span-4 m3-col-span-md-4 m3-col-span-lg-6 m3-pane m3-pane--tonal">
      Primary (6 lg · 4 md · 4 sm)
    </div>
    <div class="m3-col-span-4 m3-col-span-md-4 m3-col-span-lg-6 m3-pane m3-pane--tonal">
      Secondary (6 lg · 4 md · 4 sm)
    </div>
    <div class="m3-col-span-2 m3-col-span-md-4 m3-col-span-lg-4 m3-pane">
      Tile 1 (4 lg · 4 md · 2 sm)
    </div>
    <div class="m3-col-span-2 m3-col-span-md-4 m3-col-span-lg-4 m3-pane">
      Tile 2 (4 lg · 4 md · 2 sm)
    </div>
    <div class="m3-col-span-4 m3-col-span-md-8 m3-col-span-lg-4 m3-pane m3-pane--elevated">
      Tile 3 (4 lg · 8 md · 4 sm)
    </div>
  </div>
</div>

<div class="m3-layout-container" style="margin-block-start: 16px;">
  <section class="m3-pane-layout m3-pane-layout--list-detail m3-pane-layout--container" aria-label="Canonical List-Detail layout">
    <aside class="m3-pane">
      <h2 class="m3-title-medium" style="margin: 0 0 6px;">List Pane</h2>
      <p class="m3-body-medium" style="margin: 0;">Adapts from stacked on Compact to side pane on Expanded+.</p>
    </aside>
    <div class="m3-pane m3-pane--elevated">
      <h2 class="m3-title-medium" style="margin: 0 0 6px;">Detail Pane</h2>
      <p class="m3-body-medium" style="margin: 0;">Fluid remaining area using minmax(0, 1fr) with safe overflow containment.</p>
    </div>
  </section>
</div>
```

## Accessibility

- **Roles:** Supports standard HTML5 landmarks (<main>, <aside>, <section>)
- **Keyboard:** Preserves DOM reading and Tab order cleanly without visual-only CSS order reordering
- **Notes:** All grid children apply min-inline-size: 0 to prevent unbreakable content from overflowing viewports (WCAG 1.4.10 Reflow). Uses pure CSS Grid/Flexbox rather than HTML layout tables.

## Design Tokens Used

`--md-sys-spacing-4`, `--md-sys-spacing-6`, `--md-sys-spacing-8`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-medium`, `--md-sys-color-surface-container-low`, `--md-sys-color-surface-container-lowest`, `--md-sys-color-surface-container`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-outline-variant`
