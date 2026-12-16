# Split Button (`split-button`)

> Material 3 Expressive split button pairing a primary action with a connected morphing dropdown trigger and accessible floating menu across XS–XL sizes.

- **Category:** Actions
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/split-button.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/split-button.min.js`
- **CLI Install:** `npx m3x add split-button --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** One clear default action plus related alternatives (e.g., "Publish" + "Save Draft / Schedule / Export") so users click once for the 90% case.
- **Avoid when:** All options have equal weight (`button` + `menu`) or the control picks a form field value (`select`).
- **Alternatives:** `menu`, `button`, `button-group`, `select`
- **Pairs well with:** `app-bar`, `card`, `snackbar`, `table`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `content-toolbar`, `main-content`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 40–48px pill action + attached chevron menu trigger.
- **Max Per Region:** `page-header`: max 1, `content-toolbar`: max 1
- **Anti-Patterns:** Never use split-button for form field values (use select). Prefer placing primary page split-buttons in .m3-page-header__actions.

## CSS Classes

- **Root / Containers:** `.m3-badge`, `.m3-split-button`
- **Modifiers:** `.m3-split-button--elevated`, `.m3-split-button--filled`, `.m3-split-button--lg`, `.m3-split-button--md`, `.m3-split-button--outlined`, `.m3-split-button--tonal`, `.m3-split-button--xl`, `.m3-split-button--xs`
- **Elements:** `.m3-split-button__action`, `.m3-split-button__chevron`, `.m3-split-button__label`, `.m3-split-button__menu`, `.m3-split-button__menuitem`, `.m3-split-button__trigger`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None
- **Other `data-*`:** `data-open`, `data-placement`, `data-sync-label`, `data-value`

## JavaScript API & Events

- **Exports:** `createSplitButton(el, opts = {})`, `initSplitButton(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'split-button')`
- **Controller Methods / Props:** `el`, `open()`, `close()`, `toggle()`, `isOpen()`, `destroy()`
- **Custom Events:** `m3:close` (`detail: { target: el }`); `m3:open` (`detail: { target: el }`); `m3:select` (`detail: detail`); `m3:action` (`detail: { target: el, action: actionBtn }`)

## Minimal Working HTML

```html
<!-- Material 3 Expressive — Split Button -->
<div class="m3-split-button m3-split-button--filled">
  <button type="button" class="m3-split-button__action">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V7l-4-4Zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3Zm3-10H5V5h10v4Z"/>
    </svg>
    <span class="m3-split-button__label">Save</span>
  </button>

  <button type="button" class="m3-split-button__trigger" aria-label="More save options" aria-haspopup="menu" aria-expanded="false">
    <svg class="m3-split-button__chevron" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m7 10 5 5 5-5z"/>
    </svg>
  </button>

  <div class="m3-split-button__menu" role="menu" hidden>
    <button type="button" class="m3-split-button__menuitem" role="menuitem" data-value="save-as">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6Zm2 16H8v-2h8v2Zm0-4H8v-2h8v2Zm-3-5V3.5L18.5 9H13Z"/>
      </svg>
      <span>Save as copy</span>
    </button>
    <button type="button" class="m3-split-button__menuitem" role="menuitem" data-value="save-template">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm0 16H5V7h14v12Z"/>
      </svg>
      <span>Save as template</span>
    </button>
    <button type="button" class="m3-split-button__menuitem" role="menuitem" data-value="export-pdf">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 9h-4V3H9v6H5l7 7 7-7ZM5 18v2h14v-2H5Z"/>
      </svg>
      <span>Export PDF</span>
    </button>
  </div>
</div>
```

## Accessibility

- **Roles:** button + menu trigger (aria-haspopup="menu") + menu (role="menu")
- **Keyboard:** Enter / Space / ArrowDown on trigger: Opens menu and focuses first menuitem; ArrowUp on trigger: Opens menu and focuses last menuitem; ArrowUp / ArrowDown / Home / End inside menu: Moves focus via roving tabindex; Escape: Dismisses menu via escapeStack and restores focus to trigger; Tab: Closes menu cleanly and advances focus
- **ARIA:** aria-haspopup="menu", aria-expanded="false|true", and aria-controls on trigger; aria-label on chevron trigger button; role="menu" with aria-labelledby pointing to trigger; role="menuitem" on each menu option
- **Notes:** Uses positionFloating for top-layer-free viewport clamping and flip awareness.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-surface-container-low`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`, `--md-sys-elevation-level1`, `--md-sys-elevation-level2`, `--md-sys-touch-target`, `--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`
