# M3X UI — Material 3 Expressive for Vanilla JavaScript

**M3X UI** is a copy-and-paste UI component ecosystem inspired by **shadcn/ui** and designed strictly for the **vanilla web** (HTML5, CSS3, ES6+ JavaScript) using Google's **Material 3 Expressive** design language.

> **Disclaimer:** M3X UI is an independent, open-source community implementation built from public Material 3 Expressive specifications. It is **not** an official Google library. (Google's official `@material/web` Web Components package is currently in maintenance mode and does not implement Material 3 Expressive.)

---

## Core Philosophy

- **You own the code:** Every component lives in clean, readable HTML, CSS, and ES6+ JS source files that you copy directly into your codebase—never locked behind a black-box package or framework runtime.
- **Zero framework dependencies:** No React, Next.js, Vue, Angular, Svelte, TypeScript, JSX, or npm runtime dependencies. Works directly in plain `<script type="module">` HTML pages or classic `<script>` drop-ins.
- **Authentic Material 3 Expressive:**
  - Exact **49 Light & Dark color roles** (`surface-container-lowest` through `highest`, fixed accents, state layers `0.08`/`0.10`/`0.16`, OKLCH seed color theme generator).
  - Exact **30-style type scale** (15 Baseline + 15 Emphasized weights).
  - Exact **10-level corner radius scale** (`0px` to `48px` + `9999px` full pill) plus **35 official Material 3 Expressive shapes** (`Cookie`, `Burst`, `SoftBurst`, `Clover`, `Flower`, `Ghostish`, `Arch`, etc.) with smooth path morphing.
  - Mathematically generated CSS `linear(...)` spring physics for Expressive & Standard spatial/effect tokens (`800/0.6`, `380/0.8`, `200/0.8`, etc.) plus velocity-preserving JS springs for gestures.
  - True M3 Expressive components: 5-tier morphing Buttons (`XS`–`XL`), Split Buttons, Connected Button Groups, FAB Menus, Floating Toolbars, Wavy Progress Indicators, **7-shape morphing Loading Indicators**, Segmented Lists, and Vibrant Menus.

---

## Quick Start

### Option 1: Zero-Build External CDN Drop-In

Drop M3X UI directly into any static HTML page with zero build tooling:

```html
<link rel="stylesheet" href="https://m3x.umer.ai/cdn/v1/m3x.min.css">
<script src="https://m3x.umer.ai/cdn/v1/m3x.min.js"></script>
<!-- Auto-initializes M3X.init(document) on DOMContentLoaded and exposes window.M3X -->
```

- **ESM Bundle:** `https://m3x.umer.ai/cdn/v1/m3x.esm.min.js` (`import M3X from '...'`)
- **Modular Per-Component Assets:** `https://m3x.umer.ai/cdn/v1/tokens/tokens.min.css`, `components/<name>.min.css`, and `components/<name>.min.js` (interactive component bundles import shared `../core/m3x.min.js`, `../core/spring.min.js`, and `../core/theme.min.js` to preserve runtime singletons with zero core duplication)
- **Channels & Integrity:** `/cdn/v1/` (major), `/cdn/v1.0.0/` (immutable with SHA-384 SRI hashes in [`cdn/manifest.json`](https://m3x.umer.ai/cdn/manifest.json)), and `/cdn/latest/`

### Option 2: Use the Zero-Dependency CLI (`npx m3x` / `cli/m3x.mjs`)

```bash
# Initialize m3x.json + tokens + core helpers from local or public registry
npx m3x init
# Or pull directly from the live public registry:
npx m3x add button --registry https://m3x.umer.ai/registry

# List all 43 available components across 9 categories
npx m3x list

# Add components (automatically resolves dependencies like fab-menu -> fab)
npx m3x add button split-button fab-menu dialog slider tabs

# Preview changes without writing files
npx m3x add sheet --dry-run

# Compare your customized local component against the registry
npx m3x diff button

# Generate a custom M3 color theme from any brand seed hex
npx m3x theme "#006874"
```

When running directly inside this repository, you can also invoke `bun cli/m3x.mjs <command>` or `node cli/m3x.mjs <command>`.

### Option 3: Browse Online or Serve Locally

- **Live Playground & Registry:** [https://m3x.umer.ai](https://m3x.umer.ai)
- **Starter App Demo:** [https://m3x.umer.ai/examples/starter-app/](https://m3x.umer.ai/examples/starter-app/)
- **AI-Ready Reference (`llmstxt.org`):** [`/llms.txt`](https://m3x.umer.ai/llms.txt), [`/llms-full.txt`](https://m3x.umer.ai/llms-full.txt), [`/ai/manifest.json`](https://m3x.umer.ai/ai/manifest.json), and per-component specs under `/ai/components/<name>.md`

Or serve the repository locally and open `docs/site/` in your browser:

```powershell
# Using Bun
bun scripts/serve.mjs --port 4173
# Or using Node.js 18+
node scripts/serve.mjs --port 4173
```

Open `http://127.0.0.1:4173/docs/site/` to browse all 43 components, test variants interactively, customize design tokens live, and copy HTML/CSS/JS directly.

---

## Component Catalog (43 Components Across 9 Categories)

| Category | Components |
| :--- | :--- |
| **Actions** (7) | `button`, `icon-button`, `button-group`, `split-button`, `fab`, `fab-menu`, `floating-toolbar` |
| **Forms and Inputs** (7) | `text-field`, `checkbox`, `radio`, `switch`, `slider`, `select`, `search-bar` |
| **Navigation** (6) | `app-bar`, `navigation-bar`, `navigation-rail`, `navigation-drawer`, `tabs`, `breadcrumbs` |
| **Surfaces and Containers** (4) | `card`, `divider`, `accordion`, `carousel` |
| **Feedback and Notifications** (4) | `progress-indicator`, `loading-indicator`, `snackbar`, `banner` |
| **Overlays** (5) | `dialog`, `sheet`, `menu`, `tooltip`, `popover` |
| **Data Display** (5) | `badge`, `chip`, `list`, `avatar`, `table` |
| **Layout and Structure** (2) | `layout-grid`, `expressive-shapes` |
| **Utilities** (3) | `ripple`, `theme-controller`, `focus-ring` |

---

## Project Structure

```text
.
├── cli/m3x.mjs                  # Zero-dependency shadcn-style CLI (`npx m3x`)
├── docs/
│   ├── ARCHITECTURE.md          # Research & 3-Step Protocol design decisions
│   └── site/                    # Vanilla HTML/CSS/JS Docs & Token Studio
├── examples/
│   ├── cdn-demo/                # Zero-build External CDN demo
│   └── starter-app/             # Plain HTML/CSS/JS consumer app demo
├── registry/                    # Generated shadcn-compatible JSON registry
├── scripts/
│   ├── generate-springs.mjs     # Exact damped harmonic oscillator CSS linear() generator
│   ├── build-registry.mjs       # Validates & builds registry/ and docs bundles
│   ├── build-cdn.mjs            # Generates versioned External CDN + SHA-384 SRI manifest
│   ├── build-ai-docs.mjs        # Generates llms.txt, llms-full.txt, ai/manifest.json & specs
│   ├── build-pages.mjs          # Outputs Cloudflare Pages dist/ bundle (Node 18+ & Bun 1.x)
│   └── serve.mjs                # Hardened local static server
├── src/
│   ├── tokens/                  # Exact M3 Expressive CSS custom property layers
│   ├── core/                    # Shared vanilla ES6+ helpers (m3x.js, spring.js, theme.js)
│   └── components/              # Single source of truth for all 43 components
└── tests/                       # Automated spec, security, & CLI tests
```

---

## Verification & Build

All build scripts run identically on **Node 18+** and **Bun 1.x** with zero npm dependencies:

```powershell
bun scripts/generate-springs.mjs
npm run build:all              # runs build:registry, build:cdn, build:ai, and build:pages
node scripts/build-pages.mjs   # outputs dist/ for Cloudflare Pages
bun test tests/registry-and-cli.test.mjs
```
