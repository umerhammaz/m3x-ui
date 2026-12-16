# Banner (`banner`)

> Full-width non-modal inline alert banner displaying an optional leading icon, concise message, and one or two text action buttons with optional dismissible trigger.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/banner.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/banner.min.js`
- **CLI Install:** `npx m3x add banner --registry https://m3x.umer.ai/registry`
- **Component Dependencies:** `button`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Important non-blocking app or section status (offline mode, trial expiring, sync error `--error`, info `--tonal`) with 1–2 inline actions that remain visible until resolved or dismissed.
- **Avoid when:** Brief auto-dismissing confirmations (`snackbar`) or urgent blocking confirmations (`dialog`).
- **Alternatives:** `snackbar`, `dialog`, `card`
- **Pairs well with:** `app-bar`, `button`, `layout-grid`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `main-content`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`, `overlay`
- **Sizing:** Full-width inline alert strip pinned at top of .m3-shell__content or section.
- **Max Per Region:** `page-header`: max 1, `main-content`: max 2
- **Anti-Patterns:** Never place banner inside .m3-app-bar__row or use it for brief transient toasts (use snackbar).

## CSS Classes

- **Root / Containers:** `.m3-banner`, `.m3-button`, `.m3-state-layer`
- **Modifiers:** `.m3-banner--closing`, `.m3-banner--error`, `.m3-banner--opening`, `.m3-banner--tonal`, `.m3-button--text`
- **Elements:** `.m3-banner__action`, `.m3-banner__actions`, `.m3-banner__content`, `.m3-banner__inner`, `.m3-banner__leading`, `.m3-banner__message`, `.m3-banner__title`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-banner-dismiss`, `data-m3-banner-feedback`, `data-m3-banner-open`, `data-m3-banner-show`

## JavaScript API & Events

- **Exports:** `createBanner(el)`, `initBanner(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'banner')`
- **Controller Methods / Props:** `el`, `dismiss()`, `show()`, `isVisible()`, `destroy()`
- **Custom Events:** `m3x:banner-dismiss`; `m3x:banner-show`; `m3x:banner-action` (`detail: { label: actionBtn.textContent?.trim() || '', button: actionBtn }`)

## Minimal Working HTML

```html
<!-- Full-Width Inline Material 3 Expressive Banner -->
<div class="m3-banner" role="region" aria-label="Connectivity notice">
  <span class="m3-banner__leading" aria-hidden="true">
    <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
    </svg>
  </span>
  <div class="m3-banner__content">
    <p class="m3-banner__message">
      Your connection was interrupted. Pending edits are saved locally and will sync when back online.
    </p>
  </div>
  <div class="m3-banner__actions">
    <button type="button" class="m3-button m3-button--text m3-banner__action" data-m3-banner-dismiss>Dismiss</button>
    <button type="button" class="m3-button m3-button--text m3-banner__action">Retry sync</button>
  </div>
</div>
```

## Accessibility

- **Roles:** region
- **Keyboard:** Tab moves through banner text action buttons
- **ARIA:** role="region" with descriptive aria-label or aria-labelledby; Decorative leading icon marked aria-hidden="true"; Polite announcement fired via announce() when shown or dismissed dynamically
- **Notes:** Reduced motion: Removes fade/spatial transition durations cleanly.

## Design Tokens Used

`--md-sys-color-surface-container-low`, `--md-sys-color-on-surface`, `--md-sys-color-primary`, `--md-sys-color-primary-container`, `--md-sys-color-secondary-container`, `--md-sys-color-error-container`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-full`
