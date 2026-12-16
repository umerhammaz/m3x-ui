# Select (`select`)

> Material 3 Expressive filled and outlined select menu with floating notched label, viewport-aware floating listbox popup, roving-tabindex keyboard navigation, typeahead, checkmark indicators, and hidden input form synchronization.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/select.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/select.min.js`
- **CLI Install:** `npx m3x add select --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Choosing 1 option from 5+ choices in a form (`filled` default or `--outlined`), backed by a hidden `<input>` for native `<form>` submission and accessible combobox/listbox keyboard navigation.
- **Avoid when:** Only 2–4 always-visible options (`radio` / `button-group`), multi-select filters (`chip`), or executing commands (`menu`).
- **Alternatives:** `radio`, `menu`, `chip`, `button-group`
- **Pairs well with:** `text-field`, `button`, `dialog`, `card`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`, `content-toolbar`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 56px combobox trigger (or compact inside toolbar); anchored listbox <=280px height.
- **Max Per Region:** `content-toolbar`: max 2
- **Anti-Patterns:** Never use menu for form field selection, and never use select for executable commands (use menu).

## CSS Classes

- **Root / Containers:** `.m3-select`
- **Modifiers:** `.m3-select--disabled`, `.m3-select--error`, `.m3-select--outlined`
- **Elements:** `.m3-select__arrow`, `.m3-select__check`, `.m3-select__control`, `.m3-select__error-text`, `.m3-select__field`, `.m3-select__label`, `.m3-select__leading`, `.m3-select__listbox`, `.m3-select__option`, `.m3-select__option-text`, `.m3-select__outline`, `.m3-select__outline-leading`, `.m3-select__outline-notch`, `.m3-select__outline-spacer`, `.m3-select__outline-trailing`, `.m3-select__supporting`, `.m3-select__supporting-text`, `.m3-select__trigger`, `.m3-select__value`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-select`
- **Other `data-*`:** `data-disabled`, `data-name`, `data-open`, `data-placement`, `data-required`, `data-value`

## JavaScript API & Events

- **Exports:** `createSelect(rootEl, opts = {})`, `initSelect(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'select')`
- **Controller Methods / Props:** `element`, `trigger`, `listbox`, `get value`, `set value`, `open()`, `close()`, `refresh()`, `setLabel()`, `setError()`, `setDisabled()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: { value: nextVal, label: nextLabel, option }`)

## Minimal Working HTML

```html
<div class="m3-select m3-select--outlined" data-m3-select>
  <input type="hidden" name="country" value="us">
  <div class="m3-select__control">
    <button
      class="m3-select__trigger"
      type="button"
      id="sel-country"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded="false"
      aria-controls="sel-country-listbox"
      aria-labelledby="sel-country-label sel-country-value"
    >
      <span class="m3-select__leading" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
        </svg>
      </span>
      <span class="m3-select__field">
        <span id="sel-country-value" class="m3-select__value">United States</span>
        <span id="sel-country-label" class="m3-select__label">Country / Region</span>
      </span>
      <span class="m3-select__arrow" aria-hidden="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10l5 5 5-5z"/>
        </svg>
      </span>
    </button>
  </div>

  <ul id="sel-country-listbox" class="m3-select__listbox" role="listbox" aria-labelledby="sel-country-label" hidden>
    <li class="m3-select__option" role="option" data-value="us" aria-selected="true">
      <span class="m3-select__option-text">United States</span>
    </li>
    <li class="m3-select__option" role="option" data-value="ca" aria-selected="false">
      <span class="m3-select__option-text">Canada</span>
    </li>
    <li class="m3-select__option" role="option" data-value="uk" aria-selected="false">
      <span class="m3-select__option-text">United Kingdom</span>
    </li>
    <li class="m3-select__option" role="option" data-value="de" aria-selected="false">
      <span class="m3-select__option-text">Germany</span>
    </li>
    <li class="m3-select__option" role="option" data-value="jp" aria-selected="false">
      <span class="m3-select__option-text">Japan</span>
    </li>
  </ul>

  <div class="m3-select__supporting">
    <span class="m3-select__supporting-text">Used for tax and currency defaults</span>
  </div>
</div>
```

## Accessibility

- **Roles:** combobox / listbox / option
- **Keyboard:** Tab; Shift+Tab; Enter; Space; ArrowDown; ArrowUp; Home; End; Escape; Typeahead characters
- **ARIA:** Trigger role="combobox" with aria-haspopup="listbox", aria-expanded, and aria-controls; Options role="option" with aria-selected and roving tabindex; Hidden <input> synced for native HTML form submission and reset

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container`, `--md-sys-color-surface-container-highest`, `--md-sys-color-outline`, `--md-sys-color-error`, `--md-sys-elevation-level2`, `--md-sys-shape-corner-extra-small`, `--md-sys-touch-target`, `--md-sys-motion-easing-fast-spatial`
