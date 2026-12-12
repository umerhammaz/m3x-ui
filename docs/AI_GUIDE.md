# Using M3X UI with AI Coding Assistants

Hand **one URL** to Claude, ChatGPT, Gemini, Cursor, Windsurf, GitHub Copilot, or Codex so the model immediately knows how to load M3X UI from the CDN (or CLI), pick the exact right component for every UI need, and write 100% accurate HTML5, CSS classes, `data-m3-*` attributes, tokens, and JavaScript without guessing or hallucinating.

---

## 1. Choose the Right M3X AI Endpoint

All M3X AI docs are auto-extracted directly from `src/components/`, `src/tokens/`, and `src/core/` via `scripts/build-ai-docs.mjs` — zero stale classes or invented attributes.

| Endpoint | Size | Best For |
| :--- | :--- | :--- |
| **`https://m3x.umer.ai/llms.txt`** | ~8 KB | Official `llmstxt.org` index. Best for **Cursor `@Docs`**, crawlers, and fast component routing (includes CDN drop-in, `window.M3X` API, 9-category quick matrix, and links to all 43 component specs). |
| **`https://m3x.umer.ai/llms-full.txt`** | ~187 KB | **Single-URL complete context.** Best for handing **one link** to Claude, ChatGPT, Gemini, Windsurf, or Codex to generate full multi-component pages in one shot (includes CDN/CLI setup, tokens, full 9-category decision trees, 5 verified copy-paste recipes, DO/DON'T pitfalls, and all 43 component specs). |
| **`https://m3x.umer.ai/ai/components/<name>.md`** | ~3–6 KB each | Focused per-component specification (43 files). Ideal for targeted edits, context-tight chats, and RAG ingestion. |
| **`https://m3x.umer.ai/ai/manifest.json`** | ~184 KB | Structured machine-readable JSON index (CDN URLs, CSS classes, `data-m3-*` attributes, JS exports, controller methods, custom events, accessibility, and decision matrix) for custom agents and MCP tools. |

---

## 2. Plug M3X UI into Your AI Tool

### Claude (Claude.ai, Projects & Claude Code)
- **Single chat:** Paste:
  > Read `https://m3x.umer.ai/llms-full.txt` first, then build a responsive billing settings page using M3X UI via the CDN (`m3x.min.css` + `m3x.min.js`).
- **Claude Projects:** Download `https://m3x.umer.ai/llms-full.txt` and upload it into **Project Knowledge** so every chat in the project natively writes M3X UI.
- **Claude Code (`CLAUDE.md`):** Add to your project's `CLAUDE.md`:
  ```markdown
  ## UI Library: M3X UI (Material 3 Expressive Vanilla Web)
  - Source of truth: https://m3x.umer.ai/llms.txt (index) and https://m3x.umer.ai/llms-full.txt (complete spec).
  - Load via CDN (`https://m3x.umer.ai/cdn/v1/m3x.min.css` + `m3x.min.js`, which auto-inits on `DOMContentLoaded` and exposes `window.M3X`) or install source with `bun cli/m3x.mjs add <name> --registry https://m3x.umer.ai/registry`.
  - Never invent CSS classes or event names; follow the exact markup, `data-m3-*` attributes, and custom events in `llms-full.txt`.
  ```

### ChatGPT (Web & Custom GPTs)
- **Single chat (with browsing enabled):**
  > Fetch `https://m3x.umer.ai/llms-full.txt` and use ONLY the documented M3X UI classes, `data-m3-*` attributes, and `window.M3X` APIs to build my UI as a standalone vanilla HTML file.
- **Custom GPT:** Upload `llms-full.txt` under **Configure → Knowledge** and instruct the GPT to follow the M3X UI Decision Matrix and DO/DON'T rules.

### Gemini (Web, Gemini CLI & Antigravity)
- **Web / Studio:** Reference `https://m3x.umer.ai/llms-full.txt` directly in your prompt (Gemini's large context window easily holds the entire spec in a single turn).
- **Gemini CLI / Workspace (`GEMINI.md`):**
  ```markdown
  Use M3X UI (vanilla HTML5/CSS3/ES6+ Material 3 Expressive).
  Fetch https://m3x.umer.ai/llms-full.txt (or https://m3x.umer.ai/ai/components/<name>.md for single components) before writing UI markup.
  ```

### Cursor (`@Docs` & `.cursor/rules/`)
1. Open **Cursor Settings → Features → Docs → Add new doc** (or type `@Docs` → **Add new doc** in Chat/Composer).
2. Enter URL: `https://m3x.umer.ai/llms.txt` (or `https://m3x.umer.ai/llms-full.txt`) and name it **`M3X UI`**.
3. Reference `@M3X UI` in any Composer prompt.
4. *(Optional)* Add `.cursor/rules/m3x-ui.mdc`:
   ```markdown
   ---
   description: M3X UI Material 3 Expressive vanilla HTML/CSS/JS guidelines
   globs: ["**/*.html", "**/*.css", "**/*.js"]
   ---
   - Follow https://m3x.umer.ai/llms-full.txt for all M3X UI markup, classes, `data-m3-*` attributes, tokens, and `window.M3X` calls.
   - Always include `placeholder=" "` on `.m3-text-field__input` with `<label>` after `<input>`.
   - Always call `M3X.init(container)` after injecting dynamic M3X HTML.
   - Never use inline `on*` attributes; use `addEventListener` and exact documented custom event prefixes (`m3:*`, `m3x:*`, `m3-<name>:*`).
   ```

### Windsurf (Cascade & `.windsurfrules`)
- **In Cascade:** Mention `@web https://m3x.umer.ai/llms-full.txt` in your prompt.
- **Persistent `.windsurfrules`:**
  ```markdown
  Frontend UI uses M3X UI (vanilla HTML5, CSS3 @layer, ES6+ JS).
  Reference https://m3x.umer.ai/llms.txt and https://m3x.umer.ai/llms-full.txt.
  Prefer CDN drop-in (`m3x.min.css` + `m3x.min.js`) for prototypes and `m3x add` CLI for production source ownership.
  ```

### GitHub Copilot & OpenAI Codex
- **GitHub Copilot:** Add the M3X UI instructions to `.github/copilot-instructions.md` referencing `https://m3x.umer.ai/llms-full.txt` and your preferred loading mode (CDN vs CLI).
- **OpenAI Codex (`AGENTS.md`):** Point `AGENTS.md` at `https://m3x.umer.ai/llms.txt` (or local `docs/site/llms-full.txt` when working inside a repo that embeds M3X).

---

## 3. Ready-to-Copy Prompt Templates

### Template 1: Single-File App via Drop-In CDN
```text
Read https://m3x.umer.ai/llms-full.txt first.
Build a complete, self-contained single-file HTML page for a [DESCRIBE APP, e.g., personal habit tracker] using M3X UI from the CDN:
- CSS: https://m3x.umer.ai/cdn/v1/m3x.min.css
- JS: https://m3x.umer.ai/cdn/v1/m3x.min.js
- Initialize with M3X.initTheme() and M3X.init().
- Use a Navigation Rail on desktop + Navigation Bar on mobile, a sticky App Bar, an M3 Theme Controller inside a trailing Side Sheet, and M3X.toast() with Undo on destructive actions.
- Follow every rule in Section 6 (DO / DON'T) and verify all CSS class names, data-m3-* attributes, and custom events against llms-full.txt.
```

### Template 2: SaaS Analytics & Data Table Dashboard
```text
Read https://m3x.umer.ai/llms-full.txt first.
Build a SaaS deployments dashboard using M3X UI (CDN drop-in, light/dark theme support):
- Top sticky App Bar with notification badge icon-button and theme sheet trigger.
- 12-column M3 Layout Grid with 3 KPI Cards (using wavy progress-indicator and badges).
- Search Bar + Filter Chips + Split Button (Export CSV default + JSON/PDF menu).
- Sticky-header sortable & row-selectable Data Table (`data-m3-table`, `data-m3-sort`).
- Wire `m3-table:selection-change` and `m3:select` events to real UI state and `M3X.toast()`.
```

### Template 3: Accessible Settings & Modal Workflow
```text
Read https://m3x.umer.ai/llms-full.txt first.
Create a Workspace Settings page using M3X UI with strict component semantics:
- Use `banner` for persistent sync status, `switch` for immediate preferences, `radio` for 3 exclusive plan tiers, `select` (--outlined) for timezone (8+ options), discrete `slider` for retention days, and `--connected` `button-group` for density.
- Include a "Delete Workspace" button opening a native `<dialog class="m3-dialog">` confirmation (with Cancel autofocused), listening to `m3x:dialog-close`, and showing an Undo snackbar on confirm.
```

### Template 4: Custom Brand Theme (OKLCH Seed)
```text
Read https://m3x.umer.ai/llms-full.txt first.
Build a landing + sign-in card branded with seed color `#006874` using `M3X.applySeedColor('#006874')` and expressive motion (`data-m3-motion="expressive"`).
Use ONLY `--md-sys-color-*`, `--md-sys-spacing-*`, and `.m3-*` typography/shape utilities—zero hardcoded hex colors—so light mode, dark mode, and custom seed overrides remain WCAG AA accessible.
```

### Template 5: Production Copy-Paste Setup via CLI
```text
Read https://m3x.umer.ai/llms-full.txt first.
I am adding M3X UI components to an existing vanilla JS app via the CLI:
`bun cli/m3x.mjs add button dialog text-field select snackbar --registry https://m3x.umer.ai/registry`
Generate only the HTML markup and ES6 module script importing from `./m3x/core/m3x.js` and `./m3x/components/*/*.js` (no CDN tags, no framework dependencies, no inline `on*` handlers).
```

---

## 4. "Where to Use What" Architecture Reference

Choosing the semantically right M3X component prevents accessibility bugs, layout awkwardness, and mismatched interaction physics.

### Overlays — Dialog vs Sheet vs Popover vs Menu vs Tooltip
| Component | Choose When | Blocking / Dismissal | Typical Trigger |
| :--- | :--- | :--- | :--- |
| **`dialog`** | Explicit decision, destructive confirmation, or short focused modal form (`<dialog class="m3-dialog">`) | Blocking modal (top layer, Esc / backdrop unless persistent) | `data-m3-dialog-open="#id"` |
| **`sheet`** | Rich secondary workflow, filters, share drawer, or trailing/leading side inspector keeping page context | Modal bottom drag-to-dismiss or `--side` panel | `data-m3-sheet-open="#id"` |
| **`popover`** | Non-blocking anchored floating card with interactive mini-controls or share settings (`popover="auto"`) | Light-dismiss, non-blocking | `data-m3-popover-target="#id"` |
| **`menu`** | Anchored dropdown list of executable commands, submenus, or checkable view options | Light-dismiss, arrow roving | `data-m3-menu-trigger="#id"` |
| **`tooltip`** | Brief hover/focus plain label (`data-m3-tooltip="..."`) or `--rich` 2–3 line hint | Non-modal hover/focus | `data-m3-tooltip` / `data-m3-tooltip-target` |

### Feedback & Notifications — Snackbar vs Banner & Loading vs Progress
| Component | Choose When | Persistence | Control |
| :--- | :--- | :--- | :--- |
| **`snackbar`** | Ephemeral confirmation toast at viewport edge with optional single Undo action | Auto-dismissing queue (pauses on hover/focus) | `M3X.toast()` / `data-m3-snackbar-trigger` |
| **`banner`** | Important inline top-of-page warning/status (`--tonal`, `--error`) with 1–2 resolution actions | Persistent until resolved or dismissed | Inline / `data-m3-banner-show` |
| **`loading-indicator`** | Short (<5s) indeterminate busy wait using M3 Expressive morphing polygons (`--contained`) | Inline animated | `pause()` / `resume()` / `setShape()` |
| **`progress-indicator`** | Determinate `0–100%` task completion or linear/circular `--wavy` / `--indeterminate` progress | Inline determinate/indeterminate | `setValue(0..100)` / `setWavy()` |

### Navigation — Bar vs Rail vs Drawer vs Tabs vs App Bar vs Breadcrumbs
| Component | Choose When | Viewport / Scope |
| :--- | :--- | :--- |
| **`navigation-bar`** | 3–5 top-level app destinations on compact/mobile viewports | Fixed bottom (pair with `navigation-rail` on desktop) |
| **`navigation-rail`** | 3–7 top-level destinations on medium/expanded screens with expandable labels + optional FAB | Persistent left column |
| **`navigation-drawer`** | 5+ routes, grouped sections, or mobile `--modal` slide-out navigation | Persistent desktop sidebar or modal drawer |
| **`tabs`** | 2–5 peer content views within the **same** page/route | In-page `tablist` + `tabpanel` |
| **`app-bar`** | Top screen header (`--center`, `--medium`, `--large`, `--sticky` scroll elevation) | Top of screen |
| **`breadcrumbs`** | Deep hierarchical ancestry trail (`Home > Docs > Button`) with top-layer `popover` overflow menu | In-page header |

### Actions — Button vs Icon Button vs FAB vs FAB Menu vs Split Button vs Button Group vs Floating Toolbar
| Component | Choose When |
| :--- | :--- |
| **`button`** | Labeled primary/secondary/toggle action or form submit (`--filled`, `--tonal`, `--elevated`, `--outlined`, `--text`, sizes `--xs`–`--xl`) |
| **`icon-button`** | Compact icon-only action or toggle in app bars, cards, or toolbars (always include `aria-label`) |
| **`fab`** | Single highest-emphasis floating creation CTA on a screen (max 1 per view) |
| **`fab-menu`** | Expanding a primary FAB into 2–6 closely related staggered quick actions |
| **`split-button`** | 1 dominant primary action + attached chevron menu for secondary variants |
| **`button-group`** | 2–5 related actions or `--connected` segmented single/multi selection |
| **`floating-toolbar`** | Floating contextual pill bar of 3–6 editor/canvas/selection tools (`--standard`, `--vibrant`, scroll auto-hide) |

### Forms & Selection — Select vs Radio vs Chip vs Switch vs Checkbox vs Slider vs Text Field vs Search Bar
| Component | Choose When |
| :--- | :--- |
| **`select`** | Single choice from **5+ options** inside a form (accessible combobox + hidden input for native `<form>` submit) |
| **`radio`** | Mutually exclusive single choice from **2–5 visible options** inside a form (`m3-radio-group`) |
| **`checkbox`** | Multi-select options (0, 1, or many), consent, or parent/child `data-m3-select-all` inside a submitted form |
| **`switch`** | Immediate binary on/off preference that applies **instantly** (no Save/Submit button) |
| **`chip`** | Interactive `--filter` toggles, removable `--input` tokens, `--assist` actions, or `--suggestion` pills |
| **`slider`** | Continuous, stepped (`data-discrete`), or min–max `--range` numeric input |
| **`text-field`** | Single-line or `--textarea` text/email/password/number input (`filled` default or `--outlined`) |
| **`search-bar`** | Prominent pill search input with optional expandable suggestion view (`data-m3-search-view`) |

### Surfaces, Data Display, Layout & Utilities
- **Surfaces:** `card` (grouped content/media/actions), `accordion` (native `<details>` collapsible sections), `carousel` (scroll-snap visual gallery), `divider` (1px horizontal/vertical rule).
- **Data Display:** `table` (multi-column sortable/selectable data), `list` (1–3 line rows & `--segmented` selectable cards), `badge` (dot or numeric counter on icons), `chip` (interactive filter/input pills), `avatar` (user identity + presence + expressive shapes).
- **Layout:** `layout-grid` (M3 4/8/12-col Window Size Class grid & `.m3-pane-layout--list-detail`), `expressive-shapes` (26 organic SVG polygons + hover morphing + image clipping).
- **Utilities:** `theme-controller` (drop-in Light/Dark, scheme, motion, seed switcher — empty `<section data-m3-theme-controller>` auto-populates), `ripple` (`data-m3-ripple` ink wave), `focus-ring` (explicit 3px keyboard focus indicator).

---

## 5. Top 6 Guardrails for AI-Generated M3X Code

1. **Floating text-field labels:** Always include `placeholder=" "` (single space) on `.m3-text-field__input` and place `<label class="m3-text-field__label">` **after** `<input>` inside `.m3-text-field__field`.
2. **Dynamic DOM initialization:** Always call `M3X.init(container)` (or `initAll(container)`) after inserting M3X HTML dynamically. Initialization is `WeakMap`-guarded and safe to re-run.
3. **Native semantics first:** Use `<dialog class="m3-dialog">` (not `<div>`) and `<details class="m3-accordion__item">` + `<summary class="m3-accordion__trigger">`.
4. **Exact custom event names:** M3X uses three prefixes depending on the component family — `m3:*` (e.g. `m3:change`, `m3:tabs-change`), `m3x:*` (e.g. `m3x:dialog-close`, `m3x:sheet-open`, `m3x:menu-select`), and `m3-<name>:*` (e.g. `m3-chip:change`, `m3-list:change`, `m3-table:sort`). Always check `llms-full.txt` or `ai/components/<name>.md`.
5. **Accessible icons:** Every `.m3-icon-button` and non-extended `.m3-fab` must have an `aria-label`; decorative `<svg class="m3-icon">` elements must have `aria-hidden="true"`.
6. **Token-driven theming:** Use `var(--md-sys-color-*)` and `var(--md-sys-spacing-*)` instead of hardcoded hex colors so Light/Dark mode, curated schemes (`baseline`, `berry`, `ocean`, `forest`), and `M3X.applySeedColor()` work seamlessly.

---

## 6. Regenerating the AI Documentation

Run the zero-dependency generator (works identically on **Bun 1.x** and **Node.js 18+**):

```bash
bun scripts/build-ai-docs.mjs
# or
node scripts/build-ai-docs.mjs
```

Programmatic integration (e.g. from `scripts/build-pages.mjs`):

```js
import { buildAiDocs } from './build-ai-docs.mjs';

const summary = buildAiDocs({
  rootDir: REPO_ROOT,
  outDir: distDir,              // defaults to <rootDir>/docs/site
  baseUrl: 'https://m3x.umer.ai',
});
```

Outputs generated into `outDir`:
- `llms.txt`
- `llms-full.txt`
- `ai/manifest.json`
- `ai/components/<name>.md` (all 43 components)
