# Icon Button (`icon-button`)

> Material 3 Expressive icon-only action button with 4 variants, 5 height tiers (XS–XL), narrow/default/wide widths, and toggle Round <-> Square corner morphing.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/icon-button.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/icon-button.min.js`
- **CLI Install:** `npx m3x add icon-button --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Compact icon-only actions in app bars, cards, list trailing slots, or binary icon toggles (favorite, bookmark, mute) with `data-m3-toggle`. Always supply `aria-label`.
- **Avoid when:** The action meaning is ambiguous without text (`button`) or it is the screen-level primary creation CTA (`fab`).
- **Alternatives:** `button`, `fab`, `floating-toolbar`
- **Pairs well with:** `app-bar`, `tooltip`, `badge`, `menu`

## Placement & Sizing

- **Allowed Regions:** `app-bar-leading`, `app-bar-trailing`, `page-header`, `content-toolbar`, `main-content`, `overlay`, `nav-footer`
- **Forbidden Regions:** `app-bar-search`, `account-menu`
- **Sizing:** 40px visual container inside immutable 48x48px touch target (standard/narrow/wide).
- **Max Per Region:** `app-bar-leading`: max 2, `app-bar-trailing`: max 3
- **Anti-Patterns:** Never omit aria-label on icon-only controls. Never pack 4+ icon buttons into .m3-app-bar__trailing.

## CSS Classes

- **Root / Containers:** `.m3-icon-button`
- **Modifiers:** `.m3-icon-button--default`, `.m3-icon-button--filled`, `.m3-icon-button--lg`, `.m3-icon-button--md`, `.m3-icon-button--narrow`, `.m3-icon-button--outlined`, `.m3-icon-button--round`, `.m3-icon-button--sm`, `.m3-icon-button--square`, `.m3-icon-button--standard`, `.m3-icon-button--tonal`, `.m3-icon-button--wide`, `.m3-icon-button--xl`, `.m3-icon-button--xs`
- **Elements:** `.m3-icon-button__icon--selected`, `.m3-icon-button__icon--unselected`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-press-feedback`, `data-m3-toggle`

## JavaScript API & Events

- **Exports:** `createIconButton(el, opts = {})`, `initIconButton(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'icon-button')`
- **Controller Methods / Props:** `el`, `get isToggle`, `isPressed()`, `setPressed()`, `destroy()`
- **Custom Events:** `m3:change` (`detail: { pressed, target: el }`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Icon Button -->
<div class="m3-row m3-row--relaxed">
  <button type="button" class="m3-icon-button m3-icon-button--standard" aria-label="Settings">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.49.49 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.31.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"/>
    </svg>
  </button>

  <button type="button" class="m3-icon-button m3-icon-button--filled" aria-label="Favorite" aria-pressed="false" data-m3-toggle>
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"/>
    </svg>
  </button>

  <button type="button" class="m3-icon-button m3-icon-button--tonal m3-icon-button--wide" aria-label="Add bookmark" aria-pressed="false" data-m3-toggle>
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2Z"/>
    </svg>
  </button>

  <button type="button" class="m3-icon-button m3-icon-button--outlined m3-icon-button--narrow" aria-label="More options">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2Zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2Z"/>
    </svg>
  </button>
</div>
```

## Accessibility

- **Roles:** button
- **Keyboard:** Enter / Space: Activates or toggles selection state; Tab: Moves focus with visible 3px focus ring
- **ARIA:** aria-label required on icon-only controls; aria-pressed="true|false" for toggle icon buttons; aria-disabled="true" or native disabled
- **Notes:** Enforces at least a 48x48px accessible hit box on XS and SM sizes without inflating visual geometry.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-secondary`, `--md-sys-color-on-secondary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container-highest`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-color-inverse-surface`, `--md-sys-color-inverse-on-surface`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-extra-large`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`, `--md-sys-state-hover-opacity`, `--md-sys-state-focus-opacity`, `--md-sys-state-pressed-opacity`, `--md-sys-touch-target`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
