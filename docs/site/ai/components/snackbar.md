# Snackbar (`snackbar`)

> Brief, non-intrusive Material 3 Expressive notification toast with queue management, inverse-surface styling, action button, pause-on-hover/focus timer, and polite screen reader announcements.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/snackbar.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/snackbar.min.js`
- **CLI Install:** `npx m3x add snackbar --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Ephemeral feedback at viewport bottom (`M3X.toast()` / `showSnackbar()` or `data-m3-snackbar-trigger`) confirming completed actions with at most 1 short action like "Undo".
- **Avoid when:** Persistent errors or critical warnings users must address (`banner` or `dialog`).
- **Alternatives:** `banner`, `dialog`, `popover`
- **Pairs well with:** `button`, `dialog`, `list`, `table`

## Placement & Sizing

- **Allowed Regions:** `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`, `account-menu`
- **Sizing:** Fixed bottom viewport toast (344–600px max width) via M3X.toast() singleton queue.
- **Max Per Region:** `overlay`: max 1
- **Anti-Patterns:** Never use snackbar for persistent errors requiring resolution (use banner or dialog).

## CSS Classes

- **Root / Containers:** `.m3-snackbar`, `.m3-snackbar-region`
- **Modifiers:** `.m3-snackbar--multiline`, `.m3-snackbar--open`
- **Elements:** `.m3-snackbar__action`, `.m3-snackbar__actions`, `.m3-snackbar__dismiss`, `.m3-snackbar__message`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-keep-open`, `data-m3-snackbar-action`, `data-m3-snackbar-action-announce`, `data-m3-snackbar-dismiss`, `data-m3-snackbar-dismissible`, `data-m3-snackbar-duration`, `data-m3-snackbar-message`, `data-m3-snackbar-multiline`, `data-m3-snackbar-replace`, `data-m3-snackbar-show`, `data-m3-snackbar-trigger`

## JavaScript API & Events

- **Exports:** `showSnackbar(options)`, `dismissSnackbar(reason = 'programmatic')`, `clearSnackbarQueue()`, `createSnackbar(el, options = {})`, `initSnackbar(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'snackbar')`
- **Controller Methods / Props:** `el`, `show()`, `hide()`, `dismiss()`, `destroy()`
- **Custom Events:** `m3x:snackbar-dismiss`; `m3x:snackbar-action` (`detail: { label, button: actionEl }`)

## Minimal Working HTML

```html
<!-- Static Declarative Snackbar Markup -->
<div class="m3-snackbar m3-snackbar--open" role="status">
  <p class="m3-snackbar__message">Draft moved to trash.</p>
  <div class="m3-snackbar__actions">
    <button type="button" class="m3-snackbar__action">Undo</button>
    <button
      type="button"
      class="m3-snackbar__dismiss"
      aria-label="Dismiss notification"
      data-m3-snackbar-dismiss
    >
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
      </svg>
    </button>
  </div>
</div>

<!-- Declarative Trigger Button -->
<button
  type="button"
  class="m3-button m3-button--tonal"
  data-m3-snackbar-trigger
  data-m3-snackbar-message="Changes saved to cloud."
  data-m3-snackbar-action="Undo"
  data-m3-snackbar-dismissible="true"
>
  Show Snackbar
</button>
```

## Accessibility

- **Roles:** region / polite live region
- **Keyboard:** Tab moves focus to action or dismiss buttons without stealing initial focus; Escape dismisses the snackbar when focus is inside it
- **ARIA:** Messages announced non-disruptively via announce(msg, 'polite'); Dismiss button uses explicit aria-label="Dismiss notification"; Timer pauses on focusin and pointerenter so assistive tech users have ample time to act
- **Notes:** Reduced motion: Removes slide/scale motion and resolves snackbar transitions to 0ms.

## Design Tokens Used

`--md-sys-color-inverse-surface`, `--md-sys-color-inverse-on-surface`, `--md-sys-color-inverse-primary`, `--md-sys-elevation-level3`, `--md-sys-shape-corner-extra-small`, `--md-sys-motion-easing-fast-spatial`, `--md-sys-motion-duration-fast-spatial`
