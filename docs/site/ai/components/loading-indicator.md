# Loading Indicator (`loading-indicator`)

> Material 3 Expressive shape-morphing loading indicator cycling smoothly across 7 organic SVG geometries (soft-burst, cookie-9, pentagon, pill, sunny, clover-4, oval) with 60-point polar splines and analytical spring rhythm.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/loading-indicator.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/loading-indicator.min.js`
- **CLI Install:** `npx m3x add loading-indicator --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`, `spring.js`

## When to Use

- **Use when:** Indeterminate short loading, live sync states, or pull-to-refresh feedback using morphing organic shapes (`--contained`, `--sm`, `--lg`).
- **Avoid when:** Percentage progress is known (`progress-indicator`) or inside inline button loading (`button` with `data-loading="true"`).
- **Alternatives:** `progress-indicator`, `button`
- **Pairs well with:** `card`, `app-bar`, `dialog`, `sheet`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `content-toolbar`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-search`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 38px (--sm), 48px default, 56px (--lg) morphing polygon.
- **Anti-Patterns:** Never use when percentage progress is known (use progress-indicator) or inside buttons (use data-loading="true").

## CSS Classes

- **Root / Containers:** `.m3-loading`
- **Modifiers:** `.m3-loading--contained`, `.m3-loading--lg`, `.m3-loading--paused`, `.m3-loading--sm`
- **Elements:** `.m3-loading__shape`, `.m3-loading__svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-loading-action`, `data-m3-loading-shape`, `data-m3-loading-target`, `data-m3-motion`

## JavaScript API & Events

- **Exports:** `createLoadingIndicator(el, options = {})`, `initLoadingIndicator(root = document)`, `SHAPE_NAMES`, `STATIC_SOFT_BURST_PATH`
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
      d="M42.6 24.0C42.6 24.6 41.7 25.3 40.8 25.8C39.9 26.2 38.1 26.5 37.2 26.8C36.3 27.1 35.4 27.2 35.2 27.6C35.1 28.1 35.8 28.7 36.3 29.5C36.9 30.3 38.2 31.5 38.6 32.4C39.1 33.4 39.4 34.5 39.0 34.9C38.7 35.4 37.6 35.5 36.6 35.3C35.6 35.2 34.0 34.3 33.0 34.0C32.1 33.7 31.3 33.3 30.9 33.5C30.6 33.8 30.8 34.7 30.8 35.7C30.7 36.7 31.0 38.4 30.9 39.4C30.7 40.4 30.3 41.5 29.7 41.7C29.2 41.9 28.2 41.2 27.5 40.5C26.8 39.8 26.0 38.2 25.4 37.4C24.8 36.6 24.5 35.8 24.0 35.8C23.5 35.8 23.2 36.6 22.6 37.4C22.0 38.2 21.2 39.8 20.5 40.5C19.8 41.2 18.8 41.9 18.3 41.7C17.7 41.5 17.3 40.4 17.1 39.4C17.0 38.4 17.3 36.7 17.3 35.7C17.2 34.7 17.4 33.8 17.1 33.5C16.7 33.3 15.9 33.7 15.0 34.0C14.0 34.3 12.4 35.2 11.4 35.3C10.4 35.5 9.3 35.4 9.0 34.9C8.6 34.5 8.9 33.4 9.4 32.4C9.8 31.5 11.1 30.3 11.7 29.5C12.2 28.7 12.9 28.1 12.8 27.6C12.6 27.2 11.7 27.1 10.8 26.8C9.9 26.5 8.1 26.2 7.2 25.8C6.3 25.3 5.4 24.6 5.4 24.0C5.4 23.4 6.3 22.7 7.2 22.2C8.1 21.8 9.9 21.5 10.8 21.2C11.7 20.9 12.6 20.8 12.8 20.4C12.9 19.9 12.2 19.3 11.7 18.5C11.1 17.7 9.8 16.5 9.4 15.6C8.9 14.6 8.6 13.5 9.0 13.1C9.3 12.6 10.4 12.5 11.4 12.7C12.4 12.8 14.0 13.7 15.0 14.0C15.9 14.3 16.7 14.7 17.1 14.5C17.4 14.2 17.2 13.3 17.3 12.3C17.3 11.3 17.0 9.6 17.1 8.6C17.3 7.6 17.7 6.5 18.3 6.3C18.8 6.1 19.8 6.8 20.5 7.5C21.2 8.2 22.0 9.8 22.6 10.6C23.2 11.4 23.5 12.2 24.0 12.2C24.5 12.2 24.8 11.4 25.4 10.6C26.0 9.8 26.8 8.2 27.5 7.5C28.2 6.8 29.2 6.1 29.7 6.3C30.3 6.5 30.7 7.6 30.9 8.6C31.0 9.6 30.7 11.3 30.7 12.3C30.8 13.3 30.6 14.2 30.9 14.5C31.3 14.7 32.1 14.3 33.0 14.0C34.0 13.7 35.6 12.8 36.6 12.7C37.6 12.5 38.7 12.6 39.0 13.1C39.4 13.5 39.1 14.6 38.6 15.6C38.2 16.5 36.9 17.7 36.3 18.5C35.8 19.3 35.1 19.9 35.2 20.4C35.4 20.8 36.3 20.9 37.2 21.2C38.1 21.5 39.9 21.8 40.8 22.2C41.7 22.7 42.6 23.4 42.6 24.0Z"
    />
  </svg>
</div>

<!-- Contained M3 Expressive Loading Indicator -->
<div class="m3-loading m3-loading--contained" role="progressbar" aria-label="Processing">
  <svg class="m3-loading__svg" viewBox="0 0 48 48" aria-hidden="true">
    <path
      class="m3-loading__shape"
      d="M42.6 24.0C42.6 24.6 41.7 25.3 40.8 25.8C39.9 26.2 38.1 26.5 37.2 26.8C36.3 27.1 35.4 27.2 35.2 27.6C35.1 28.1 35.8 28.7 36.3 29.5C36.9 30.3 38.2 31.5 38.6 32.4C39.1 33.4 39.4 34.5 39.0 34.9C38.7 35.4 37.6 35.5 36.6 35.3C35.6 35.2 34.0 34.3 33.0 34.0C32.1 33.7 31.3 33.3 30.9 33.5C30.6 33.8 30.8 34.7 30.8 35.7C30.7 36.7 31.0 38.4 30.9 39.4C30.7 40.4 30.3 41.5 29.7 41.7C29.2 41.9 28.2 41.2 27.5 40.5C26.8 39.8 26.0 38.2 25.4 37.4C24.8 36.6 24.5 35.8 24.0 35.8C23.5 35.8 23.2 36.6 22.6 37.4C22.0 38.2 21.2 39.8 20.5 40.5C19.8 41.2 18.8 41.9 18.3 41.7C17.7 41.5 17.3 40.4 17.1 39.4C17.0 38.4 17.3 36.7 17.3 35.7C17.2 34.7 17.4 33.8 17.1 33.5C16.7 33.3 15.9 33.7 15.0 34.0C14.0 34.3 12.4 35.2 11.4 35.3C10.4 35.5 9.3 35.4 9.0 34.9C8.6 34.5 8.9 33.4 9.4 32.4C9.8 31.5 11.1 30.3 11.7 29.5C12.2 28.7 12.9 28.1 12.8 27.6C12.6 27.2 11.7 27.1 10.8 26.8C9.9 26.5 8.1 26.2 7.2 25.8C6.3 25.3 5.4 24.6 5.4 24.0C5.4 23.4 6.3 22.7 7.2 22.2C8.1 21.8 9.9 21.5 10.8 21.2C11.7 20.9 12.6 20.8 12.8 20.4C12.9 19.9 12.2 19.3 11.7 18.5C11.1 17.7 9.8 16.5 9.4 15.6C8.9 14.6 8.6 13.5 9.0 13.1C9.3 12.6 10.4 12.5 11.4 12.7C12.4 12.8 14.0 13.7 15.0 14.0C15.9 14.3 16.7 14.7 17.1 14.5C17.4 14.2 17.2 13.3 17.3 12.3C17.3 11.3 17.0 9.6 17.1 8.6C17.3 7.6 17.7 6.5 18.3 6.3C18.8 6.1 19.8 6.8 20.5 7.5C21.2 8.2 22.0 9.8 22.6 10.6C23.2 11.4 23.5 12.2 24.0 12.2C24.5 12.2 24.8 11.4 25.4 10.6C26.0 9.8 26.8 8.2 27.5 7.5C28.2 6.8 29.2 6.1 29.7 6.3C30.3 6.5 30.7 7.6 30.9 8.6C31.0 9.6 30.7 11.3 30.7 12.3C30.8 13.3 30.6 14.2 30.9 14.5C31.3 14.7 32.1 14.3 33.0 14.0C34.0 13.7 35.6 12.8 36.6 12.7C37.6 12.5 38.7 12.6 39.0 13.1C39.4 13.5 39.1 14.6 38.6 15.6C38.2 16.5 36.9 17.7 36.3 18.5C35.8 19.3 35.1 19.9 35.2 20.4C35.4 20.8 36.3 20.9 37.2 21.2C38.1 21.5 39.9 21.8 40.8 22.2C41.7 22.7 42.6 23.4 42.6 24.0Z"
    />
  </svg>
</div>
```

## Accessibility

- **Roles:** progressbar
- **ARIA:** role="progressbar" without aria-valuenow communicates indeterminate loading activity; Descriptive aria-label (e.g. "Loading" or "Syncing files") required; Inline SVG geometry marked aria-hidden="true"
- **Notes:** Reduced motion: Immediately halts morphing and rotation, displaying a calm static soft-burst emblem.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-shape-corner-full`, `--md-sys-motion-fast-effects`
