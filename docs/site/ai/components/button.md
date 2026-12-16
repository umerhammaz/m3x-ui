# Button (`button`)

> Material 3 Expressive action button with 5 emphasis variants, 5 height tiers (XS–XL), round/square resting geometry, pressed corner morphing, and stateful toggle shape swapping.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/button.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/button.min.js`
- **CLI Install:** `npx m3x add button --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Labeled actions, form submit/cancel buttons, CTAs, or binary toggle buttons (`data-m3-toggle`) across 5 emphasis styles (`filled`, `tonal`, `elevated`, `outlined`, `text`) and 5 Expressive sizes (`xs`–`xl`).
- **Avoid when:** Icon-only toolbar controls (`icon-button`), single floating screen creation CTA (`fab`), or primary action paired with dropdown variants (`split-button`).
- **Alternatives:** `icon-button`, `fab`, `split-button`, `button-group`
- **Pairs well with:** `dialog`, `card`, `text-field`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `content-toolbar`, `main-content`, `overlay`, `nav-footer`, `app-bar-trailing`
- **Forbidden Regions:** `app-bar-search`, `account-menu`
- **Sizing:** 40px default (--sm); 32px --xs, 48px --md, 56px --lg, 72px --xl with 48px touch expansion.
- **Max Per Region:** `app-bar-trailing`: max 1, `page-header`: max 2
- **Anti-Patterns:** Never stack 3+ full buttons in .m3-app-bar__trailing; move route actions to .m3-page-header__actions.

## CSS Classes

- **Root / Containers:** `.m3-button`
- **Modifiers:** `.m3-button--elevated`, `.m3-button--filled`, `.m3-button--lg`, `.m3-button--md`, `.m3-button--outlined`, `.m3-button--round`, `.m3-button--square`, `.m3-button--text`, `.m3-button--tonal`, `.m3-button--xl`, `.m3-button--xs`
- **Elements:** `.m3-button__label`, `.m3-button__spinner`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-press-feedback`, `data-m3-toggle`
- **Other `data-*`:** `data-loading`

## JavaScript API & Events

- **Exports:** `createButton(el, opts = {})`, `initButton(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'button')`
- **Controller Methods / Props:** `el`, `get isToggle`, `isPressed()`, `setPressed()`, `isLoading()`, `setLoading()`, `triggerPressFeedback()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: { pressed, target: el }`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Button -->
<div class="m3-row m3-row--relaxed">
  <button type="button" class="m3-button m3-button--filled">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"/>
    </svg>
    <span class="m3-button__label">Filled</span>
  </button>

  <button type="button" class="m3-button m3-button--tonal">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"/>
    </svg>
    <span class="m3-button__label">Tonal</span>
  </button>

  <button type="button" class="m3-button m3-button--elevated">
    <span class="m3-button__label">Elevated</span>
  </button>

  <button type="button" class="m3-button m3-button--outlined">
    <span class="m3-button__label">Outlined</span>
  </button>

  <button type="button" class="m3-button m3-button--text">
    <span class="m3-button__label">Text</span>
  </button>

  <button type="button" class="m3-button m3-button--filled" aria-pressed="false" data-m3-toggle>
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 17.27 6.18 3.73-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
    </svg>
    <span class="m3-button__label">Toggle</span>
  </button>
</div>
```

## Accessibility

- **Roles:** button
- **Keyboard:** Enter / Space: Activates button or toggles aria-pressed; Tab: Standard focus navigation with 3px focus-visible outline
- **ARIA:** type="button" on non-submit actions; aria-pressed="true|false" for toggle buttons; aria-disabled="true" or native disabled; aria-busy="true" during loading state
- **Notes:** Maintains a minimum 48px vertical touch target via pseudo-element hit box on XS (32px) and SM (40px) buttons.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-secondary`, `--md-sys-color-on-secondary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container-low`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-color-inverse-surface`, `--md-sys-color-inverse-on-surface`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-extra-large`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`, `--md-sys-elevation-level0`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-state-hover-opacity`, `--md-sys-state-focus-opacity`, `--md-sys-state-pressed-opacity`, `--md-sys-state-disabled-container-opacity`, `--md-sys-state-disabled-content-opacity`, `--md-sys-touch-target`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
