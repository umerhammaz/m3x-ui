# Avatar (`avatar`)

> Material 3 Expressive avatar component spanning five sizes (24px–80px), image and initials/icon fallbacks, six organic shape silhouettes (circle, squircle, cookie, clover, arch, soft-burst), and unclipped presence indicators.

- **Category:** Data Display
- **Runtime:** CSS-only (no JS required)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/avatar.min.css`
- **CDN JS:** None (CSS-only)
- **CLI Install:** `npx m3x add avatar --registry https://m3x.umer.ai/registry`

## When to Use

- **Use when:** Representing people, teams, or workspaces (`--xs`–`--xl`) with photos, initials, presence dots (`--online`/`--away`/`--busy`/`--offline`), expressive polygon shapes (`--cookie`/`--clover`/`--squircle`), or stacked `.m3-avatar-group`.
- **Avoid when:** Decorative brand shapes without entity identity (`expressive-shapes`) or unread numeric counts (`badge`).
- **Alternatives:** `expressive-shapes`, `badge`
- **Pairs well with:** `list`, `card`, `app-bar`, `chip`, `popover`

## Placement & Sizing

- **Allowed Regions:** `app-bar-trailing`, `nav-footer`, `main-content`, `account-menu`, `overlay`
- **Forbidden Regions:** `app-bar-search`, `content-toolbar`
- **Sizing:** 24px (--xs), 32px (--sm), 40px (--md, ideal for .m3-app-bar__account), 56px (--lg), 80px (--xl).
- **Max Per Region:** `app-bar-trailing`: max 1, `nav-footer`: max 1, `account-menu`: max 1
- **Anti-Patterns:** Never render account trigger avatars in BOTH .m3-app-bar__account and .m3-navigation-drawer__footer simultaneously. Never show .m3-search-bar__avatar when a header account trigger exists.

## CSS Classes

- **Root / Containers:** `.m3-avatar`, `.m3-avatar-group`, `.m3-avatar-row`
- **Modifiers:** `.m3-avatar--arch`, `.m3-avatar--circle`, `.m3-avatar--clover`, `.m3-avatar--cookie`, `.m3-avatar--lg`, `.m3-avatar--md`, `.m3-avatar--secondary`, `.m3-avatar--sm`, `.m3-avatar--soft-burst`, `.m3-avatar--squircle`, `.m3-avatar--surface`, `.m3-avatar--tertiary`, `.m3-avatar--xl`, `.m3-avatar--xs`
- **Elements:** `.m3-avatar__img`, `.m3-avatar__initials`, `.m3-avatar__media`, `.m3-avatar__status`, `.m3-avatar__status--away`, `.m3-avatar__status--busy`, `.m3-avatar__status--offline`, `.m3-avatar__status--online`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** None

## JavaScript API & Events

- Pure CSS component — no JavaScript initialization required.

## Minimal Working HTML

```html
<div class="m3-avatar-row" role="group" aria-label="Avatar sizes, shapes, and presence states">
  <!-- Size scale XS (24px) to XL (80px) -->
  <span class="m3-avatar m3-avatar--xs">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">A</span>
    </span>
  </span>

  <span class="m3-avatar m3-avatar--sm m3-avatar--secondary">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">BL</span>
    </span>
  </span>

  <span class="m3-avatar m3-avatar--md">
    <span class="m3-avatar__media">
      <img
        class="m3-avatar__img"
        src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' fill='%236750A4'/%3E%3Ccircle cx='40' cy='31' r='14' fill='%23EADDFF'/%3E%3Cpath d='M16 74c2-15 13-24 24-24s22 9 24 24' fill='%23EADDFF'/%3E%3C/svg%3E"
        alt="Jordan Lee"
      />
    </span>
    <span class="m3-avatar__status m3-avatar__status--online" role="img" aria-label="Online"></span>
  </span>

  <span class="m3-avatar m3-avatar--lg m3-avatar--squircle m3-avatar--tertiary">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">MR</span>
    </span>
    <span class="m3-avatar__status m3-avatar__status--away" role="img" aria-label="Away"></span>
  </span>

  <span class="m3-avatar m3-avatar--xl m3-avatar--cookie">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">EK</span>
    </span>
    <span class="m3-avatar__status m3-avatar__status--busy" role="img" aria-label="Do not disturb"></span>
  </span>

  <!-- Expressive shapes: clover, arch, soft-burst -->
  <span class="m3-avatar m3-avatar--lg m3-avatar--clover m3-avatar--secondary">
    <span class="m3-avatar__media">
      <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" />
      </svg>
    </span>
  </span>

  <span class="m3-avatar m3-avatar--lg m3-avatar--arch m3-avatar--tertiary">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">AR</span>
    </span>
  </span>

  <span class="m3-avatar m3-avatar--lg m3-avatar--soft-burst">
    <span class="m3-avatar__media">
      <span class="m3-avatar__initials">SB</span>
    </span>
  </span>
</div>
```

## Accessibility

- **Roles:** img (on informative status dots with aria-label)
- **Keyboard:** Non-interactive display element; wrap in a native <button> or <a> with .m3-focus-ring--within when clickable
- **ARIA:** alt (mandatory on avatar <img>); aria-hidden="true" (on decorative fallback SVG icons)
- **Notes:** Always supply descriptive alt text on photo <img> elements or aria-hidden="true" when paired beside visible user names. Status dots include role="img" and explicit aria-label so status is never conveyed by color alone.

## Design Tokens Used

`--md-sys-color-primary-container`, `--md-sys-color-on-primary-container`, `--md-sys-color-secondary-container`, `--md-sys-color-on-secondary-container`, `--md-sys-color-tertiary-container`, `--md-sys-color-on-tertiary-container`, `--md-sys-color-surface`, `--md-sys-color-primary`, `--md-sys-color-tertiary`, `--md-sys-color-error`, `--md-sys-color-outline`, `--md-sys-shape-corner-large`, `--md-sys-shape-corner-full`
