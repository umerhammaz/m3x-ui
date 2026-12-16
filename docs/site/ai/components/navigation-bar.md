# Navigation Bar (`navigation-bar`)

> Material 3 Expressive bottom Navigation Bar (64px–80px) with spring scale-X active pill indicator, adaptive vertical/horizontal icon+label layouts, and dot or numeric badge slots.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/navigation-bar.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/navigation-bar.min.js`
- **CLI Install:** `npx m3x add navigation-bar --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Mobile/compact bottom bar switching between 3–5 primary app destinations (`--adaptive`, `--horizontal`) with active indicator pill and badges.
- **Avoid when:** Desktop/wide layouts alone (pair with `navigation-rail` or `navigation-drawer`), >5 destinations (`navigation-drawer`), or in-page views (`tabs`).
- **Alternatives:** `navigation-rail`, `navigation-drawer`, `tabs`
- **Pairs well with:** `app-bar`, `navigation-rail`, `badge`, `fab`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `page-header`, `content-toolbar`, `main-content`, `account-menu`, `overlay`
- **Sizing:** 64–80px sticky bottom bar (.m3-shell__bottom-nav) for 3–5 routes on <600px viewports.
- **Max Per Region:** `nav-primary`: max 1
- **Anti-Patterns:** Never render navigation-bar alongside desktop rail/drawer at >=600px (use .m3-shell__bottom-nav or .m3-only-compact). Never exceed 5 bottom destinations.

## CSS Classes

- **Root / Containers:** `.m3-navigation-bar`
- **Modifiers:** `.m3-navigation-bar--adaptive`, `.m3-navigation-bar--fixed`, `.m3-navigation-bar--floating`, `.m3-navigation-bar--horizontal`
- **Elements:** `.m3-navigation-bar__badge`, `.m3-navigation-bar__entry`, `.m3-navigation-bar__icon-wrap`, `.m3-navigation-bar__item`, `.m3-navigation-bar__label`, `.m3-navigation-bar__list`
- **State Classes:** `.is-active`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-nav-panel`, `data-m3-nav-shell`
- **Other `data-*`:** `data-value`

## JavaScript API & Events

- **Exports:** `createNavigationBar(el, opts = {})`, `initNavigationBar(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'navigation-bar')`
- **Controller Methods / Props:** `el`, `getActiveIndex()`, `getActiveItem()`, `setActive()`, `destroy()`
- **Custom Events:** `m3:navigation-bar-change` (`detail: { index, item: activeItem, value }`)

## Minimal Working HTML

```html
<nav class="m3-navigation-bar m3-navigation-bar--adaptive" aria-label="Primary navigation">
  <ul class="m3-navigation-bar__list">
    <li class="m3-navigation-bar__entry">
      <a href="#home" class="m3-navigation-bar__item is-active" aria-current="page" data-value="home">
        <span class="m3-navigation-bar__icon-wrap">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
          </svg>
        </span>
        <span class="m3-navigation-bar__label">Home</span>
      </a>
    </li>

    <li class="m3-navigation-bar__entry">
      <a href="#explore" class="m3-navigation-bar__item" data-value="explore" aria-label="Explore, new updates">
        <span class="m3-navigation-bar__icon-wrap">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z" />
          </svg>
          <span class="m3-navigation-bar__badge" aria-hidden="true"></span>
        </span>
        <span class="m3-navigation-bar__label">Explore</span>
      </a>
    </li>

    <li class="m3-navigation-bar__entry">
      <a href="#saved" class="m3-navigation-bar__item" data-value="saved" aria-label="Saved, 12 saved items">
        <span class="m3-navigation-bar__icon-wrap">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z" />
          </svg>
          <span class="m3-navigation-bar__badge" aria-hidden="true">12</span>
        </span>
        <span class="m3-navigation-bar__label">Saved</span>
      </a>
    </li>
  </ul>
</nav>
```

## Accessibility

- **Roles:** navigation (via <nav>)
- **Keyboard:** Tab / Shift+Tab navigates linearly across destination links or buttons; ArrowLeft / ArrowRight / Home / End move focus across enabled destinations (RTL-aware); Enter (and Space on buttons) activates the focused destination
- **ARIA:** Uses <nav aria-label="..."> landmark and semantic <ul>/<li> list structure; Active destination exposes aria-current="page" plus non-color pill & bold weight affordance; Minimum 48x48px touch targets on all destinations

## Design Tokens Used

`--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-error`, `--md-sys-color-on-error`, `--md-sys-color-outline-variant`, `--md-sys-typescale-label-medium-font`, `--md-sys-typescale-label-medium-emphasized-weight`, `--md-sys-typescale-label-small-emphasized-weight`, `--md-sys-shape-corner-full`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`, `--md-sys-state-hover-pct`, `--md-sys-state-focus-pct`, `--md-sys-state-pressed-pct`
