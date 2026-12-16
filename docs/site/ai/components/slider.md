# Slider (`slider`)

> Material 3 Expressive single-thumb and dual-thumb range slider with 16px or 44px active track, 6px gap around a vertical pill handle, optional inset icon, discrete stop dots, and spring floating value tooltip.

- **Category:** Forms and Inputs
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/slider.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/slider.min.js`
- **CLI Install:** `npx m3x add slider --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Adjusting numeric scales (volume, brightness, price range `--range`, stepped story points `data-discrete`) with live value tooltips and keyboard arrow stepping.
- **Avoid when:** Users need to type exact arbitrary numbers (`text-field`) or pick named non-numeric presets (`radio` / `select`).
- **Alternatives:** `text-field`, `radio`, `button-group`
- **Pairs well with:** `card`, `switch`, `dialog`, `sheet`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 44px track height with 48px touch target; inline width >=160px.
- **Anti-Patterns:** Never place sliders inside top app bars or narrow nav rails.

## CSS Classes

- **Root / Containers:** `.m3-slider`
- **Modifiers:** `.m3-slider--disabled`, `.m3-slider--labeled`, `.m3-slider--large`, `.m3-slider--range`
- **Elements:** `.m3-slider__active`, `.m3-slider__control`, `.m3-slider__handle`, `.m3-slider__header`, `.m3-slider__inactive--end`, `.m3-slider__inactive--start`, `.m3-slider__inset-icon`, `.m3-slider__label`, `.m3-slider__native`, `.m3-slider__output`, `.m3-slider__stop`, `.m3-slider__stops`, `.m3-slider__thumb`, `.m3-slider__track`, `.m3-slider__track-wrap`, `.m3-slider__value-label`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-slider`
- **Other `data-*`:** `data-discrete`, `data-max`, `data-min`, `data-prefix`, `data-step`, `data-thumb`, `data-unit`, `data-value`, `data-value-end`, `data-value-start`

## JavaScript API & Events

- **Exports:** `createSlider(rootEl, opts = {})`, `initSlider(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'slider')`
- **Controller Methods / Props:** `element`, `get value`, `set value`, `setValue()`, `setDisabled()`, `refresh()`, `destroy()`
- **Custom Events:** `m3:input` (`detail: { value: values[0] }`); `m3:change` (`detail: { value: values[0] }`)

## Minimal Working HTML

```html
<!-- Single-Thumb Discrete Slider with Floating Value Tooltip -->
<div class="m3-slider" data-m3-slider data-discrete data-unit="%">
  <div class="m3-slider__header">
    <label class="m3-slider__label" for="sl-brightness">Brightness</label>
    <span class="m3-slider__output" aria-hidden="true">60%</span>
  </div>
  <div class="m3-slider__control">
    <input
      class="m3-slider__native"
      id="sl-brightness"
      name="brightness"
      type="range"
      min="0"
      max="100"
      step="10"
      value="60"
    >
    <div class="m3-slider__track-wrap" aria-hidden="true">
      <div class="m3-slider__track m3-slider__active"></div>
      <div class="m3-slider__track m3-slider__inactive--end"></div>
      <div class="m3-slider__thumb">
        <span class="m3-slider__handle"></span>
        <span class="m3-slider__value-label">60%</span>
      </div>
    </div>
  </div>
</div>

<!-- Dual-Thumb Range Slider -->
<div
  class="m3-slider m3-slider--range m3-slider--discrete"
  data-m3-slider
  data-discrete
  data-min="0"
  data-max="100"
  data-step="10"
  data-prefix="$"
>
  <div class="m3-slider__header">
    <span id="sl-price-label" class="m3-slider__label">Price range</span>
    <span class="m3-slider__output" aria-hidden="true">$20 – $80</span>
  </div>
  <div class="m3-slider__control">
    <input type="hidden" name="priceMin" value="20">
    <input type="hidden" name="priceMax" value="80">
    <div class="m3-slider__track-wrap">
      <div class="m3-slider__track m3-slider__inactive--start"></div>
      <div class="m3-slider__track m3-slider__active"></div>
      <div class="m3-slider__track m3-slider__inactive--end"></div>
      <div
        class="m3-slider__thumb"
        role="slider"
        tabindex="0"
        data-thumb="start"
        aria-label="Minimum price"
        aria-valuemin="0"
        aria-valuemax="80"
        aria-valuenow="20"
      >
        <span class="m3-slider__handle"></span>
        <span class="m3-slider__value-label">$20</span>
      </div>
      <div
        class="m3-slider__thumb"
        role="slider"
        tabindex="0"
        data-thumb="end"
        aria-label="Maximum price"
        aria-valuemin="20"
        aria-valuemax="100"
        aria-valuenow="80"
      >
        <span class="m3-slider__handle"></span>
        <span class="m3-slider__value-label">$80</span>
      </div>
    </div>
  </div>
</div>
```

## Accessibility

- **Roles:** slider
- **Keyboard:** Tab; Shift+Tab; ArrowLeft; ArrowRight; ArrowUp; ArrowDown; PageUp; PageDown; Home; End
- **ARIA:** Native <input type="range"> for single-thumb form submission; Dual role="slider" thumbs with synchronized aria-valuemin/max/now/valuetext and hidden form inputs

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-on-primary`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-inverse-surface`, `--md-sys-color-inverse-on-surface`, `--md-sys-shape-corner-small`, `--md-sys-shape-corner-medium`, `--md-sys-shape-corner-full`, `--md-sys-touch-target`, `--md-sys-motion-easing-fast-spatial`
