#!/usr/bin/env node
/**
 * M3X UI Hardened Zero-Dependency Static HTTP Dev Server
 *
 * Usage:
 *   bun scripts/serve.mjs [--port 4173] [--host 127.0.0.1]
 *
 * Security:
 *   - Strictly blocks .. segments, encoded traversal (%2e%2e), null bytes, backslashes,
 *     and symlink escapes outside the workspace root (403 Forbidden).
 *   - Serves accurate MIME types with UTF-8 charset and Cache-Control: no-store.
 *   - Zero npm dependencies: uses only node:http, node:fs, node:path, node:url.
 */

import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const DEFAULT_ROOT = resolve(__dirname, '..');

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
});

function isContained(resolvedBase, resolvedTarget) {
  const prefix = resolvedBase.endsWith(sep) ? resolvedBase : resolvedBase + sep;
  return resolvedTarget === resolvedBase || resolvedTarget.startsWith(prefix);
}

export function resolveSafeRequestPath(rootDir, rawUrl) {
  const resolvedRoot = resolve(rootDir);
  const urlString = String(rawUrl || '/');
  const qIdx = urlString.indexOf('?');
  const rawPath = qIdx === -1 ? urlString : urlString.slice(0, qIdx);

  // Reject null bytes, backslashes, and encoded or raw parent-traversal segments early.
  if (
    rawPath.includes('\0') ||
    /%00/i.test(rawPath) ||
    rawPath.includes('\\') ||
    /%5c/i.test(rawPath) ||
    /(?:^|\/)(?:\.|%2e){2}(?:\/|$)/i.test(rawPath)
  ) {
    return { ok: false, status: 403, message: 'Forbidden' };
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return { ok: false, status: 403, message: 'Forbidden' };
  }

  if (
    decodedPath.includes('\0') ||
    decodedPath.includes('\\') ||
    decodedPath.split('/').includes('..')
  ) {
    return { ok: false, status: 403, message: 'Forbidden' };
  }

  const relPath = decodedPath.replace(/^\/+/, '');
  const candidate = resolve(resolvedRoot, relPath);

  if (!isContained(resolvedRoot, candidate)) {
    return { ok: false, status: 403, message: 'Forbidden' };
  }

  if (existsSync(candidate)) {
    try {
      const realRoot = realpathSync(resolvedRoot);
      const realCandidate = realpathSync(candidate);
      if (!isContained(realRoot, realCandidate)) {
        return { ok: false, status: 403, message: 'Forbidden' };
      }
    } catch {
      return { ok: false, status: 403, message: 'Forbidden' };
    }
  }

  return { ok: true, pathname: decodedPath || '/', filePath: candidate };
}

function sendText(res, status, contentType, body, method = 'GET') {
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  res.writeHead(status, headers);
  if (method === 'HEAD') {
    res.end();
    return;
  }
  res.end(body);
}

function buildRootLandingHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>M3X UI Workspace</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 680px; margin: 48px auto; padding: 0 20px; line-height: 1.6; }
    code { background: #f3edf7; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>M3X UI Dev Server</h1>
  <p>Explore the documentation site or generated registry artifacts:</p>
  <ul>
    <li><a href="/docs/site/">/docs/site/</a> — Documentation &amp; Token Studio</li>
    <li><a href="/docs/site/data/catalog.json">/docs/site/data/catalog.json</a> — Normalized Component Catalog</li>
    <li><a href="/registry/registry.json">/registry/registry.json</a> — Component Registry Index</li>
  </ul>
</body>
</html>
`;
}

export function createStaticServer({ rootDir = DEFAULT_ROOT } = {}) {
  const resolvedRoot = resolve(rootDir);

  return createServer((req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'text/plain; charset=utf-8', '405 Method Not Allowed', method);
      return;
    }

    const check = resolveSafeRequestPath(resolvedRoot, req.url || '/');
    if (!check.ok) {
      sendText(res, check.status, 'text/plain; charset=utf-8', `${check.status} ${check.message}`, method);
      return;
    }

    if (check.pathname === '/') {
      const docsIndex = resolve(resolvedRoot, 'docs', 'site', 'index.html');
      if (existsSync(docsIndex)) {
        res.writeHead(302, {
          Location: '/docs/site/',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end();
        return;
      }
      sendText(res, 200, 'text/html; charset=utf-8', buildRootLandingHtml(), method);
      return;
    }

    let targetPath = check.filePath;
    if (!existsSync(targetPath)) {
      sendText(res, 404, 'text/plain; charset=utf-8', '404 Not Found', method);
      return;
    }

    const st = statSync(targetPath);
    if (st.isDirectory()) {
      const dirIndex = resolve(targetPath, 'index.html');
      if (!existsSync(dirIndex)) {
        sendText(res, 404, 'text/plain; charset=utf-8', '404 Not Found', method);
        return;
      }
      if (!check.pathname.endsWith('/')) {
        res.writeHead(302, {
          Location: `${check.pathname}/`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end();
        return;
      }
      targetPath = dirIndex;
    }

    try {
      const data = readFileSync(targetPath);
      const ext = extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.byteLength,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      res.end(data);
    } catch {
      sendText(res, 500, 'text/plain; charset=utf-8', '500 Internal Server Error', method);
    }
  });
}

function parseServerArgs(argv) {
  let host = '127.0.0.1';
  let port = 4173;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--host' || arg.startsWith('--host=')) {
      host = arg.includes('=') ? arg.split('=')[1] : argv[++i];
      if (!host) throw new Error('--host requires a non-empty value.');
    } else if (arg === '--port' || arg.startsWith('--port=')) {
      const raw = arg.includes('=') ? arg.split('=')[1] : argv[++i];
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid port "${raw}". Expected integer between 0 and 65535.`);
      }
      port = parsed;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: bun scripts/serve.mjs [--port 4173] [--host 127.0.0.1]');
      process.exit(0);
    } else {
      throw new Error(`Unknown flag "${arg}".`);
    }
  }
  return { host, port };
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  try {
    const { host, port } = parseServerArgs(process.argv.slice(2));
    const server = createStaticServer({ rootDir: DEFAULT_ROOT });

    server.on('error', (err) => {
      console.error(`[m3x serve] Server error: ${err.message}`);
      process.exit(1);
    });

    const shutdown = () => {
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`[m3x serve] Serving ${DEFAULT_ROOT} at http://${host}:${actualPort}/`);
    });
  } catch (err) {
    console.error(`[m3x serve] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
