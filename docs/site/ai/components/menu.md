# Menu (`menu`)

> Floating Material 3 Expressive menu supporting Standard and Vibrant color containers, grouped 4px-gap sections (16px outer / 4px inner corners), checkable items, shortcuts, typeahead, and nested submenus.

- **Category:** Overlays
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/menu.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/menu.min.js`
- **CLI Install:** `npx m3x add menu --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Contextual command lists triggered by a button/icon (`data-m3-menu-trigger`), supporting `--grouped` sections, `--vibrant` styling, `menuitemcheckbox`/`menuitemradio`, keyboard shortcuts, and submenus (`data-m3-menu-submenu`).
- **Avoid when:** Selecting a form field value (`select`), showing arbitrary cards/forms (`popover`), or hovering hints (`tooltip`).
- **Alternatives:** `select`, `popover`, `split-button`, `sheet`
- **Pairs well with:** `icon-button`, `button`, `app-bar`, `table`

## Placement & Sizing

- **Allowed Regions:** `account-menu`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`
- **Sizing:** 180–320px anchored command dropdown with 48px touch-target items and optional --grouped sections.
- **Max Per Region:** `account-menu`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never use menu for form field selection (use select) or arbitrary forms (use popover).

## CSS Classes

- **Root / Containers:** `.m3-menu`
- **Modifiers:** `.m3-menu--grouped`, `.m3-menu--open`, `.m3-menu--vibrant`, `.m3-menu--vibrant-primary`
- **Elements:** `.m3-menu__check`, `.m3-menu__divider`, `.m3-menu__group`, `.m3-menu__icon`, `.m3-menu__item`, `.m3-menu__label`, `.m3-menu__shortcut`, `.m3-menu__submenu-icon`
- **State Classes:** `.is-selected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-context-menu`, `data-m3-keep-open`, `data-m3-menu-placement`, `data-m3-menu-submenu`, `data-m3-menu-trigger`
- **Other `data-*`:** `data-placement`

## JavaScript API & Events

- **Exports:** `createMenu(el, options = {})`, `initMenu(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'menu')`
- **Controller Methods / Props:** `el`, `open()`, `openAt()`, `close()`, `closeTree()`, `toggle()`, `isOpen()`, `refresh()`, `destroy()`
- **Custom Events:** `m3x:menu-open`; `m3x:menu-close`; `m3x:menu-select` (`detail: { item, label: getItemLabel(item), checked: nextChecked }`)

## Minimal Working HTML

```html
<!-- Menu Trigger -->
<button
  type="button"
  class="m3-button m3-button--tonal"
  aria-haspopup="menu"
  aria-expanded="false"
  aria-controls="example-menu"
  data-m3-menu-trigger="#example-menu"
>
  Document Actions
</button>

<!-- Material 3 Expressive Grouped Menu -->
<div id="example-menu" class="m3-menu m3-menu--grouped" role="menu" aria-label="Document actions" hidden>
  <div class="m3-menu__group" role="group" aria-label="Edit actions">
    <button type="button" class="m3-menu__item" role="menuitem">
      <span class="m3-menu__icon" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
        </svg>
      </span>
      <span class="m3-menu__label">Rename</span>
      <span class="m3-menu__shortcut" aria-hidden="true">F2</span>
    </button>
    <button type="button" class="m3-menu__item" role="menuitem">
      <span class="m3-menu__icon" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" />
        </svg>
      </span>
      <span class="m3-menu__label">Duplicate</span>
      <span class="m3-menu__shortcut" aria-hidden="true">Ctrl+D</span>
    </button>
  </div>
  <div class="m3-menu__group" role="group" aria-label="View preferences">
    <button type="button" class="m3-menu__item" role="menuitemcheckbox" aria-checked="true">
      <span class="m3-menu__check" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
        </svg>
      </span>
      <span class="m3-menu__label">Show grid</span>
    </button>
  </div>
</div>
```

## Accessibility

- **Roles:** menu
- **Keyboard:** ArrowDown / ArrowUp on trigger opens and navigates items via createRovingTabindex(); Home / End jump to first and last enabled menu item; Printable character keys perform 500ms typeahead search across enabled labels; ArrowRight opens nested submenu; ArrowLeft or Escape closes only the current submenu level; Space toggles menuitemcheckbox without closing; Enter activates and closes
- **ARIA:** Trigger maintains aria-haspopup="menu", aria-controls, and synced aria-expanded; Supports role="menuitem", role="menuitemcheckbox", role="menuitemradio", and role="group"; Decorative icons, checkmarks, and shortcut text hidden from assistive tech with aria-hidden="true"
- **Notes:** Reduced motion: Disables scale/translate motion and resolves menu transitions to 0ms.

## Design Tokens Used

`--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-secondary-container`, `--md-sys-color-tertiary-container`, `--md-sys-color-on-tertiary-container`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level2`
