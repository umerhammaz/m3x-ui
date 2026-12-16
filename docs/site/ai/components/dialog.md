# Dialog (`dialog`)

> Native top-layer modal dialog supporting basic 28px rounded dialogs and fullscreen dialogs with spring entrance/exit transitions, backdrop light-dismiss, focus return, and scroll containment.

- **Category:** Overlays
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/dialog.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/dialog.min.js`
- **CLI Install:** `npx m3x add dialog --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Interrupting the user for an explicit decision (Delete confirmation, Discard draft) or short focused modal form using native `<dialog class="m3-dialog">` (`--centered`, `--fullscreen`, `data-m3-dialog-open`).
- **Avoid when:** Non-blocking supporting panels (`sheet`), anchored info popups (`popover`), or command lists (`menu`).
- **Alternatives:** `sheet`, `popover`, `banner`, `snackbar`
- **Pairs well with:** `button`, `text-field`, `select`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `page-header`, `content-toolbar`, `main-content`, `account-menu`
- **Sizing:** Native <dialog> top-layer modal: 280–560px width (--centered/default) or 100dvw (--fullscreen).
- **Max Per Region:** `overlay`: max 1
- **Anti-Patterns:** Never stack dialogs or use <div class="m3-dialog"> instead of native <dialog>. Never use dialog for non-blocking inspectors (use sheet).

## CSS Classes

- **Root / Containers:** `.m3-dialog`, `.m3-state-layer`
- **Modifiers:** `.m3-dialog--centered`, `.m3-dialog--fullscreen`, `.m3-dialog--scrollable`
- **Elements:** `.m3-dialog__action`, `.m3-dialog__action--filled`, `.m3-dialog__action--tonal`, `.m3-dialog__actions`, `.m3-dialog__close`, `.m3-dialog__content`, `.m3-dialog__header`, `.m3-dialog__icon`, `.m3-dialog__title`, `.m3-dialog__topbar`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-dialog-close`, `data-m3-dialog-open`, `data-m3-dialog-persistent`, `data-m3-dialog-value`

## JavaScript API & Events

- **Exports:** `createDialog(el)`, `initDialog(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'dialog')`
- **Controller Methods / Props:** `el`, `open()`, `close()`, `isOpen()`, `destroy()`
- **Custom Events:** `m3x:dialog-open`; `m3x:dialog-close` (`detail: { returnValue }`)

## Minimal Working HTML

```html
<!-- Trigger Button -->
<button type="button" class="m3-button m3-button--filled" data-m3-dialog-open="#example-dialog">
  Open Basic Dialog
</button>

<!-- Native Modal Dialog (Material 3 Expressive) -->
<dialog id="example-dialog" class="m3-dialog" closedby="any" aria-labelledby="example-dialog-title">
  <div class="m3-dialog__header">
    <div class="m3-dialog__icon" aria-hidden="true">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
      </svg>
    </div>
    <h2 id="example-dialog-title" class="m3-dialog__title">Discard draft?</h2>
  </div>
  <div class="m3-dialog__content">
    <p>Unsaved edits to this document will be permanently removed and cannot be recovered.</p>
  </div>
  <div class="m3-dialog__actions">
    <button type="button" class="m3-dialog__action" data-m3-dialog-close data-m3-dialog-value="cancel" autofocus>
      Cancel
    </button>
    <button type="button" class="m3-dialog__action m3-dialog__action--filled" data-m3-dialog-close data-m3-dialog-value="discard">
      Discard
    </button>
  </div>
</dialog>
```

## Accessibility

- **Roles:** dialog (native <dialog> modal)
- **Keyboard:** Escape triggers cancel and animated dismissal (unless persistent); Tab cycles exclusively inside the modal dialog while background page is inert; Focus automatically returns to the invoking trigger upon close
- **ARIA:** Uses native <dialog> via showModal() (omits redundant role="dialog" / aria-modal); Requires aria-labelledby pointing at dialog title or aria-label; Safe/cancel button receives autofocus on destructive confirmations; Prevents background scrolling cleanly via overscroll-behavior: contain on dialog and ::backdrop
- **Notes:** Reduced motion: Disables scale/translate motion and resolves dialog and backdrop transitions to 0ms.

## Design Tokens Used

`--md-sys-color-surface-container-high`, `--md-sys-color-surface`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary`, `--md-sys-color-secondary`, `--md-sys-color-scrim`, `--md-sys-shape-corner-extra-large`, `--md-sys-elevation-level3`, `--md-sys-motion-easing-default-spatial`, `--md-sys-motion-duration-default-spatial`
