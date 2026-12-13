# Expressive Shapes (`expressive-shapes`)

> Reusable Material 3 Expressive geometry library of all 35 official organic SVG shapes (plus hexagon alias) with compact procedural Bezier generation, smooth path morphing on hover/click, safe createElementNS DOM construction, and aspect-safe image clipping.

- **Category:** Layout and Structure
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/expressive-shapes.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/expressive-shapes.min.js`
- **CLI Install:** `npx m3x add expressive-shapes --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Decorative brand accents, hero illustrations, organic icon containers, smooth path hover morphing (`data-m3-shape-hover`), or polygon-clipped media (`data-m3-src`).
- **Avoid when:** Interactive text buttons (`button`) or user presence avatars (`avatar`).
- **Alternatives:** `avatar`, `loading-indicator`, `card`
- **Pairs well with:** `card`, `app-bar`, `badge`, `layout-grid`

## CSS Classes

- **Root / Containers:** `.m3-shape`
- **Modifiers:** `.m3-shape--interactive`, `.m3-shape--lg`, `.m3-shape--md`, `.m3-shape--outlined`, `.m3-shape--paused`, `.m3-shape--primary`, `.m3-shape--secondary`, `.m3-shape--sm`, `.m3-shape--spin`, `.m3-shape--surface`, `.m3-shape--tertiary`, `.m3-shape--xl`, `.m3-shape--xs`
- **Elements:** `.m3-shape__clip-defs`, `.m3-shape__content`, `.m3-shape__path`, `.m3-shape__svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-label`, `data-m3-shape`, `data-m3-shape-hover`, `data-m3-src`
- **Valid `data-m3-shape` values (36):** `circle`, `square`, `slanted`, `arch`, `semicircle`, `oval`, `pill`, `triangle`, `arrow`, `fan`, `diamond`, `clam-shell`, `pentagon`, `gem`, `sunny`, `very-sunny`, `cookie-4`, `cookie-6`, `cookie-7`, `cookie-9`, `cookie-12`, `clover-4`, `clover-8`, `burst`, `soft-burst`, `boom`, `soft-boom`, `flower`, `puffy`, `puffy-diamond`, `ghostish`, `pixel-circle`, `pixel-triangle`, `bun`, `heart`, `hexagon`

## JavaScript API & Events

- **Exports:** `createShapeSvg(shapeName, options = {})`, `createExpressiveShapes(element, options = {})`, `initExpressiveShapes(root = document)`, `M3_SHAPES`, `M3_SHAPE_NAMES`
- **Instance Lookup:** `M3X.getInstance(el, 'expressive-shapes')`
- **Controller Methods / Props:** `element`, `getShape()`, `setShape()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:12px;" role="group" aria-label="All 35 official Material 3 Expressive shapes">
  <div class="m3-shape" data-m3-shape="circle" data-m3-label="circle"></div>
  <div class="m3-shape" data-m3-shape="square" data-m3-label="square"></div>
  <div class="m3-shape" data-m3-shape="slanted" data-m3-label="slanted"></div>
  <div class="m3-shape" data-m3-shape="arch" data-m3-label="arch"></div>
  <div class="m3-shape" data-m3-shape="semicircle" data-m3-label="semicircle"></div>
  <div class="m3-shape" data-m3-shape="oval" data-m3-label="oval"></div>
  <div class="m3-shape" data-m3-shape="pill" data-m3-label="pill"></div>
  <div class="m3-shape" data-m3-shape="triangle" data-m3-label="triangle"></div>
  <div class="m3-shape" data-m3-shape="arrow" data-m3-label="arrow"></div>
  <div class="m3-shape" data-m3-shape="fan" data-m3-label="fan"></div>
  <div class="m3-shape" data-m3-shape="diamond" data-m3-label="diamond"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="clam-shell" data-m3-label="clam-shell"></div>
  <div class="m3-shape" data-m3-shape="pentagon" data-m3-label="pentagon"></div>
  <div class="m3-shape" data-m3-shape="gem" data-m3-label="gem"></div>
  <div class="m3-shape m3-shape--tertiary" data-m3-shape="sunny" data-m3-label="sunny"></div>
  <div class="m3-shape m3-shape--tertiary" data-m3-shape="very-sunny" data-m3-label="very-sunny"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-4" data-m3-label="cookie-4"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-6" data-m3-label="cookie-6"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-7" data-m3-label="cookie-7"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-9" data-m3-label="cookie-9"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="cookie-12" data-m3-label="cookie-12"></div>
  <div class="m3-shape" data-m3-shape="clover-4" data-m3-label="clover-4"></div>
  <div class="m3-shape" data-m3-shape="clover-8" data-m3-label="clover-8"></div>
  <div class="m3-shape m3-shape--primary" data-m3-shape="burst" data-m3-label="burst"></div>
  <div class="m3-shape m3-shape--primary" data-m3-shape="soft-burst" data-m3-label="soft-burst"></div>
  <div class="m3-shape m3-shape--primary" data-m3-shape="boom" data-m3-label="boom"></div>
  <div class="m3-shape m3-shape--primary" data-m3-shape="soft-boom" data-m3-label="soft-boom"></div>
  <div class="m3-shape m3-shape--tertiary" data-m3-shape="flower" data-m3-label="flower"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="puffy" data-m3-label="puffy"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="puffy-diamond" data-m3-label="puffy-diamond"></div>
  <div class="m3-shape" data-m3-shape="ghostish" data-m3-label="ghostish"></div>
  <div class="m3-shape" data-m3-shape="pixel-circle" data-m3-label="pixel-circle"></div>
  <div class="m3-shape" data-m3-shape="pixel-triangle" data-m3-label="pixel-triangle"></div>
  <div class="m3-shape m3-shape--secondary" data-m3-shape="bun" data-m3-label="bun"></div>
  <div class="m3-shape m3-shape--tertiary" data-m3-shape="heart" data-m3-label="heart"></div>
</div>
```

## Accessibility

- **Roles:** Decorative aria-hidden="true" by default; role="img" + <title> when data-m3-label is set on unlabeled hosts
- **Keyboard:** Button hosts toggle active shape on Enter/Space with aria-pressed and preserve focus ring
- **ARIA:** data-m3-shape; data-m3-shape-hover; data-m3-label; data-m3-src
- **Notes:** Rejects unsafe javascript:/vbscript:/data:text/html/data:application/xhtml+xml URIs on clipped images. Disables path morphing, spin, and hover rotation under prefers-reduced-motion: reduce.

## Design Tokens Used

`--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-tertiary-container`, `--md-sys-color-surface-container-low`, `--md-sys-touch-target`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`
