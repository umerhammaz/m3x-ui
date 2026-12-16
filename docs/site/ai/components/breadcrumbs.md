# Breadcrumbs (`breadcrumbs`)

> Semantic Material 3 Expressive Breadcrumbs trail built with <nav aria-label="Breadcrumb"> and <ol>, featuring Label/Body typography, RTL-aware SVG chevron separators, aria-current="page", and a viewport-clamped top-layer popover overflow ellipsis menu.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/breadcrumbs.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/breadcrumbs.min.js`
- **CLI Install:** `npx m3x add breadcrumbs --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Showing ancestry (`Home > Catalog > Audio > Studio Mic`) in docs, file browsers, or e-commerce with a viewport-clamped `popover` overflow ellipsis menu (`createBreadcrumbs`).
- **Avoid when:** Flat apps with ≤2 levels or primary destination navigation (`navigation-rail`/`tabs`).
- **Alternatives:** `app-bar`, `tabs`, `navigation-drawer`
- **Pairs well with:** `app-bar`, `layout-grid`, `card`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `main-content`
- **Forbidden Regions:** `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`, `overlay`
- **Sizing:** Single compact line above H1 inside .m3-page-header__copy; collapses middle segments into popover.
- **Max Per Region:** `page-header`: max 1
- **Anti-Patterns:** Never place breadcrumbs inside .m3-app-bar__trailing or on flat <=2-level apps.

## CSS Classes

- **Root / Containers:** `.m3-breadcrumbs`
- **Modifiers:** `.m3-breadcrumbs--body`
- **Elements:** `.m3-breadcrumbs__current`, `.m3-breadcrumbs__ellipsis`, `.m3-breadcrumbs__item`, `.m3-breadcrumbs__link`, `.m3-breadcrumbs__list`, `.m3-breadcrumbs__overflow`, `.m3-breadcrumbs__overflow-link`, `.m3-breadcrumbs__separator`
- **State Classes:** `.is-open`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None
- **Other `data-*`:** `data-placement`

## JavaScript API & Events

- **Exports:** `createBreadcrumbs(el, opts = {})`, `initBreadcrumbs(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'breadcrumbs')`
- **Controller Methods / Props:** `el`, `closeAll()`, `destroy()`
- **Custom Events:** `m3:breadcrumbs-navigate` (`detail: detail`)

## Minimal Working HTML

```html
<nav class="m3-breadcrumbs" aria-label="Breadcrumb">
  <ol class="m3-breadcrumbs__list">
    <li class="m3-breadcrumbs__item">
      <a href="#home" class="m3-breadcrumbs__link m3-state-layer">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
        </svg>
        <span>Home</span>
      </a>
      <span class="m3-breadcrumbs__separator" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
        </svg>
      </span>
    </li>

    <li class="m3-breadcrumbs__item">
      <button
        type="button"
        class="m3-breadcrumbs__ellipsis m3-state-layer"
        popovertarget="m3-breadcrumbs-overflow-default"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-label="Show collapsed breadcrumb levels"
      >
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
        </svg>
      </button>
      <ol id="m3-breadcrumbs-overflow-default" class="m3-breadcrumbs__overflow" popover="auto" role="menu">
        <li role="none">
          <a href="#components" class="m3-breadcrumbs__overflow-link m3-state-layer" role="menuitem">Components</a>
        </li>
        <li role="none">
          <a href="#navigation" class="m3-breadcrumbs__overflow-link m3-state-layer" role="menuitem">Navigation</a>
        </li>
      </ol>
      <span class="m3-breadcrumbs__separator" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
        </svg>
      </span>
    </li>

    <li class="m3-breadcrumbs__item">
      <a href="#surface-patterns" class="m3-breadcrumbs__link m3-state-layer">Patterns</a>
      <span class="m3-breadcrumbs__separator" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
        </svg>
      </span>
    </li>

    <li class="m3-breadcrumbs__item">
      <span class="m3-breadcrumbs__current" aria-current="page">Breadcrumbs</span>
    </li>
  </ol>
</nav>
```

## Accessibility

- **Roles:** navigation (via <nav aria-label="Breadcrumb">) and ordered list (<ol>)
- **Keyboard:** Tab / Shift+Tab moves through trail links and the optional overflow button; Enter / Space / ArrowDown / ArrowUp activates or opens the collapsed middle popover menu; ArrowUp / ArrowDown / Home / End navigate items inside the open overflow menu; Escape closes it and restores focus
- **ARIA:** Wrapped in <nav aria-label="Breadcrumb"> with semantic <ol>/<li> structure; Final crumb carries aria-current="page"; Overflow ellipsis button synchronizes aria-haspopup="menu" and aria-expanded; Decorative chevron separators carry aria-hidden="true"

## Design Tokens Used

`--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-surface-container`, `--md-sys-color-surface-container-highest`, `--md-sys-color-outline`, `--md-sys-color-outline-variant`, `--md-sys-elevation-level2`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-full`, `--md-sys-typescale-label-large-font`, `--md-sys-typescale-label-large-emphasized-weight`, `--md-sys-typescale-body-medium-font`, `--md-sys-motion-fast-effects`, `--md-sys-motion-default-effects`, `--md-sys-motion-fast-spatial`, `--md-sys-color-disabled-content`
