# List (`list`)

> Material 3 Expressive 1-line (56px), 2-line (72px), and 3-line (88px) lists plus the signature M3 Expressive Segmented List with 2px gaps, 20px outer / 4px inner corners, and 28px pill morphing on selection.

- **Category:** Data Display
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/list.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/list.min.js`
- **CLI Install:** `npx m3x add list --registry https://m3x.umer.ai/registry`
- **Component Dependencies:** `ripple`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Vertical feeds, settings rows, contact/inbox lists, or M3 Expressive `--segmented` rounded card lists with optional single/multi selection (`data-m3-selection`) and leading/trailing slots.
- **Avoid when:** Multi-column sortable tabular data (`table`) or visually rich media grids (`card`).
- **Alternatives:** `table`, `card`, `menu`, `accordion`
- **Pairs well with:** `avatar`, `checkbox`, `switch`, `divider`, `ripple`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `account-menu`
- **Sizing:** Full container width; 56–88px rows (1/2/3-line or --segmented cards).
- **Anti-Patterns:** Never apply .m3-glass to lists. Use navigation-drawer/menu instead of .m3-list for global nav or command menus.

## CSS Classes

- **Root / Containers:** `.m3-avatar`, `.m3-card`, `.m3-list`, `.m3-list-divider`, `.m3-list-item`
- **Modifiers:** `.m3-list--segmented`, `.m3-list-divider--full`, `.m3-list-divider--inset`, `.m3-list-item--one-line`, `.m3-list-item--three-line`, `.m3-list-item--two-line`
- **Elements:** `.m3-list-item__action`, `.m3-list-item__avatar`, `.m3-list-item__badge`, `.m3-list-item__checkbox`, `.m3-list-item__content`, `.m3-list-item__headline`, `.m3-list-item__leading`, `.m3-list-item__overline`, `.m3-list-item__supporting`, `.m3-list-item__switch`, `.m3-list-item__trailing`
- **State Classes:** `.is-selected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-list`, `data-m3-ripple`, `data-m3-roving`, `data-m3-selection`
- **Other `data-*`:** `data-value`

## JavaScript API & Events

- **Exports:** `createList(element, options = {})`, `initList(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'list')`
- **Controller Methods / Props:** `element`, `getSelectedItems()`, `selectItem()`, `refresh()`, `destroy()`
- **Custom Events:** `m3-list:change` (`detail: detail`)

## Minimal Working HTML

```html
<!-- M3 Expressive Segmented List (1-line, 2-line, 3-line & interactive selection) -->
<ul class="m3-list m3-list--segmented" role="list" data-m3-list data-m3-selection="single" aria-label="Workspace settings">
  <li class="m3-list-item m3-list-item--one-line is-selected" data-value="appearance">
    <button type="button" class="m3-list-item__action" data-m3-ripple aria-pressed="true">
      <span class="m3-list-item__leading" aria-hidden="true">
        <span class="m3-list-item__avatar">AP</span>
      </span>
      <span class="m3-list-item__content">
        <span class="m3-list-item__headline">Appearance &amp; Tokens</span>
      </span>
      <span class="m3-list-item__trailing">
        <span>Active</span>
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41Z" />
        </svg>
      </span>
    </button>
  </li>

  <li class="m3-list-item m3-list-item--two-line" data-value="notifications">
    <button type="button" class="m3-list-item__action" data-m3-ripple aria-pressed="false">
      <span class="m3-list-item__leading" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M12 2a2 2 0 0 0-2 2v.34A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2v-5a7 7 0 0 0-5-6.66V4a2 2 0 0 0-2-2Zm-2 18a2 2 0 0 0 4 0h-4Z" />
        </svg>
      </span>
      <span class="m3-list-item__content">
        <span class="m3-list-item__headline">Notifications</span>
        <span class="m3-list-item__supporting">Daily digest and spring badge alerts</span>
      </span>
      <span class="m3-list-item__trailing">2m ago</span>
    </button>
  </li>

  <li class="m3-list-item m3-list-item--three-line" data-value="accessibility">
    <button type="button" class="m3-list-item__action" data-m3-ripple aria-pressed="false">
      <span class="m3-list-item__leading" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm9 7h-6v13h-2v-6h-2v6H9V9H3V7h18v2Z" />
        </svg>
      </span>
      <span class="m3-list-item__content">
        <span class="m3-list-item__overline">PREFERENCES</span>
        <span class="m3-list-item__headline">Motion &amp; Contrast</span>
        <span class="m3-list-item__supporting">Respects OS prefers-reduced-motion and Windows Forced Colors across every layer.</span>
      </span>
      <span class="m3-list-item__trailing" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24">
          <path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41Z" />
        </svg>
      </span>
    </button>
  </li>
</ul>
```

## Accessibility

- **Roles:** list (explicitly preserved on <ul>); listitem; button / checkbox / link inside <li>
- **Keyboard:** Tab navigates interactive items; Enter or Space selects items; optional roving ArrowUp/ArrowDown with data-m3-roving="true"
- **ARIA:** aria-pressed; aria-current; data-m3-list; data-m3-selection
- **Notes:** Interactive controls (<button>, <a>, <label>) live inside <li> rather than placing role="button" on <li> so screen readers keep accurate item counts. Explicit role="list" restores list semantics in Safari when list-style: none is applied.

## Design Tokens Used

`--md-sys-color-surface`, `--md-sys-color-surface-container-low`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large-increased`, `--md-sys-shape-corner-extra-large`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`, `--md-sys-state-hover-pct`, `--md-sys-state-pressed-pct`, `--md-sys-color-disabled-container`, `--md-sys-color-disabled-content`
