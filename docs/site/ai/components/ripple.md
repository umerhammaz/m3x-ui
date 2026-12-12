# Ripple (`ripple`)

> Opt-in Material 3 Expressive radial ink wave utility triggered from pointer coordinates or keyboard activation with automatic Web Animations cleanup and reduced-motion bypass.

- **Category:** Utilities
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/ripple.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/ripple.min.js`
- **CLI Install:** `bun cli/m3x.mjs add ripple --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Enhancing chips, list actions, interactive cards, or custom tiles with `data-m3-ripple` (or `data-m3-ripple-centered` for circular controls).
- **Avoid when:** Non-interactive decorative containers or components that already rely strictly on subtle state layers (`.m3-state-layer`).
- **Alternatives:** `focus-ring`
- **Pairs well with:** `chip`, `list`, `card`

## CSS Classes

- **Root / Containers:** `.m3-ripple-surface`
- **Modifiers:** None
- **Elements:** `.m3-ripple__wave`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-ripple`, `data-m3-ripple-centered`

## JavaScript API & Events

- **Exports:** `createRipple(element, options = {})`, `initRipple(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'ripple')`
- **Controller Methods / Props:** `element`, `trigger()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<div class="m3-ripple-demo-grid" role="group" aria-label="Ripple surface examples">
  <button type="button" class="m3-ripple-demo-tile m3-state-layer" data-m3-ripple>
    Surface Ripple
  </button>

  <button type="button" class="m3-ripple-demo-tile m3-ripple-demo-tile--primary m3-state-layer" data-m3-ripple>
    Tonal Container Ripple
  </button>

  <button type="button" class="m3-ripple-demo-tile m3-state-layer" data-m3-ripple data-m3-ripple-centered="true">
    Centered Ripple
  </button>

  <button type="button" class="m3-ripple-demo-tile" data-m3-ripple disabled>
    Disabled Surface
  </button>
</div>
```

## Accessibility

- **Roles:** Preserves host semantic role; injected wave uses aria-hidden="true"
- **Keyboard:** Enter / Space spawns a centered press wave when focused unless disabled
- **ARIA:** data-m3-ripple; data-m3-ripple-centered
- **Notes:** Strictly skips wave creation when prefersReducedMotion() returns true. Disabled ([disabled] or [aria-disabled="true"]) hosts never emit press waves.

## Design Tokens Used

`--md-sys-shape-corner-full`, `--md-sys-state-pressed-opacity`, `--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`
