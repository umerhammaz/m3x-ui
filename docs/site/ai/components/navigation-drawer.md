# Navigation Drawer (`navigation-drawer`)

> Material 3 Expressive 360px Navigation Drawer available in persistent standard and modal top-layer <dialog> variants with section headers, dividers, secondary-container active pills, and trailing count badges.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/navigation-drawer.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/navigation-drawer.min.js`
- **CLI Install:** `npx m3x add navigation-drawer --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Complex apps with 5+ destinations, grouped section headers, dividers, badges, or mobile slide-out modal drawer (`--modal`, `data-m3-drawer-open`).
- **Avoid when:** Simple 3–5 destination apps (`navigation-rail` + `navigation-bar`) or non-navigation side inspectors/forms (`sheet --side`).
- **Alternatives:** `navigation-rail`, `navigation-bar`, `sheet`
- **Pairs well with:** `app-bar`, `icon-button`, `divider`, `badge`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`, `nav-footer`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `page-header`, `content-toolbar`, `main-content`, `account-menu`
- **Sizing:** 280px persistent side rail inside .m3-shell__nav or min(360px,85dvw) --modal <dialog> overlay.
- **Max Per Region:** `nav-primary`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never use navigation-drawer for non-navigation inspectors/filters (use sheet --side). Never duplicate .m3-navigation-drawer__account if .m3-app-bar__account already exists.

## CSS Classes

- **Root / Containers:** `.m3-navigation-drawer`, `.m3-state-layer`
- **Modifiers:** `.m3-navigation-drawer--contained`, `.m3-navigation-drawer--modal`
- **Elements:** `.m3-navigation-drawer__account`, `.m3-navigation-drawer__badge`, `.m3-navigation-drawer__body`, `.m3-navigation-drawer__close`, `.m3-navigation-drawer__divider`, `.m3-navigation-drawer__footer`, `.m3-navigation-drawer__header`, `.m3-navigation-drawer__item`, `.m3-navigation-drawer__item-label`, `.m3-navigation-drawer__list`, `.m3-navigation-drawer__section`, `.m3-navigation-drawer__section-header`, `.m3-navigation-drawer__title`, `.m3-navigation-drawer__trigger`
- **State Classes:** `.is-active`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-drawer-close`, `data-m3-drawer-dismissible`, `data-m3-drawer-open`, `data-m3-material`
- **Other `data-*`:** `data-open`, `data-value`

## JavaScript API & Events

- **Exports:** `createNavigationDrawer(el, opts = {})`, `initNavigationDrawer(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'navigation-drawer')`
- **Controller Methods / Props:** `el`, `isOpen()`, `open()`, `close()`, `toggle()`, `setActive()`, `destroy()`
- **Custom Events:** `m3:navigation-drawer-open`; `m3:navigation-drawer-close`; `m3:navigation-drawer-change` (`detail: { index, item: activeItem, value }`)

## Minimal Working HTML

```html
<button
  type="button"
  class="m3-navigation-drawer__trigger"
  data-m3-drawer-open="#demo-nav-drawer"
  aria-controls="demo-nav-drawer"
  aria-expanded="false"
>
  Open Navigation Drawer
</button>

<dialog
  id="demo-nav-drawer"
  class="m3-navigation-drawer m3-navigation-drawer--modal"
  closedby="any"
  aria-labelledby="demo-nav-drawer-title"
>
  <div class="m3-navigation-drawer__header">
    <h2 id="demo-nav-drawer-title" class="m3-navigation-drawer__title">Mail</h2>
    <button
      type="button"
      class="m3-navigation-drawer__close m3-state-layer"
      data-m3-drawer-close
      aria-label="Close navigation drawer"
      autofocus
    >
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
      </svg>
    </button>
  </div>

  <nav aria-label="Mailboxes">
    <div class="m3-navigation-drawer__section">
      <ul class="m3-navigation-drawer__list">
        <li>
          <a href="#inbox" class="m3-navigation-drawer__item m3-state-layer is-active" aria-current="page" data-value="inbox">
            <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z" />
            </svg>
            <span class="m3-navigation-drawer__item-label">Inbox</span>
            <span class="m3-navigation-drawer__badge">24</span>
          </a>
        </li>
        <li>
          <a href="#outbox" class="m3-navigation-drawer__item m3-state-layer" data-value="outbox">
            <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
            <span class="m3-navigation-drawer__item-label">Outbox</span>
          </a>
        </li>
      </ul>
    </div>

    <hr class="m3-navigation-drawer__divider" />

    <div class="m3-navigation-drawer__section">
      <h2 class="m3-navigation-drawer__section-header">Labels</h2>
      <ul class="m3-navigation-drawer__list">
        <li>
          <a href="#favorites" class="m3-navigation-drawer__item m3-state-layer" data-value="favorites">
            <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
            <span class="m3-navigation-drawer__item-label">Favorites</span>
            <span class="m3-navigation-drawer__badge">3</span>
          </a>
        </li>
        <li>
          <a href="#trash" class="m3-navigation-drawer__item m3-state-layer" data-value="trash">
            <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
            </svg>
            <span class="m3-navigation-drawer__item-label">Trash</span>
          </a>
        </li>
      </ul>
    </div>
  </nav>
</dialog>
```

## Accessibility

- **Roles:** navigation (standard <aside>/<nav>) or top-layer modal dialog (<dialog>.showModal())
- **Keyboard:** Tab / Shift+Tab cycles focus inside the open modal drawer; Escape dismisses the modal drawer and returns focus to the triggering element; Enter / Space activates destination items or close button
- **ARIA:** Modal <dialog> uses aria-labelledby without redundant role="dialog" or aria-modal; Triggers synchronize aria-expanded and aria-controls; Active destination uses aria-current="page" with high-contrast pill affordance

## Design Tokens Used

`--md-sys-color-surface-container-low`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-outline-variant`, `--md-sys-color-scrim`, `--md-sys-elevation-level1`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`, `--md-sys-typescale-title-medium-emphasized-weight`, `--md-sys-typescale-title-small-font`, `--md-sys-typescale-label-large-emphasized-weight`, `--md-sys-motion-default-spatial`, `--md-sys-motion-default-effects`, `--md-sys-motion-fast-effects`, `--md-sys-color-disabled-content`
