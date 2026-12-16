# Theme Controller (`theme-controller`)

> Drop-in Material 3 Expressive segmented settings widget that controls Light/Dark/System mode, curated color schemes (baseline, berry, ocean, forest, monochrome), Expressive vs Standard spring motion, and Glass vs Solid material surfaces via core/theme.js.

- **Category:** Utilities
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/theme-controller.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/theme-controller.min.js`
- **CLI Install:** `npx m3x add theme-controller --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`, `theme.js`

## When to Use

- **Use when:** Settings > Appearance views (full panel or `--flush`), trailing `.m3-sheet--side` preferences panels, or standalone utility bars (`--compact` defaults to 3-way Light/Dark/System unless `data-m3-sections` adds scheme/motion/material).
- **Avoid when:** Dumping inside a crowded `.m3-app-bar` header (open a `.m3-sheet--side` or navigate to Settings > Appearance instead), or when only programmatic theming is needed (`M3X.setTheme()` / `M3X.applySeedColor()`).
- **Alternatives:** `button-group`, `switch`
- **Pairs well with:** `sheet`, `popover`, `card`, `list`

## Placement & Sizing

- **Allowed Regions:** `main-content`, `overlay`, `account-menu`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `page-header`, `content-toolbar`
- **Sizing:** Full panel (<=460px or --flush inside Settings > Appearance / --side sheet); --compact defaults to 3-way Light/Dark/System unless data-m3-sections specifies more.
- **Max Per Region:** `account-menu`: max 1, `overlay`: max 1
- **Anti-Patterns:** NEVER dump full .m3-theme-controller inside a crowded .m3-app-bar — place it in Settings > Appearance or a trailing .m3-sheet--side. Remember --compact renders only Theme Mode (Light/Dark/System) unless data-m3-sections overrides it.

## CSS Classes

- **Root / Containers:** `.m3-theme-controller`
- **Modifiers:** `.m3-theme-controller--compact`, `.m3-theme-controller--flush`
- **Elements:** `.m3-theme-controller__btn`, `.m3-theme-controller__group`, `.m3-theme-controller__label`, `.m3-theme-controller__section`, `.m3-theme-controller__swatch`, `.m3-theme-controller__swatch--baseline`, `.m3-theme-controller__swatch--berry`, `.m3-theme-controller__swatch--forest`, `.m3-theme-controller__swatch--monochrome`, `.m3-theme-controller__swatch--ocean`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-clear-seed`, `data-m3-material`, `data-m3-motion`, `data-m3-scheme`, `data-m3-sections`, `data-m3-seed-color`, `data-m3-set-material`, `data-m3-set-motion`, `data-m3-set-scheme`, `data-m3-set-seed`, `data-m3-set-theme`, `data-m3-theme`, `data-m3-theme-controller`, `data-m3-theme-mode`
- **Other `data-*`:** `data-default`

## JavaScript API & Events

- **Exports:** `createThemeController(element, options = {})`, `initThemeController(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'theme-controller')`
- **Controller Methods / Props:** `element`, `target`, `getState()`, `setTheme()`, `setScheme()`, `setMotion()`, `setMaterial()`, `applySeedColor()`, `clearSeedColor()`, `sync()`, `destroy()`
- **Custom Events:** `m3-theme-controller:change` (`detail: { kind, value, state }`)

## Minimal Working HTML

```html
<section class="m3-theme-controller" data-m3-theme-controller aria-label="Theme and motion settings">
  <div class="m3-theme-controller__section">
    <p class="m3-theme-controller__label">Theme Mode</p>
    <div class="m3-theme-controller__group" role="group" aria-label="Theme mode">
      <button type="button" class="m3-theme-controller__btn" data-m3-set-theme="light" aria-pressed="false">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1Zm0 17a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1ZM4.22 4.22a1 1 0 0 1 1.42 0l1.41 1.42a1 1 0 1 1-1.41 1.41L4.22 5.64a1 1 0 0 1 0-1.42Zm12.73 12.73a1 1 0 0 1 1.41 0l1.42 1.41a1 1 0 1 1-1.42 1.42l-1.41-1.42a1 1 0 0 1 0-1.41ZM2 12a1 1 0 0 1 1-1h2a1 1 0 1 1 0 2H3a1 1 0 0 1-1-1Zm17 0a1 1 0 0 1 1-1h2a1 1 0 1 1 0 2h-2a1 1 0 0 1-1-1ZM7.05 16.95a1 1 0 0 1 0 1.41l-1.41 1.42a1 1 0 1 1-1.42-1.42l1.42-1.41a1 1 0 0 1 1.41 0Zm12.73-12.73a1 1 0 0 1 0 1.42l-1.42 1.41a1 1 0 1 1-1.41-1.41l1.41-1.42a1 1 0 0 1 1.42 0Z" />
        </svg>
        Light
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-theme="dark" aria-pressed="false">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12.34 2.02A9.99 9.99 0 0 0 2 12a10 10 0 0 0 10 10 9.99 9.99 0 0 0 9.58-7.14 1 1 0 0 0-1.31-1.22A7.96 7.96 0 0 1 17 14.33 8 8 0 0 1 9.67 7c0-1.15.24-2.25.69-3.27a1 1 0 0 0-1.02-1.71Z" />
        </svg>
        Dark
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-theme="system" aria-pressed="true">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h6v2H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-2v-2h6a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H4Zm0 2h16v9H4V7Z" />
        </svg>
        System
      </button>
    </div>
  </div>

  <div class="m3-theme-controller__section">
    <p class="m3-theme-controller__label">Color Scheme</p>
    <div class="m3-theme-controller__group" role="group" aria-label="Color scheme">
      <button type="button" class="m3-theme-controller__btn" data-m3-set-scheme="baseline" aria-pressed="true">
        <span class="m3-theme-controller__swatch m3-theme-controller__swatch--baseline" aria-hidden="true"></span>
        Baseline
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-scheme="berry" aria-pressed="false">
        <span class="m3-theme-controller__swatch m3-theme-controller__swatch--berry" data-m3-scheme="berry" aria-hidden="true"></span>
        Berry
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-scheme="ocean" aria-pressed="false">
        <span class="m3-theme-controller__swatch m3-theme-controller__swatch--ocean" data-m3-scheme="ocean" aria-hidden="true"></span>
        Ocean
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-scheme="forest" aria-pressed="false">
        <span class="m3-theme-controller__swatch m3-theme-controller__swatch--forest" data-m3-scheme="forest" aria-hidden="true"></span>
        Forest
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-scheme="monochrome" aria-pressed="false">
        <span class="m3-theme-controller__swatch m3-theme-controller__swatch--monochrome" data-m3-scheme="monochrome" aria-hidden="true"></span>
        Monochrome
      </button>
    </div>
  </div>

  <div class="m3-theme-controller__section">
    <p class="m3-theme-controller__label">Motion Physics</p>
    <div class="m3-theme-controller__group" role="group" aria-label="Spring motion">
      <button type="button" class="m3-theme-controller__btn" data-m3-set-motion="expressive" aria-pressed="true">
        Expressive
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-motion="standard" aria-pressed="false">
        Standard
      </button>
    </div>
  </div>

  <div class="m3-theme-controller__section">
    <p class="m3-theme-controller__label">Material Surface</p>
    <div class="m3-theme-controller__group" role="group" aria-label="Material surface">
      <button type="button" class="m3-theme-controller__btn" data-m3-set-material="glass" aria-pressed="true">
        Glass
      </button>
      <button type="button" class="m3-theme-controller__btn" data-m3-set-material="solid" aria-pressed="false">
        Solid
      </button>
    </div>
  </div>
</section>
```

## Accessibility

- **Roles:** group; button
- **Keyboard:** Tab moves across mode, scheme, motion, and material buttons; Enter or Space applies selection
- **ARIA:** aria-pressed; data-m3-theme-controller; data-m3-set-theme; data-m3-set-scheme; data-m3-set-motion; data-m3-set-material; data-m3-set-seed
- **Notes:** Always provides an explicit System option so users can revert overrides back to OS preferences. Announces theme, scheme, motion, and material changes politely via m3x.js live regions.

## Design Tokens Used

`--md-sys-color-surface-container-low`, `--md-sys-color-surface-container-high`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-shape-corner-large-increased`, `--md-sys-shape-corner-full`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`, `--md-sys-state-hover-pct`, `--md-sys-material-chrome-bg`, `--m3-corner-shape-surface`
