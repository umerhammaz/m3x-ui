# Button Group (`button-group`)

> Material 3 Expressive standard and connected button groups with single/multi-select, roving arrow-key navigation, spatial corner-radius press morphing, and selected pill morphing.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/button-group.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/button-group.min.js`
- **CLI Install:** `npx m3x add button-group --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** 2–5 closely related actions or segmented single/multi-choice controls (`--connected`, `data-selection="single"|"multi"`), e.g., view switchers, alignment controls, or filter scopes.
- **Avoid when:** Switching top-level page tabs with tabpanels (`tabs`), choosing from 6+ options (`select`), or displaying removable filter tags (`chip`).
- **Alternatives:** `tabs`, `chip`, `radio`, `floating-toolbar`
- **Pairs well with:** `card`, `table`, `list`, `app-bar`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `content-toolbar`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 2–5 compact segments; matches button height (32–48px) within toolbars or cards.
- **Max Per Region:** `content-toolbar`: max 2, `page-header`: max 1
- **Anti-Patterns:** Never place segmented button groups inside .m3-app-bar. Never use button-group as top-level app navigation.

## CSS Classes

- **Root / Containers:** `.m3-button-group`
- **Modifiers:** `.m3-button-group--connected`, `.m3-button-group--filled`, `.m3-button-group--full`, `.m3-button-group--glass`, `.m3-button-group--lg`, `.m3-button-group--md`, `.m3-button-group--outlined`, `.m3-button-group--wrap`, `.m3-button-group--xl`, `.m3-button-group--xs`
- **Elements:** `.m3-button-group__item`
- **State Classes:** `.is-selected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None
- **Other `data-*`:** `data-allow-deselect`, `data-orientation`, `data-selection`, `data-value`

## JavaScript API & Events

- **Exports:** `createButtonGroup(el, opts = {})`, `initButtonGroup(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'button-group')`
- **Controller Methods / Props:** `el`, `selectionMode`, `getItems()`, `getSelectedItems()`, `getValues()`, `selectItem()`, `refresh()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: detail`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Button Group -->
<div class="m3-stack" style="align-items: flex-start; --m3-gap: var(--md-sys-spacing-5);">
  <!-- Standard Single-Select Button Group -->
  <div class="m3-button-group" role="radiogroup" aria-label="View density" data-selection="single">
    <button type="button" class="m3-button-group__item" role="radio" aria-checked="true" data-value="day">Day</button>
    <button type="button" class="m3-button-group__item" role="radio" aria-checked="false" data-value="week">Week</button>
    <button type="button" class="m3-button-group__item" role="radio" aria-checked="false" data-value="month">Month</button>
  </div>

  <!-- Connected Multi-Select Button Group -->
  <div class="m3-button-group m3-button-group--connected" role="group" aria-label="Text formatting" data-selection="multi">
    <button type="button" class="m3-button-group__item" aria-pressed="true" aria-label="Bold" data-value="bold">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42ZM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3Zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5Z"/>
      </svg>
      <span>Bold</span>
    </button>
    <button type="button" class="m3-button-group__item" aria-pressed="false" aria-label="Italic" data-value="italic">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4h-8Z"/>
      </svg>
      <span>Italic</span>
    </button>
    <button type="button" class="m3-button-group__item" aria-pressed="false" aria-label="Underline" data-value="underline">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6Zm-7 2v2h14v-2H5Z"/>
      </svg>
      <span>Underline</span>
    </button>
  </div>
</div>
```

## Accessibility

- **Roles:** radiogroup (single-select) or group (multi-select / actions)
- **Keyboard:** ArrowLeft / ArrowRight (or ArrowUp / ArrowDown in vertical): Moves focus across items (and selects in radiogroup); Home / End: Jumps to first or last enabled item; Enter / Space: Activates or toggles focused button with press feedback
- **ARIA:** aria-label or aria-labelledby on the group container; role="radio" + aria-checked for single-select radiogroups; aria-pressed="true|false" for multi-select toggle items; Roving tabindex (0 on active item, -1 on siblings)
- **Notes:** Automatically adapts arrow direction in RTL contexts via createRovingTabindex() and maintains 48px touch targets on XS/SM sizes.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container`, `--md-sys-color-surface-container-highest`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-extra-large`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`, `--md-sys-touch-target`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
