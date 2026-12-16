# Floating Action Button (FAB) (`fab`)

> Material 3 Expressive Floating Action Button in Standard (56px), Medium (80px), Large (96px), and Extended variants with container and vibrant color schemes.

- **Category:** Actions
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/fab.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add fab --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** One primary constructive screen action (Compose, Create, Add) floating above content (`--standard`, `--medium`, `--large`, `--extended`). Use at most one FAB per view.
- **Avoid when:** Destructive actions, multiple peer actions (`fab-menu` or `floating-toolbar`), or inline form submission (`button`).
- **Alternatives:** `fab-menu`, `button`, `floating-toolbar`
- **Pairs well with:** `navigation-rail`, `navigation-bar`, `dialog`, `sheet`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `page-header`, `content-toolbar`, `account-menu`
- **Sizing:** 56px (--standard), 80px (--medium), 96px (--large), or auto-width 56px (--extended).
- **Max Per Region:** `nav-primary`: max 1, `main-content`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never render more than 1 FAB per screen. Never place a FAB inside .m3-app-bar or for destructive actions.

## CSS Classes

- **Root / Containers:** `.m3-fab`
- **Modifiers:** `.m3-fab--collapsed`, `.m3-fab--extended`, `.m3-fab--large`, `.m3-fab--lowered`, `.m3-fab--medium`, `.m3-fab--primary`, `.m3-fab--primary-vibrant`, `.m3-fab--secondary`, `.m3-fab--secondary-vibrant`, `.m3-fab--standard`, `.m3-fab--surface`, `.m3-fab--tertiary`, `.m3-fab--tertiary-vibrant`
- **Elements:** `.m3-fab__label`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None
- **Other `data-*`:** `data-collapsed`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Floating Action Button (FAB) -->
<div class="m3-row m3-row--relaxed" style="--m3-gap: var(--md-sys-spacing-5);">
  <button type="button" class="m3-fab m3-fab--primary" aria-label="Create new item">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"/>
    </svg>
  </button>

  <button type="button" class="m3-fab m3-fab--medium m3-fab--secondary" aria-label="Edit">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25ZM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z"/>
    </svg>
  </button>

  <button type="button" class="m3-fab m3-fab--large m3-fab--tertiary" aria-label="Add photo">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2ZM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5Z"/>
    </svg>
  </button>

  <button type="button" class="m3-fab m3-fab--extended m3-fab--surface">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25ZM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z"/>
    </svg>
    <span>Compose</span>
  </button>
</div>
```

## Accessibility

- **Roles:** button
- **Keyboard:** Enter / Space: Triggers primary screen action; Tab: Focusable with 3px secondary focus-visible outline
- **ARIA:** aria-label required on icon-only FABs (Standard, Medium, Large); Visible text label on Extended FAB
- **Notes:** All FAB sizes exceed the 48x48px minimum touch target.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-secondary`, `--md-sys-color-on-secondary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-tertiary`, `--md-sys-color-on-tertiary`, `--md-sys-color-tertiary-container`, `--md-sys-color-on-tertiary-container`, `--md-sys-color-surface-container-high`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-large-increased`, `--md-sys-shape-corner-extra-large`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-elevation-level3`, `--md-sys-elevation-level4`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
