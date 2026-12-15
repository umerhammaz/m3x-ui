/**
 * M3X UI Cloudflare Pages Build Script
 * Builds a self-contained static bundle under `dist/` using Node.js built-ins
 * exclusively (zero npm dependencies, runs identically on Node 18+ and Bun 1.x).
 */

import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCdn, minifyCss, minifyJsSafe } from './build-cdn.mjs';
import { buildAiDocs } from './build-ai-docs.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function countTree(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      const sub = countTree(full);
      files += sub.files;
      bytes += sub.bytes;
    } else {
      files += 1;
      bytes += st.size;
    }
  }
  return { files, bytes };
}

function buildNotFoundHtml(m3xCssHash = '') {
  const cssHref = m3xCssHash ? `/css/m3x-all.css?v=${m3xCssHash}` : '/css/m3x-all.css';
  return `<!doctype html>
<html lang="en" data-m3-theme="light" data-m3-motion="expressive">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <title>404 — Page Not Found · M3X UI</title>
  <link rel="stylesheet" href="${cssHref}">
  <style>
    body {
      margin: 0;
      min-block-size: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: var(--md-sys-color-surface);
      color: var(--md-sys-color-on-surface);
      font-family: var(--md-sys-typescale-body-large-font);
    }
    .m3x-404-card {
      max-inline-size: 480px;
      inline-size: 100%;
      padding: 32px;
      text-align: center;
      display: grid;
      gap: 16px;
      justify-items: center;
      border-radius: var(--md-sys-shape-corner-extra-large, 28px);
      background: var(--md-sys-color-surface-container-low);
      border: 1px solid var(--md-sys-color-outline-variant);
    }
    .m3x-404-code {
      margin: 0;
      font-family: var(--md-sys-typescale-display-large-font);
      font-size: var(--md-sys-typescale-display-medium-size);
      line-height: var(--md-sys-typescale-display-medium-line-height);
      font-weight: var(--md-sys-typescale-display-medium-emphasized-weight);
      color: var(--md-sys-color-primary);
    }
    .m3x-404-desc {
      margin: 0;
      color: var(--md-sys-color-on-surface-variant);
      font-size: var(--md-sys-typescale-body-medium-size);
      line-height: var(--md-sys-typescale-body-medium-line-height);
    }
    .m3x-404-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: center;
      margin-block-start: 8px;
    }
  </style>
</head>
<body>
  <main class="m3x-404-card">
    <p class="m3x-404-code">404</p>
    <h1 class="m3-headline-small" style="margin:0;">Route not found</h1>
    <p class="m3x-404-desc">
      The requested M3X UI resource could not be found. Browse the interactive documentation playground, Token Studio, or public component registry from home.
    </p>
    <div class="m3x-404-actions">
      <a href="/index.html" class="m3-button m3-button--filled" style="text-decoration:none;">
        <span class="m3-button__label">Back to M3X UI Docs</span>
      </a>
      <a href="/examples/starter-app/index.html" class="m3-button m3-button--tonal" style="text-decoration:none;">
        <span class="m3-button__label">Open Starter App</span>
      </a>
    </div>
  </main>
</body>
</html>
`;
}

function shortHash(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 8);
}

function buildHeadersFile({ version = '1.0.0', major = 'v1' } = {}) {
  return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN

/
  Cache-Control: public, max-age=0, must-revalidate

/index.html
  Cache-Control: public, max-age=0, must-revalidate

/css/*
  Cache-Control: public, max-age=31536000, immutable

/js/*
  Cache-Control: public, max-age=31536000, immutable

/examples/*
  Cache-Control: public, max-age=0, must-revalidate

/registry/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300

/data/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300

/cdn/v${version}/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=31536000, immutable

/cdn/${major}/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/cdn/latest/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=300, stale-while-revalidate=3600

/cdn/manifest.json
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=300, stale-while-revalidate=3600

/llms.txt
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300, stale-while-revalidate=3600

/llms-full.txt
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300, stale-while-revalidate=3600

/ai/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300, stale-while-revalidate=3600
`;
}

const LOCAL_JS_IMPORT_RE =
  /(?<![.$\w])(import\s*(?:\*\s*as\s+[A-Za-z_$][\w$]*|\{[^}]*\}|[A-Za-z_$][\w$]*(?:\s*,\s*(?:\{[^}]*\}|\*\s*as\s+[A-Za-z_$][\w$]*))?)\s*from\s*|export\s*(?:\*(?:\s+as\s+[A-Za-z_$][\w$]*)?|\{[^}]*\})\s*from\s*|import\s*\(\s*|import\s*)(['"])\.\/([A-Za-z0-9._-]+\.js)(?:\?[^'"]*)?\2/g;

const RELATIVE_JS_IMPORT_RE =
  /(?<![.$\w])(import\s*(?:\*\s*as\s+[A-Za-z_$][\w$]*|\{[^}]*\}|[A-Za-z_$][\w$]*(?:\s*,\s*(?:\{[^}]*\}|\*\s*as\s+[A-Za-z_$][\w$]*))?)\s*from\s*|export\s*(?:\*(?:\s+as\s+[A-Za-z_$][\w$]*)?|\{[^}]*\})\s*from\s*|import\s*\(\s*|import\s*)(['"])(\.\.?\/[A-Za-z0-9._/-]+\.js)(?:\?[^'"]*)?\2/g;

function collectJsFilesRecursive(dir) {
  const files = [];
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      files.push(...collectJsFilesRecursive(full));
    } else if (entry.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

function stampRelativeJsImports(code, fileAbsPath, boundaryDir, versionHash) {
  const resolvedBoundary = resolve(boundaryDir);
  const boundaryPrefix = resolvedBoundary.endsWith(sep) ? resolvedBoundary : resolvedBoundary + sep;
  const fileDir = dirname(resolve(fileAbsPath));
  return code.replace(RELATIVE_JS_IMPORT_RE, (full, prefix, q, spec) => {
    const targetAbs = resolve(fileDir, spec);
    if (targetAbs !== resolvedBoundary && !targetAbs.startsWith(boundaryPrefix)) {
      return full;
    }
    return `${prefix}${q}${spec}?v=${versionHash}${q}`;
  });
}

async function minifyPagesJsFiles(fileMap) {
  const useBun = typeof globalThis.Bun !== 'undefined' && typeof globalThis.Bun.build === 'function';
  if (!useBun) {
    const out = {};
    for (const [name, code] of Object.entries(fileMap)) {
      out[name] = `${minifyJsSafe(code)}\n`;
    }
    return out;
  }

  const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-pages-js-'));
  try {
    const externalRelPlugin = {
      name: 'm3x-pages-external-rel',
      setup(build) {
        build.onResolve({ filter: /^\.\.?\// }, (args) => ({
          path: args.path,
          external: true,
        }));
      },
    };

    const entries = Object.entries(fileMap);
    for (const [name, code] of entries) {
      writeFileSync(join(tmpDir, name), code, 'utf8');
    }

    const out = {};
    await Promise.all(
      entries.map(async ([name]) => {
        const res = await globalThis.Bun.build({
          entrypoints: [join(tmpDir, name)],
          format: 'esm',
          target: 'browser',
          minify: true,
          plugins: [externalRelPlugin],
        });
        if (!res.success || !res.outputs?.length) {
          const msg = (res.logs || []).map((l) => l.message || String(l)).join('\n');
          throw new Error(`[m3x build-pages] Bun.build failed for docs/site/js/${name}: ${msg}`);
        }
        out[name] = await res.outputs[0].text();
      }),
    );
    return out;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function topoSortJsModules(minifiedMap) {
  const available = new Set(Object.keys(minifiedMap));
  const depsMap = new Map();

  for (const [name, code] of Object.entries(minifiedMap)) {
    const deps = new Set();
    LOCAL_JS_IMPORT_RE.lastIndex = 0;
    for (const m of code.matchAll(LOCAL_JS_IMPORT_RE)) {
      const target = m[3];
      if (target !== name && available.has(target)) {
        deps.add(target);
      }
    }
    depsMap.set(name, Array.from(deps).sort());
  }

  const order = [];
  const state = new Map(); // 1 = visiting, 2 = visited

  function visit(name) {
    const s = state.get(name);
    if (s === 2 || s === 1) return;
    state.set(name, 1);
    for (const dep of depsMap.get(name) || []) {
      visit(dep);
    }
    state.set(name, 2);
    order.push(name);
  }

  for (const name of Array.from(available).sort()) {
    visit(name);
  }

  return order;
}

/**
 * Builds the static Cloudflare Pages deployment bundle inside `dist/`.
 * Includes the Docs Playground, Starter App, Public JSON Registry,
 * Full External CDN (`/cdn/*` with SRI manifest), and AI Docs (`/llms.txt`, `/llms-full.txt`, `/ai/*`).
 * @param {{ rootDir?: string, outDir?: string, baseUrl?: string, cdnBaseUrl?: string }} [opts]
 */
export async function buildPages(opts = {}) {
  const rootDir = resolve(opts.rootDir || REPO_ROOT);
  const outDir = resolve(opts.outDir || join(rootDir, 'dist'));
  const baseUrl = String(opts.baseUrl || 'https://m3x.umer.ai').replace(/\/+$/, '');
  const cdnBaseUrl = String(opts.cdnBaseUrl || `${baseUrl}/cdn`).replace(/\/+$/, '');
  const docsSiteDir = join(rootDir, 'docs', 'site');
  const srcCoreDir = join(rootDir, 'src', 'core');
  const srcComponentsDir = join(rootDir, 'src', 'components');
  const examplesStarterDir = join(rootDir, 'examples', 'starter-app');
  const examplesCdnDemoDir = join(rootDir, 'examples', 'cdn-demo');
  const registryDir = join(rootDir, 'registry');

  if (!existsSync(docsSiteDir)) {
    throw new Error(`[m3x build-pages] Missing docs site directory: ${docsSiteDir}`);
  }
  if (!existsSync(registryDir)) {
    throw new Error(`[m3x build-pages] Missing registry directory: ${registryDir}. Run scripts/build-registry.mjs first.`);
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'css'), { recursive: true });
  mkdirSync(join(outDir, 'data'), { recursive: true });
  mkdirSync(join(outDir, 'js'), { recursive: true });
  mkdirSync(join(outDir, 'src', 'core'), { recursive: true });
  mkdirSync(join(outDir, 'src', 'components'), { recursive: true });

  // 1. Minify & adapt docs/site/ root CSS + data + JS with content-hash cache busting
  const cssDir = join(docsSiteDir, 'css');
  const cssHashes = {};
  for (const cssFile of readdirSync(cssDir).filter((f) => f.endsWith('.css')).sort()) {
    const rawCss = readFileSync(join(cssDir, cssFile), 'utf8');
    const minCss = `${minifyCss(rawCss, { label: `dist/css/${cssFile}` })}\n`;
    cssHashes[cssFile] = shortHash(minCss);
    writeFileSync(join(outDir, 'css', cssFile), minCss, 'utf8');
  }

  // Minify catalog.json, catalog-index.json, and per-component JSONs
  const rawCatalog = JSON.parse(readFileSync(join(docsSiteDir, 'data', 'catalog.json'), 'utf8'));
  writeFileSync(join(outDir, 'data', 'catalog.json'), JSON.stringify(rawCatalog), 'utf8');
  const catalogIndexPath = join(docsSiteDir, 'data', 'catalog-index.json');
  if (existsSync(catalogIndexPath)) {
    const rawIndex = JSON.parse(readFileSync(catalogIndexPath, 'utf8'));
    writeFileSync(join(outDir, 'data', 'catalog-index.json'), JSON.stringify(rawIndex), 'utf8');
  }
  const compDataDir = join(docsSiteDir, 'data', 'components');
  if (existsSync(compDataDir)) {
    const destCompDataDir = join(outDir, 'data', 'components');
    mkdirSync(destCompDataDir, { recursive: true });
    for (const jsonFile of readdirSync(compDataDir).filter((f) => f.endsWith('.json')).sort()) {
      const parsed = JSON.parse(readFileSync(join(compDataDir, jsonFile), 'utf8'));
      writeFileSync(join(destCompDataDir, jsonFile), JSON.stringify(parsed), 'utf8');
    }
  }

  // Minify docs/site/js/*.js (skipping already-Bun-minified bundles) and topologically hash-stamp imports
  const PREMINIFIED_BUNDLES = new Map([
    ['m3x-shell.js', '/* M3X UI Shell ES6+ Bundle (AUTO-GENERATED) */'],
    ['m3x-extended.js', '/* M3X UI Extended ES6+ Bundle (AUTO-GENERATED) */'],
    ['m3x-bundle.js', '/* M3X UI Single-File Vanilla ES6+ Bundle (AUTO-GENERATED) */'],
  ]);
  const docsJsDir = join(docsSiteDir, 'js');
  const toMinifyJsFiles = {};
  const preminifiedJsFiles = {};
  for (const jsFile of readdirSync(docsJsDir).filter((f) => f.endsWith('.js')).sort()) {
    let code = readFileSync(join(docsJsDir, jsFile), 'utf8');
    if (jsFile === 'm3x-all.js' || jsFile === 'm3x-shell.js' || jsFile === 'm3x-extended.js') {
      code = code.replace(/(['"])\.\.\/\.\.\/\.\.\/src\//g, '$1../src/');
    }
    code = code.replaceAll('../../examples/starter-app/index.html', './examples/starter-app/index.html');
    const banner = PREMINIFIED_BUNDLES.get(jsFile);
    if (banner && code.startsWith(banner)) {
      preminifiedJsFiles[jsFile] = code;
    } else {
      toMinifyJsFiles[jsFile] = code;
    }
  }

  const minifiedJsFiles = {
    ...(await minifyPagesJsFiles(toMinifyJsFiles)),
    ...preminifiedJsFiles,
  };
  const topoOrder = topoSortJsModules(minifiedJsFiles);
  const jsHashes = {};

  for (const jsFile of topoOrder) {
    const stamped = minifiedJsFiles[jsFile]
      .replace(
        LOCAL_JS_IMPORT_RE,
        (full, prefix, q, target) => (jsHashes[target] ? `${prefix}${q}./${target}?v=${jsHashes[target]}${q}` : full),
      )
      .replace(/(['"])(\.\/css\/([A-Za-z0-9._-]+\.css))(?:\?[^'"]*)?\1/g, (full, q, rel, name) =>
        cssHashes[name] ? `${q}${rel}?v=${cssHashes[name]}${q}` : full,
      );
    jsHashes[jsFile] = shortHash(stamped);
    writeFileSync(join(outDir, 'js', jsFile), stamped, 'utf8');
  }

  const indexHtml = readFileSync(join(docsSiteDir, 'index.html'), 'utf8')
    .replaceAll('../../examples/starter-app/index.html', './examples/starter-app/index.html')
    .replace(/(['"])(\.\/css\/([A-Za-z0-9._-]+\.css))(?:\?[^'"]*)?\1/g, (full, q, rel, name) =>
      cssHashes[name] ? `${q}${rel}?v=${cssHashes[name]}${q}` : full,
    )
    .replace(/(['"])(\.\/js\/([A-Za-z0-9._-]+\.js))(?:\?[^'"]*)?\1/g, (full, q, rel, name) =>
      jsHashes[name] ? `${q}${rel}?v=${jsHashes[name]}${q}` : full,
    );
  writeFileSync(join(outDir, 'index.html'), indexHtml, 'utf8');

  // 2. Copy unbundled vanilla ES6+ runtime + component JS modules
  cpSync(srcCoreDir, join(outDir, 'src', 'core'), { recursive: true });
  for (const compName of readdirSync(srcComponentsDir).sort()) {
    const compDir = join(srcComponentsDir, compName);
    if (!statSync(compDir).isDirectory()) continue;
    const jsFiles = readdirSync(compDir).filter((f) => f.endsWith('.js'));
    if (jsFiles.length === 0) continue;
    const destCompDir = join(outDir, 'src', 'components', compName);
    mkdirSync(destCompDir, { recursive: true });
    for (const jsFile of jsFiles) {
      cpSync(join(compDir, jsFile), join(destCompDir, jsFile));
    }
  }

  // 3. Copy standalone consumer starter app, CDN demo, and public shadcn-compatible JSON registry
  if (existsSync(examplesStarterDir)) {
    const starterDest = join(outDir, 'examples', 'starter-app');
    cpSync(examplesStarterDir, starterDest, { recursive: true });
    const starterIndexPath = join(starterDest, 'index.html');
    const starterM3xCssPath = join(starterDest, 'm3x', 'm3x.css');
    const starterCssPath = join(starterDest, 'app.css');
    const starterJsPath = join(starterDest, 'app.js');
    if (existsSync(starterIndexPath)) {
      let updatedStarterHtml = readFileSync(starterIndexPath, 'utf8');

      if (existsSync(starterM3xCssPath)) {
        const minM3xCss = `${minifyCss(readFileSync(starterM3xCssPath, 'utf8'), { label: 'dist/examples/starter-app/m3x/m3x.css' })}\n`;
        const m3xCssHash = shortHash(minM3xCss);
        writeFileSync(starterM3xCssPath, minM3xCss, 'utf8');
        updatedStarterHtml = updatedStarterHtml.replace(
          /(href=)(['"])(\.\/m3x\/m3x\.css)(?:\?[^'"]*)?\2/g,
          `$1$2$3?v=${m3xCssHash}$2`,
        );
      }

      if (existsSync(starterCssPath)) {
        const minAppCss = `${minifyCss(readFileSync(starterCssPath, 'utf8'), { label: 'dist/examples/starter-app/app.css' })}\n`;
        const appCssHash = shortHash(minAppCss);
        writeFileSync(starterCssPath, minAppCss, 'utf8');
        updatedStarterHtml = updatedStarterHtml.replace(
          /(href=)(['"])(\.\/app\.css)(?:\?[^'"]*)?\2/g,
          `$1$2$3?v=${appCssHash}$2`,
        );
      }

      const starterM3xDir = join(starterDest, 'm3x');
      const starterM3xJsFiles = collectJsFilesRecursive(starterM3xDir)
        .map((absPath) => ({
          absPath,
          relPath: relative(starterM3xDir, absPath).split(sep).join('/'),
        }))
        .sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));

      let starterM3xJsHash = '';
      if (starterM3xJsFiles.length > 0) {
        const compositeHash = createHash('sha256');
        const starterM3xJsContents = new Map();
        for (const { absPath, relPath } of starterM3xJsFiles) {
          const content = readFileSync(absPath, 'utf8');
          starterM3xJsContents.set(absPath, content);
          compositeHash.update(`${relPath}\0`);
          compositeHash.update(content, 'utf8');
          compositeHash.update('\0');
        }
        starterM3xJsHash = compositeHash.digest('hex').slice(0, 8);
        for (const { absPath } of starterM3xJsFiles) {
          const stamped = stampRelativeJsImports(
            starterM3xJsContents.get(absPath),
            absPath,
            starterDest,
            starterM3xJsHash,
          );
          writeFileSync(absPath, stamped, 'utf8');
        }
      }

      if (existsSync(starterJsPath)) {
        const rawAppJs = readFileSync(starterJsPath, 'utf8');
        const stampedAppJs = starterM3xJsHash
          ? stampRelativeJsImports(rawAppJs, starterJsPath, starterDest, starterM3xJsHash)
          : rawAppJs;
        writeFileSync(starterJsPath, stampedAppJs, 'utf8');
        const appJsHash = shortHash(stampedAppJs);
        updatedStarterHtml = updatedStarterHtml.replace(
          /(src=)(['"])(\.\/app\.js)(?:\?[^'"]*)?\2/g,
          `$1$2$3?v=${appJsHash}$2`,
        );
      }

      writeFileSync(starterIndexPath, updatedStarterHtml, 'utf8');
    }
  }
  if (existsSync(examplesCdnDemoDir)) {
    cpSync(examplesCdnDemoDir, join(outDir, 'examples', 'cdn-demo'), { recursive: true });
  }
  cpSync(registryDir, join(outDir, 'registry'), { recursive: true });

  // 4. Build full versioned External CDN (`dist/cdn/{v1.0.0, v1, latest, manifest.json}`)
  const cdnSummary = await buildCdn({
    rootDir,
    outDir: join(outDir, 'cdn'),
    cdnBaseUrl,
  });

  // Stamp content hashes onto dist/examples/cdn-demo/index.html CDN entry tags (keeps git source clean)
  const cdnDemoIndexPath = join(outDir, 'examples', 'cdn-demo', 'index.html');
  const cdnV1CssPath = join(outDir, 'cdn', cdnSummary.major, 'm3x.min.css');
  const cdnV1JsPath = join(outDir, 'cdn', cdnSummary.major, 'm3x.min.js');
  if (existsSync(cdnDemoIndexPath) && existsSync(cdnV1CssPath) && existsSync(cdnV1JsPath)) {
    const cdnCssHash = shortHash(readFileSync(cdnV1CssPath, 'utf8'));
    const cdnJsHash = shortHash(readFileSync(cdnV1JsPath, 'utf8'));
    const stampedDemo = readFileSync(cdnDemoIndexPath, 'utf8')
      .replace(/(href=)(['"])(\.\.\/\.\.\/cdn\/v1\/m3x\.min\.css)(?:\?[^'"]*)?\2/g, `$1$2$3?v=${cdnCssHash}$2`)
      .replace(/(src=)(['"])(\.\.\/\.\.\/cdn\/v1\/m3x\.min\.js)(?:\?[^'"]*)?\2/g, `$1$2$3?v=${cdnJsHash}$2`);
    writeFileSync(cdnDemoIndexPath, stampedDemo, 'utf8');
  }

  // 5. Generate AI-Ready Documentation (`dist/llms.txt`, `dist/llms-full.txt`, `dist/ai/*`)
  const aiSummary = buildAiDocs({
    rootDir,
    outDir,
    baseUrl,
  });

  // 6. Write 404.html and Cloudflare Pages _headers
  writeFileSync(join(outDir, '404.html'), buildNotFoundHtml(cssHashes['m3x-all.css'] || ''), 'utf8');
  writeFileSync(
    join(outDir, '_headers'),
    buildHeadersFile({ version: cdnSummary.version, major: cdnSummary.major }),
    'utf8',
  );

  const summary = countTree(outDir);
  return { outDir, cdn: cdnSummary, aiDocs: aiSummary, ...summary };
}

function isBuildPagesEntrypoint() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  }
}

if (isBuildPagesEntrypoint()) {
  const result = await buildPages();
  const kb = (result.bytes / 1024).toFixed(1);
  console.log(
    `[m3x build-pages] Built ${result.files} files (${kb} KiB) into ${result.outDir} ` +
      `(CDN: v${result.cdn.version} [${result.cdn.engine}], AI Docs: ${result.aiDocs.totalFiles} files)`,
  );
}
