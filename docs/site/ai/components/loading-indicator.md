# Loading Indicator (`loading-indicator`)

> Brand-new Material 3 Expressive shape-morphing loading indicator that cycles smoothly across organic SVG geometries (soft-burst, cookie-9, pentagon, pill, sunny, clover-4) with analytical spring rhythm.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/loading-indicator.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/loading-indicator.min.js`
- **CLI Install:** `bun cli/m3x.mjs add loading-indicator --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`, `spring.js`

## When to Use

- **Use when:** Indeterminate short loading, live sync states, or pull-to-refresh feedback using morphing organic shapes (`--contained`, `--sm`, `--lg`).
- **Avoid when:** Percentage progress is known (`progress-indicator`) or inside inline button loading (`button` with `data-loading="true"`).
- **Alternatives:** `progress-indicator`, `button`
- **Pairs well with:** `card`, `app-bar`, `dialog`, `sheet`

## CSS Classes

- **Root / Containers:** `.m3-loading`
- **Modifiers:** `.m3-loading--contained`, `.m3-loading--lg`, `.m3-loading--paused`, `.m3-loading--sm`
- **Elements:** `.m3-loading__shape`, `.m3-loading__svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-loading-action`, `data-m3-loading-active`, `data-m3-loading-managed`, `data-m3-loading-shape`, `data-m3-loading-target`

## JavaScript API & Events

- **Exports:** `createLoadingIndicator(el, options = {})`, `initLoadingIndicator(root = document)`, `STATIC_SOFT_BURST_PATH`
- **Instance Lookup:** `M3X.getInstance(el, 'loading-indicator')`
- **Controller Methods / Props:** `el`, `pause()`, `resume()`, `isPaused()`, `setShape()`, `setContained()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<!-- Standalone M3 Expressive Shape-Morphing Loading Indicator -->
<div class="m3-loading" role="progressbar" aria-label="Loading">
  <svg class="m3-loading__svg" viewBox="0 0 48 48" aria-hidden="true">
    <path
      class="m3-loading__shape"
      d="M42.6 24.0C42.6 25.1 40.1 26.5 38.8 27.4C37.5 28.2 35.1 28.1 34.6 29.1C34.1 30.1 35.7 31.9 35.9 33.5C36.0 35.0 36.5 37.8 35.6 38.5C34.7 39.2 32.1 38.2 30.6 37.7C29.1 37.2 27.7 35.3 26.6 35.5C25.5 35.8 25.1 38.1 24.0 39.2C22.9 40.3 21.0 42.4 19.9 42.1C18.8 41.9 17.9 39.2 17.4 37.7C16.9 36.2 17.5 33.9 16.6 33.2C15.8 32.5 13.7 33.7 12.1 33.5C10.5 33.3 7.7 33.1 7.2 32.1C6.8 31.1 8.4 28.7 9.2 27.4C10.0 26.0 12.2 25.1 12.2 24.0C12.2 22.9 10.0 22.0 9.2 20.6C8.4 19.3 6.8 16.9 7.2 15.9C7.7 14.9 10.5 14.7 12.1 14.5C13.7 14.3 15.8 15.5 16.6 14.8C17.5 14.1 16.9 11.8 17.4 10.3C17.9 8.8 18.8 6.1 19.9 5.9C21.0 5.6 22.9 7.7 24.0 8.8C25.1 9.9 25.5 12.2 26.6 12.5C27.7 12.7 29.1 10.8 30.6 10.3C32.1 9.8 34.7 8.8 35.6 9.5C36.5 10.2 36.0 13.0 35.9 14.5C35.7 16.1 34.1 17.9 34.6 18.9C35.1 19.9 37.5 19.8 38.8 20.6C40.1 21.5 42.6 22.9 42.6 24.0Z"
    />
  </svg>
</div>

<!-- Contained M3 Expressive Loading Indicator -->
<div class="m3-loading m3-loading--contained" role="progressbar" aria-label="Processing">
  <svg class="m3-loading__svg" viewBox="0 0 48 48" aria-hidden="true">
    <path
      class="m3-loading__shape"
      d="M42.6 24.0C42.6 25.1 40.1 26.5 38.8 27.4C37.5 28.2 35.1 28.1 34.6 29.1C34.1 30.1 35.7 31.9 35.9 33.5C36.0 35.0 36.5 37.8 35.6 38.5C34.7 39.2 32.1 38.2 30.6 37.7C29.1 37.2 27.7 35.3 26.6 35.5C25.5 35.8 25.1 38.1 24.0 39.2C22.9 40.3 21.0 42.4 19.9 42.1C18.8 41.9 17.9 39.2 17.4 37.7C16.9 36.2 17.5 33.9 16.6 33.2C15.8 32.5 13.7 33.7 12.1 33.5C10.5 33.3 7.7 33.1 7.2 32.1C6.8 31.1 8.4 28.7 9.2 27.4C10.0 26.0 12.2 25.1 12.2 24.0C12.2 22.9 10.0 22.0 9.2 20.6C8.4 19.3 6.8 16.9 7.2 15.9C7.7 14.9 10.5 14.7 12.1 14.5C13.7 14.3 15.8 15.5 16.6 14.8C17.5 14.1 16.9 11.8 17.4 10.3C17.9 8.8 18.8 6.1 19.9 5.9C21.0 5.6 22.9 7.7 24.0 8.8C25.1 9.9 25.5 12.2 26.6 12.5C27.7 12.7 29.1 10.8 30.6 10.3C32.1 9.8 34.7 8.8 35.6 9.5C36.5 10.2 36.0 13.0 35.9 14.5C35.7 16.1 34.1 17.9 34.6 18.9C35.1 19.9 37.5 19.8 38.8 20.6C40.1 21.5 42.6 22.9 42.6 24.0Z"
    />
  </svg>
</div>
```

## Accessibility

- **Roles:** progressbar
- **ARIA:** role="progressbar" without aria-valuenow communicates indeterminate loading activity; Descriptive aria-label (e.g. "Loading" or "Syncing files") required; Inline SVG geometry marked aria-hidden="true"
- **Notes:** Reduced motion: Immediately halts morphing and rotation, displaying a calm static soft-burst emblem.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-fast-effects`, `--md-sys-motion-duration-fast-effects`
