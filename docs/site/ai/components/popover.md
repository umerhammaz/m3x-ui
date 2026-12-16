# Popover (`popover`)

> Expressive floating popover supporting the native HTML popover Top-Layer API paired with viewport-aware positionFloating() placement, LIFO escapeStack, and JS fallback support.

- **Category:** Overlays
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/popover.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/popover.min.js`
- **CLI Install:** `npx m3x add popover --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Non-blocking contextual floating panels (`popover="auto"`, `data-m3-popover-target`, `--vibrant`) for share access panels, quick user cards, date/color pickers, or inline mini-forms.
- **Avoid when:** Pure lists of executable commands (`menu`), blocking confirmations (`dialog`), full-height side inspectors (`sheet`), or passive hover hints (`tooltip`).
- **Alternatives:** `menu`, `tooltip`, `dialog`, `sheet`
- **Pairs well with:** `button`, `icon-button`, `avatar`, `switch`

## Placement & Sizing

- **Allowed Regions:** `account-menu`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`
- **Sizing:** 240–360px non-blocking top-layer popover="auto" card anchored to a trigger.
- **Max Per Region:** `account-menu`: max 1, `overlay`: max 1
- **Anti-Patterns:** Never cram a full multi-section settings/theme studio into a tiny popover (use Settings > Appearance or --side sheet).

## CSS Classes

- **Root / Containers:** `.m3-popover`
- **Modifiers:** `.m3-popover--open`, `.m3-popover--vibrant`
- **Elements:** `.m3-popover__action`, `.m3-popover__body`, `.m3-popover__close`, `.m3-popover__footer`, `.m3-popover__header`, `.m3-popover__title`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-popover-close`, `data-m3-popover-offset`, `data-m3-popover-placement`, `data-m3-popover-target`
- **Other `data-*`:** `data-placement`

## JavaScript API & Events

- **Exports:** `createPopover(el, options = {})`, `initPopover(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'popover')`
- **Controller Methods / Props:** `el`, `open()`, `close()`, `toggle()`, `isOpen()`, `setTrigger()`, `destroy()`
- **Custom Events:** `m3x:popover-close`; `m3x:popover-open`

## Minimal Working HTML

```html
<!-- Popover Trigger -->
<button
  type="button"
  class="m3-button m3-button--tonal"
  data-m3-popover-target="#example-popover"
  data-m3-popover-placement="bottom-start"
  aria-expanded="false"
>
  Share Access
</button>

<!-- Expressive Floating Popover -->
<div
  id="example-popover"
  class="m3-popover"
  popover="auto"
  role="dialog"
  aria-labelledby="example-popover-title"
>
  <div class="m3-popover__header">
    <h2 id="example-popover-title" class="m3-popover__title">Link sharing</h2>
    <button type="button" class="m3-popover__close" aria-label="Close popover" data-m3-popover-close>
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
      </svg>
    </button>
  </div>
  <div class="m3-popover__body">
    <p>Anyone inside your workspace organization with this link can view and comment on components.</p>
  </div>
  <div class="m3-popover__footer">
    <button type="button" class="m3-popover__action" data-m3-popover-close>Copy link</button>
  </div>
</div>
```

## Accessibility

- **Roles:** dialog / region
- **Keyboard:** Enter / Space / click on trigger toggles the popover and updates aria-expanded; Escape closes the topmost popover via native light-dismiss or escapeStack and restores focus on explicit close
- **ARIA:** Trigger maintains synced aria-expanded and aria-controls; Header close button exposes aria-label="Close popover"; Uses overscroll-behavior: contain inside scrollable popover content
- **Notes:** Reduced motion: Removes scale/translate transform and resolves transitions to 0ms.

## Design Tokens Used

`--md-sys-color-surface-container-high`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-primary`, `--md-sys-shape-corner-large-increased`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level3`, `--md-sys-motion-easing-default-spatial`, `--md-sys-motion-duration-default-spatial`
