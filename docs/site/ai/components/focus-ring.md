# Focus Ring (`focus-ring`)

> Material 3 Expressive high-contrast 3px :focus-visible indicator utility with spring-settled outward offset animation, wrapper support for clipped targets, and Windows Forced Colors compliance.

- **Category:** Utilities
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/focus-ring.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add focus-ring --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Custom interactive surfaces, composite containers (`--within`), dark/inverted surfaces (`--inverse`), or clipped containers needing `--inward` 3px focus indicators.
- **Avoid when:** Native buttons/links/inputs whose default M3 `:focus-visible` ring from `tokens/index.css` already suffices.
- **Alternatives:** `ripple`
- **Pairs well with:** `card`, `list`, `button`

## Placement & Sizing

- **Allowed Regions:** `app-bar-leading`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`, `account-menu`, `overlay`
- **Forbidden Regions:** None
- **Sizing:** 3px solid outline (--inward, --within, --inverse) matching host border-radius.
- **Anti-Patterns:** Prefer native :focus-visible on standard buttons/links; add .m3-focus-ring only for custom composite surfaces.

## CSS Classes

- **Root / Containers:** `.m3-focus-ring`
- **Modifiers:** `.m3-focus-ring--inverse`, `.m3-focus-ring--inward`, `.m3-focus-ring--primary`, `.m3-focus-ring--tertiary`, `.m3-focus-ring--within`
- **Elements:** None

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-focus-ring`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<div class="m3-row m3-row--relaxed" role="group" aria-label="Focus ring examples">
  <button type="button" class="m3-focus-ring" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-full);border:1px solid var(--md-sys-color-outline-variant);background:var(--md-sys-color-surface-container-low);color:var(--md-sys-color-on-surface);cursor:pointer;">
    Outward Secondary Ring
  </button>

  <button type="button" class="m3-focus-ring m3-focus-ring--primary" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-full);border:0;background:var(--md-sys-color-primary);color:var(--md-sys-color-on-primary);cursor:pointer;">
    Outward Primary Ring
  </button>

  <button type="button" class="m3-focus-ring m3-focus-ring--tertiary" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-full);border:1px solid var(--md-sys-color-outline-variant);background:var(--md-sys-color-surface-container-low);color:var(--md-sys-color-on-surface);cursor:pointer;">
    Outward Tertiary Ring
  </button>

  <button type="button" class="m3-focus-ring m3-focus-ring--inward" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-full);border:1px solid var(--md-sys-color-outline-variant);background:var(--md-sys-color-surface-container-low);color:var(--md-sys-color-on-surface);cursor:pointer;">
    Inward Focus Ring
  </button>

  <div style="display:inline-flex;padding:8px;border-radius:var(--md-sys-shape-corner-full);background:var(--md-sys-color-inverse-surface);">
    <button type="button" class="m3-focus-ring m3-focus-ring--inverse" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-full);border:1px solid color-mix(in srgb,var(--md-sys-color-inverse-on-surface) 28%,transparent);background:transparent;color:var(--md-sys-color-inverse-on-surface);cursor:pointer;">
      Inverse Surface Ring
    </button>
  </div>

  <div class="m3-focus-ring--within m3-focus-ring--primary">
    <button type="button" style="min-block-size:48px;padding:12px 20px;border-radius:var(--md-sys-shape-corner-large);clip-path:inset(0 round var(--md-sys-shape-corner-large));border:1px solid var(--md-sys-color-outline-variant);background:var(--md-sys-color-surface-container-low);color:var(--md-sys-color-on-surface);cursor:pointer;">
      Clipped Child Wrapper
    </button>
  </div>
</div>
```

## Accessibility

- **Roles:** Inherits host element role (button, link, input, etc.)
- **Keyboard:** Tab / Shift+Tab triggers :focus-visible outward indicator without activating on mouse clicks
- **ARIA:** data-m3-focus-ring
- **Notes:** Uses :focus-visible instead of :focus so pointer clicks stay clean while keyboard focus remains unmistakable. Meets WCAG 2.4.7 Focus Visible and WCAG 1.4.11 Non-text Contrast (>= 3:1 against adjacent surface). Respects prefers-reduced-motion: reduce and @media (forced-colors: active) with Highlight outline.

## Design Tokens Used

`--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`, `--m3-focus-ring-radius`, `--md-sys-color-surface`, `--md-sys-color-secondary`, `--md-sys-color-primary`, `--md-sys-color-tertiary`, `--md-sys-color-inverse-primary`
