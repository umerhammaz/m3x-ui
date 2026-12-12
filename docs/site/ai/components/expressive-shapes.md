# Expressive Shapes (`expressive-shapes`)

> Reusable Material 3 Expressive geometry library of 26 organic SVG shapes (cookies, clovers, bursts, sunny, ghostish, arch, flower, heart, etc.) with safe createElementNS DOM construction, image clipping, and [data-m3-shape] auto-hydration.

- **Category:** Layout and Structure
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/expressive-shapes.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/expressive-shapes.min.js`
- **CLI Install:** `bun cli/m3x.mjs add expressive-shapes --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Decorative brand accents, hero illustrations, organic icon containers, hover shape morphing (`data-m3-shape-hover`), or polygon-clipped media (`data-m3-src`).
- **Avoid when:** Interactive text buttons (`button`) or user presence avatars (`avatar`).
- **Alternatives:** `avatar`, `loading-indicator`, `card`
- **Pairs well with:** `card`, `app-bar`, `badge`, `layout-grid`

## CSS Classes

- **Root / Containers:** `.m3-shape`, `.m3-shape-gallery`, `.m3-shape-tile`
- **Modifiers:** `.m3-shape--interactive`, `.m3-shape--lg`, `.m3-shape--md`, `.m3-shape--outlined`, `.m3-shape--paused`, `.m3-shape--primary`, `.m3-shape--secondary`, `.m3-shape--sm`, `.m3-shape--spin`, `.m3-shape--surface`, `.m3-shape--tertiary`, `.m3-shape--xl`, `.m3-shape--xs`
- **Elements:** `.m3-shape-tile__label`, `.m3-shape__clip-defs`, `.m3-shape__content`, `.m3-shape__path`, `.m3-shape__svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-label`, `data-m3-shape`, `data-m3-shape-hover`, `data-m3-src`
- **Valid `data-m3-shape` values (26):** `circle`, `square`, `slanted`, `arch`, `semicircle`, `oval`, `pill`, `triangle`, `diamond`, `pentagon`, `gem`, `sunny`, `very-sunny`, `cookie-4`, `cookie-6`, `cookie-9`, `cookie-12`, `ghostish`, `clover-4`, `clover-8`, `burst`, `soft-burst`, `flower`, `heart`, `hexagon`, `fan`

## JavaScript API & Events

- **Exports:** `createShapeSvg(shapeName, options = {})`, `createExpressiveShapes(element, options = {})`, `initExpressiveShapes(root = document)`, `M3_SHAPES`, `M3_SHAPE_NAMES`
- **Instance Lookup:** `M3X.getInstance(el, 'expressive-shapes')`
- **Controller Methods / Props:** `element`, `getShape()`, `setShape()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<div class="m3-shape-gallery" role="group" aria-label="Material 3 Expressive organic shapes">
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="circle"></div>
    <span class="m3-shape-tile__label">circle</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="square"></div>
    <span class="m3-shape-tile__label">square</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="slanted"></div>
    <span class="m3-shape-tile__label">slanted</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="arch"></div>
    <span class="m3-shape-tile__label">arch</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="semicircle"></div>
    <span class="m3-shape-tile__label">semicircle</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="oval"></div>
    <span class="m3-shape-tile__label">oval</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="pill"></div>
    <span class="m3-shape-tile__label">pill</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="triangle"></div>
    <span class="m3-shape-tile__label">triangle</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="diamond"></div>
    <span class="m3-shape-tile__label">diamond</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="pentagon"></div>
    <span class="m3-shape-tile__label">pentagon</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="gem"></div>
    <span class="m3-shape-tile__label">gem</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--tertiary" data-m3-shape="sunny"></div>
    <span class="m3-shape-tile__label">sunny</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--tertiary" data-m3-shape="very-sunny"></div>
    <span class="m3-shape-tile__label">very-sunny</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-4"></div>
    <span class="m3-shape-tile__label">cookie-4</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-6"></div>
    <span class="m3-shape-tile__label">cookie-6</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-9"></div>
    <span class="m3-shape-tile__label">cookie-9</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-12"></div>
    <span class="m3-shape-tile__label">cookie-12</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="ghostish"></div>
    <span class="m3-shape-tile__label">ghostish</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="clover-4"></div>
    <span class="m3-shape-tile__label">clover-4</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="clover-8"></div>
    <span class="m3-shape-tile__label">clover-8</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--primary" data-m3-shape="burst"></div>
    <span class="m3-shape-tile__label">burst</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--primary" data-m3-shape="soft-burst"></div>
    <span class="m3-shape-tile__label">soft-burst</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--tertiary" data-m3-shape="flower"></div>
    <span class="m3-shape-tile__label">flower</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--tertiary" data-m3-shape="heart"></div>
    <span class="m3-shape-tile__label">heart</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape" data-m3-shape="hexagon"></div>
    <span class="m3-shape-tile__label">hexagon</span>
  </div>
  <div class="m3-shape-tile">
    <div class="m3-shape m3-shape--secondary" data-m3-shape="fan"></div>
    <span class="m3-shape-tile__label">fan</span>
  </div>
</div>
```

## Accessibility

- **Roles:** Decorative aria-hidden="true" by default; role="img" + <title> when data-m3-label is provided
- **Keyboard:** Non-interactive decorative containers by default; wrap in a native <button> with .m3-focus-ring--within when interactive
- **ARIA:** data-m3-shape; data-m3-shape-hover; data-m3-label; data-m3-src
- **Notes:** Rejects unsafe javascript:/vbscript: URIs when rendering clipped images. Disables spin and hover rotation under prefers-reduced-motion: reduce.

## Design Tokens Used

`--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-tertiary-container`, `--md-sys-color-surface-container-low`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-spatial`
