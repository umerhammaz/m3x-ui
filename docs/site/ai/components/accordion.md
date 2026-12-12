# Accordion (`accordion`)

> Material 3 Expressive segmented rounded list built from native <details> and <summary> disclosures with 20px/4px corner morphing, spring chevron rotation, and optional data-m3-accordion="single" exclusive mode.

- **Category:** Surfaces and Containers
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/accordion.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/accordion.min.js`
- **CLI Install:** `bun cli/m3x.mjs add accordion --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Expandable stacked panels (FAQs, advanced settings, filter facets) built on zero-JS-required native `<details>` enhanced with optional single-open mode (`data-m3-accordion="single"`).
- **Avoid when:** Switching mutually exclusive peer views horizontally (`tabs`) or small hover explanations (`tooltip`).
- **Alternatives:** `tabs`, `card`, `sheet`
- **Pairs well with:** `card`, `list`, `switch`, `checkbox`

## CSS Classes

- **Root / Containers:** `.m3-accordion`
- **Modifiers:** None
- **Elements:** `.m3-accordion__chevron`, `.m3-accordion__content`, `.m3-accordion__item`, `.m3-accordion__subtitle`, `.m3-accordion__title`, `.m3-accordion__trigger`, `.m3-accordion__trigger-text`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-accordion`, `data-m3-animating`, `data-m3-closing`, `data-m3-orig-name`

## JavaScript API & Events

- **Exports:** `createAccordion(el, opts = {})`, `initAccordion(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'accordion')`
- **Controller Methods / Props:** `el`, `isSingleMode()`, `setSingleMode()`, `open()`, `close()`, `toggle()`, `openAll()`, `closeAll()`, `destroy()`
- **Custom Events:** `m3:accordion-change` (`detail: { item: target, index, open: target.open }`)

## Minimal Working HTML

```html
<div class="m3-accordion" data-m3-accordion="single">
  <details class="m3-accordion__item" open>
    <summary class="m3-accordion__trigger m3-state-layer">
      <span class="m3-accordion__trigger-text">
        <span class="m3-accordion__title">Material 3 Expressive Motion</span>
        <span class="m3-accordion__subtitle">Damped spring physics &amp; spatial curves</span>
      </span>
      <svg class="m3-icon m3-accordion__chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z" />
      </svg>
    </summary>
    <div class="m3-accordion__content">
      <p>Expressive spatial springs introduce natural overshoot and settle timing using analytical CSS linear() curves.</p>
    </div>
  </details>

  <details class="m3-accordion__item">
    <summary class="m3-accordion__trigger m3-state-layer">
      <span class="m3-accordion__trigger-text">
        <span class="m3-accordion__title">Segmented Shape Morphing</span>
        <span class="m3-accordion__subtitle">20px outer radii &amp; 4px inner seams</span>
      </span>
      <svg class="m3-icon m3-accordion__chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z" />
      </svg>
    </summary>
    <div class="m3-accordion__content">
      <p>Expanded panels dynamically round all corners to 20px and separate cleanly from adjacent list items.</p>
    </div>
  </details>

  <details class="m3-accordion__item">
    <summary class="m3-accordion__trigger m3-state-layer">
      <span class="m3-accordion__trigger-text">
        <span class="m3-accordion__title">Accessible Native Disclosures</span>
        <span class="m3-accordion__subtitle">Built on HTML &lt;details&gt; &amp; &lt;summary&gt;</span>
      </span>
      <svg class="m3-icon m3-accordion__chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z" />
      </svg>
    </summary>
    <div class="m3-accordion__content">
      <p>Native disclosure elements preserve Find-in-Page searchability, keyboard toggling, and screen reader state announcements.</p>
    </div>
  </details>
</div>
```

## Accessibility

- **Roles:** Native <details> disclosure / <summary> button
- **Keyboard:** Tab / Shift+Tab navigates between <summary> disclosure triggers; Enter / Space toggles the focused disclosure item
- **ARIA:** Avoids placing headings inside <summary> so screen readers preserve native disclosure button semantics; Content stays discoverable by browser Find-in-Page via ::details-content; Decorative chevron SVG marked aria-hidden="true"

## Design Tokens Used

`--md-sys-color-surface-container-low`, `--md-sys-color-surface-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary`, `--md-sys-shape-corner-extra-small`, `--md-sys-shape-corner-large-increased`, `--md-sys-typescale-title-medium-font`, `--md-sys-typescale-title-medium-emphasized-weight`, `--md-sys-typescale-body-medium-font`, `--md-sys-typescale-body-small-font`, `--md-sys-motion-duration-default-spatial`, `--md-sys-motion-easing-default-spatial`, `--md-sys-motion-duration-fast-spatial`, `--md-sys-motion-easing-fast-spatial`
