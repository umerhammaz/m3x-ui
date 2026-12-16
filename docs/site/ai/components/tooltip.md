# Tooltip (`tooltip`)

> Plain and Rich Material 3 Expressive tooltips supporting hover and keyboard focus triggers, delay timing, WCAG 1.4.13 hoverable/dismissible behavior, and viewport-aware flipping.

- **Category:** Overlays
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/tooltip.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/tooltip.min.js`
- **CLI Install:** `npx m3x add tooltip --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Short hover/focus labels on icon buttons (`data-m3-tooltip="Duplicate"`) or rich multi-line feature explanations with optional learn-more link (`--rich`, `data-m3-tooltip-target`).
- **Avoid when:** Interactive controls/forms (`popover`), critical validation messages (`text-field` supporting/error text), or action menus (`menu`).
- **Alternatives:** `popover`, `menu`, `banner`
- **Pairs well with:** `icon-button`, `button`, `floating-toolbar`, `badge`

## Placement & Sizing

- **Allowed Regions:** `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`, `account-menu`
- **Sizing:** Plain 1-line label or <=320px --rich hint anchored to hover/focus triggers.
- **Max Per Region:** `overlay`: max 1
- **Anti-Patterns:** Never put interactive controls or required field error text inside tooltip (use popover or text-field error).

## CSS Classes

- **Root / Containers:** `.m3-state-layer`, `.m3-tooltip`
- **Modifiers:** `.m3-tooltip--open`, `.m3-tooltip--rich`
- **Elements:** `.m3-tooltip__action`, `.m3-tooltip__actions`, `.m3-tooltip__body`, `.m3-tooltip__title`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-keep-open`, `data-m3-tooltip`, `data-m3-tooltip-close`, `data-m3-tooltip-delay`, `data-m3-tooltip-placement`, `data-m3-tooltip-target`
- **Other `data-*`:** `data-placement`

## JavaScript API & Events

- **Exports:** `createTooltip(tooltipEl, options = {})`, `initTooltip(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'tooltip')`
- **Controller Methods / Props:** `el`, `show()`, `hide()`, `isOpen()`, `attachTrigger()`, `destroy()`
- **Custom Events:** `m3x:tooltip-open`; `m3x:tooltip-close`; `m3x:tooltip-action` (`detail: { label: actionEl.textContent?.trim() || '', action: actionEl }`)

## Minimal Working HTML

```html
<!-- Plain Tooltips (Plain Right placed last so it opens into clear space) -->
<div class="m3-stack" style="align-items: flex-start; --m3-gap: 44px;">
  <div class="m3-row m3-row--relaxed">
    <button
      type="button"
      class="m3-button m3-button--outlined"
      data-m3-tooltip="Duplicate current artboard (Ctrl+D)"
      data-m3-tooltip-placement="top"
    >
      Plain Top
    </button>
    <button
      type="button"
      class="m3-button m3-button--tonal"
      data-m3-tooltip="Keyboard shortcut: Shift + ?"
      data-m3-tooltip-placement="bottom"
    >
      Plain Bottom
    </button>
    <button
      type="button"
      class="m3-button m3-button--outlined"
      data-m3-tooltip="Opens into clear space on the right"
      data-m3-tooltip-placement="right"
    >
      Plain Right
    </button>
  </div>

  <!-- Rich Tooltip with Title, Body & Action on its own row -->
  <div class="m3-row m3-row--relaxed">
    <button
      type="button"
      class="m3-button m3-button--filled"
      data-m3-tooltip-target="#example-rich-tooltip"
      data-m3-tooltip-placement="bottom-start"
    >
      Rich Tooltip
    </button>
  </div>
</div>

<div id="example-rich-tooltip" class="m3-tooltip m3-tooltip--rich" role="dialog" aria-labelledby="example-rich-tooltip-title" hidden>
  <p id="example-rich-tooltip-title" class="m3-tooltip__title">Autosave version history</p>
  <p class="m3-tooltip__body">Snapshots are stored every 5 minutes and kept for 30 days so you can restore earlier revisions.</p>
  <div class="m3-tooltip__actions">
    <button type="button" class="m3-tooltip__action">Learn more</button>
  </div>
</div>
```

## Accessibility

- **Roles:** tooltip
- **Keyboard:** Tab / focusin displays the tooltip after a brief delay without shifting focus inside it; Escape dismisses the visible tooltip via escapeStack without moving pointer hover or keyboard focus
- **ARIA:** role="tooltip" on Plain tooltips (linked via aria-describedby) and role="dialog" on Rich interactive tooltips; Pointer can safely move onto both Plain and Rich tooltips without dismissal (WCAG 1.4.13)
- **Notes:** Reduced motion: Removes scale animation and resolves tooltip transitions to 0ms.

## Design Tokens Used

`--md-sys-color-inverse-surface`, `--md-sys-color-inverse-on-surface`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-medium`, `--md-sys-elevation-level2`
