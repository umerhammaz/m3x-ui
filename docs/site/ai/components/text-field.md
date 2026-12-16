# Text Field (`text-field`)

> Material 3 Expressive filled and outlined text inputs and textareas with floating labels, notched transparent borders, leading/trailing icons, prefix/suffix, live character counter, clear action, and non-intrusive :user-invalid validation sync.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/text-field.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/text-field.min.js`
- **CLI Install:** `npx m3x add text-field --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Standard text entry (`filled` default or `--outlined`), multi-line prose (`--textarea`), prefixed/suffixed inputs, clearable fields (`data-m3-clear`), character counters, and inline validation.
- **Avoid when:** Global search with live suggestion view (`search-bar`) or choosing from a fixed closed list (`select` / `radio`).
- **Alternatives:** `search-bar`, `select`, `slider`
- **Pairs well with:** `button`, `select`, `checkbox`, `dialog`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 56px single-line height (48px compact); fluid width within form container.
- **Anti-Patterns:** Never use text-field as app bar search (use search-bar). Never omit placeholder=" " or place <label> before <input>.

## CSS Classes

- **Root / Containers:** `.m3-text-field`
- **Modifiers:** `.m3-text-field--disabled`, `.m3-text-field--error`, `.m3-text-field--outlined`, `.m3-text-field--textarea`
- **Elements:** `.m3-text-field__clear`, `.m3-text-field__container`, `.m3-text-field__counter`, `.m3-text-field__error-text`, `.m3-text-field__field`, `.m3-text-field__icon--error`, `.m3-text-field__input`, `.m3-text-field__label`, `.m3-text-field__leading`, `.m3-text-field__outline`, `.m3-text-field__outline-leading`, `.m3-text-field__outline-notch`, `.m3-text-field__outline-spacer`, `.m3-text-field__outline-trailing`, `.m3-text-field__prefix`, `.m3-text-field__suffix`, `.m3-text-field__supporting`, `.m3-text-field__supporting-text`, `.m3-text-field__trailing`, `.m3-text-field__trailing--error`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-clear`, `data-m3-count`, `data-m3-text-field`
- **Other `data-*`:** `data-disabled`, `data-maxlength`, `data-readonly`

## JavaScript API & Events

- **Exports:** `createTextField(rootEl, opts = {})`, `initTextField(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'text-field')`
- **Controller Methods / Props:** `element`, `input`, `get value`, `set value`, `clear()`, `setError()`, `setDisabled()`, `setLabel()`, `refresh()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<!-- Filled Text Field with Clear Button & Character Counter -->
<div class="m3-text-field m3-text-field--filled" data-m3-text-field>
  <div class="m3-text-field__container">
    <span class="m3-text-field__leading" aria-hidden="true">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
      </svg>
    </span>
    <div class="m3-text-field__field">
      <input
        class="m3-text-field__input"
        id="tf-display-name"
        name="displayName"
        type="text"
        maxlength="40"
        placeholder=" "
        autocomplete="name"
        aria-describedby="tf-display-name-support"
      >
      <label class="m3-text-field__label" for="tf-display-name">Display name</label>
    </div>
    <button
      class="m3-text-field__trailing m3-text-field__clear"
      type="button"
      data-m3-clear
      aria-label="Clear display name"
      hidden
    >
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
      </svg>
    </button>
  </div>
  <div class="m3-text-field__supporting">
    <span id="tf-display-name-support" class="m3-text-field__supporting-text">Visible to collaborators</span>
    <span class="m3-text-field__counter" aria-live="off">0 / 40</span>
  </div>
</div>

<!-- Outlined Text Field with Prefix, Suffix & Error Feedback -->
<div class="m3-text-field m3-text-field--outlined" data-m3-text-field>
  <div class="m3-text-field__container">
    <div class="m3-text-field__field">
      <span class="m3-text-field__prefix" aria-hidden="true">$</span>
      <input
        class="m3-text-field__input"
        id="tf-budget"
        name="budget"
        type="text"
        inputmode="decimal"
        pattern="\d+(\.\d{1,2})?"
        placeholder=" "
        required
        aria-describedby="tf-budget-support"
      >
      <label class="m3-text-field__label" for="tf-budget">Monthly budget</label>
      <span class="m3-text-field__suffix" aria-hidden="true">USD</span>
    </div>
  </div>
  <div class="m3-text-field__supporting">
    <span id="tf-budget-support" class="m3-text-field__supporting-text">Enter an amount in USD</span>
    <span class="m3-text-field__error-text" role="alert">Please enter a valid dollar amount.</span>
  </div>
</div>
```

## Accessibility

- **Roles:** textbox
- **Keyboard:** Tab; Shift+Tab
- **ARIA:** Explicit <label for> association; aria-describedby linking supporting and error messages; aria-invalid synchronized with :user-invalid after user interaction

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-error`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-surface-container-highest`, `--md-sys-color-outline`, `--md-sys-shape-corner-extra-small`, `--md-sys-typescale-body-large-size`, `--md-sys-typescale-body-small-size`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-touch-target`
