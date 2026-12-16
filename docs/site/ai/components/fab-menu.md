# FAB Menu (`fab-menu`)

> Material 3 Expressive FAB Menu pairing an anchored .m3-fab trigger that morphs into a high-contrast circular close button with 2–6 staggered spring action rows and backdrop scrim.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/fab-menu.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/fab-menu.min.js`
- **CLI Install:** `npx m3x add fab-menu --registry https://m3x.umer.ai/registry`
- **Component Dependencies:** `fab`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** A single creation entry point expands into 2–6 contextual sub-actions (e.g., New Task, New Doc, Upload) with staggered spring reveal.
- **Avoid when:** Only 1 action exists (`fab`), >6 actions exist (`sheet` or `menu`), or actions belong in an inline contextual bar (`floating-toolbar`).
- **Alternatives:** `fab`, `floating-toolbar`, `menu`, `sheet`
- **Pairs well with:** `fab`, `dialog`, `sheet`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-footer`, `page-header`, `content-toolbar`, `account-menu`
- **Sizing:** 56px FAB anchor expanding 2–6 pill sub-actions upward.
- **Max Per Region:** `main-content`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never use for a single action (use fab) or >6 actions (use sheet/menu). Never embed inside app bars or toolbars.

## CSS Classes

- **Root / Containers:** `.m3-fab-menu`
- **Modifiers:** `.m3-fab--large`, `.m3-fab--medium`, `.m3-fab-menu--contained`, `.m3-fab-menu--fixed`, `.m3-fab-menu--primary`, `.m3-fab-menu--secondary`, `.m3-fab-menu--tertiary`
- **Elements:** `.m3-fab-menu__icon`, `.m3-fab-menu__icon-close`, `.m3-fab-menu__icon-open`, `.m3-fab-menu__item`, `.m3-fab-menu__item-label`, `.m3-fab-menu__items`, `.m3-fab-menu__label`, `.m3-fab-menu__scrim`, `.m3-fab-menu__trigger`, `.m3-fab__label`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None
- **Other `data-*`:** `data-close-label`, `data-open`, `data-open-label`, `data-value`

## JavaScript API & Events

- **Exports:** `createFabMenu(el, opts = {})`, `initFabMenu(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'fab-menu')`
- **Controller Methods / Props:** `el`, `open()`, `close()`, `toggle()`, `isOpen()`, `destroy()`
- **Custom Events:** `m3:close` (`detail: { target: el }`); `m3:open` (`detail: { target: el }`); `m3:select` (`detail: detail`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — FAB Menu -->
<div class="m3-fab-menu m3-fab-menu--primary">
  <div class="m3-fab-menu__scrim" aria-hidden="true"></div>

  <div class="m3-fab-menu__items" role="menu" aria-label="Quick actions" inert aria-hidden="true">
    <button type="button" class="m3-fab-menu__item" role="menuitem" data-value="upload">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 16h6v-6h4l-7-7-7 7h4v6Zm-4 2h14v2H5v-2Z"/>
      </svg>
      <span class="m3-fab-menu__item-label">Upload file</span>
    </button>

    <button type="button" class="m3-fab-menu__item" role="menuitem" data-value="folder">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2Z"/>
      </svg>
      <span class="m3-fab-menu__item-label">New folder</span>
    </button>

    <button type="button" class="m3-fab-menu__item" role="menuitem" data-value="scan">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9.5 6.5v3h-3v-3h3M11 5H5v6h6V5Zm-1.5 9.5v3h-3v-3h3M11 13H5v6h6v-6Zm6.5-6.5v3h-3v-3h3M19 5h-6v6h6V5Zm-6 8h1.5v1.5H13V13Zm1.5 1.5H16V16h-1.5v-1.5ZM16 13h1.5v1.5H16V13Zm-3 3h1.5v1.5H13V16Zm1.5 1.5H16V19h-1.5v-1.5ZM16 16h1.5v1.5H16V16Zm1.5-1.5H19V16h-1.5v-1.5Zm0 3H19V19h-1.5v-1.5Z"/>
      </svg>
      <span class="m3-fab-menu__item-label">Scan document</span>
    </button>

    <button type="button" class="m3-fab-menu__item" role="menuitem" data-value="note">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25ZM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z"/>
      </svg>
      <span class="m3-fab-menu__item-label">Quick note</span>
    </button>
  </div>

  <button
    type="button"
    class="m3-fab m3-fab--primary m3-fab-menu__trigger"
    aria-label="Open actions menu"
    data-open-label="Open actions menu"
    data-close-label="Close actions menu"
    aria-haspopup="menu"
    aria-expanded="false"
  >
    <svg class="m3-icon m3-fab-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"/>
    </svg>
  </button>
</div>
```

## Accessibility

- **Roles:** button trigger (aria-haspopup="menu") + menu (role="menu")
- **Keyboard:** Enter / Space / ArrowUp on trigger: Opens menu and focuses nearest bottom action item; ArrowDown on trigger: Opens menu and focuses first top action item; ArrowUp / ArrowDown / Home / End inside menu: Moves focus between items; Escape: Closes menu via escapeStack and restores focus to trigger; Tab: Dismisses menu and moves focus naturally
- **ARIA:** aria-haspopup="menu", aria-expanded="false|true", and aria-controls on .m3-fab trigger; Dynamic aria-label updates between open and close labels; inert and aria-hidden="true" applied to closed menu items to prevent hidden focus leaks; role="menuitem" on each action row
- **Notes:** Designed for 2–6 high-frequency primary actions; respects prefers-reduced-motion: reduce by removing stagger delays and transform animations.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-secondary`, `--md-sys-color-on-secondary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-tertiary`, `--md-sys-color-on-tertiary`, `--md-sys-color-tertiary-container`, `--md-sys-color-on-tertiary-container`, `--md-sys-color-scrim`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level3`, `--md-sys-elevation-level4`, `--md-sys-motion-easing-default-spatial`, `--md-sys-motion-duration-default-spatial`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-default-effects`, `--md-sys-motion-duration-default-effects`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
