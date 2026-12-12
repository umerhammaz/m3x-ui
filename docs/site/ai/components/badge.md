# Badge (`badge`)

> Material 3 Expressive 6px dot and 16px numeric pill badges with 999+ overflow truncation, logical corner anchoring via .m3-badge-anchor, and surface cutout ring contrast.

- **Category:** Data Display
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/badge.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `bun cli/m3x.mjs add badge --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Status dot (`--small`) or compact count/tag (`--large`, `--primary`, `--tonal`) anchored via `.m3-badge-anchor` on icon buttons or navigation items.
- **Avoid when:** Clickable filters, removable tags, or interactive actions (`chip`).
- **Alternatives:** `chip`, `avatar`, `banner`
- **Pairs well with:** `icon-button`, `navigation-bar`, `navigation-rail`, `card`

## CSS Classes

- **Root / Containers:** `.m3-badge`, `.m3-badge-anchor`, `.m3-badge-icon-btn`, `.m3-badge-row`
- **Modifiers:** `.m3-badge--large`, `.m3-badge--primary`, `.m3-badge--secondary`, `.m3-badge--small`, `.m3-badge--tertiary`, `.m3-badge--tonal`, `.m3-badge--truncate`
- **Elements:** `.m3-navigation-bar__badge`, `.m3-navigation-rail__badge`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-badge-count`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<div class="m3-badge-row" aria-label="Badge examples">
  <!-- Small 6px dot badge -->
  <span class="m3-badge-anchor">
    <button type="button" class="m3-badge-icon-btn m3-state-layer" aria-label="Mail, unread activity">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 4v10h16V8l-8 5-8-5Zm8 3 8-5H4l8 5Z" />
      </svg>
    </button>
    <span class="m3-badge m3-badge--small" aria-hidden="true"></span>
  </span>

  <!-- Large 16px numeric pill badge -->
  <span class="m3-badge-anchor">
    <button type="button" class="m3-badge-icon-btn m3-state-layer" aria-label="Notifications, 8 unread">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2a2 2 0 0 0-2 2v.34A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2v-5a7 7 0 0 0-5-6.66V4a2 2 0 0 0-2-2Zm-2 18a2 2 0 0 0 4 0h-4Z" />
      </svg>
    </button>
    <span class="m3-badge m3-badge--large" aria-hidden="true">8</span>
  </span>

  <!-- Overflow 999+ pill badge -->
  <span class="m3-badge-anchor">
    <button type="button" class="m3-badge-icon-btn m3-state-layer" aria-label="Messages, over 999 unread">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7l-5 4V5a2 2 0 0 1 2-2Zm0 2v12.17L6.17 16H20V5H4Z" />
      </svg>
    </button>
    <span class="m3-badge m3-badge--large m3-badge--truncate" aria-hidden="true">999+</span>
  </span>

  <!-- Standalone inline status badges -->
  <span class="m3-badge m3-badge--large" role="status">24</span>
  <span class="m3-badge m3-badge--large m3-badge--primary" role="status">New</span>
</div>
```

## Accessibility

- **Roles:** status (for standalone live/count badges)
- **Keyboard:** Non-focusable status indicator; parent interactive controls remain focusable
- **ARIA:** aria-hidden="true" (when anchored inside an already-labeled button); aria-label (on parent trigger button including the unread count)
- **Notes:** Include unread counts inside the host button's aria-label and mark decorative anchored badges aria-hidden="true" to prevent duplicate announcements. High-contrast Highlight fill and Canvas border applied in Forced Colors Mode.

## Design Tokens Used

`--md-sys-color-error`, `--md-sys-color-on-error`, `--md-sys-color-error-container`, `--md-sys-color-on-error-container`, `--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-surface`, `--md-sys-shape-corner-full`, `--md-sys-typescale-label-small-size`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-spatial`
