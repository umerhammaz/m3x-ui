# Search Bar (`search-bar`)

> Material 3 Expressive 56px full-pill search bar inside a semantic <search> landmark that morphs into an elevated expandable Search View with leading back transition, trailing clear/avatar actions, live item filtering, and Escape close.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/search-bar.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/search-bar.min.js`
- **CLI Install:** `npx m3x add search-bar --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Global or catalog search with leading search/back icons, clear action, and optional expandable suggestion dropdown (`data-m3-search-view`, `data-m3-search-item`).
- **Avoid when:** Regular form text fields (`text-field`) or picking from a short static list (`select`).
- **Alternatives:** `text-field`, `select`, `chip`
- **Pairs well with:** `app-bar`, `chip`, `list`, `table`

## Placement & Sizing

- **Allowed Regions:** `app-bar-search`, `content-toolbar`, `page-header`, `main-content`
- **Forbidden Regions:** `app-bar-leading`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** Global (.m3-app-bar__search): 48px x clamp(220px,34vw,520px); Scoped (.m3-search-bar--inline in .m3-toolbar/.m3-pane): 40px x <=360px; Hero: 56px x <=720px.
- **Max Per Region:** `app-bar-search`: max 1, `content-toolbar`: max 1, `page-header`: max 1
- **Anti-Patterns:** Never include .m3-search-bar__avatar when header/drawer already renders an account trigger. Always add .m3-search-bar--inline (40px) inside .m3-toolbar or .m3-pane.

## CSS Classes

- **Root / Containers:** `.m3-app-bar`, `.m3-pane`, `.m3-search-bar`, `.m3-toolbar`
- **Modifiers:** `.m3-search-bar--disabled`, `.m3-search-bar--full`, `.m3-search-bar--inline`
- **Elements:** `.m3-app-bar__search`, `.m3-app-bar__trailing`, `.m3-page-header__actions`, `.m3-search-bar__avatar`, `.m3-search-bar__bar`, `.m3-search-bar__clear`, `.m3-search-bar__empty`, `.m3-search-bar__icon-back`, `.m3-search-bar__icon-search`, `.m3-search-bar__input`, `.m3-search-bar__item`, `.m3-search-bar__item-body`, `.m3-search-bar__item-icon`, `.m3-search-bar__item-subtitle`, `.m3-search-bar__item-title`, `.m3-search-bar__leading`, `.m3-search-bar__list`, `.m3-search-bar__trailing`, `.m3-search-bar__view`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-clear`, `data-m3-search-bar`, `data-m3-search-empty`, `data-m3-search-item`, `data-m3-search-view`
- **Other `data-*`:** `data-open`, `data-open-on-focus`, `data-placement`, `data-search-text`, `data-value`

## JavaScript API & Events

- **Exports:** `createSearchBar(rootEl, opts = {})`, `initSearchBar(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'search-bar')`
- **Controller Methods / Props:** `element`, `input`, `get query`, `set query`, `open()`, `close()`, `clear()`, `filter()`, `destroy()`
- **Custom Events:** `m3:search` (`detail: { query: input.value, count: visibleCount }`); `m3:select` (`detail: { value, item }`)

## Minimal Working HTML

```html
<search class="m3-search-bar" data-m3-search-bar>
  <div class="m3-search-bar__bar">
    <button class="m3-search-bar__leading" type="button" aria-label="Search">
      <svg class="m3-icon m3-search-bar__icon-search" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
      </svg>
      <svg class="m3-icon m3-search-bar__icon-back" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
      </svg>
    </button>

    <input
      class="m3-search-bar__input"
      type="search"
      name="q"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded="false"
      placeholder="Search components, tokens, or docs"
      aria-label="Search components, tokens, or docs"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="none"
      spellcheck="false"
      enterkeyhint="search"
    >

    <button class="m3-search-bar__clear" type="button" data-m3-clear aria-label="Clear search" hidden>
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
      </svg>
    </button>
  </div>

  <div class="m3-search-bar__view" data-m3-search-view hidden>
    <div class="m3-search-bar__list" role="listbox" aria-label="Search suggestions">
      <button type="button" class="m3-search-bar__item" role="option" data-m3-search-item data-value="Text Field">
        <span class="m3-search-bar__item-icon" aria-hidden="true">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
          </svg>
        </span>
        <span class="m3-search-bar__item-body">
          <span class="m3-search-bar__item-title">Text Field</span>
          <span class="m3-search-bar__item-subtitle">Filled and outlined inputs</span>
        </span>
      </button>

      <button type="button" class="m3-search-bar__item" role="option" data-m3-search-item data-value="Expressive Slider">
        <span class="m3-search-bar__item-icon" aria-hidden="true">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
          </svg>
        </span>
        <span class="m3-search-bar__item-body">
          <span class="m3-search-bar__item-title">Expressive Slider</span>
          <span class="m3-search-bar__item-subtitle">16px &amp; 44px track with handle gap</span>
        </span>
      </button>

      <button type="button" class="m3-search-bar__item" role="option" data-m3-search-item data-value="Color Tokens">
        <span class="m3-search-bar__item-icon" aria-hidden="true">
          <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"/>
          </svg>
        </span>
        <span class="m3-search-bar__item-body">
          <span class="m3-search-bar__item-title">Color Tokens</span>
          <span class="m3-search-bar__item-subtitle">Baseline light, dark &amp; OKLCH seeds</span>
        </span>
      </button>
    </div>
    <div class="m3-search-bar__empty" data-m3-search-empty hidden>No matching results found.</div>
  </div>
</search>
<!-- Desktop-safe search bar without .m3-search-bar__avatar (only use __avatar in standalone mobile bars with no header account trigger). Add .m3-search-bar--inline (40px) inside .m3-toolbar or .m3-pane. -->
```

## Accessibility

- **Roles:** search landmark
- **Keyboard:** Tab; Shift+Tab; ArrowDown; ArrowUp; Home; End; Enter; Escape
- **ARIA:** Semantic <search> landmark container; aria-controls, role="combobox", and aria-expanded linking input to role="listbox" / role="option" search view; Debounced polite live region announcements for result counts

## Design Tokens Used

`--md-sys-color-surface-container-high`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-shape-corner-full`, `--md-sys-shape-corner-extra-large`, `--md-sys-elevation-level3`, `--md-sys-touch-target`, `--md-sys-motion-easing-default-spatial`
