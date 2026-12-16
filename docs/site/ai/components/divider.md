# Divider (`divider`)

> Material 3 Expressive 1px thin-line Divider separating content groups across full-bleed, 16px inset, 16px middle-inset, and vertical orientations.

- **Category:** Surfaces and Containers
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/divider.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add divider --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Separating sections in menus, drawers, cards, or toolbars (`--inset`, `--middle-inset`, `--vertical`).
- **Avoid when:** Tonal surface containers (`surface-container-*`) or spacing already provide clear visual separation.
- **Alternatives:** `card`, `list`
- **Pairs well with:** `list`, `navigation-drawer`, `card`, `menu`

## Placement & Sizing

- **Allowed Regions:** `nav-primary`, `nav-footer`, `main-content`, `account-menu`, `overlay`
- **Forbidden Regions:** `app-bar-search`
- **Sizing:** 1px horizontal or --vertical separator.
- **Anti-Patterns:** Avoid excessive dividers where surface-container contrast or spacing already separates groups.

## CSS Classes

- **Root / Containers:** `.m3-app-bar`, `.m3-dialog`, `.m3-divider`, `.m3-floating-toolbar`, `.m3-glass`, `.m3-menu`, `.m3-navigation-bar`, `.m3-navigation-drawer`, `.m3-navigation-rail`, `.m3-popover`
- **Modifiers:** `.m3-divider--inset`, `.m3-divider--middle-inset`, `.m3-divider--spaced`, `.m3-divider--vertical`
- **Elements:** `.m3-sheet__panel`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-glass`

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<hr class="m3-divider" />

<hr class="m3-divider m3-divider--inset" />

<hr class="m3-divider m3-divider--middle-inset" />

<div class="m3-row" style="min-block-size: 32px;">
  <span>Left</span>
  <div class="m3-divider m3-divider--vertical" role="separator" aria-orientation="vertical"></div>
  <span>Right</span>
</div>
```

## Accessibility

- **Roles:** separator (implicit on <hr>, explicit role="separator" aria-orientation="vertical" for vertical)
- **Keyboard:** Non-focusable structural separator
- **ARIA:** Use <hr class="m3-divider"> for thematic horizontal breaks; Use role="separator" aria-orientation="vertical" on vertical divider elements; Add aria-hidden="true" if purely decorative inside dense toolbars

## Design Tokens Used

`--md-sys-color-outline-variant`, `--md-sys-spacing-2`, `--md-sys-spacing-4`
