# Navigation Rail (`navigation-rail`)

> Material 3 Expressive collapsible Navigation Rail transitioning smoothly between 80px compact vertical icons and a 220px expanded drawer-style pill layout with optional FAB slot.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/navigation-rail.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/navigation-rail.min.js`
- **CLI Install:** `npx m3x add navigation-rail --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Medium/expanded screen vertical left navigation for 3–7 top-level destinations, optional embedded FAB, and toggleable expanded drawer-style labels (`data-expanded`, `data-m3-rail-toggle`).
- **Avoid when:** Compact mobile viewports (`navigation-bar`) or deep multi-section hierarchies with 10+ routes (`navigation-drawer`).
- **Alternatives:** `navigation-bar`, `navigation-drawer`, `tabs`
- **Pairs well with:** `app-bar`, `navigation-bar`, `layout-grid`, `badge`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`, `nav-footer`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `page-header`, `content-toolbar`, `main-content`, `account-menu`, `overlay`
- **Sizing:** 80px collapsed / 220px expanded width inside .m3-shell__nav for 3–7 routes at >=600px.
- **Max Per Region:** `nav-primary`: max 1
- **Anti-Patterns:** Never show navigation-rail on <600px mobile without .m3-shell__nav or .m3-hide-compact. Never use rail for 10+ grouped items (use navigation-drawer).

## CSS Classes

- **Root / Containers:** `.m3-navigation-rail`, `.m3-state-layer`
- **Modifiers:** `.m3-navigation-rail--expanded`
- **Elements:** `.m3-navigation-rail__badge`, `.m3-navigation-rail__fab`, `.m3-navigation-rail__fab-label`, `.m3-navigation-rail__fab-wrap`, `.m3-navigation-rail__footer`, `.m3-navigation-rail__header`, `.m3-navigation-rail__item`, `.m3-navigation-rail__label`, `.m3-navigation-rail__list`, `.m3-navigation-rail__pill`, `.m3-navigation-rail__toggle`
- **State Classes:** `.is-active`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-rail-toggle`
- **Other `data-*`:** `data-expanded`, `data-value`

## JavaScript API & Events

- **Exports:** `createNavigationRail(el, opts = {})`, `initNavigationRail(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'navigation-rail')`
- **Controller Methods / Props:** `el`, `isExpanded()`, `expand()`, `collapse()`, `toggle()`, `setExpanded()`, `getActiveIndex()`, `getActiveItem()`, `setActive()`, `destroy()`
- **Custom Events:** `m3:navigation-rail-toggle` (`detail: { expanded }`); `m3:navigation-rail-change` (`detail: { index, item: activeItem, value }`)

## Minimal Working HTML

```html
<nav class="m3-navigation-rail" aria-label="Workspace navigation" data-expanded="false">
  <div class="m3-navigation-rail__header">
    <button
      type="button"
      class="m3-navigation-rail__toggle m3-state-layer"
      data-m3-rail-toggle
      aria-expanded="false"
      aria-label="Toggle navigation rail"
    >
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 18h13v-2H3v2zm0-5h10v-2H3v2zm0-7v2h13V6H3zm18 9.59L17.42 12 21 8.41 19.59 7l-5 5 5 5L21 15.59z" />
      </svg>
    </button>
  </div>

  <div class="m3-navigation-rail__fab-wrap">
    <button type="button" class="m3-navigation-rail__fab m3-state-layer" aria-label="Compose new message">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
      </svg>
      <span class="m3-navigation-rail__fab-label">Compose</span>
    </button>
  </div>

  <ul class="m3-navigation-rail__list">
    <li>
      <a href="#inbox" class="m3-navigation-rail__item is-active" aria-current="page" data-value="inbox" aria-label="Inbox, 16 unread">
        <span class="m3-navigation-rail__pill">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z" />
          </svg>
          <span class="m3-navigation-rail__badge" aria-hidden="true">16</span>
        </span>
        <span class="m3-navigation-rail__label">Inbox</span>
      </a>
    </li>
    <li>
      <a href="#sent" class="m3-navigation-rail__item" data-value="sent">
        <span class="m3-navigation-rail__pill">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
          </svg>
        </span>
        <span class="m3-navigation-rail__label">Sent</span>
      </a>
    </li>
    <li>
      <a href="#favorites" class="m3-navigation-rail__item" data-value="favorites">
        <span class="m3-navigation-rail__pill">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
          </svg>
        </span>
        <span class="m3-navigation-rail__label">Starred</span>
      </a>
    </li>
  </ul>
</nav>
```

## Accessibility

- **Roles:** navigation (via <nav>)
- **Keyboard:** Tab / Shift+Tab moves through toggle button, optional FAB, and destination items; Enter / Space activates toggle button or destination controls
- **ARIA:** Toggle button manages aria-expanded="false" / "true"; Active destination uses aria-current="page" with high-contrast pill and emphasized label; Screen reader announcements triggered via announce() upon toggling

## Design Tokens Used

`--md-sys-color-surface`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-error`, `--md-sys-color-on-error`, `--md-sys-color-outline-variant`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`, `--md-sys-motion-default-spatial`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-default-effects`, `--md-sys-motion-fast-effects`, `--md-sys-state-hover-pct`, `--md-sys-state-focus-pct`, `--md-sys-state-pressed-pct`
