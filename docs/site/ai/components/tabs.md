# Tabs (`tabs`)

> Material 3 Expressive Primary and Secondary Tabs with spring-animated sliding active indicator bar, roving tabindex Arrow/Home/End navigation, and automatic tabpanel switching.

- **Category:** Navigation
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/tabs.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/tabs.min.js`
- **CLI Install:** `npx m3x add tabs --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Peer views on one page (`primary` default, `--secondary`, `--scrollable`) with spring-sliding active indicator and full WAI-ARIA `tablist`/`tabpanel` keyboard navigation.
- **Avoid when:** Global top-level app navigation (`navigation-bar`/`navigation-rail`) or collapsible vertical FAQ sections (`accordion`).
- **Alternatives:** `button-group`, `navigation-bar`, `accordion`
- **Pairs well with:** `app-bar`, `card`, `list`, `table`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `content-toolbar`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-leading`, `app-bar-search`, `app-bar-trailing`, `nav-primary`, `nav-footer`, `account-menu`
- **Sizing:** 48px tab strip switching 2–5 peer views within the same route.
- **Max Per Region:** `page-header`: max 1, `content-toolbar`: max 1
- **Anti-Patterns:** Never use tabs for top-level app navigation (use rail/drawer/bar). Never cram tabs inside .m3-app-bar__row.

## CSS Classes

- **Root / Containers:** `.m3-card`, `.m3-state-layer`, `.m3-tabs`
- **Modifiers:** `.m3-tabs--pill`, `.m3-tabs--scrollable`, `.m3-tabs--secondary`
- **Elements:** `.m3-tabs__content`, `.m3-tabs__indicator`, `.m3-tabs__panel`, `.m3-tabs__panels`, `.m3-tabs__tab`, `.m3-tabs__tablist`
- **State Classes:** `.is-active`, `.is-positioned`, `.is-ready`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-until-found`
- **Other `data-*`:** `data-value`

## JavaScript API & Events

- **Exports:** `createTabs(el, opts = {})`, `initTabs(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'tabs')`
- **Controller Methods / Props:** `el`, `getActiveIndex()`, `select()`, `updateIndicator()`, `destroy()`
- **Custom Events:** `m3:tabs-change` (`detail: { index, tab, panel: activePanel }`)

## Minimal Working HTML

```html
<div class="m3-tabs">
  <div class="m3-tabs__tablist" role="tablist" aria-label="Account sections">
    <button
      type="button"
      id="tab-overview"
      class="m3-tabs__tab is-active"
      role="tab"
      aria-selected="true"
      aria-controls="panel-overview"
      tabindex="0"
    >
      <span class="m3-tabs__content">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
        </svg>
        <span>Overview</span>
      </span>
    </button>

    <button
      type="button"
      id="tab-explore"
      class="m3-tabs__tab"
      role="tab"
      aria-selected="false"
      aria-controls="panel-explore"
      tabindex="-1"
    >
      <span class="m3-tabs__content">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z" />
        </svg>
        <span>Explore</span>
      </span>
    </button>

    <button
      type="button"
      id="tab-saved"
      class="m3-tabs__tab"
      role="tab"
      aria-selected="false"
      aria-controls="panel-saved"
      tabindex="-1"
    >
      <span class="m3-tabs__content">
        <svg class="m3-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z" />
        </svg>
        <span>Saved</span>
      </span>
    </button>

    <span class="m3-tabs__indicator" aria-hidden="true"></span>
  </div>

  <div class="m3-tabs__panels">
    <div id="panel-overview" class="m3-tabs__panel" role="tabpanel" aria-labelledby="tab-overview">
      Overview content highlights recent activity and pinned metrics.
    </div>
    <div id="panel-explore" class="m3-tabs__panel" role="tabpanel" aria-labelledby="tab-explore" hidden>
      Explore curated collections and expressive layouts.
    </div>
    <div id="panel-saved" class="m3-tabs__panel" role="tabpanel" aria-labelledby="tab-saved" hidden>
      Saved items appear here for quick access across devices.
    </div>
  </div>
</div>
```

## Accessibility

- **Roles:** tablist / tab / tabpanel
- **Keyboard:** ArrowLeft / ArrowRight moves focus and activates adjacent enabled tabs (RTL-aware); Home / End jumps to the first or last enabled tab; Tab moves focus out of the tablist into the active tabpanel (panel exposes tabindex="0" when it lacks focusable elements)
- **ARIA:** Tabs expose role="tab", aria-selected, and aria-controls pointing to their panel ID; Panels expose role="tabpanel", aria-labelledby, and hidden state synchronization; Supports beforematch auto-activation when panels use hidden="until-found"

## Design Tokens Used

`--md-sys-color-surface`, `--md-sys-color-on-surface`, `--md-sys-color-on-surface-variant`, `--md-sys-color-primary`, `--md-sys-color-surface-container-highest`, `--md-sys-typescale-title-small-font`, `--md-sys-typescale-title-small-emphasized-weight`, `--md-sys-typescale-body-medium-font`, `--md-sys-color-disabled-content`, `--md-sys-motion-fast-spatial`, `--md-sys-motion-fast-effects`
