# Checkbox (`checkbox`)

> Material 3 Expressive native checkbox with 48px touch target, 18px rounded box, animated SVG stroke checkmark and indeterminate dash, parent/child group synchronization, and error/disabled states.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/checkbox.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/checkbox.min.js`
- **CLI Install:** `npx m3x add checkbox --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Selecting 0, 1, or multiple independent items inside a form, accepting terms, or hierarchical select-all with indeterminate state (`data-m3-checkbox-group`, `data-m3-select-all`).
- **Avoid when:** Immediate on/off preference toggles without a Save step (`switch`) or mutually exclusive choices (`radio`).
- **Alternatives:** `switch`, `radio`, `chip`
- **Pairs well with:** `button`, `list`, `table`, `card`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`, `content-toolbar`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`
- **Sizing:** 18px box inside 40–48px touch wrapper.
- **Anti-Patterns:** Never use checkbox for instant Settings toggles without Save (use switch).

## CSS Classes

- **Root / Containers:** `.m3-checkbox`, `.m3-checkbox-group`
- **Modifiers:** `.m3-checkbox--disabled`, `.m3-checkbox--error`
- **Elements:** `.m3-checkbox-group__children`, `.m3-checkbox__box`, `.m3-checkbox__checkmark`, `.m3-checkbox__control`, `.m3-checkbox__icon`, `.m3-checkbox__indeterminate`, `.m3-checkbox__input`, `.m3-checkbox__label`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-checkbox`, `data-m3-checkbox-group`, `data-m3-controls`, `data-m3-select-all`
- **Other `data-*`:** `data-indeterminate`

## JavaScript API & Events

- **Exports:** `createCheckbox(rootEl, opts = {})`, `initCheckbox(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'checkbox')`
- **Controller Methods / Props:** `element`, `input`, `get checked`, `set checked`, `get indeterminate`, `set indeterminate`, `setChecked()`, `setIndeterminate()`, `toggle()`, `setError()`, `setDisabled()`, `refresh()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<fieldset class="m3-checkbox-group" data-m3-checkbox-group>
  <legend>Notification channels</legend>

  <div class="m3-checkbox" data-m3-checkbox data-m3-select-all data-indeterminate="true">
    <span class="m3-checkbox__control">
      <input class="m3-checkbox__input" type="checkbox" id="cb-select-all">
      <span class="m3-checkbox__box" aria-hidden="true">
        <svg class="m3-checkbox__icon" viewBox="0 0 18 18" aria-hidden="true">
          <path class="m3-checkbox__checkmark" d="M3.75 9.25L7.25 12.75L14.25 5.75"/>
          <path class="m3-checkbox__indeterminate" d="M4.5 9H13.5"/>
        </svg>
      </span>
    </span>
    <label class="m3-checkbox__label" for="cb-select-all">All updates</label>
  </div>

  <div class="m3-checkbox-group__children">
    <div class="m3-checkbox" data-m3-checkbox>
      <span class="m3-checkbox__control">
        <input class="m3-checkbox__input" type="checkbox" id="cb-email" name="channels" value="email" checked>
        <span class="m3-checkbox__box" aria-hidden="true">
          <svg class="m3-checkbox__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path class="m3-checkbox__checkmark" d="M3.75 9.25L7.25 12.75L14.25 5.75"/>
            <path class="m3-checkbox__indeterminate" d="M4.5 9H13.5"/>
          </svg>
        </span>
      </span>
      <label class="m3-checkbox__label" for="cb-email">Email alerts</label>
    </div>

    <div class="m3-checkbox" data-m3-checkbox>
      <span class="m3-checkbox__control">
        <input class="m3-checkbox__input" type="checkbox" id="cb-push" name="channels" value="push">
        <span class="m3-checkbox__box" aria-hidden="true">
          <svg class="m3-checkbox__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path class="m3-checkbox__checkmark" d="M3.75 9.25L7.25 12.75L14.25 5.75"/>
            <path class="m3-checkbox__indeterminate" d="M4.5 9H13.5"/>
          </svg>
        </span>
      </span>
      <label class="m3-checkbox__label" for="cb-push">Push notifications</label>
    </div>
  </div>
</fieldset>
```

## Accessibility

- **Roles:** checkbox
- **Keyboard:** Tab; Shift+Tab; Space
- **ARIA:** Native <input type="checkbox"> with explicit <label for>; aria-checked="mixed" synchronized when indeterminate; aria-invalid synchronized with :user-invalid

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-error`, `--md-sys-color-on-error`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-state-hover-opacity`, `--md-sys-state-focus-opacity`, `--md-sys-state-pressed-opacity`, `--md-sys-touch-target`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-easing-default-effects`
