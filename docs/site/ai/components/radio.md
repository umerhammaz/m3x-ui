# Radio (`radio`)

> Material 3 Expressive native radio button and fieldset group with 48px touch targets, 20px outer ring, expressive spring-scaled inner dot, and error/disabled states.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/radio.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/radio.min.js`
- **CLI Install:** `npx m3x add radio --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Choosing exactly 1 option from 2–5 short choices where comparing all options side-by-side matters (`m3-radio-group`, optional `--horizontal`).
- **Avoid when:** More than 5 options (`select`), multiple selections (`checkbox`), or compact segmented toolbar switches (`button-group`).
- **Alternatives:** `select`, `button-group`, `checkbox`, `chip`
- **Pairs well with:** `card`, `button`, `dialog`, `text-field`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 20px circle inside 48px touch target; 2–5 options per radiogroup.
- **Anti-Patterns:** Never use radio for 6+ options (use select) or toolbar view toggles (use button-group).

## CSS Classes

- **Root / Containers:** `.m3-radio`, `.m3-radio-group`
- **Modifiers:** `.m3-radio--disabled`, `.m3-radio--error`, `.m3-radio-group--error`, `.m3-radio-group--horizontal`
- **Elements:** `.m3-radio__circle`, `.m3-radio__control`, `.m3-radio__dot`, `.m3-radio__input`, `.m3-radio__label`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-radio`, `data-m3-radio-group`

## JavaScript API & Events

- **Exports:** `createRadio(rootEl, opts = {})`, `initRadio(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'radio')`
- **Controller Methods / Props:** `element`, `get inputs`, `get value`, `set value`, `setError()`, `refresh()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<fieldset class="m3-radio-group" data-m3-radio-group>
  <legend>Delivery speed</legend>

  <div class="m3-radio">
    <span class="m3-radio__control">
      <input class="m3-radio__input" type="radio" id="rd-standard" name="delivery" value="standard" checked>
      <span class="m3-radio__circle" aria-hidden="true">
        <span class="m3-radio__dot"></span>
      </span>
    </span>
    <label class="m3-radio__label" for="rd-standard">Standard (3–5 business days)</label>
  </div>

  <div class="m3-radio">
    <span class="m3-radio__control">
      <input class="m3-radio__input" type="radio" id="rd-express" name="delivery" value="express">
      <span class="m3-radio__circle" aria-hidden="true">
        <span class="m3-radio__dot"></span>
      </span>
    </span>
    <label class="m3-radio__label" for="rd-express">Express (1–2 business days)</label>
  </div>

  <div class="m3-radio m3-radio--disabled">
    <span class="m3-radio__control">
      <input class="m3-radio__input" type="radio" id="rd-drone" name="delivery" value="drone" disabled>
      <span class="m3-radio__circle" aria-hidden="true">
        <span class="m3-radio__dot"></span>
      </span>
    </span>
    <label class="m3-radio__label" for="rd-drone">Same-day courier (unavailable)</label>
  </div>
</fieldset>
```

## Accessibility

- **Roles:** radio / radiogroup
- **Keyboard:** Tab; Shift+Tab; ArrowUp; ArrowDown; ArrowLeft; ArrowRight; Space
- **ARIA:** Semantic <fieldset> + <legend> grouping; Native <input type="radio"> with explicit <label for>; aria-invalid synchronized on validation failure

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-error`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-shape-corner-full`, `--md-sys-touch-target`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`
