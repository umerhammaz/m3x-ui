# Table (`table`)

> Material 3 Expressive data table on surface-container-lowest/low with sticky headers, real DOM row sorting via [data-m3-sort], select-all indeterminate checkbox sync, three row densities, and horizontal keyboard-scrollable wrappers.

- **Category:** Data Display
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/table.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/table.min.js`
- **CLI Install:** `npx m3x add table --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Comparing structured records across 3+ columns with sortable headers (`data-m3-sort`), row checkboxes (`data-m3-table-select-row`), numeric alignment, sticky headers (`--sticky-header`), and density modes (`--compact`, `--comfortable`, `--spacious`).
- **Avoid when:** Simple 1–2 field vertical lists (`list`) or mobile-first visual browsing (`card`).
- **Alternatives:** `list`, `card`
- **Pairs well with:** `search-bar`, `chip`, `split-button`, `checkbox`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `main-content`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `account-menu`, `overlay`
- **Sizing:** Full pane/grid width inside .m3-table-container with sticky header and horizontal scroll safety.
- **Anti-Patterns:** Never put table filter search/chips inside <thead>; place them in .m3-toolbar above .m3-table-container.

## CSS Classes

- **Root / Containers:** `.m3-table`, `.m3-table-card`, `.m3-table-container`, `.m3-table-search`, `.m3-table-toolbar`
- **Modifiers:** `.m3-table--comfortable`, `.m3-table--compact`, `.m3-table--spacious`, `.m3-table--sticky-header`, `.m3-table-container--comfortable`, `.m3-table-container--compact`, `.m3-table-container--spacious`, `.m3-table-container--sticky`
- **Elements:** `.m3-table-toolbar__meta`, `.m3-table-toolbar__selection`, `.m3-table-toolbar__title`, `.m3-table__caption`, `.m3-table__caption--sr-only`, `.m3-table__cell--actions`, `.m3-table__cell--checkbox`, `.m3-table__cell--numeric`, `.m3-table__checkbox`, `.m3-table__empty-cell`, `.m3-table__pill`, `.m3-table__sort-btn`, `.m3-table__sort-icon`, `.m3-table__status`
- **State Classes:** `.is-selected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-sort`, `data-m3-table`, `data-m3-table-empty`, `data-m3-table-search`, `data-m3-table-select-all`, `data-m3-table-select-row`, `data-m3-table-selection-count`
- **Other `data-*`:** `data-search`, `data-type`, `data-value`

## JavaScript API & Events

- **Exports:** `createTable(element, options = {})`, `initTable(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'table')`
- **Controller Methods / Props:** `element`, `container`, `sort()`, `filter()`, `getSelectedRows()`, `selectAll()`, `destroy()`
- **Custom Events:** `m3-table:selection-change` (`detail: detail`); `m3-table:sort` (`detail: detail`); `m3-table:filter` (`detail: detail`)

## Minimal Working HTML

```html
<div class="m3-table-container m3-table-container--sticky" tabindex="0" role="region" aria-labelledby="m3-table-caption-main">
  <table class="m3-table m3-table--sticky-header" data-m3-table>
    <caption id="m3-table-caption-main" class="m3-table__caption">
      Design System Components
    </caption>
    <thead>
      <tr>
        <th scope="col" class="m3-table__cell--checkbox">
          <input type="checkbox" class="m3-table__checkbox" data-m3-table-select-all aria-label="Select all rows" />
        </th>
        <th scope="col" data-m3-sort data-type="text" aria-sort="ascending">
          <button type="button" class="m3-table__sort-btn" aria-description="Sortable">
            Component
            <svg class="m3-table__sort-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5l6 6h-4v8h-4v-8H6l6-6z" />
            </svg>
          </button>
        </th>
        <th scope="col" data-m3-sort data-type="text">
          <button type="button" class="m3-table__sort-btn" aria-description="Sortable">
            Category
            <svg class="m3-table__sort-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5l6 6h-4v8h-4v-8H6l6-6z" />
            </svg>
          </button>
        </th>
        <th scope="col" class="m3-table__cell--numeric" data-m3-sort data-type="number">
          <button type="button" class="m3-table__sort-btn" aria-description="Sortable">
            Bundle (KB)
            <svg class="m3-table__sort-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5l6 6h-4v8h-4v-8H6l6-6z" />
            </svg>
          </button>
        </th>
        <th scope="col">Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="m3-table__cell--checkbox">
          <input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Avatar" />
        </td>
        <th scope="row">Avatar</th>
        <td>Data Display</td>
        <td class="m3-table__cell--numeric" data-value="2.1">2.1 KB</td>
        <td>Stable</td>
      </tr>
      <tr>
        <td class="m3-table__cell--checkbox">
          <input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Chip" />
        </td>
        <th scope="row">Chip</th>
        <td>Data Display</td>
        <td class="m3-table__cell--numeric" data-value="4.6">4.6 KB</td>
        <td>Stable</td>
      </tr>
      <tr>
        <td class="m3-table__cell--checkbox">
          <input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Expressive Shapes" />
        </td>
        <th scope="row">Expressive Shapes</th>
        <td>Layout and Structure</td>
        <td class="m3-table__cell--numeric" data-value="6.4">6.4 KB</td>
        <td>Stable</td>
      </tr>
      <tr>
        <td class="m3-table__cell--checkbox">
          <input type="checkbox" class="m3-table__checkbox" data-m3-table-select-row aria-label="Select Ripple" />
        </td>
        <th scope="row">Ripple</th>
        <td>Utilities</td>
        <td class="m3-table__cell--numeric" data-value="2.8">2.8 KB</td>
        <td>Stable</td>
      </tr>
    </tbody>
  </table>
  <div class="m3-table__status" role="status" aria-live="polite"></div>
</div>
```

## Accessibility

- **Roles:** region (on horizontally scrollable wrapper); status (single polite live region for sort announcements)
- **Keyboard:** Tab scrolls .m3-table-container (tabindex="0") and moves across sort buttons and row checkboxes; Enter / Space toggles sorting on column header buttons or toggles row checkboxes
- **ARIA:** scope="col" / scope="row"; aria-sort="ascending" | "descending"; aria-description="Sortable"; data-m3-sort; data-type; data-value
- **Notes:** Sort triggers use real <button type="button"> inside <th scope="col"> and set aria-sort only on the active column. Reorders existing <tr> nodes without innerHTML re-rendering so focus and row selections remain intact.

## Design Tokens Used

`--md-sys-color-surface-container-lowest`, `--md-sys-color-surface-container-low`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-color-primary`, `--md-sys-shape-corner-large`, `--md-sys-typescale-title-small-size`, `--md-sys-typescale-body-medium-size`, `--md-sys-touch-target`, `--md-sys-state-hover-pct`, `--md-sys-motion-fast-effects`, `--md-sys-motion-default-effects`
