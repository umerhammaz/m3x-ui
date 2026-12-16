# Switch (`switch`)

> Material 3 Expressive toggle switch backed by native <input type="checkbox" role="switch"> with authentic 16px->24px->28px handle morphing, spring thumb glide, state-layer halo, and optional check/close icons.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/switch.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/switch.min.js`
- **CLI Install:** `npx m3x add switch --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Binary preference or feature toggles (Dark Mode, Wi-Fi, Auto-sync, Notifications) whose effect is immediate.
- **Avoid when:** Multi-item selection lists or terms-of-service checkboxes inside a submitted form (`checkbox`).
- **Alternatives:** `checkbox`, `button`, `icon-button`
- **Pairs well with:** `list`, `card`, `sheet`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`, `account-menu`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`
- **Sizing:** 52x32px track inside 48px touch wrapper.
- **Anti-Patterns:** Never use switch for multi-item form selection or consent checkboxes (use checkbox). Never crowd switches directly into .m3-app-bar__trailing.

## CSS Classes

- **Root / Containers:** `.m3-switch`
- **Modifiers:** `.m3-switch--disabled`
- **Elements:** `.m3-switch__control`, `.m3-switch__halo`, `.m3-switch__icon`, `.m3-switch__icon--off`, `.m3-switch__icon--on`, `.m3-switch__input`, `.m3-switch__label`, `.m3-switch__thumb`, `.m3-switch__thumb-anchor`, `.m3-switch__track`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-switch`

## JavaScript API & Events

- **Exports:** `createSwitch(rootEl, opts = {})`, `initSwitch(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'switch')`
- **Controller Methods / Props:** `element`, `input`, `get checked`, `set checked`, `toggle()`, `setChecked()`, `setDisabled()`, `refresh()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: { checked, target: rootEl, input }`)

## Minimal Working HTML

```html
<div class="m3-switch" data-m3-switch>
  <span class="m3-switch__control">
    <input class="m3-switch__input" type="checkbox" role="switch" id="sw-wifi" name="wifi" checked aria-checked="true">
    <span class="m3-switch__track" aria-hidden="true">
      <span class="m3-switch__thumb-anchor">
        <span class="m3-switch__halo"></span>
        <span class="m3-switch__thumb">
          <svg class="m3-icon m3-switch__icon m3-switch__icon--on" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
          </svg>
          <svg class="m3-icon m3-switch__icon m3-switch__icon--off" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
          </svg>
        </span>
      </span>
    </span>
  </span>
  <label class="m3-switch__label" for="sw-wifi">Wi-Fi auto-connect</label>
</div>
```

## Accessibility

- **Roles:** switch
- **Keyboard:** Tab; Shift+Tab; Space
- **ARIA:** role="switch" with synchronized aria-checked="true|false"; Explicit <label for> association and 48px touch target

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-surface-container-highest`, `--md-sys-color-outline`, `--md-sys-color-on-surface-variant`, `--md-sys-shape-corner-full`, `--md-sys-touch-target`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`
