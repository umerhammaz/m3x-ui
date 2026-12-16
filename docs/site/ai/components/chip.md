# Chip (`chip`)

> Material 3 Expressive assist, filter, dismissible input, and suggestion chips in flat and elevated styles, featuring tonal selection fills, stroke-animated checkmarks, and spring-driven corner radius morphing.

- **Category:** Data Display
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/chip.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/chip.min.js`
- **CLI Install:** `npx m3x add chip --registry https://m3x.umer.ai/registry`
- **Component Dependencies:** `ripple`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Compact interactive pills: `--filter` (toggleable search/table filters), `--input` (removable tags/recipients with `data-m3-chip-remove`), `--assist` (smart contextual actions), `--suggestion` (quick replies).
- **Avoid when:** Primary page CTAs (`button`), static status counts (`badge`), or connected toolbar segments (`button-group`).
- **Alternatives:** `badge`, `button-group`, `button`, `select`
- **Pairs well with:** `search-bar`, `table`, `list`, `ripple`

## Placement & Sizing

- **Allowed Regions:** `content-toolbar`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 32px visual pill inside 48px touch wrapper; horizontal wrapping .m3-chip-group.
- **Anti-Patterns:** Never put filter chips inside .m3-app-bar__trailing (place them in .m3-toolbar).

## CSS Classes

- **Root / Containers:** `.m3-chip`, `.m3-chip-group`, `.m3-state-layer`
- **Modifiers:** `.m3-chip--assist`, `.m3-chip--elevated`, `.m3-chip--filter`, `.m3-chip--has-leading`, `.m3-chip--input`, `.m3-chip--selected`, `.m3-chip--suggestion`
- **Elements:** `.m3-chip__avatar`, `.m3-chip__check`, `.m3-chip__checkmark`, `.m3-chip__icon`, `.m3-chip__label`, `.m3-chip__remove`
- **State Classes:** `.is-removing`, `.is-selected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-chip`, `data-m3-chip-remove`, `data-m3-ripple`, `data-m3-stroke`
- **Other `data-*`:** `data-value`

## JavaScript API & Events

- **Exports:** `createChip(element, options = {})`, `initChip(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'chip')`
- **Controller Methods / Props:** `element`, `isSelected()`, `setSelected()`, `toggle()`, `remove()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: detail`); `m3-chip:change` (`detail: detail`)

## Minimal Working HTML

```html
<div class="m3-chip-group" role="group" aria-label="Material 3 Expressive chip variants">
  <!-- Assist Chip -->
  <button type="button" class="m3-chip m3-chip--assist m3-state-layer" data-m3-ripple>
    <span class="m3-chip__icon" aria-hidden="true">
      <svg class="m3-icon" viewBox="0 0 24 24">
        <path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 16H5V9h14v11Z" />
      </svg>
    </span>
    <span class="m3-chip__label">Add to calendar</span>
  </button>

  <!-- Filter Chip (Unselected & Selected morphing pill) -->
  <button type="button" class="m3-chip m3-chip--filter m3-state-layer" data-m3-chip="filter" data-m3-ripple aria-pressed="false">
    <span class="m3-chip__check" aria-hidden="true">
      <svg class="m3-icon" viewBox="0 0 24 24" data-m3-stroke="true"><path d="M5 12.5 9.5 17 19 7" /></svg>
    </span>
    <span class="m3-chip__label">Expressive Motion</span>
  </button>

  <button type="button" class="m3-chip m3-chip--filter is-selected m3-state-layer" data-m3-chip="filter" data-m3-ripple aria-pressed="true">
    <span class="m3-chip__check" aria-hidden="true">
      <svg class="m3-icon" viewBox="0 0 24 24" data-m3-stroke="true"><path d="M5 12.5 9.5 17 19 7" /></svg>
    </span>
    <span class="m3-chip__label">In Stock</span>
  </button>

  <!-- Input Chip (Dismissible) -->
  <div class="m3-chip m3-chip--input" data-m3-chip="input">
    <span class="m3-chip__avatar" aria-hidden="true">M3</span>
    <span class="m3-chip__label">Design Tokens</span>
    <button type="button" class="m3-chip__remove" data-m3-chip-remove aria-label="Remove Design Tokens">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.41L10.59 13.41 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3l6.3 6.29 6.29-6.3 1.42 1.42Z" />
      </svg>
    </button>
  </div>

  <!-- Elevated Suggestion Chip -->
  <button type="button" class="m3-chip m3-chip--suggestion m3-chip--elevated m3-state-layer" data-m3-ripple>
    <span class="m3-chip__label">Try Berry Scheme</span>
  </button>
</div>
```

## Accessibility

- **Roles:** button (assist, filter, suggestion); group (chip group wrapper)
- **Keyboard:** Enter / Space toggles filter chips or activates assist/suggestion chips; Tab reaches dismiss button on input chips; Delete/Backspace removes when focused
- **ARIA:** aria-pressed; aria-label (on dismiss button); data-m3-chip; data-m3-chip-remove
- **Notes:** Input chips avoid nested interactive <button> inside <button> by placing the dismiss button as a sibling inside .m3-chip--input. On dismissal, focus automatically transfers to an adjacent sibling chip and announces removal politely.

## Design Tokens Used

`--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container-low`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline`, `--md-sys-color-outline-variant`, `--md-sys-color-primary`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-spatial`
