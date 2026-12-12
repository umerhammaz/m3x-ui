# M3X UI — Material 3 Expressive for Vanilla JavaScript

**M3X UI** is a copy-and-paste UI component ecosystem inspired by **shadcn/ui** and designed strictly for the **vanilla web** (HTML5, CSS3, ES6+ JavaScript) using Google's **Material 3 Expressive** design language.

> **Disclaimer:** M3X UI is an independent, open-source community implementation built from public Material 3 Expressive specifications. It is **not** an official Google library. (Google's official `@material/web` Web Components package is currently in maintenance mode and does not implement Material 3 Expressive.)

---

## Core Philosophy

- **You own the code:** Every component lives in clean, readable HTML, CSS, and ES6+ JS source files that you copy directly into your codebase—never locked behind a black-box package or framework runtime.
- **Zero framework dependencies:** No React, Next.js, Vue, Angular, Svelte, TypeScript, JSX, or npm runtime dependencies. Works directly in plain `<script type="module">` HTML pages.
- **Authentic Material 3 Expressive:**
  - Exact 40+ Light & Dark color roles (`surface-container-lowest` through `highest`, fixed accents, state layers `0.08`/`0.10`/`0.16`, OKLCH seed color theme generator).
  - Exact 30-style type scale (15 Baseline + 15 Emphasized weights).
  - Exact 10-level corner radius scale (`0px` to `48px` + `9999px` full pill) plus 24+ organic Expressive shapes (`Cookie`, `Burst`, `SoftBurst`, `Clover`, `Flower`, `Ghostish`, `Arch`, etc.).
  - Mathematically generated CSS `linear(...)` spring physics for Expressive & Standard spatial/effect tokens (`800/0.6`, `380/0.8`, `200/0.8`, etc.) plus velocity-preserving JS springs for gestures.
  - True M3 Expressive components: 5-tier morphing Buttons (`XS`–`XL`), Split Buttons, Connected Button Groups, FAB Menus, Floating Toolbars, Wavy Progress Indicators, Shape-Morphing Loading Indicators, Segmented Lists, and Vibrant Menus.

---

## Quick Start

### Option 1: Browse Online or Serve Locally

- **Live Playground & Registry:** [https://m3x.umer.ai](https://m3x.umer.ai)
- **Starter App Demo:** [https://m3x.umer.ai/examples/starter-app/](https://m3x.umer.ai/examples/starter-app/)

Or serve the repository locally and open `docs/site/` in your browser:

```powershell
# Using Bun
bun scripts/serve.mjs --port 4173
# Or using Node.js 18+
node scripts/serve.mjs --port 4173
```

Open `http://127.0.0.1:4173/docs/site/` to browse all 43 components, test variants interactively, customize design tokens live, and copy HTML/CSS/JS directly.

### Option 2: Use the Zero-Dependency CLI (`cli/m3x.mjs`)

```bash
# Initialize m3x.json + tokens + core helpers from local or public registry
bun cli/m3x.mjs init
# Or pull directly from the live public registry:
bun cli/m3x.mjs add button --registry https://m3x.umer.ai/registry

# List all available components across 9 categories
bun cli/m3x.mjs list

# Add components (automatically resolves dependencies like fab-menu -> fab)
bun cli/m3x.mjs add button split-button fab-menu dialog slider tabs

# Preview changes without writing files
bun cli/m3x.mjs add sheet --dry-run

# Compare your customized local component against the registry
bun cli/m3x.mjs diff button

# Generate a custom M3 color theme from any brand seed hex
bun cli/m3x.mjs theme "#006874"
```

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
├── cli/m3x.mjs                  # Zero-dependency shadcn-style CLI
├── docs/
│   ├── ARCHITECTURE.md          # Research & 3-Step Protocol design decisions
│   └── site/                    # Vanilla HTML/CSS/JS Docs & Token Studio
├── examples/starter-app/        # Plain HTML/CSS/JS consumer app demo
├── registry/                    # Generated shadcn-compatible JSON registry
├── scripts/
│   ├── generate-springs.mjs     # Exact damped harmonic oscillator CSS linear() generator
│   ├── build-registry.mjs       # Validates & builds registry/ and docs bundles
│   └── serve.mjs                # Hardened local static server
├── src/
│   ├── tokens/                  # Exact M3 Expressive CSS custom property layers
│   ├── core/                    # Shared vanilla ES6+ helpers (m3x.js, spring.js, theme.js)
│   └── components/              # Single source of truth for all 43 components
└── tests/                       # Automated spec, security, & CLI tests
```

---

## Verification & Build

```powershell
bun scripts/generate-springs.mjs
bun scripts/build-registry.mjs
node scripts/build-pages.mjs   # outputs dist/ for Cloudflare Pages
bun test tests/registry-and-cli.test.mjs
```
