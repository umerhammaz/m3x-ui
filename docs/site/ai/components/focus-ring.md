# Focus Ring (`focus-ring`)

> Material 3 Expressive high-contrast 3px :focus-visible indicator utility with spring-settled outward offset animation, wrapper support for clipped targets, and Windows Forced Colors compliance.

- **Category:** Utilities
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/focus-ring.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `bun cli/m3x.mjs add focus-ring --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Custom interactive surfaces, composite containers (`--within`), dark/inverted surfaces (`--inverse`), or clipped containers needing `--inward` 3px focus indicators.
- **Avoid when:** Native buttons/links/inputs whose default M3 `:focus-visible` ring from `tokens/index.css` already suffices.
- **Alternatives:** `ripple`
- **Pairs well with:** `card`, `list`, `button`

## CSS Classes

- **Root / Containers:** `.m3-focus-ring`, `.m3-focus-ring-clipped`, `.m3-focus-ring-group`, `.m3-focus-ring-inverse-frame`, `.m3-focus-ring-surface`
- **Modifiers:** `.m3-focus-ring--inverse`, `.m3-focus-ring--inward`, `.m3-focus-ring--primary`, `.m3-focus-ring--tertiary`, `.m3-focus-ring--within`, `.m3-focus-ring-surface--filled`, `.m3-focus-ring-surface--inverse`
- **Elements:** None

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-focus-ring`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<div class="m3-focus-ring-group" role="group" aria-label="Focus ring examples">
  <button type="button" class="m3-focus-ring-surface m3-focus-ring">
    Outward Secondary Ring
  </button>

  <button type="button" class="m3-focus-ring-surface m3-focus-ring-surface--filled m3-focus-ring m3-focus-ring--primary">
    Outward Primary Ring
  </button>

  <button type="button" class="m3-focus-ring-surface m3-focus-ring m3-focus-ring--tertiary">
    Outward Tertiary Ring
  </button>

  <button type="button" class="m3-focus-ring-surface m3-focus-ring m3-focus-ring--inward">
    Inward Focus Ring
  </button>

  <div class="m3-focus-ring-inverse-frame">
    <button type="button" class="m3-focus-ring-surface m3-focus-ring-surface--inverse m3-focus-ring m3-focus-ring--inverse">
      Inverse Surface Ring
    </button>
  </div>

  <div class="m3-focus-ring--within m3-focus-ring--primary">
    <button type="button" class="m3-focus-ring-surface m3-focus-ring-clipped">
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

`--md-sys-focus-ring-width`, `--md-sys-focus-ring-offset`, `--md-sys-color-secondary`, `--md-sys-color-primary`, `--md-sys-color-tertiary`, `--md-sys-color-inverse-primary`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-spatial`
