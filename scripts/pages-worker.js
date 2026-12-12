/**
 * M3X UI Cloudflare Pages Advanced Mode Worker (`_worker.js`)
 * Edge-cached delivery for the Documentation Playground, Token Studio,
 * Standalone Starter App, and Public JSON Registry backed by GitHub main.
 */

const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/umerhammaz/m3x-ui/main';
const CACHE_VERSION = 'v2';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

function getExt(pathname) {
  const idx = pathname.lastIndexOf('.');
  return idx >= 0 ? pathname.slice(idx).toLowerCase() : '';
}

function hasUnsafePath(rawPathname) {
  if (!rawPathname || rawPathname.includes('\0') || rawPathname.includes('\\')) {
    return true;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return true;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return true;
  const parts = decoded.split('/').filter(Boolean);
  for (const part of parts) {
    if (part === '.' || part === '..' || !SAFE_SEGMENT_RE.test(part)) {
      return true;
    }
  }
  return false;
}

function resolveRoute(pathname) {
  if (pathname === '/robots.txt') {
    return { kind: 'robots' };
  }
  if (pathname === '/llms.txt' || pathname === '/llms-full.txt') {
    return { kind: 'repo', repoPath: `docs/site${pathname}`, cors: true };
  }
  if (pathname === '/ai/manifest.json') {
    return { kind: 'repo', repoPath: 'docs/site/ai/manifest.json', cors: true };
  }
  if (pathname.startsWith('/ai/components/')) {
    const rest = pathname.slice('/ai/components/'.length);
    if (rest && !rest.includes('/') && rest.endsWith('.md')) {
      return { kind: 'repo', repoPath: `docs/site/ai/components/${rest}`, cors: true };
    }
    return null;
  }
  if (pathname === '/examples/starter-app') {
    return { kind: 'redirect', location: '/examples/starter-app/' };
  }
  if (pathname === '/examples/cdn-demo') {
    return { kind: 'redirect', location: '/examples/cdn-demo/' };
  }
  if (pathname === '/examples/cdn-demo/') {
    return { kind: 'repo', repoPath: 'examples/cdn-demo/index.html' };
  }
  if (pathname.startsWith('/examples/cdn-demo/')) {
    const ext = getExt(pathname);
    if (MIME_TYPES[ext]) {
      return { kind: 'repo', repoPath: pathname.slice(1) };
    }
    return null;
  }
  if (pathname === '/' || pathname === '/index.html') {
    return { kind: 'repo', repoPath: 'docs/site/index.html', rewrite: 'docs-html' };
  }
  if (pathname.startsWith('/css/')) {
    const rest = pathname.slice(5);
    if (rest && !rest.includes('/') && rest.endsWith('.css')) {
      return { kind: 'repo', repoPath: `docs/site/css/${rest}` };
    }
    return null;
  }
  if (pathname.startsWith('/data/')) {
    const rest = pathname.slice(6);
    if (rest && rest.endsWith('.json')) {
      if (!rest.includes('/')) {
        return { kind: 'repo', repoPath: `docs/site/data/${rest}`, cors: true };
      }
      if (rest.startsWith('components/') && !rest.slice('components/'.length).includes('/')) {
        return { kind: 'repo', repoPath: `docs/site/data/${rest}`, cors: true };
      }
    }
    return null;
  }
  if (pathname.startsWith('/js/')) {
    const rest = pathname.slice(4);
    if (rest && !rest.includes('/') && rest.endsWith('.js')) {
      const rewrite = rest === 'app.js' ? 'docs-app-js' : rest === 'm3x-all.js' ? 'm3x-all-js' : null;
      return { kind: 'repo', repoPath: `docs/site/js/${rest}`, rewrite };
    }
    return null;
  }
  if (pathname.startsWith('/src/core/') || pathname.startsWith('/src/components/')) {
    const ext = getExt(pathname);
    if (ext === '.js' || ext === '.css') {
      return { kind: 'repo', repoPath: pathname.slice(1) };
    }
    return null;
  }
  if (pathname === '/examples/starter-app/') {
    return { kind: 'repo', repoPath: 'examples/starter-app/index.html' };
  }
  if (pathname.startsWith('/examples/starter-app/')) {
    const ext = getExt(pathname);
    if (MIME_TYPES[ext]) {
      return { kind: 'repo', repoPath: pathname.slice(1) };
    }
    return null;
  }
  if (pathname === '/registry' || pathname === '/registry/') {
    return { kind: 'repo', repoPath: 'registry/registry.json', cors: true };
  }
  if (pathname.startsWith('/registry/')) {
    const ext = getExt(pathname);
    if (ext === '.json') {
      return { kind: 'repo', repoPath: pathname.slice(1), cors: true };
    }
    return null;
  }
  return null;
}

function buildSecurityHeaders(contentType, { cors = false, cacheControl = 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400' } = {}) {
  const headers = new Headers({
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  });
  if (cors) {
    headers.set('Access-Control-Allow-Origin', '*');
  }
  return headers;
}

function notFoundResponse(isHead) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 — M3X UI</title>
  <link rel="stylesheet" href="/css/m3x-all.css">
  <style>
    body{margin:0;min-block-size:100dvh;display:grid;place-items:center;padding:24px;background:var(--md-sys-color-surface);color:var(--md-sys-color-on-surface);font-family:var(--md-sys-typescale-body-large-font)}
    .card{max-inline-size:460px;padding:32px;text-align:center;border-radius:28px;background:var(--md-sys-color-surface-container-low);border:1px solid var(--md-sys-color-outline-variant);display:grid;gap:14px;justify-items:center}
  </style>
</head>
<body>
  <main class="card">
    <h1 class="m3-display-small" style="margin:0;color:var(--md-sys-color-primary)">404</h1>
    <p class="m3-body-medium" style="margin:0;color:var(--md-sys-color-on-surface-variant)">The requested M3X UI page or registry item was not found.</p>
    <a href="/" class="m3-button m3-button--filled" style="text-decoration:none"><span class="m3-button__label">Back to M3X UI Docs</span></a>
  </main>
</body>
</html>`;
  return new Response(isHead ? null : html, {
    status: 404,
    headers: buildSecurityHeaders('text/html; charset=utf-8', { cacheControl: 'no-store' }),
  });
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    const isHead = request.method === 'HEAD';
    const url = new URL(request.url);

    if (hasUnsafePath(url.pathname)) {
      return new Response('Forbidden', {
        status: 403,
        headers: buildSecurityHeaders('text/plain; charset=utf-8', { cacheControl: 'no-store' }),
      });
    }

    const route = resolveRoute(url.pathname);
    if (!route) {
      return notFoundResponse(isHead);
    }

    if (route.kind === 'redirect') {
      return Response.redirect(new URL(route.location, url.origin).toString(), 301);
    }

    if (route.kind === 'robots') {
      const body = 'User-agent: *\nAllow: /\n';
      return new Response(isHead ? null : body, {
        status: 200,
        headers: buildSecurityHeaders('text/plain; charset=utf-8'),
      });
    }

    const cacheKey = new Request(`${url.origin}${url.pathname}?__m3x_v=${CACHE_VERSION}`, { method: 'GET' });
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      if (isHead) {
        return new Response(null, { status: cached.status, headers: cached.headers });
      }
      return cached;
    }

    const upstreamUrl = `${GITHUB_RAW_BASE}/${route.repoPath}?v=${CACHE_VERSION}`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'm3x-ui-pages-edge/1.0' },
      cf: { cacheEverything: true, cacheTtl: 600 },
    });

    if (!upstreamRes.ok) {
      if (upstreamRes.status === 404) {
        return notFoundResponse(isHead);
      }
      return new Response('Upstream Unavailable', {
        status: 502,
        headers: buildSecurityHeaders('text/plain; charset=utf-8', { cacheControl: 'no-store' }),
      });
    }

    const ext = getExt(route.repoPath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = buildSecurityHeaders(contentType, { cors: Boolean(route.cors) });

    let bodyText = null;
    if (route.rewrite === 'docs-html' || route.rewrite === 'docs-app-js') {
      bodyText = (await upstreamRes.text()).replaceAll(
        '../../examples/starter-app/index.html',
        './examples/starter-app/index.html',
      );
    } else if (route.rewrite === 'm3x-all-js') {
      bodyText = (await upstreamRes.text()).replaceAll("'../../../src/", "'../src/");
    }

    const fullResponse = new Response(bodyText !== null ? bodyText : upstreamRes.body, {
      status: 200,
      headers,
    });

    ctx.waitUntil(cache.put(cacheKey, fullResponse.clone()));
    if (isHead) {
      return new Response(null, { status: 200, headers });
    }
    return fullResponse;
  },
};
