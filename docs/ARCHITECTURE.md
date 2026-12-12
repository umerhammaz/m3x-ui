# M3X UI Architecture & Research Report

## 1. Research Summary

### 1.1 Official Google Material 3 Expressive Specifications
Material 3 Expressive extends Material Design 3 with physics-driven spring motion, editorial emphasized typography, expanded geometry, and expressive component ergonomics:
- **Motion Physics:** Moves from cubic-bezier duration curves to damped harmonic oscillator springs split across **Spatial** (`stiffness` + `damping` with intentional overshoot in Expressive mode) and **Effects** (critically damped `damping: 1`, zero bounce):
  - Expressive Spatial: `fast` (`800, 0.6`), `default` (`380, 0.8`), `slow` (`200, 0.8`).
  - Standard Spatial: `fast` (`1400, 0.9`), `default` (`700, 0.9`), `slow` (`300, 0.9`).
  - Effects (Shared): `fast` (`3800, 1.0`, ~149ms), `default` (`1600, 1.0`, ~230ms), `slow` (`800, 1.0`, ~326ms).
- **Typography Scale (30 Styles):** 15 baseline styles paired with 15 **emphasized** styles using higher font weights across `Display`, `Headline`, `Title`, `Body`, and `Label`.
- **Shape System:** 10 corner radius tokens (`0dp`, `4dp`, `8dp`, `12dp`, `16dp`, `20dp` large-increased, `28dp`, `32dp` extra-large-increased, `48dp` extra-extra-large, `full`) plus organic Expressive polygon shapes (`Cookie`, `Burst`, `SoftBurst`, `Clover`, `Ghostish`, `Arch`, `Flower`, etc.).
- **Expressive Component Anatomy:** 5-tier button heights (`32/40/56/96/136px`) with pressed and toggle shape morphing, Connected Button Groups, Split Buttons, Floating Toolbars (Standard/Vibrant), FAB Menus (2–6 staggered items), Wavy Linear & Circular Progress Indicators, Shape-Morphing Loading Indicators, Segmented Lists, and Vibrant Menus.

### 1.2 Official Web Ecosystem Status (`@material/web`)
Google's official Web Components repository (`material-components/material-web`) entered maintenance mode pending new maintainers and does **not** implement Material 3 Expressive components or spring physics tokens. Furthermore, Shadow DOM encapsulation in traditional web component packages breaks standard CSS theming, form participation ergonomics, and shadcn-style copy-and-paste source ownership. M3X UI is therefore implemented cleanly as an independent community ecosystem built directly on native HTML5, CSS `@layer`, CSS custom properties, and Light-DOM ES6+ modules.

### 1.3 shadcn/ui Registry & Ownership Philosophy
Instead of shipping compiled packages inside `node_modules`, shadcn/ui distributes component source files via JSON manifests (`registry.json` + per-item JSONs) paired with a project config (`components.json`) and a CLI that resolves `registryDependencies` and copies raw source directly into the developer's repository.

---

## 2. 3-Step Protocol Decisions

### Decision 1: Component DOM & Style Architecture

| Approach | Style Isolation | Form & Accessibility Integration | Copy-Paste Ownership | Bundle / Complexity |
| :--- | :--- | :--- | :--- | :--- |
| **A. Shadow DOM Web Components** | Strong via ShadowRoot | Requires `ElementInternals` boilerplate; breaks global CSS selectors | High ceremony; hard to restyle internals | Medium-High |
| **B. Unlayered Global CSS + Ad-hoc Scripts** | Prone to specificity collisions | Native HTML works out of the box | Very simple | Low, fragile cascade |
| **C. Light-DOM Semantic HTML + CSS `@layer` + Progressive ES6** | Predictable cascade (`m3.tokens` → `m3.components`) without Shadow DOM barriers | Native `<button>`, `<input>`, `<dialog>`, `<details>`, `popover`, standard ARIA | Clean, inspectable HTML/CSS/JS files | Very Low, anti-fragile |

**Hybrid Model Selected:** Semantic Light-DOM HTML5 with `m3-` prefixes + CSS `@layer m3.tokens, m3.base, m3.components, m3.utilities;` + standalone ES6 modules (`WeakMap` instance tracking + `AbortController` teardown). Zero Shadow DOM friction while keeping cascade isolation rock-solid.

### Decision 2: Material 3 Expressive Spring Physics

| Approach | Accuracy to M3 Springs | Gesture Continuity | Performance & Footprint | Maintainability |
| :--- | :--- | :--- | :--- | :--- |
| **A. CSS `cubic-bezier()` approximations** | Poor (cannot overshoot cleanly) | None | Tiny | Simple |
| **B. Full JS `requestAnimationFrame` engine for every hover/click** | Exact | Full | Heavy main-thread churn | Over-engineered |
| **C. Exact precomputed CSS `linear()` springs + ~60-line JS drag spring** | Exact harmonic oscillator analytical curve | Real pointer velocity handoff for sheets/sliders | Compositor-only for UI states; zero idle JS | Minimal & deterministic |

**Hybrid Model Selected:** Exact damped harmonic oscillator curves generated via `scripts/generate-springs.mjs` into CSS `linear(...)` custom properties with `cubic-bezier` fallbacks and `prefers-reduced-motion: reduce` overrides, paired with `src/core/spring.js` solely for pointer-velocity drag gestures.

### Decision 3: Color Theming & State Layers

| Approach | Spec Fidelity | Dynamic Brand Seeds | Runtime Dependencies | Browser Safety |
| :--- | :--- | :--- | :--- | :--- |
| **A. Static Baseline CSS variables only** | 100% for `#6750A4` | None | Zero | Universal |
| **B. Runtime `@material/material-color-utilities` dependency** | High | Full HCT | External dependency (~40KB+) | Needs bundler/CDN |
| **C. Exact Static Baseline/Curated CSS + `color-mix()` State Layers + Zero-Dep OKLCH Seed Generator** | 100% exact baseline + perceptual custom seeds | Live CSS token overrides & CLI generator | Zero | Pure native CSS + small ES module |

**Hybrid Model Selected:** Exact M3 Light & Dark baseline hex tokens plus curated Expressive schemes (`berry`, `ocean`, `forest`) in `src/tokens/colors.css`, native `color-mix(in srgb, ...)` for `0.08`/`0.10`/`0.16` state layers, and `src/core/theme.js` for zero-dependency OKLCH tonal generation + WCAG contrast auditing.

### Decision 4: Registry, CLI & Documentation Security

| Concern | Naive Approach | Hardened Hybrid Model |
| :--- | :--- | :--- |
| **CLI File Writes** | Direct `path.join(cwd, name)` | Strict component ID regex `/^[a-z0-9-]+$/`, path containment verification (`resolved.startsWith(root + sep)`), `--dry-run`, `--overwrite` guard, zero shell execution (`exec`/`spawn` banned). |
| **Remote Registry Fetch** | Unrestricted `fetch(url)` | Allow only `https://` remote URLs or local workspace paths; reject `javascript:`, `file:` abuse, and malformed manifests. |
| **Docs Preview & Syntax Highlighting** | `innerHTML` string interpolation / complex regexes | Pre-escaped single-pass ReDoS-free tokenizer + safe DOM construction (`createElement`/`textContent`/`<template>`), zero `eval`/`new Function`/inline `on*` handlers. |

---

## 3. Incremental Implementation Roadmap
1. **Phase 1 — Foundation:** Exact M3 Expressive tokens (springs via ODE math, baseline/curated colors, 30-style typography, 10-level corners, elevation, state layers, spacing) and core runtime (`m3x.js`, `spring.js`, `theme.js`).
2. **Phase 2 — Component Library:** 43 authentic M3 Expressive components across all 9 categories (`Actions`, `Forms and Inputs`, `Navigation`, `Surfaces and Containers`, `Feedback and Notifications`, `Overlays`, `Data Display`, `Layout and Structure`, `Utilities`).
3. **Phase 3 — Ecosystem Tooling & Playground:** Single-source registry compiler (`build-registry.mjs`), hardened CLI (`cli/m3x.mjs`), local dev server (`serve.mjs`), interactive shadcn-inspired Vanilla JS Documentation & Token Studio (`docs/site/`), and standalone consumer demo (`examples/starter-app/`).
4. **Phase 4 — Auditing & Verification:** Accessibility & spec fidelity audit, automated Bun test suite (spec accuracy, zero-framework check, security audit, E2E CLI tests), and live browser visual & interactive verification.
