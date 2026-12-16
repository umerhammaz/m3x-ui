# Sheet (`sheet`)

> Modal bottom sheet and leading/trailing side sheets featuring 28px corners, 32x4px drag handle, scrim, focus trapping, LIFO escape stack, and velocity-preserving spring drag-to-dismiss.

- **Category:** Overlays
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/sheet.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/sheet.min.js`
- **CLI Install:** `npx m3x add sheet --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`, `spring.js`

## When to Use

- **Use when:** Rich supplementary workflows (filters, share targets, detail inspectors, theme studios) via bottom sheet (default) or side sheet (`--side --trailing` / `--leading`) without leaving the current route.
- **Avoid when:** Simple urgent yes/no confirmation (`dialog`), short anchored action list (`menu`), or primary app navigation (`navigation-drawer`).
- **Alternatives:** `dialog`, `popover`, `navigation-drawer`, `menu`
- **Pairs well with:** `app-bar`, `theme-controller`, `list`, `button`

## Placement & Sizing

- **Allowed Regions:** `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`, `account-menu`
- **Sizing:** Bottom sheet (mobile/secondary flow) or 320–400px --side (--trailing/--leading) panel.
- **Max Per Region:** `overlay`: max 1
- **Anti-Patterns:** Never use sheet for primary route navigation (use navigation-drawer) or urgent yes/no decisions (use dialog).

## CSS Classes

- **Root / Containers:** `.m3-sheet`, `.m3-state-layer`
- **Modifiers:** `.m3-sheet--leading`, `.m3-sheet--open`, `.m3-sheet--side`, `.m3-sheet--standard`, `.m3-sheet--trailing`
- **Elements:** `.m3-sheet__body`, `.m3-sheet__close`, `.m3-sheet__drag-area`, `.m3-sheet__footer`, `.m3-sheet__handle`, `.m3-sheet__header`, `.m3-sheet__panel`, `.m3-sheet__scrim`, `.m3-sheet__title`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-material`, `data-m3-motion`, `data-m3-sheet-close`, `data-m3-sheet-open`
- **Other `data-*`:** `data-modal`

## JavaScript API & Events

- **Exports:** `createSheet(el)`, `initSheet(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'sheet')`
- **Controller Methods / Props:** `el`, `open()`, `close()`, `isOpen()`, `destroy()`
- **Custom Events:** `m3x:sheet-close`; `m3x:sheet-open`

## Minimal Working HTML

```html
<!-- Trigger Button -->
<button type="button" class="m3-button m3-button--tonal" data-m3-sheet-open="#example-bottom-sheet">
  Open Bottom Sheet
</button>

<!-- Modal Bottom Sheet (Material 3 Expressive) -->
<div id="example-bottom-sheet" class="m3-sheet" role="dialog" aria-modal="true" aria-labelledby="example-sheet-title" hidden>
  <div class="m3-sheet__scrim" aria-hidden="true"></div>
  <div class="m3-sheet__panel">
    <div class="m3-sheet__drag-area" aria-hidden="true">
      <span class="m3-sheet__handle"></span>
    </div>
    <div class="m3-sheet__header">
      <h2 id="example-sheet-title" class="m3-sheet__title">Share destination</h2>
      <button type="button" class="m3-sheet__close" aria-label="Close sheet" data-m3-sheet-close>
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
        </svg>
      </button>
    </div>
    <div class="m3-sheet__body">
      <p>Drag down on the handle or header to dismiss with velocity-preserving spring physics, click the scrim, or press Escape.</p>
    </div>
  </div>
</div>
```

## Accessibility

- **Roles:** dialog
- **Keyboard:** Tab cycles exclusively inside the open sheet panel via trapFocus(); Escape dismisses the topmost sheet via escapeStack and returns focus to the invoking trigger
- **ARIA:** role="dialog" and aria-modal="true" on sheet container; aria-labelledby referencing the sheet heading; Explicit accessible close button (aria-label="Close sheet") alongside pointer drag handle; overscroll-behavior: contain prevents background page scroll chaining
- **Notes:** Reduced motion: animateSpring() settles immediately at target offset without spatial oscillation.

## Design Tokens Used

`--md-sys-color-surface-container-low`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-outline-variant`, `--md-sys-color-scrim`, `--md-sys-shape-corner-extra-large`, `--md-sys-shape-corner-full`, `--md-sys-elevation-level1`
