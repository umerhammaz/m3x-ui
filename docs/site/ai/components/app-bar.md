# App Bar (`app-bar`)

> Material 3 Expressive Top App Bar displaying navigation controls, page titles, and actions across Small, Center-aligned, Medium, and Large configurations with scroll-triggered surface elevation.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/app-bar.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/app-bar.min.js`
- **CLI Install:** `npx m3x add app-bar --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Screen header bar (`small` default, `--center`, `--medium`, `--large`) with `--sticky` scroll elevation transition (`m3:app-bar-scroll`).
- **Avoid when:** Switching between top-level app sections (`navigation-bar` / `navigation-rail` / `navigation-drawer`) or peer content tabs (`tabs`).
- **Alternatives:** `tabs`, `breadcrumbs`, `floating-toolbar`
- **Pairs well with:** `navigation-rail`, `navigation-drawer`, `icon-button`, `search-bar`

## Placement & Sizing

- **Allowed Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`
- **Forbidden Regions:** `nav-primary`, `nav-footer`, `content-toolbar`, `main-content`, `account-menu`, `overlay`
- **Sizing:** 64px small/center sticky height (112px medium / 152px large collapsible); max 3 trailing utility items.
- **Max Per Region:** `app-bar-leading`: max 1, `app-bar-search`: max 1, `app-bar-trailing`: max 1
- **Anti-Patterns:** Never cram 4+ trailing actions, theme-controller panels, or filter chips into .m3-app-bar__trailing. Never nest an app-bar inside .m3-card or .m3-toolbar.

## CSS Classes

- **Root / Containers:** `.m3-app-bar`, `.m3-badge-anchor`, `.m3-button`, `.m3-icon-button`
- **Modifiers:** `.m3-app-bar--center`, `.m3-app-bar--collapsible`, `.m3-app-bar--large`, `.m3-app-bar--medium`, `.m3-app-bar--scrolled`, `.m3-app-bar--sticky`
- **Elements:** `.m3-app-bar__account`, `.m3-app-bar__action`, `.m3-app-bar__headline`, `.m3-app-bar__headline-wrap`, `.m3-app-bar__leading`, `.m3-app-bar__row`, `.m3-app-bar__search`, `.m3-app-bar__subtitle`, `.m3-app-bar__title`, `.m3-app-bar__title-group`, `.m3-app-bar__trailing`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-app-bar-scroll`, `data-m3-app-bar-sentinel`, `data-m3-app-bar-static`, `data-m3-scroll-threshold`

## JavaScript API & Events

- **Exports:** `createAppBar(el, opts = {})`, `initAppBar(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'app-bar')`
- **Controller Methods / Props:** `el`, `isScrolled()`, `setScrolled()`, `refresh()`, `destroy()`
- **Custom Events:** `m3:app-bar-scroll` (`detail: { scrolled: value }`)

## Minimal Working HTML

```html
<header class="m3-app-bar m3-app-bar--sticky">
  <div class="m3-app-bar__row">
    <div class="m3-app-bar__leading">
      <button type="button" class="m3-app-bar__action m3-state-layer" aria-label="Open navigation menu">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
        </svg>
      </button>
    </div>

    <h1 class="m3-app-bar__title">Page Title</h1>

    <div class="m3-app-bar__trailing">
      <button type="button" class="m3-app-bar__action m3-state-layer" aria-label="Search">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
        </svg>
      </button>
      <button type="button" class="m3-app-bar__action m3-state-layer" aria-label="More options">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
        </svg>
      </button>
    </div>
  </div>
</header>
```

## Accessibility

- **Roles:** banner (via <header>)
- **Keyboard:** Tab / Shift+Tab moves sequentially across leading and trailing icon buttons; Enter / Space activates focused icon buttons
- **ARIA:** Icon-only action buttons provide descriptive aria-label attributes; Decorative inline SVG icons use aria-hidden="true"; Uses semantic heading elements (<h1>/<h2>) for titles and headlines

## Design Tokens Used

`--md-sys-color-surface`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-typescale-title-large-font`, `--md-sys-typescale-title-large-size`, `--md-sys-typescale-headline-small-emphasized-weight`, `--md-sys-typescale-headline-large-emphasized-weight`, `--md-sys-shape-corner-full`, `--md-sys-touch-target`, `--md-sys-motion-default-effects`, `--md-sys-motion-fast-effects`, `--md-sys-motion-fast-spatial`
