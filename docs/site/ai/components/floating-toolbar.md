# Floating Toolbar (`floating-toolbar`)

> Material 3 Expressive Floating Toolbar in horizontal and vertical orientations with standard and vibrant schemes, companion FAB layout wrapper, active toggles, and scroll-reactive hide/show.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/floating-toolbar.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/floating-toolbar.min.js`
- **CLI Install:** `npx m3x add floating-toolbar --registry https://m3x.umer.ai/registry`
- **Component Dependencies:** `fab`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Floating contextual tools (rich text formatting, media/canvas controls, bulk selection bar) in `--standard` or `--vibrant` styling with optional scroll auto-hide (`data-m3-scroll-target`).
- **Avoid when:** Top-level app destination switching (`navigation-bar` / `navigation-rail`) or single-choice segmented controls (`button-group`).
- **Alternatives:** `button-group`, `app-bar`, `fab-menu`, `navigation-bar`
- **Pairs well with:** `fab`, `tooltip`, `menu`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `account-menu`
- **Sizing:** 56px–64px floating pill bar housing 3–6 editor or bulk-selection tools.
- **Max Per Region:** `main-content`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never use as global app navigation (use navigation-bar/rail). Never overlap bottom .m3-navigation-bar on mobile without clearance.

## CSS Classes

- **Root / Containers:** `.m3-button`, `.m3-fab`, `.m3-floating-toolbar`, `.m3-floating-toolbar-layout`, `.m3-icon-button`
- **Modifiers:** `.m3-floating-toolbar--contained`, `.m3-floating-toolbar--docked`, `.m3-floating-toolbar--fixed`, `.m3-floating-toolbar--standard`, `.m3-floating-toolbar--vertical`, `.m3-floating-toolbar--vibrant`, `.m3-floating-toolbar-layout--contained`, `.m3-floating-toolbar-layout--docked`, `.m3-floating-toolbar-layout--fixed`, `.m3-floating-toolbar-layout--vertical`
- **Elements:** `.m3-floating-toolbar__button`, `.m3-floating-toolbar__button--labeled`, `.m3-floating-toolbar__divider`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-scroll-target`, `data-m3-theme`, `data-m3-toggle`
- **Other `data-*`:** `data-hidden`, `data-selection`, `data-value`

## JavaScript API & Events

- **Exports:** `createFloatingToolbar(el, opts = {})`, `initFloatingToolbar(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'floating-toolbar')`
- **Controller Methods / Props:** `el`, `show()`, `hide()`, `getActiveButtons()`, `refresh()`, `destroy()`
- **Custom Events:** `m3:show` (`detail: { target: el }`); `m3:hide` (`detail: { target: el }`); `m3:change` (`detail: detail`); `m3:action` (`detail: { button: btn, value: btn.dataset.value ?? null }`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Floating Toolbar with Companion FAB -->
<div class="m3-floating-toolbar-layout">
  <div class="m3-floating-toolbar m3-floating-toolbar--vibrant" role="toolbar" aria-label="Editor actions">
    <button type="button" class="m3-floating-toolbar__button" aria-label="Bold" aria-pressed="true" data-m3-toggle>
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42ZM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3Zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5Z"/>
      </svg>
    </button>

    <button type="button" class="m3-floating-toolbar__button" aria-label="Italic" aria-pressed="false" data-m3-toggle>
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4h-8Z"/>
      </svg>
    </button>

    <button type="button" class="m3-floating-toolbar__button" aria-label="Underline" aria-pressed="false" data-m3-toggle>
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6Zm-7 2v2h14v-2H5Z"/>
      </svg>
    </button>

    <span class="m3-floating-toolbar__divider" aria-hidden="true"></span>

    <button type="button" class="m3-floating-toolbar__button" aria-label="Insert link">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1ZM8 13h8v-2H8v2Zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5Z"/>
      </svg>
    </button>
  </div>

  <button type="button" class="m3-fab m3-fab--primary-vibrant" aria-label="Add comment">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"/>
    </svg>
  </button>
</div>
```

## Accessibility

- **Roles:** toolbar
- **Keyboard:** ArrowLeft / ArrowRight (or ArrowUp / ArrowDown when vertical): Moves focus across toolbar buttons via roving tabindex; Home / End: Jumps to first or last enabled toolbar action; Enter / Space: Activates action or toggles aria-pressed
- **ARIA:** role="toolbar" and aria-label on container; aria-orientation="vertical" on vertical toolbars; aria-pressed="true|false" on toggle actions; inert and aria-hidden="true" applied automatically when hidden on scroll
- **Notes:** Every toolbar button maintains at least a 48x48px touch target.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level3`, `--md-sys-motion-easing-default-spatial`, `--md-sys-motion-duration-default-spatial`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-default-effects`, `--md-sys-motion-duration-default-effects`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
