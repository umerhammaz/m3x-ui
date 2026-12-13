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
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCdn } from './build-cdn.mjs';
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

function buildNotFoundHtml() {
  return `<!doctype html>
<html lang="en" data-m3-theme="light" data-m3-motion="expressive">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <title>404 — Page Not Found · M3X UI</title>
  <link rel="stylesheet" href="/css/m3x-all.css">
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

function buildHeadersFile() {
  return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN

/css/*
  Cache-Control: public, max-age=0, must-revalidate

/js/*
  Cache-Control: public, max-age=0, must-revalidate

/examples/*
  Cache-Control: public, max-age=0, must-revalidate

/registry/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300

/data/*
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=300

/cdn/v1.0.0/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  Cache-Control: public, max-age=31536000, immutable

/cdn/v1/*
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

  // 1. Copy & adapt docs/site/ root files with content-hash cache busting
  const m3xAllCss = readFileSync(join(docsSiteDir, 'css', 'm3x-all.css'), 'utf8');
  const docsCss = readFileSync(join(docsSiteDir, 'css', 'docs.css'), 'utf8');
  writeFileSync(join(outDir, 'css', 'm3x-all.css'), m3xAllCss, 'utf8');
  writeFileSync(join(outDir, 'css', 'docs.css'), docsCss, 'utf8');

  // Minify catalog.json & copy split catalog-index.json + per-component JSONs
  const rawCatalog = JSON.parse(readFileSync(join(docsSiteDir, 'data', 'catalog.json'), 'utf8'));
  writeFileSync(join(outDir, 'data', 'catalog.json'), JSON.stringify(rawCatalog), 'utf8');
  const catalogIndexPath = join(docsSiteDir, 'data', 'catalog-index.json');
  if (existsSync(catalogIndexPath)) {
    cpSync(catalogIndexPath, join(outDir, 'data', 'catalog-index.json'));
  }
  const compDataDir = join(docsSiteDir, 'data', 'components');
  if (existsSync(compDataDir)) {
    cpSync(compDataDir, join(outDir, 'data', 'components'), { recursive: true });
  }

  // Copy & hash JS files so returning browsers never serve stale cached ESM modules
  const m3xBundlePath = join(docsSiteDir, 'js', 'm3x-bundle.js');
  const m3xBundleText = existsSync(m3xBundlePath) ? readFileSync(m3xBundlePath, 'utf8') : '';
  const bundleHash = shortHash(m3xBundleText);
  if (m3xBundleText) {
    writeFileSync(join(outDir, 'js', 'm3x-bundle.js'), m3xBundleText, 'utf8');
  }

  const jsHashes = { 'm3x-bundle.js': bundleHash };
  for (const jsFile of ['code-viewer.js', 'preview.js', 'token-studio.js']) {
    const srcJs = join(docsSiteDir, 'js', jsFile);
    if (existsSync(srcJs)) {
      const content = readFileSync(srcJs, 'utf8').replaceAll(
        "'./m3x-bundle.js'",
        `'./m3x-bundle.js?v=${bundleHash}'`,
      );
      jsHashes[jsFile] = shortHash(content);
      writeFileSync(join(outDir, 'js', jsFile), content, 'utf8');
    }
  }

  const appJs = readFileSync(join(docsSiteDir, 'js', 'app.js'), 'utf8')
    .replaceAll('../../examples/starter-app/index.html', './examples/starter-app/index.html')
    .replaceAll("'./m3x-bundle.js'", `'./m3x-bundle.js?v=${jsHashes['m3x-bundle.js'] || ''}'`)
    .replaceAll("'./code-viewer.js'", `'./code-viewer.js?v=${jsHashes['code-viewer.js'] || ''}'`)
    .replaceAll("'./preview.js'", `'./preview.js?v=${jsHashes['preview.js'] || ''}'`)
    .replaceAll("'./token-studio.js'", `'./token-studio.js?v=${jsHashes['token-studio.js'] || ''}'`);
  const appHash = shortHash(appJs);
  writeFileSync(join(outDir, 'js', 'app.js'), appJs, 'utf8');

  const indexHtml = readFileSync(join(docsSiteDir, 'index.html'), 'utf8')
    .replaceAll('../../examples/starter-app/index.html', './examples/starter-app/index.html')
    .replaceAll('href="./css/m3x-all.css"', `href="./css/m3x-all.css?v=${shortHash(m3xAllCss)}"`)
    .replaceAll('href="./css/docs.css"', `href="./css/docs.css?v=${shortHash(docsCss)}"`)
    .replaceAll('src="./js/app.js"', `src="./js/app.js?v=${appHash}"`);
  writeFileSync(join(outDir, 'index.html'), indexHtml, 'utf8');

  const m3xAllJs = readFileSync(join(docsSiteDir, 'js', 'm3x-all.js'), 'utf8').replaceAll(
    "'../../../src/",
    "'../src/",
  );
  writeFileSync(join(outDir, 'js', 'm3x-all.js'), m3xAllJs, 'utf8');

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
    const starterCssPath = join(starterDest, 'app.css');
    const starterJsPath = join(starterDest, 'app.js');
    if (existsSync(starterIndexPath) && existsSync(starterCssPath) && existsSync(starterJsPath)) {
      const starterCssHash = shortHash(readFileSync(starterCssPath, 'utf8'));
      const starterJsHash = shortHash(readFileSync(starterJsPath, 'utf8'));
      const updatedStarterHtml = readFileSync(starterIndexPath, 'utf8')
        .replaceAll('href="./app.css"', `href="./app.css?v=${starterCssHash}"`)
        .replaceAll('src="./app.js"', `src="./app.js?v=${starterJsHash}"`);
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

  // 5. Generate AI-Ready Documentation (`dist/llms.txt`, `dist/llms-full.txt`, `dist/ai/*`)
  const aiSummary = buildAiDocs({
    rootDir,
    outDir,
    baseUrl,
  });

  // 6. Write 404.html and Cloudflare Pages _headers
  writeFileSync(join(outDir, '404.html'), buildNotFoundHtml(), 'utf8');
  writeFileSync(join(outDir, '_headers'), buildHeadersFile(), 'utf8');

  const summary = countTree(outDir);
  return { outDir, cdn: cdnSummary, aiDocs: aiSummary, ...summary };
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const result = await buildPages();
  const kb = (result.bytes / 1024).toFixed(1);
  console.log(
    `[m3x build-pages] Built ${result.files} files (${kb} KiB) into ${result.outDir} ` +
      `(CDN: v${result.cdn.version} [${result.cdn.engine}], AI Docs: ${result.aiDocs.totalFiles} files)`,
  );
}
