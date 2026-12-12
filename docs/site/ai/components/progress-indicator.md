# Progress Indicator (`progress-indicator`)

> Material 3 Expressive linear and circular progress indicators supporting determinate, indeterminate, and animated sinusoidal wavy tracks with a 4px track-indicator gap and end stop dot.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/progress-indicator.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/progress-indicator.min.js`
- **CLI Install:** `bun cli/m3x.mjs add progress-indicator --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Showing measurable completion percentage (`aria-valuenow="0..100"`) or sustained linear/circular progress (`--circular`, `--wavy`, `--indeterminate`) for uploads, downloads, or multi-step completion.
- **Avoid when:** Playful short indeterminate loading states under 5 seconds where expressive polygon morphing fits better (`loading-indicator`).
- **Alternatives:** `loading-indicator`, `banner`
- **Pairs well with:** `card`, `button`, `dialog`, `snackbar`

## CSS Classes

- **Root / Containers:** `.m3-progress`
- **Modifiers:** `.m3-progress--circular`, `.m3-progress--complete`, `.m3-progress--indeterminate`, `.m3-progress--wavy`, `.m3-progress--zero`
- **Elements:** `.m3-progress__active`, `.m3-progress__active-secondary`, `.m3-progress__circle-active`, `.m3-progress__circle-track`, `.m3-progress__circle-wavy`, `.m3-progress__circular`, `.m3-progress__linear`, `.m3-progress__stop`, `.m3-progress__track`, `.m3-progress__wave-path`, `.m3-progress__wave-svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-progress-delta`, `data-m3-progress-output`, `data-m3-progress-target`, `data-m3-progress-toggle`, `data-m3-progress-value`

## JavaScript API & Events

- **Exports:** `createProgressIndicator(el, options = {})`, `initProgressIndicator(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'progress-indicator')`
- **Controller Methods / Props:** `el`, `setValue()`, `getValue()`, `setIndeterminate()`, `setWavy()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<!-- Linear Wavy Determinate Progress Indicator (Material 3 Expressive) -->
<div
  class="m3-progress m3-progress--wavy"
  role="progressbar"
  aria-label="Upload progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow="65"
>
  <div class="m3-progress__linear" aria-hidden="true">
    <div class="m3-progress__active">
      <svg class="m3-progress__wave-svg" viewBox="0 0 1600 12" width="1600" height="12">
        <path class="m3-progress__wave-path" />
      </svg>
    </div>
    <div class="m3-progress__active-secondary"></div>
    <div class="m3-progress__track">
      <span class="m3-progress__stop"></span>
    </div>
  </div>
</div>

<!-- Circular Wavy Determinate Progress Indicator -->
<div
  class="m3-progress m3-progress--circular m3-progress--wavy"
  role="progressbar"
  aria-label="Sync progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow="72"
>
  <svg class="m3-progress__circular" viewBox="0 0 48 48" aria-hidden="true">
    <circle class="m3-progress__circle-track" cx="24" cy="24" r="20" />
    <circle class="m3-progress__circle-active" cx="24" cy="24" r="20" />
    <path class="m3-progress__circle-wavy" />
  </svg>
</div>
```

## Accessibility

- **Roles:** progressbar
- **ARIA:** role="progressbar" with aria-valuemin="0" and aria-valuemax="100"; aria-valuenow updated dynamically on determinate instances and omitted when indeterminate; aria-label or aria-labelledby required to identify the background operation; Visual SVG tracks marked aria-hidden="true"
- **Notes:** Reduced motion: Stops linear wave translation, circular wave phase motion, and indeterminate shuttle/rotation, presenting a calm static track.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-secondary-container`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-default-effects`, `--md-sys-motion-duration-default-effects`
